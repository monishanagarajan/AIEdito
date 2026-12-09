import os
import sys
import json
import base64
import cv2
import numpy as np

# Ensure sibling helpers from inpaint_text.py can be imported cleanly
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from inpaint_text import extract_text_stroke_mask, analyze_region_font_style

# Ensure EasyOCR model paths
BASE_OCR_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "../.easyocr-models"))
MODEL_DIR = BASE_OCR_DIR
USER_NETWORK_DIR = os.path.join(BASE_OCR_DIR, "user_network")
os.makedirs(MODEL_DIR, exist_ok=True)
os.makedirs(USER_NETWORK_DIR, exist_ok=True)
os.environ["EASYOCR_MODULE_PATH"] = BASE_OCR_DIR

try:
    import easyocr
except ImportError:
    easyocr = None


INVALID_ICON_READS = {
    "olo", "elo", "eo", "ole", "0le", "ol0", "0l0",
    "o/o", "0/0", "o/0", "0/o", "%/", "/%", "0%", "o%", "%0", "%o", "/o", "o/"
}


def encode_image_base64(img_bgr_or_bgra, fmt=".png"):
    """Encodes an OpenCV image to base64 data URL."""
    success, buffer = cv2.imencode(fmt, img_bgr_or_bgra)
    if not success:
        return ""
    b64_str = base64.b64encode(buffer).decode("utf-8")
    mime = "image/png" if fmt == ".png" else "image/jpeg"
    return f"data:{mime};base64,{b64_str}"


def _is_valid_text_region(txt, conf):
    t = (txt or "").strip()
    if not t or conf < 0.40:
        return False
    low = t.lower()
    if low in INVALID_ICON_READS:
        return False
    if len(t) == 1 and t in {"0", "o", "O", "%", "/", "\\", "|"}:
        return False
    if "%" in t and not any(c in "123456789" for c in t):
        return False
    if len(t) <= 2 and not any(c.isdigit() for c in t) and "%" not in t and conf < 0.68:
        return False
    return True


def _normalize_display_text(txt):
    t = (txt or "").strip()
    letters = [c for c in t if c.isalpha()]
    if letters and (sum(c.isupper() for c in letters) / len(letters)) >= 0.65:
        return t.upper()
    return t


def _boxes_overlap(a, b, pad=4):
    ax1, ay1 = a["left"] - pad, a["top"] - pad
    ax2, ay2 = a["left"] + a["width"] + pad, a["top"] + a["height"] + pad
    bx1, by1 = b["left"], b["top"]
    bx2, by2 = b["left"] + b["width"], b["top"] + b["height"]
    ix = max(0, min(ax2, bx2) - max(ax1, bx1))
    iy = max(0, min(ay2, by2) - max(ay1, by1))
    inter = ix * iy
    if inter <= 0:
        return False
    area_a = max(1, (ax2 - ax1) * (ay2 - ay1))
    return (inter / area_a) > 0.25


def _safe_extract_stroke_masks(img, rx, ry, rw, rh):
    res = extract_text_stroke_mask(img, rx, ry, rw, rh)
    if isinstance(res, tuple):
        return res[0], res[1]
    return res, res


def decompose_image_design(image_path, output_json_path):
    """
    Decomposes a graphic design/poster/photo into independently editable layers:
    - Cleanly reconstructed Base Background (text + extracted objects inpainted out cleanly)
    - Segmented Transparent Graphic Object Cutouts (badges, icons, stickers, salient objects)
    - Editable Textbox Layers with matched fontFamily, fontWeight, fontSize, inkColor & shadow
    """
    img = cv2.imread(image_path)
    if img is None:
        raise ValueError(f"Could not load image from {image_path}")

    h, w = img.shape[:2]
    work_img = img.copy()

    # 1. OCR TEXT DETECTION
    text_regions = []
    if easyocr:
        try:
            reader = easyocr.Reader(
                ["en"],
                gpu=False,
                model_storage_directory=MODEL_DIR,
                user_network_directory=USER_NETWORK_DIR
            )
            raw_ocr = reader.readtext(image_path)
            for box, raw_text, conf in raw_ocr:
                txt = raw_text.strip()
                if not _is_valid_text_region(txt, float(conf)):
                    continue
                pts = [[int(p[0]), int(p[1])] for p in box]
                xs = [p[0] for p in pts]
                ys = [p[1] for p in pts]
                rx = max(0, min(xs))
                ry = max(0, min(ys))
                rw = min(w - rx, max(xs) - rx)
                rh = min(h - ry, max(ys) - ry)
                if rw < 10 or rh < 8:
                    continue
                text_regions.append({
                    "text": txt,
                    "confidence": float(conf),
                    "left": rx,
                    "top": ry,
                    "width": rw,
                    "height": rh
                })
        except Exception as ocr_err:
            print(f"EasyOCR warning: {ocr_err}", file=sys.stderr)

    # 2. TEXT STROKE INPAINTING + STYLE EXTRACTION FIRST
    # So text baked inside badges (like "LIMITED OFFER") is erased cleanly BEFORE extracting graphic objects!
    text_inpaint_mask = np.zeros((h, w), dtype=np.uint8)
    text_elements = []

    for idx, reg in enumerate(text_regions):
        rx, ry, rw, rh = reg["left"], reg["top"], reg["width"], reg["height"]
        core_mask, dil_mask = _safe_extract_stroke_masks(img, rx, ry, rw, rh)
        style_info = analyze_region_font_style(img, rx, ry, rw, rh, core_mask, reg["text"])

        sh, sw = dil_mask.shape[:2]
        copy_h = min(rh, sh, h - ry)
        copy_w = min(rw, sw, w - rx)
        text_inpaint_mask[ry:ry + copy_h, rx:rx + copy_w] = np.maximum(
            text_inpaint_mask[ry:ry + copy_h, rx:rx + copy_w],
            dil_mask[:copy_h, :copy_w]
        )

        clean_text = _normalize_display_text(reg["text"])
        exact_fs = int(style_info.get("exactFontSize", max(14, int(rh * 1.15))))
        aligned_top = max(0, ry - int(exact_fs * 0.11))

        text_elements.append({
            "id": f"text-region-{idx + 1}",
            "type": "textbox",
            "name": f"Text: {clean_text[:20]}",
            "text": clean_text,
            "left": rx,
            "top": aligned_top,
            "width": max(int(rw * 1.18) + 28, 84),
            "fontSize": exact_fs,
            "fontFamily": style_info.get("fontFamily", "Montserrat"),
            "fontWeight": str(style_info.get("fontWeight", "700")),
            "fontStyle": style_info.get("fontStyle", "normal"),
            "fill": style_info.get("inkColor", "#ffffff"),
            "hasShadow": bool(style_info.get("hasShadow", False)),
            "textAlign": "left",
            "lineHeight": 1.15,
            "layerOrder": 20 + idx
        })

    if np.count_nonzero(text_inpaint_mask) > 0:
        clean_no_text = cv2.inpaint(work_img, text_inpaint_mask, inpaintRadius=2, flags=cv2.INPAINT_TELEA)
        clean_no_text[text_inpaint_mask == 0] = work_img[text_inpaint_mask == 0]
    else:
        clean_no_text = work_img.copy()

    # 3. GENERALIZED SALIENT GRAPHIC & OBJECT SEGMENTATION (hue-separated so adjacent objects stay separate!)
    graphic_elements = []
    object_erase_mask = np.zeros((h, w), dtype=np.uint8)
    hsv = cv2.cvtColor(clean_no_text, cv2.COLOR_BGR2HSV)
    kernel_sm = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))

    hue = hsv[:, :, 0]
    sat = hsv[:, :, 1]
    val = hsv[:, :, 2]

    # Separate vivid color clusters by hue so pink badges never merge with adjacent blue palm trees
    hue_bands = [
        ("Badge / Warm Object", ((sat > 85) & (val > 70) & ((hue >= 132) | (hue <= 16)))),
        ("Graphic Object", ((sat > 95) & (val > 65) & (hue > 16) & (hue <= 84))),
        ("Blue / Cyan Graphic", ((sat > 110) & (val > 70) & (hue >= 85) & (hue < 132)))
    ]

    img_area = float(h * w)
    extracted_boxes = []

    for band_label, band_bool in hue_bands:
        band_mask = (band_bool.astype(np.uint8)) * 255
        band_closed = cv2.morphologyEx(band_mask, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
        contours, _ = cv2.findContours(band_closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        for c in sorted(contours, key=cv2.contourArea, reverse=True):
            bx, by, bw, bh = cv2.boundingRect(c)
            area = cv2.contourArea(c)
            if area < 220 or bw < 16 or bh < 16:
                continue
            if (bw * bh) > img_area * 0.42:
                continue

            cand_box = {"left": bx, "top": by, "width": bw, "height": bh}
            if any(_boxes_overlap(cand_box, eb, pad=2) for eb in extracted_boxes):
                continue

            crop_mask = np.zeros((bh, bw), dtype=np.uint8)
            cv2.drawContours(crop_mask, [c - np.array([bx, by])], -1, 255, -1)
            local_vivid = band_mask[by:by + bh, bx:bx + bw]
            local_vivid = cv2.dilate(local_vivid, np.ones((3, 3), np.uint8), iterations=1)
            if bw > 45 and bh > 45 and band_label == "Badge / Warm Object":
                final_alpha = crop_mask
            else:
                final_alpha = cv2.bitwise_and(crop_mask, local_vivid)

            if np.count_nonzero(final_alpha) < 120:
                continue

            crop_bgr = clean_no_text[by:by + bh, bx:bx + bw]
            obj_rgba = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2BGRA)
            obj_rgba[:, :, 3] = cv2.GaussianBlur(final_alpha, (3, 3), 0)

            obj_idx = len(graphic_elements) + 1
            label = band_label if (bw > 55 and bh > 55) else f"Icon / Sticker {obj_idx}"
            graphic_elements.append({
                "id": f"elem-obj-{obj_idx}",
                "type": "image",
                "name": label,
                "src": encode_image_base64(obj_rgba),
                "left": bx,
                "top": by,
                "width": bw,
                "height": bh,
                "selectable": True,
                "layerOrder": 5 + obj_idx
            })
            extracted_boxes.append(cand_box)

            dil_obj_alpha = cv2.dilate(final_alpha, kernel_sm, iterations=1)
            object_erase_mask[by:by + bh, bx:bx + bw] = np.maximum(
                object_erase_mask[by:by + bh, bx:bx + bw],
                dil_obj_alpha
            )

            if len(graphic_elements) >= 12:
                break
        if len(graphic_elements) >= 12:
            break

    # 4. EXTRACT MONOCHROME LOGOS, SIGNATURES & CONTRAST SYMBOLS OUTSIDE TEXT BOXES
    if len(graphic_elements) < 12:
        gray = cv2.cvtColor(clean_no_text, cv2.COLOR_BGR2GRAY)
        # Adaptive dark ink / contrast foreground mask catches logos, signatures, monochrome symbols
        dark_ink = cv2.adaptiveThreshold(
            gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 25, 12
        )
        edges = cv2.Canny(gray, 50, 150)
        combined = cv2.bitwise_or(dark_ink, edges)
        combined_closed = cv2.morphologyEx(combined, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
        e_contours, _ = cv2.findContours(combined_closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for c in sorted(e_contours, key=cv2.contourArea, reverse=True):
            bx, by, bw, bh = cv2.boundingRect(c)
            area = cv2.contourArea(c)
            if area < 350 or bw < 20 or bh < 20 or (bw * bh) > img_area * 0.36:
                continue
            cand_box = {"left": bx, "top": by, "width": bw, "height": bh}
            if any(_boxes_overlap(cand_box, eb, pad=6) for eb in extracted_boxes):
                continue
            if any(_boxes_overlap(cand_box, tr, pad=2) for tr in text_regions):
                continue

            crop_mask = np.zeros((bh, bw), dtype=np.uint8)
            cv2.drawContours(crop_mask, [c - np.array([bx, by])], -1, 255, -1)
            # Keep crisp transparent background inside open logos/signatures when strokes cover < 60% of contour
            local_strokes = cv2.dilate(combined[by:by + bh, bx:bx + bw], np.ones((3, 3), np.uint8), iterations=1)
            fill_ratio = float(np.count_nonzero(local_strokes)) / max(1.0, float(bw * bh))
            final_alpha = cv2.bitwise_and(crop_mask, local_strokes) if fill_ratio < 0.55 else crop_mask
            if np.count_nonzero(final_alpha) < 120:
                continue

            crop_bgr = clean_no_text[by:by + bh, bx:bx + bw]
            obj_rgba = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2BGRA)
            obj_rgba[:, :, 3] = cv2.GaussianBlur(final_alpha, (3, 3), 0)

            obj_idx = len(graphic_elements) + 1
            graphic_elements.append({
                "id": f"elem-obj-{obj_idx}",
                "type": "image",
                "name": f"Symbol / Logo {obj_idx}",
                "src": encode_image_base64(obj_rgba),
                "left": bx,
                "top": by,
                "width": bw,
                "height": bh,
                "selectable": True,
                "layerOrder": 5 + obj_idx
            })
            extracted_boxes.append(cand_box)
            dil_obj = cv2.dilate(final_alpha, kernel_sm, iterations=1)
            object_erase_mask[by:by + bh, bx:bx + bw] = np.maximum(
                object_erase_mask[by:by + bh, bx:bx + bw],
                dil_obj
            )
            if len(graphic_elements) >= 14:
                break

    # 5. CLEAN BASE BACKGROUND RECONSTRUCTION (inpaints both text strokes AND extracted objects)
    if np.count_nonzero(object_erase_mask) > 0:
        inpainted_bg = cv2.inpaint(clean_no_text, object_erase_mask, inpaintRadius=4, flags=cv2.INPAINT_TELEA)
        inpainted_bg[object_erase_mask == 0] = clean_no_text[object_erase_mask == 0]
    else:
        inpainted_bg = clean_no_text

    bg_b64 = encode_image_base64(inpainted_bg)

    # 6. ASSEMBLE FULL LAYER HIERARCHY
    all_elements = [
        {
            "id": "elem-base-background",
            "type": "image",
            "name": "Base Background",
            "src": bg_b64,
            "left": 0,
            "top": 0,
            "width": w,
            "height": h,
            "scaleX": 1,
            "scaleY": 1,
            "selectable": True,
            "locked": False,
            "layerOrder": 0
        }
    ]
    all_elements.extend(graphic_elements)
    all_elements.extend(text_elements)

    result_payload = {
        "success": True,
        "canvas": {"width": w, "height": h},
        "elementCount": len(all_elements),
        "textCount": len(text_elements),
        "graphicsCount": len(graphic_elements),
        "elements": all_elements,
        "unaffectedPixelsPreserved": True
    }

    with open(output_json_path, "w", encoding="utf-8") as f:
        json.dump(result_payload, f, indent=2)

    print(f"Decomposition complete: {len(all_elements)} layers created.")
    return result_payload


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python decompose_design.py <input_image_path> <output_json_path>", file=sys.stderr)
        sys.exit(1)

    input_img = sys.argv[1]
    out_json = sys.argv[2]
    try:
        decompose_image_design(input_img, out_json)
        sys.exit(0)
    except Exception as e:
        print(f"Decomposition error: {e}", file=sys.stderr)
        sys.exit(1)
