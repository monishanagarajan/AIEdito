import os
import sys
import json
import base64

BASE_OCR_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.easyocr-models"))
MODEL_DIR = BASE_OCR_DIR
USER_NETWORK_DIR = os.path.join(BASE_OCR_DIR, "user_network")
os.makedirs(MODEL_DIR, exist_ok=True)
os.makedirs(USER_NETWORK_DIR, exist_ok=True)
os.environ["EASYOCR_MODULE_PATH"] = BASE_OCR_DIR

import cv2
import numpy as np
import easyocr


def _load_bgr_clean(image_path):
    raw = cv2.imread(image_path, cv2.IMREAD_UNCHANGED)
    if raw is None:
        raise ValueError(f"Could not read image: {image_path}")
    if raw.ndim == 2:
        return cv2.cvtColor(raw, cv2.COLOR_GRAY2BGR)
    if raw.shape[2] == 4:
        alpha = raw[:, :, 3].astype(np.float32) / 255.0
        comp = (raw[:, :, :3].astype(np.float32) * alpha[:, :, None] + 255.0 * (1.0 - alpha[:, :, None])).astype(np.uint8)
        return comp
    return raw[:, :, :3].copy()


def _encode_png_data_url(img_bgra):
    ok, buf = cv2.imencode(".png", img_bgra)
    if not ok:
        return ""
    return "data:image/png;base64," + base64.b64encode(buf).decode("utf-8")


def _box_iou(a, b):
    ax1, ay1 = a["left"], a["top"]
    ax2, ay2 = ax1 + a["width"], ay1 + a["height"]
    bx1, by1 = b["left"], b["top"]
    bx2, by2 = bx1 + b["width"], by1 + b["height"]
    ix = max(0, min(ax2, bx2) - max(ax1, bx1))
    iy = max(0, min(ay2, by2) - max(ay1, by1))
    inter = ix * iy
    if inter <= 0:
        return 0.0, 0.0, 0.0
    area_a = max(1.0, float(a["width"] * a["height"]))
    area_b = max(1.0, float(b["width"] * b["height"]))
    iou = inter / max(1.0, area_a + area_b - inter)
    return iou, inter / area_a, inter / area_b


def _estimate_region_appearance(img_bgr, rx, ry, rw, rh):
    """Estimates background luminance, background color hex, and ink luminance polarity."""
    h, w = img_bgr.shape[:2]
    sx = max(0, rx - 4)
    sy = max(0, ry - 4)
    ex = min(w, rx + rw + 4)
    ey = min(h, ry + rh + 4)
    patch = img_bgr[sy:ey, sx:ex]
    if patch.size == 0:
        return {"isDarkBg": False, "bgLuminance": 245.0, "bgColor": "#ffffff"}

    ph, pw = patch.shape[:2]
    ix1, iy1 = rx - sx, ry - sy
    ix2, iy2 = ix1 + rw, iy1 + rh
    border = np.ones((ph, pw), dtype=bool)
    border[max(0, iy1):min(ph, iy2), max(0, ix1):min(pw, ix2)] = False

    if np.any(border):
        bg_bgr = np.median(patch[border], axis=0)
    else:
        bg_bgr = np.median(patch.reshape(-1, 3), axis=0)

    b, g, r = [int(max(0, min(255, v))) for v in bg_bgr]
    lum = (0.299 * r + 0.587 * g + 0.114 * b)
    return {
        "isDarkBg": bool(lum < 128.0),
        "bgLuminance": round(float(lum), 1),
        "bgColor": f"#{r:02x}{g:02x}{b:02x}",
    }


def _extract_raw_detections(reader, img_input, scale, w, h, pass_tag):
    results = reader.readtext(
        img_input,
        detail=1,
        paragraph=False,
        width_ths=0.85,
        ycenter_ths=0.55,
        low_text=0.22,
        text_threshold=0.46,
        link_threshold=0.28,
        mag_ratio=1.0,
    )
    items = []
    for box, text, confidence in results:
        t = (text or "").strip()
        if not t:
            continue
        pts = [
            [
                max(0, min(w, int(round(float(p[0]) / scale)))),
                max(0, min(h, int(round(float(p[1]) / scale)))),
            ]
            for p in box
        ]
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        left = min(xs)
        top = min(ys)
        right = max(xs)
        bottom = max(ys)
        rw = right - left
        rh = bottom - top
        if rw < 6 or rh < 6:
            continue
        items.append({
            "text": t,
            "confidence": round(float(confidence) * 100.0, 2),
            "left": left,
            "top": top,
            "width": rw,
            "height": rh,
            "polygon": pts,
            "passTag": pass_tag,
        })
    return items


def _deduplicate_detections(all_items):
    """Deduplicates multi-pass detections, preferring complete high-confidence reads."""
    # Sort descending by composite quality (confidence + alphanumeric completeness)
    def _quality_score(d):
        txt = d["text"].strip()
        alnum = sum(1 for c in txt if c.isalnum())
        return (d["confidence"] / 100.0) * (1.0 + min(alnum, 40) * 0.025)

    sorted_items = sorted(all_items, key=_quality_score, reverse=True)
    kept = []
    for cand in sorted_items:
        duplicate = False
        for prev in kept:
            iou, ov_c, ov_p = _box_iou(cand, prev)
            if iou >= 0.40 or ov_c >= 0.65 or ov_p >= 0.72:
                # If both sit at nearly identical height & row, skip weaker duplicate
                duplicate = True
                break
        if not duplicate:
            kept.append(cand)
    return kept


def _detect_visual_objects(img_bgr, text_regions):
    """
    Detects non-text visual objects / icon badges / graphics / illustrations
    cleanly so users can inspect & edit them separately under 'Objects in the Image'.
    """
    h, w = img_bgr.shape[:2]
    lab = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)

    border_pixels = np.concatenate([
        lab[0:max(2, int(h * 0.03)), :, :].reshape(-1, 3),
        lab[max(0, h - max(2, int(h * 0.03))):h, :, :].reshape(-1, 3),
        lab[:, 0:max(2, int(w * 0.03)), :].reshape(-1, 3),
        lab[:, max(0, w - max(2, int(w * 0.03))):w, :].reshape(-1, 3),
    ], axis=0)
    bg_lab = np.median(border_pixels, axis=0)
    dist_bg = np.linalg.norm(lab - bg_lab[None, None, :], axis=2)

    text_mask = np.zeros((h, w), dtype=np.uint8)
    for reg in text_regions:
        rx, ry, rw, rh = reg["left"], reg["top"], reg["width"], reg["height"]
        pad = 2
        cv2.rectangle(
            text_mask,
            (max(0, rx - pad), max(0, ry - pad)),
            (min(w, rx + rw + pad), min(h, ry + rh + pad)),
            255,
            -1,
        )

    hsv = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2HSV)
    # Use full foreground contrast (including text regions initially so cards don't get sliced around words!)
    fg_full = ((dist_bg > 20) | (hsv[:, :, 1] > 42)).astype(np.uint8) * 255
    closed_full = cv2.morphologyEx(fg_full, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    opened_full = cv2.morphologyEx(closed_full, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))

    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(opened_full, connectivity=8)
    objects = []

    for lbl in range(1, num_labels):
        bx, by, bw, bh, area = [int(v) for v in stats[lbl]]
        if bw < 24 or bh < 24 or area < 450:
            continue
        if bw > w * 0.92 and bh > h * 0.92:
            continue

        comp_mask = (labels == lbl)
        roi_text = text_mask[by:by + bh, bx:bx + bw] > 0
        text_cov = float(np.count_nonzero(roi_text & comp_mask[by:by + bh, bx:bx + bw])) / max(1.0, float(area))

        # 1. Look inside filled cards / containers for distinct visual icon badges (e.g., circle icon inside dark green box)
        roi_lab = lab[by:by + bh, bx:bx + bw]
        roi_m = comp_mask[by:by + bh, bx:bx + bw]
        dom_lab = np.median(roi_lab[roi_m], axis=0) if np.any(roi_m) else bg_lab
        inner_diff = np.linalg.norm(roi_lab - dom_lab[None, None, :], axis=2)
        inner_raw = (inner_diff > 18) & (~roi_text) & roi_m
        inner_clean = cv2.morphologyEx(
            inner_raw.astype(np.uint8) * 255,
            cv2.MORPH_CLOSE,
            cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)),
        )
        inner_clean = cv2.morphologyEx(
            inner_clean,
            cv2.MORPH_OPEN,
            cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)),
        )
        n_in, l_in, s_in, _ = cv2.connectedComponentsWithStats(inner_clean, connectivity=8)
        found_inner_icons = 0
        for ii in range(1, n_in):
            ix, iy, iw, ih, iarea = [int(v) for v in s_in[ii]]
            if iw < 20 or ih < 20 or iarea < 380 or iw >= bw * 0.72:
                continue
            sub_t = np.count_nonzero(roi_text[iy:iy + ih, ix:ix + iw])
            if sub_t / max(1.0, float(iw * ih)) > 0.35:
                continue

            abs_x = bx + ix
            abs_y = by + iy
            crop_bgr = img_bgr[abs_y:abs_y + ih, abs_x:abs_x + iw]
            sub_alpha = ((l_in[iy:iy + ih, ix:ix + iw] == ii).astype(np.uint8) * 255)
            contours, _ = cv2.findContours(sub_alpha, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            filled_alpha = np.zeros_like(sub_alpha)
            cv2.drawContours(filled_alpha, contours, -1, 255, thickness=-1)
            bgra = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2BGRA)
            bgra[:, :, 3] = filled_alpha
            aspect = iw / max(1.0, float(ih))
            shape_name = "Icon Badge" if 0.72 <= aspect <= 1.38 else "Graphic Element"
            objects.append({
                "id": f"obj-{len(objects) + 1}",
                "name": f"{shape_name} ({iw}x{ih})",
                "type": "icon_badge" if 0.72 <= aspect <= 1.38 else "graphic",
                "left": abs_x,
                "top": abs_y,
                "width": iw,
                "height": ih,
                "area": int(np.count_nonzero(filled_alpha)),
                "previewSrc": _encode_png_data_url(bgra),
            })
            found_inner_icons += 1

        # 2. If standalone graphic/photo object (not purely text strokes), capture it cleanly
        if text_cov < 0.35 and found_inner_icons == 0 and bw * bh < (w * h * 0.45):
            # Verify it is not just an elongated horizontal text line
            if bw > bh * 5.0 and bh < 42:
                continue
            crop_bgr = img_bgr[by:by + bh, bx:bx + bw]
            local_alpha = (comp_mask[by:by + bh, bx:bx + bw].astype(np.uint8) * 255)
            contours, _ = cv2.findContours(local_alpha, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            filled_box_alpha = np.zeros_like(local_alpha)
            cv2.drawContours(filled_box_alpha, contours, -1, 255, thickness=-1)
            bgra = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2BGRA)
            bgra[:, :, 3] = filled_box_alpha
            aspect = bw / max(1.0, float(bh))
            label = "Card / Box Container" if (bw > 95 and bh > 50) else ("Icon Badge" if 0.72 <= aspect <= 1.38 else "Graphic Object")
            objects.append({
                "id": f"obj-{len(objects) + 1}",
                "name": f"{label} ({bw}x{bh})",
                "type": "card" if (bw > 95 and bh > 50) else ("icon_badge" if 0.72 <= aspect <= 1.38 else "graphic"),
                "left": bx,
                "top": by,
                "width": bw,
                "height": bh,
                "area": area,
                "previewSrc": _encode_png_data_url(bgra),
            })

    objects.sort(key=lambda o: (0 if o["type"] == "icon_badge" else 1, o["top"], o["left"]))
    for idx, o in enumerate(objects):
        o["id"] = f"obj-{idx + 1}"
    return objects[:12]


def detect_text(image_path, output_path):
    print("Starting Enhanced Multi-Pass EasyOCR...")
    img_bgr = _load_bgr_clean(image_path)
    h, w = img_bgr.shape[:2]

    # Upscale lower-resolution JPEG/PNG images smoothly with Lanczos4 + gentle denoise
    scale = 1.0 if w >= 1600 else min(4.0, 1600.0 / max(1.0, float(w)))
    if scale > 1.02:
        up_bgr = cv2.resize(img_bgr, (int(round(w * scale)), int(round(h * scale))), interpolation=cv2.INTER_LANCZOS4)
        up_bgr = cv2.GaussianBlur(up_bgr, (3, 3), 0.45)
    else:
        up_bgr = img_bgr.copy()

    rgb_up = cv2.cvtColor(up_bgr, cv2.COLOR_BGR2RGB)

    # Pass 2: high-contrast light-on-dark inverted L-channel
    # Pass 3: high-contrast un-inverted CLAHE sharpened L-channel for subtle gray body copy
    lab_up = cv2.cvtColor(up_bgr, cv2.COLOR_BGR2LAB)
    l_chan, a_chan, b_chan = cv2.split(lab_up)
    clahe = cv2.createCLAHE(clipLimit=2.8, tileGridSize=(8, 8))
    l_enh = clahe.apply(l_chan)
    enh_rgb = cv2.cvtColor(cv2.merge([l_enh, l_enh, l_enh]), cv2.COLOR_BGR2RGB)
    l_inv = 255 - l_enh
    inv_rgb = cv2.cvtColor(cv2.merge([l_inv, l_inv, l_inv]), cv2.COLOR_BGR2RGB)

    reader = easyocr.Reader(
        ["en"],
        gpu=False,
        model_storage_directory=MODEL_DIR,
        user_network_directory=USER_NETWORK_DIR,
    )

    print("Reading image (Pass 1: Standard + Pass 2: Light-Body CLAHE + Pass 3: Dark-Card Contrast)...")
    pass1_items = _extract_raw_detections(reader, rgb_up, scale, w, h, "std")
    pass_clahe_items = _extract_raw_detections(reader, enh_rgb, scale, w, h, "clahe")
    pass2_raw = _extract_raw_detections(reader, inv_rgb, scale, w, h, "inv")

    # From inverted pass, keep detections located on dark cards OR genuinely missed light text
    pass2_filtered = []
    for item in pass2_raw:
        app = _estimate_region_appearance(img_bgr, item["left"], item["top"], item["width"], item["height"])
        overlaps_existing = any(
            _box_iou(item, p1)[0] >= 0.35 or _box_iou(item, p1)[1] >= 0.55
            for p1 in pass1_items
        )
        if app["isDarkBg"] or not overlaps_existing:
            pass2_filtered.append(item)

    merged_raw = _deduplicate_detections(pass1_items + pass_clahe_items + pass2_filtered)

    text_regions = []
    for index, reg in enumerate(merged_raw):
        app = _estimate_region_appearance(img_bgr, reg["left"], reg["top"], reg["width"], reg["height"])
        text_regions.append({
            "id": index,
            "text": reg["text"],
            "confidence": reg["confidence"],
            "left": reg["left"],
            "top": reg["top"],
            "width": reg["width"],
            "height": reg["height"],
            "polygon": reg["polygon"],
            "isDarkBg": app["isDarkBg"],
            "bgColor": app["bgColor"],
            "bgLuminance": app["bgLuminance"],
        })

    visual_objects = _detect_visual_objects(img_bgr, text_regions)

    data = {
        "imageWidth": w,
        "imageHeight": h,
        "text": "\n".join(item["text"] for item in text_regions),
        "regions": text_regions,
        "objects": visual_objects,
    }

    with open(output_path, "w", encoding="utf-8") as file:
        json.dump(data, file, indent=2, ensure_ascii=False)

    print("")
    print("EASYOCR SUCCESS")
    print("TEXT REGIONS:", len(text_regions))
    print("VISUAL OBJECTS:", len(visual_objects))
    print("JSON SAVED:", output_path)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("Usage: python easyocr_detect.py <image> <output_json>")
        sys.exit(1)

    detect_text(sys.argv[1], sys.argv[2])
