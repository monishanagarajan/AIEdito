"""
Phase 1: Design Intelligence Map Engine for AIEdito.
Analyzes any uploaded image/certificate/poster and builds an honest, structured map
of real detected elements without inventing fake editable layers.
"""
import os
import sys
import json
import re
import cv2
import numpy as np

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from inpaint_text import extract_text_stroke_mask, analyze_region_font_style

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

DATE_PATTERN = re.compile(
    r"(\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b|\b\d{4}\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2})",
    re.IGNORECASE,
)


def _is_valid_text(txt, conf):
    t = (txt or "").strip()
    if not t or conf < 40:
        return False
    low = t.lower()
    if low in INVALID_ICON_READS:
        return False
    if len(t) == 1 and t in {"0", "o", "O", "%", "/", "\\", "|"}:
        return False
    if "%" in t and not any(c in "123456789" for c in t):
        return False
    if len(t) <= 2 and not any(c.isdigit() for c in t) and "%" not in t and conf < 68:
        return False
    return True


def _normalize_text(txt):
    t = (txt or "").strip()
    letters = [c for c in t if c.isalpha()]
    if letters and (sum(c.isupper() for c in letters) / len(letters)) >= 0.65:
        return t.upper()
    return t


def _infer_text_role(text, rx, ry, rw, rh, w, h):
    t = text.strip()
    low = t.lower()
    if DATE_PATTERN.search(t):
        return "date"
    if any(k in low for k in ("certificate", "symposium", "diploma", "award", "summit", "invoice")):
        return "title"
    if any(k in low for k in ("signature", "principal", "director", "dean", "authorized")):
        return "signature_label"
    if rh >= h * 0.065 or ry < h * 0.25 and rh >= 26:
        return "heading"
    # Centered medium-sized proper-case or all-caps 2-3 word name candidate
    words = [p for p in t.split() if p.isalpha()]
    cx = rx + rw / 2.0
    if 2 <= len(words) <= 4 and abs(cx - w / 2.0) < w * 0.28 and h * 0.25 < ry < h * 0.78:
        return "name"
    return "body_text"


def _bgr_to_hex(bgr):
    b, g, r = [int(max(0, min(255, v))) for v in bgr]
    return f"#{r:02x}{g:02x}{b:02x}"


def _box_iou_and_containment(a, b):
    ax1, ay1 = a["left"], a["top"]
    ax2, ay2 = ax1 + a["width"], ay1 + a["height"]
    bx1, by1 = b["left"], b["top"]
    bx2, by2 = bx1 + b["width"], by1 + b["height"]
    ix = max(0, min(ax2, bx2) - max(ax1, bx1))
    iy = max(0, min(ay2, by2) - max(ay1, by1))
    inter = ix * iy
    if inter <= 0:
        return 0.0, 0.0
    area_a = max(1.0, float(a["width"] * a["height"]))
    area_b = max(1.0, float(b["width"] * b["height"]))
    union = area_a + area_b - inter
    return inter / max(1.0, union), inter / area_a


def _safe_stroke_masks(img, rx, ry, rw, rh):
    res = extract_text_stroke_mask(img, rx, ry, rw, rh)
    if isinstance(res, tuple):
        return res[0], res[1]
    return res, res


def _detect_qr_elements(img):
    elements = []
    try:
        qr = cv2.QRCodeDetector()
        ok, decoded_info, points, _ = qr.detectAndDecodeMulti(img)
        if ok and points is not None:
            for idx, poly in enumerate(points):
                xs = [int(p[0]) for p in poly]
                ys = [int(p[1]) for p in poly]
                rx, ry = max(0, min(xs)), max(0, min(ys))
                rw = max(10, max(xs) - rx)
                rh = max(10, max(ys) - ry)
                payload = decoded_info[idx] if idx < len(decoded_info) else ""
                elements.append({
                    "id": f"map-qr-{idx + 1}",
                    "type": "qr_code",
                    "role": "qr_code",
                    "label": "QR Code" + (f" ({payload[:22]})" if payload else ""),
                    "bbox": {"left": rx, "top": ry, "width": rw, "height": rh},
                    "position": {"x": rx, "y": ry},
                    "dimensions": {"width": rw, "height": rh},
                    "textContent": payload or None,
                    "estimatedColor": "#0f172a",
                    "visible": True,
                    "editability": "partially_editable",
                    "confidence": 94,
                    "relationships": [],
                    "protected": False
                })
    except Exception:
        pass
    return elements


def analyze_design_intelligence(image_path, output_json_path):
    img = cv2.imread(image_path)
    if img is None:
        raise ValueError(f"Could not read image from {image_path}")

    h, w = img.shape[:2]
    img_area = float(h * w)
    elements = []

    # 1. BACKGROUND ANALYSIS
    border_px = np.vstack([
        img[0:2, :, :].reshape(-1, 3),
        img[max(0, h - 2):h, :, :].reshape(-1, 3),
        img[:, 0:2, :].reshape(-1, 3),
        img[:, max(0, w - 2):w, :].reshape(-1, 3)
    ])
    bg_med_bgr = np.median(border_px, axis=0)
    bg_std = float(np.mean(np.std(border_px, axis=0)))
    elements.append({
        "id": "map-bg-0",
        "type": "background",
        "role": "background",
        "label": "Background Design" if bg_std > 18 else "Solid / Clean Background",
        "bbox": {"left": 0, "top": 0, "width": w, "height": h},
        "position": {"x": 0, "y": 0},
        "dimensions": {"width": w, "height": h},
        "textContent": None,
        "estimatedColor": _bgr_to_hex(bg_med_bgr),
        "visible": True,
        "editability": "flattened",
        "confidence": 96,
        "relationships": [],
        "protected": False
    })

    # 2. QR CODE DETECTION
    qr_elements = _detect_qr_elements(img)
    elements.extend(qr_elements)

    # 3. OCR TEXT DETECTION + TYPOGRAPHY & EDITABILITY ASSESSMENT
    text_elements = []
    if easyocr:
        try:
            reader = easyocr.Reader(
                ["en"],
                gpu=False,
                model_storage_directory=MODEL_DIR,
                user_network_directory=USER_NETWORK_DIR
            )
            raw_ocr = reader.readtext(image_path)
            for idx, (box, raw_txt, conf) in enumerate(raw_ocr):
                conf_pct = round(float(conf) * 100.0, 1)
                if not _is_valid_text(raw_txt, conf_pct):
                    continue
                pts = [[int(p[0]), int(p[1])] for p in box]
                xs = [p[0] for p in pts]
                ys = [p[1] for p in pts]
                rx = max(0, min(xs))
                ry = max(0, min(ys))
                rw = min(w - rx, max(xs) - rx)
                rh = min(h - ry, max(ys) - ry)
                if rw < 8 or rh < 8:
                    continue

                norm_txt = _normalize_text(raw_txt)
                core_mask, _ = _safe_stroke_masks(img, rx, ry, rw, rh)
                style = analyze_region_font_style(img, rx, ry, rw, rh, core_mask, norm_txt)

                # Assess background complexity around text honestly
                pad = 4
                sx1, sy1 = max(0, rx - pad), max(0, ry - pad)
                sx2, sy2 = min(w, rx + rw + pad), min(h, ry + rh + pad)
                bg_patch = img[sy1:sy2, sx1:sx2]
                bg_var = float(np.std(bg_patch)) if bg_patch.size > 0 else 0.0
                editability = "editable" if (conf_pct >= 62 and bg_var < 68) else "partially_editable"

                role = _infer_text_role(norm_txt, rx, ry, rw, rh, w, h)
                text_elements.append({
                    "id": f"map-text-{len(text_elements) + 1}",
                    "type": "text",
                    "role": role,
                    "label": norm_txt[:28],
                    "bbox": {"left": rx, "top": ry, "width": rw, "height": rh},
                    "position": {"x": rx, "y": ry},
                    "dimensions": {"width": rw, "height": rh},
                    "textContent": norm_txt,
                    "estimatedColor": style.get("inkColor", "#0f172a"),
                    "visible": True,
                    "editability": editability,
                    "confidence": conf_pct,
                    "style": style,
                    "relationships": [],
                    "protected": False
                })
        except Exception as err:
            print(f"OCR analysis warning: {err}", file=sys.stderr)

    # Erase text pixels cleanly onto a temp analysis buffer before finding visual objects
    clean_buf = img.copy()
    txt_mask = np.zeros((h, w), dtype=np.uint8)
    for te in text_elements:
        b = te["bbox"]
        _, dil = _safe_stroke_masks(img, b["left"], b["top"], b["width"], b["height"])
        sh, sw = dil.shape[:2]
        ch = min(b["height"], sh, h - b["top"])
        cw = min(b["width"], sw, w - b["left"])
        txt_mask[b["top"]:b["top"] + ch, b["left"]:b["left"] + cw] = np.maximum(
            txt_mask[b["top"]:b["top"] + ch, b["left"]:b["left"] + cw],
            dil[:ch, :cw]
        )
    if np.count_nonzero(txt_mask) > 0:
        clean_buf = cv2.inpaint(img, txt_mask, inpaintRadius=2, flags=cv2.INPAINT_TELEA)

    # 4. NON-TEXT VISUAL ELEMENT DETECTION & HONEST CLASSIFICATION
    occupied = [e["bbox"] for e in qr_elements]
    text_boxes = [e["bbox"] for e in text_elements]
    visual_elements = []

    gray = cv2.cvtColor(clean_buf, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(clean_buf, cv2.COLOR_BGR2HSV)
    sat = hsv[:, :, 1]
    val = hsv[:, :, 2]

    # 4A. Vivid Badges / Logos / Shapes / Symbols
    vivid = ((sat > 85) & (val > 55)).astype(np.uint8) * 255
    vivid_closed = cv2.morphologyEx(vivid, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    contours, _ = cv2.findContours(vivid_closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    for c in sorted(contours, key=cv2.contourArea, reverse=True):
        bx, by, bw, bh = cv2.boundingRect(c)
        area = cv2.contourArea(c)
        if area < 240 or bw < 16 or bh < 16 or (bw * bh) > img_area * 0.45:
            continue
        cand = {"left": bx, "top": by, "width": bw, "height": bh}
        if any(_box_iou_and_containment(cand, ob)[0] > 0.30 for ob in occupied):
            continue

        crop = clean_buf[by:by + bh, bx:bx + bw]
        med_color = _bgr_to_hex(np.median(crop.reshape(-1, 3), axis=0))
        color_std = float(np.mean(np.std(crop.reshape(-1, 3), axis=0)))
        aspect = bw / max(1.0, float(bh))

        # Classify cleanly without inventing false certainty
        if by < h * 0.35 and 0.45 <= aspect <= 2.4 and 32 <= bw <= w * 0.32 and 32 <= bh <= h * 0.32:
            el_type = "logo" if color_std > 20 else "shape"
            role = "badge_or_logo"
            label = f"Logo / Badge ({bw}×{bh})"
            editability = "partially_editable"
        elif color_std > 44 and bw >= 70 and bh >= 70:
            el_type = "photograph"
            role = "embedded_photo"
            label = f"Photograph ({bw}×{bh})"
            editability = "flattened"
        elif bw <= 65 and bh <= 65:
            el_type = "symbol"
            role = "symbol_icon"
            label = f"Symbol ({bw}×{bh})"
            editability = "editable"
        else:
            el_type = "decorative"
            role = "graphic_accent"
            label = f"Decorative Graphic ({bw}×{bh})"
            editability = "partially_editable"

        visual_elements.append({
            "id": f"map-vis-{len(visual_elements) + 1}",
            "type": el_type,
            "role": role,
            "label": label,
            "bbox": cand,
            "position": {"x": bx, "y": by},
            "dimensions": {"width": bw, "height": bh},
            "textContent": None,
            "estimatedColor": med_color,
            "visible": True,
            "editability": editability,
            "confidence": 78,
            "relationships": [],
            "protected": False
        })
        occupied.append(cand)
        if len(visual_elements) >= 12:
            break

    # 4B. Monochrome Logos, Handwritten Signatures & Framed Photographs outside textboxes
    edges = cv2.Canny(gray, 55, 160)
    dark_ink = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 25, 12)
    comb = cv2.bitwise_or(edges, dark_ink)
    comb_closed = cv2.morphologyEx(comb, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    e_contours, _ = cv2.findContours(comb_closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    for c in sorted(e_contours, key=cv2.contourArea, reverse=True):
        bx, by, bw, bh = cv2.boundingRect(c)
        area = cv2.contourArea(c)
        if area < 380 or bw < 22 or bh < 18 or (bw * bh) > img_area * 0.40:
            continue
        cand = {"left": bx, "top": by, "width": bw, "height": bh}
        if any(_box_iou_and_containment(cand, ob)[0] > 0.25 for ob in occupied):
            continue
        if any(_box_iou_and_containment(cand, tb)[1] > 0.35 or _box_iou_and_containment(tb, cand)[1] > 0.45 for tb in text_boxes):
            continue

        crop = clean_buf[by:by + bh, bx:bx + bw]
        ink_pixels = crop[dark_ink[by:by + bh, bx:bx + bw] > 0]
        med_color = _bgr_to_hex(np.median(ink_pixels, axis=0)) if ink_pixels.size > 0 else _bgr_to_hex(np.median(crop.reshape(-1, 3), axis=0))
        color_std = float(np.mean(np.std(crop.reshape(-1, 3), axis=0)))
        stroke_fill = float(np.count_nonzero(dark_ink[by:by + bh, bx:bx + bw])) / max(1.0, float(bw * bh))
        aspect = bw / max(1.0, float(bh))

        if by > h * 0.58 and stroke_fill < 0.38 and aspect >= 1.6 and bw >= 60:
            el_type = "signature"
            role = "signature_mark"
            label = f"Signature ({bw}×{bh})"
            editability = "partially_editable"
            conf = 74
        elif color_std > 35 and bw >= 80 and bh >= 80 and stroke_fill > 0.22:
            el_type = "photograph"
            role = "embedded_photo"
            label = f"Photograph Region ({bw}×{bh})"
            editability = "flattened"
            conf = 72
        elif by < h * 0.35 and stroke_fill < 0.50:
            el_type = "logo"
            role = "emblem_or_logo"
            label = f"Logo / Emblem ({bw}×{bh})"
            editability = "partially_editable"
            conf = 75
        else:
            el_type = "shape" if color_std < 22 else "decorative"
            role = "shape_or_graphic"
            label = f"{'Shape' if el_type == 'shape' else 'Graphic'} ({bw}×{bh})"
            editability = "flattened" if color_std > 30 else "partially_editable"
            conf = 68

        visual_elements.append({
            "id": f"map-vis-{len(visual_elements) + 1}",
            "type": el_type,
            "role": role,
            "label": label,
            "bbox": cand,
            "position": {"x": bx, "y": by},
            "dimensions": {"width": bw, "height": bh},
            "textContent": None,
            "estimatedColor": med_color,
            "visible": True,
            "editability": editability,
            "confidence": conf,
            "relationships": [],
            "protected": False
        })
        occupied.append(cand)
        if len(visual_elements) >= 16:
            break

    elements.extend(visual_elements)
    elements.extend(text_elements)

    # 5. SPATIAL RELATIONSHIPS (Inside container, above/below)
    for el in elements:
        if el["type"] == "background":
            continue
        rels = []
        eb = el["bbox"]
        for other in elements:
            if other["id"] == el["id"] or other["type"] == "background":
                continue
            ob = other["bbox"]
            _, contain_a_in_b = _box_iou_and_containment(eb, ob)
            if contain_a_in_b > 0.65 and (eb["width"] * eb["height"]) < (ob["width"] * ob["height"]) * 0.85:
                rels.append({"targetId": other["id"], "targetLabel": other["label"], "relation": "inside"})
            if len(rels) >= 3:
                break
        el["relationships"] = rels

    summary = {}
    for el in elements:
        t = el["type"]
        summary[t] = summary.get(t, 0) + 1

    payload = {
        "success": True,
        "canvas": {"width": w, "height": h},
        "elementCount": len(elements),
        "summaryByType": summary,
        "elements": elements,
        "warnings": [] if text_elements or visual_elements else ["No distinct foreground objects or text detected above confidence threshold."]
    }

    with open(output_json_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
    return payload


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python design_intelligence.py <input_image> <output_json>", file=sys.stderr)
        sys.exit(1)
    try:
        analyze_design_intelligence(sys.argv[1], sys.argv[2])
        sys.exit(0)
    except Exception as exc:
        print(f"Design Intelligence error: {exc}", file=sys.stderr)
        sys.exit(1)
