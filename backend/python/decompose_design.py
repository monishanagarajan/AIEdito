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

try:
    import torch
except ImportError:
    torch = None

LAMA_WEIGHTS_PATH = os.path.join(
    os.path.expanduser("~"), ".cache", "torch", "hub", "checkpoints", "big-lama.pt"
)
_LAMA_MODEL = None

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


def _safe_extract_stroke_masks(img, rx, ry, rw, rh):
    res = extract_text_stroke_mask(img, rx, ry, rw, rh)
    if isinstance(res, tuple):
        return res[0], res[1]
    return res, res


def _load_image_clean(image_path):
    """Loads BGR image cleanly composited over white, preserving alpha transparency awareness."""
    raw = cv2.imread(image_path, cv2.IMREAD_UNCHANGED)
    if raw is None:
        raise ValueError(f"Could not load image from {image_path}")
    h, w = raw.shape[:2]
    if raw.ndim == 2:
        raw = cv2.cvtColor(raw, cv2.COLOR_GRAY2BGR)
    if raw.shape[2] == 4:
        orig_alpha = raw[:, :, 3].copy()
        a = orig_alpha.astype(np.float32) / 255.0
        comp = (raw[:, :, :3].astype(np.float32) * a[:, :, None] + 255.0 * (1.0 - a[:, :, None])).astype(np.uint8)
        alpha_bg = orig_alpha < 128
    else:
        comp = raw[:, :, :3].copy()
        alpha_bg = np.zeros((h, w), dtype=bool)
    return comp, alpha_bg


def _detect_and_clean_text(comp_bgr, lines=None):
    """Runs EasyOCR on clean RGB, extracts typography styles, and cleanly inpaints text strokes."""
    h, w = comp_bgr.shape[:2]
    text_regions = []
    for line in lines or []:
        x, y = round(line["left"]), round(line["top"])
        rw = min(w - x, round(line["width"]))
        rh = min(h - y, round(line["height"]))
        if x >= 0 and y >= 0 and rw >= 3 and rh >= 3:
            text_regions.append(dict(text=line["text"], left=x, top=y, width=rw, height=rh))
    if not text_regions and easyocr:
        try:
            reader = easyocr.Reader(
                ["en"],
                gpu=False,
                model_storage_directory=MODEL_DIR,
                user_network_directory=USER_NETWORK_DIR,
            )
            rgb_for_ocr = cv2.cvtColor(comp_bgr, cv2.COLOR_BGR2RGB)
            raw_ocr = reader.readtext(rgb_for_ocr)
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
                    "height": rh,
                })
        except Exception as ocr_err:
            print(f"EasyOCR warning: {ocr_err}", file=sys.stderr)

    text_inpaint_mask = np.zeros((h, w), dtype=np.uint8)
    text_elements = []

    for idx, reg in enumerate(text_regions):
        rx, ry, rw, rh = reg["left"], reg["top"], reg["width"], reg["height"]
        core_mask, dil_mask = _safe_extract_stroke_masks(comp_bgr, rx, ry, rw, rh)
        style_info = analyze_region_font_style(comp_bgr, rx, ry, rw, rh, core_mask, reg["text"])

        dil_clean = cv2.dilate(dil_mask, np.ones((3, 3), np.uint8), iterations=1)
        sh, sw = dil_clean.shape[:2]
        copy_h = min(rh, sh, h - ry)
        copy_w = min(rw, sw, w - rx)
        text_inpaint_mask[ry:ry + copy_h, rx:rx + copy_w] = np.maximum(
            text_inpaint_mask[ry:ry + copy_h, rx:rx + copy_w],
            dil_clean[:copy_h, :copy_w],
        )

        clean_text = _normalize_display_text(reg["text"])
        exact_fs = int(style_info.get("exactFontSize", max(14, int(rh * 0.95))))
        aligned_top = max(0, ry - int(exact_fs * 0.08))

        text_elements.append({
            "id": f"text-region-{idx + 1}",
            "type": "textbox",
            "name": f"Text: {clean_text[:24]}",
            "text": clean_text,
            "left": rx,
            "top": aligned_top,
            "width": rw,
            "height": rh,
            "fontSize": exact_fs,
            "fontFamily": style_info.get("fontFamily", "Montserrat"),
            "fontWeight": str(style_info.get("fontWeight", "700")),
            "fontStyle": style_info.get("fontStyle", "normal"),
            "fill": style_info.get("inkColor", "#ffffff"),
            "hasShadow": bool(style_info.get("hasShadow", False)),
            "textAlign": "left",
            "lineHeight": 1.15,
            "layerOrder": 60 + idx,
        })

    # Give closely stacked headings a readable layer group name without
    # combining their text, changing its case, or moving the source boxes.
    for i, layer in enumerate(text_elements):
        if not layer["text"].isupper() or len(layer["text"]) > 24:
            continue
        label = layer["text"].title()
        if i + 1 < len(text_elements):
            below = text_elements[i + 1]
            gap = below["top"] - layer["top"]
            center_delta = abs(layer["left"] + layer["width"]/2 - below["left"] - below["width"]/2)
            if (below["text"].isupper() and len(below["text"]) <= 24
                    and 0 < gap <= 1.9 * layer["height"] and center_delta < layer["width"] * .25):
                label += " " + below["text"].title() + " (first line)"
        layer["name"] = "Text: " + label

    if np.count_nonzero(text_inpaint_mask) > 0:
        clean_no_text = cv2.inpaint(comp_bgr, text_inpaint_mask, inpaintRadius=3, flags=cv2.INPAINT_TELEA)
        clean_no_text[text_inpaint_mask == 0] = comp_bgr[text_inpaint_mask == 0]
    else:
        clean_no_text = comp_bgr.copy()

    return clean_no_text, text_inpaint_mask, text_elements, text_regions


def _detect_backdrop_mask(comp_bgr, alpha_bg):
    """
    Identifies canvas backdrop pixels: outer solid/transparent regions, large smooth pastel
    backdrop blobs touching outer edges, and full-span gradient background waves.
    Returns (bg_mask_bool, lab, hsv, grad, flat_ratio, backdrop_labs).
    """
    h, w = comp_bgr.shape[:2]
    img_area = float(h * w)
    lab = cv2.cvtColor(comp_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    hsv = cv2.cvtColor(comp_bgr, cv2.COLOR_BGR2HSV)

    gx = cv2.Sobel(lab, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(lab, cv2.CV_32F, 0, 1, ksize=3)
    grad = np.sqrt(np.sum(gx ** 2 + gy ** 2, axis=2)) / 4.0
    flat_ratio = float(np.mean(grad < 12.0))

    # Sample inset perimeter (ignores 1-3px outer framing lines)
    pad = min(4, max(0, min(h, w) // 12))
    p_end_y = max(pad + 1, h - pad)
    p_end_x = max(pad + 1, w - pad)
    strip = min(6, max(2, min(h, w) // 20))
    border = np.vstack([
        lab[pad:pad + strip, pad:p_end_x].reshape(-1, 3),
        lab[max(pad, p_end_y - strip):p_end_y, pad:p_end_x].reshape(-1, 3),
        lab[pad:p_end_y, pad:pad + strip].reshape(-1, 3),
        lab[pad:p_end_y, max(pad, p_end_x - strip):p_end_x].reshape(-1, 3),
    ])

    q = (border // 12).astype(np.int32)
    packed = q[:, 0] * 10000 + q[:, 1] * 100 + q[:, 2]
    vals, cnts = np.unique(packed, return_counts=True)
    bg_seeds = [np.median(border[packed == v], axis=0) for v, c in zip(vals, cnts) if (c / len(border)) >= 0.14]

    if not bg_seeds and len(vals) > 0:
        top_v = vals[int(np.argmax(cnts))]
        bg_seeds.append(np.median(border[packed == top_v], axis=0))

    min_d = np.full((h, w), 999.0, dtype=np.float32)
    for seed in bg_seeds:
        min_d = np.minimum(min_d, np.linalg.norm(lab - seed, axis=2))

    cand = alpha_bg | (min_d <= 14.0)
    n_b, lbl_b, st_b, _ = cv2.connectedComponentsWithStats(cand.astype(np.uint8))
    bg_mask = alpha_bg.copy()
    for i in range(1, n_b):
        x, y, bw, bh, area = st_b[i]
        touches_edge = (x <= 5 or y <= 5 or x + bw >= w - 5 or y + bh >= h - 5)
        if touches_edge and area > img_area * 0.005:
            bg_mask |= (lbl_b == i)

    # Large smooth pastel backdrop blobs touching outer bg (without dark rectangular borders)
    smooth_pastel = (~bg_mask) & (lab[:, :, 0] >= 205) & (hsv[:, :, 1] <= 90) & (grad < 14.0)
    n_p, lbl_p, st_p, _ = cv2.connectedComponentsWithStats(smooth_pastel.astype(np.uint8))
    backdrop_labs = [
        s for s in bg_seeds
        if float(s[0]) >= 185.0 and float(np.hypot(s[1] - 128.0, s[2] - 128.0)) >= 6.0
    ]
    outer_dil = cv2.dilate(bg_mask.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    for i in range(1, n_p):
        x, y, bw, bh, area = st_p[i]
        cm = lbl_p == i
        touches_edge = (x <= 5 or y <= 5 or x + bw >= w - 5 or y + bh >= h - 5)
        if area >= img_area * 0.02 and (touches_edge or (area >= img_area * 0.08 and np.count_nonzero(cm & outer_dil) > 40)):
            bg_mask |= cm
            backdrop_labs.append(np.median(lab[cm], axis=0))

    # Full-span smooth gradient waves
    smooth_wave = (~bg_mask) & (grad < 14.0)
    nw, lw, sw, _ = cv2.connectedComponentsWithStats(smooth_wave.astype(np.uint8))
    for i in range(1, nw):
        x, y, bw, bh, area = sw[i]
        spans_horiz = (x <= 14 and x + bw >= w - 14) and (bw >= w * 0.85)
        spans_vert = (y <= 14 and y + bh >= h - 14) and (bh >= h * 0.85)
        if area >= img_area * 0.14 and (spans_horiz or spans_vert):
            bg_mask |= (lw == i)

    # Reclaim enclosed pockets matching detected pastel backdrop outside UI card interiors
    for bl in backdrop_labs:
        same_p = (~bg_mask) & (np.linalg.norm(lab - bl, axis=2) <= 10.0)
        n_s, lbl_s, st_s, _ = cv2.connectedComponentsWithStats(same_p.astype(np.uint8))
        for i in range(1, n_s):
            area_s = int(st_s[i, 4])
            if area_s < 100:
                continue
            m = lbl_s == i
            ring = (cv2.dilate(m.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0) & (~m)
            white_ratio = float(np.mean(lab[ring, 0] > 238)) if ring.any() else 0.0
            if white_ratio < 0.65:
                bg_mask |= m

    # Absorb tiny isolated sparkles/specks (< 180px) into background
    fg_tmp = (~bg_mask).astype(np.uint8)
    nf, lf, sf, _ = cv2.connectedComponentsWithStats(fg_tmp)
    for i in range(1, nf):
        if sf[i, 4] < 180:
            bg_mask |= (lf == i)

    return bg_mask, lab, hsv, grad, flat_ratio, backdrop_labs


def _flood_fill_enclosed_holes(binary_mask_u8):
    """Fills strictly interior enclosed holes inside a binary mask without expanding outer bounds."""
    h, w = binary_mask_u8.shape[:2]
    padded = cv2.copyMakeBorder(binary_mask_u8, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=0)
    ff_mask = np.zeros((h + 4, w + 4), dtype=np.uint8)
    cv2.floodFill(padded, ff_mask, (0, 0), 128)
    return np.where(padded[1:-1, 1:-1] == 128, 0, 255).astype(np.uint8)


def _decompose_template_container(comp_bgr, win_mask, panel_bg_lab, lab, hsv, grad):
    """
    Canva-style hierarchical breakdown of a composite UI Window / Template Card:
    Splits the template into:
      - Clean Template Base Panel (inner widgets cleanly filled so Base Card stays reusable)
      - Top Header Bar (with enclosed control dots intact)
      - Each solid sub-card / badge / pill (overlapping badges split cleanly & lower card healed underneath)
      - Each grouped wireframe / dashed card / icon cluster / dot group
    Returns list of tuples: (label, z_priority, source_bgr_img, alpha_mask_bool)
    """
    h, w = comp_bgr.shape[:2]
    ys_w, xs_w = np.where(win_mask)
    if ys_w.size == 0:
        return []
    wx1, wy1, wx2, wy2 = int(xs_w.min()), int(ys_w.min()), int(xs_w.max()) + 1, int(ys_w.max()) + 1
    win_w = wx2 - wx1
    win_h = wy2 - wy1

    panel_work_bgr = comp_bgr.copy()
    sub_layers = []

    # 1. Detect Top Header Bar (full-width distinct color band along top edge, e.g., teal browser header)
    header_mask = np.zeros((h, w), dtype=bool)
    top_scan_limit = min(wy2, wy1 + max(24, int(win_h * 0.22)))
    non_panel = win_mask & (np.linalg.norm(lab - panel_bg_lab, axis=2) > 16.0)
    header_rows = []
    for row in range(wy1, top_scan_limit):
        w_cols = win_mask[row, wx1:wx2]
        w_cnt = int(np.count_nonzero(w_cols))
        if w_cnt < max(20, int(win_w * 0.78)):
            if header_rows:
                break
            continue
        np_ratio = float(np.count_nonzero(non_panel[row, wx1:wx2])) / float(max(1, w_cnt))
        if np_ratio >= 0.72:
            header_rows.append(row)
        elif header_rows:
            break

    if len(header_rows) >= 14:
        hy1, hy2 = header_rows[0], header_rows[-1] + 1
        # Include top dark border + enclosed white header dots
        cand_hdr = np.zeros((h, w), dtype=bool)
        cand_hdr[hy1:hy2 + 2, wx1:wx2] = win_mask[hy1:hy2 + 2, wx1:wx2]
        filled_hdr = _flood_fill_enclosed_holes(cand_hdr.astype(np.uint8) * 255) > 0
        # Only keep if still compact header shape
        if np.count_nonzero(filled_hdr) >= 900:
            header_mask = filled_hdr
            sub_layers.append(("Template Header Bar", 12, panel_work_bgr, header_mask))

    # 2. Inner body mask (excluding Header Bar so inner cards only compete cleanly in body area)
    body_mask = win_mask & (~header_mask)
    if np.count_nonzero(body_mask) < 1200:
        # Very small container with no separable inner body; emit as single card
        if not sub_layers:
            return [("Template Card", 10, comp_bgr, win_mask)]
        return sub_layers

    # Preserve outer 2px container border on Template Base Card so edge widgets clean out cleanly
    outer_border = body_mask & (~(cv2.erode(body_mask.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0))
    body_inner = body_mask & (~outer_border)

    # Interior pixels differing from panel_bg_lab
    child_fg = body_inner & (np.linalg.norm(lab - panel_bg_lab, axis=2) > 12.0)

    # ---- Sub-pass 2A: Solid / Filled Sub-Cards & Badges inside Template Body ----
    # Look for distinct smooth flat color panels (area >= 450px) inside child_fg
    smooth_inner = child_fg & (grad < 12.0)
    ni, li, si, _ = cv2.connectedComponentsWithStats(smooth_inner.astype(np.uint8))
    solid_cards = []
    # Collect candidates first (excluding tiny neutral white holes < 400px inside teal cards)
    for idx in range(1, ni):
        area_c = int(si[idx, 4])
        if area_c < 450:
            continue
        cm = li == idx
        # Skip only if color is practically identical to panel_bg_lab (e.g. off-white card interior), keeping pastel sub-cards!
        med_lab_c = np.median(lab[cm], axis=0)
        if float(np.linalg.norm(med_lab_c - panel_bg_lab)) < 10.5:
            continue
        bx, by, bbw, bbh = [int(v) for v in si[idx, :4]]
        med_S = float(np.median(hsv[cm, 1]))
        solid_cards.append({
            "mask": cm,
            "bbox": (bx, by, bx + bbw, by + bbh),
            "area": area_c,
            "med_S": med_S,
            "med_lab": med_lab_c,
        })

    # Sort SMALLEST compact badge/pill FIRST so overlapping badges (like "JPG" badge over "Good morning" card)
    # claim their own pixels cleanly first, and larger sub-cards behind them can heal cleanly behind the overlap!
    solid_cards.sort(key=lambda c: c["area"])

    claimed_body_children = np.zeros((h, w), dtype=bool)
    extracted_card_entries = []

    for card in solid_cards:
        # Check if card already has a dark outline immediately surrounding it (like Left Card / Good morning Card),
        # vs outline-free solid badge overlapping another card (like JPG pill): use tight 2px dilation if outline-free!
        ring_out = (cv2.dilate(card["mask"].astype(np.uint8), np.ones((7, 7), np.uint8)) > 0) & (~card["mask"])
        has_dark_frame = ring_out.any() and float(np.mean(lab[ring_out, 0] < 95.0)) >= 0.35
        dil_k = np.ones((9, 9), np.uint8) if has_dark_frame else np.ones((5, 5), np.uint8)
        dil_c = cv2.dilate(card["mask"].astype(np.uint8), dil_k) > 0
        raw_c = dil_c & child_fg
        # Do NOT let a larger card behind a previously-claimed badge steal that badge's core pixels!
        if np.any(claimed_body_children):
            c_mask = (card["mask"] | (raw_c & (~claimed_body_children))) & (~claimed_body_children)
        else:
            c_mask = card["mask"] | raw_c

        # Fill small enclosed interior holes (white horizontal text bars inside teal cards!)
        filled_c = _flood_fill_enclosed_holes(c_mask.astype(np.uint8) * 255) > 0
        holes_c = filled_c & (~c_mask)
        if np.any(holes_c):
            nh, lh, sh, _ = cv2.connectedComponentsWithStats(holes_c.astype(np.uint8))
            for hj in range(1, nh):
                if sh[hj, 4] <= 2400:
                    c_mask |= (lh == hj)

        # Keep largest connected piece
        nk, lk, sk, _ = cv2.connectedComponentsWithStats(c_mask.astype(np.uint8))
        if nk <= 1:
            continue
        best_k = 1 + int(np.argmax(sk[1:, 4]))
        c_mask = lk == best_k
        if np.count_nonzero(c_mask) < 400:
            continue

        # If an overlapping badge earlier masked out a small corner of THIS larger card (e.g. "JPG" on "Good morning"),
        # heal the overlapped bounding corner cleanly inside a local working copy using card's smooth fill!
        card_bgr = panel_work_bgr.copy()
        overlap_hole = dil_c & claimed_body_children
        if np.any(overlap_hole) and card["area"] > 3500:
            # Fill only where the badge covered the inside/corner of this card's rounded bbox
            bx1, by1, bx2, by2 = card["bbox"]
            in_bbox = np.zeros((h, w), dtype=bool)
            in_bbox[max(0, by1 - 2):min(h, by2 + 2), max(0, bx1 - 2):min(w, bx2 + 2)] = True
            heal_region = in_bbox & claimed_body_children
            if np.any(heal_region):
                # Fill overlapped corner cleanly with the card's own flat interior fill color (avoids badge color bleeding!)
                clean_fill = np.median(comp_bgr[card["mask"]], axis=0).astype(np.uint8)
                card_bgr[heal_region] = clean_fill
                # Restrict card mask to original rounded interior contour so healed corner stays crisp
                card_hull_mask = cv2.morphologyEx(
                    (c_mask | heal_region).astype(np.uint8) * 255, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)
                ) > 0
                c_mask = card_hull_mask & body_inner

        claimed_body_children |= c_mask
        extracted_card_entries.append({
            "mask": c_mask,
            "bgr": card_bgr,
            "area": int(np.count_nonzero(c_mask)),
            "med_S": card["med_S"],
        })

    # Add sub-cards larger -> smaller in z-order (so larger cards lie behind smaller badges on top!)
    extracted_card_entries.sort(key=lambda e: -e["area"])
    for idx_c, entry in enumerate(extracted_card_entries):
        lbl = "Template Badge / Pill" if entry["area"] < 4000 else "Template Card"
        sub_layers.append((lbl, 16 + idx_c, entry["bgr"], entry["mask"]))

    # ---- Sub-pass 2B: Remaining Grouped Wireframes / Dashed Cards / Dots / Icon Widgets ----
    # Guard 3px perimeter outside already-claimed cards so 1px card outline halos don't bridge into neighbor widgets
    card_guard = cv2.dilate(claimed_body_children.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    rem_child = child_fg & (~card_guard)
    if np.any(rem_child):
        # Clean tiny 1-2px dust
        nr_c, lr_c, sr_c, _ = cv2.connectedComponentsWithStats(rem_child.astype(np.uint8))
        clean_rem = np.zeros((h, w), dtype=bool)
        for i in range(1, nr_c):
            if sr_c[i, 4] >= 12:
                clean_rem |= (lr_c == i)

        if np.any(clean_rem):
            # Group tight elements (5px gap) first
            grp = cv2.dilate(clean_rem.astype(np.uint8) * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
            ng, lg, sg, _ = cv2.connectedComponentsWithStats(grp)
            prelim = []
            for gi in range(1, ng):
                gm = clean_rem & (lg == gi)
                if np.count_nonzero(gm) < 12:
                    continue
                ys_g, xs_g = np.where(gm)
                prelim.append({
                    "mask": gm,
                    "x1": int(xs_g.min()),
                    "y1": int(ys_g.min()),
                    "x2": int(xs_g.max()) + 1,
                    "y2": int(ys_g.max()) + 1,
                    "area": int(np.count_nonzero(gm)),
                })

            # Group axis-aligned dashed rectangle brackets / dashes that share top/bottom y or left/right x rails
            used = [False] * len(prelim)
            merged_widgets = []
            for a_i, wa in enumerate(prelim):
                if used[a_i]:
                    continue
                bw_a, bh_a = wa["x2"] - wa["x1"], wa["y2"] - wa["y1"]
                # Candidate corner/dash stroke (< 42px either axis, >= 12px px area)
                if max(bw_a, bh_a) <= 45 and wa["area"] < 900:
                    # Find rectangle buddies aligned along top/bottom y1..y2 and left/right x1..x2 within 200px
                    buddies = [
                        b_i for b_i, wb in enumerate(prelim)
                        if not used[b_i]
                        and max(wb["x2"] - wb["x1"], wb["y2"] - wb["y1"]) <= 60
                        and wb["area"] < 900
                        and (abs(wb["y1"] - wa["y1"]) <= 6 or abs(wb["y2"] - wa["y2"]) <= 6 or abs(wb["x1"] - wa["x1"]) <= 6 or abs(wb["x2"] - wa["x2"]) <= 6)
                        and abs(wb["x1"] - wa["x1"]) <= 200 and abs(wb["y1"] - wa["y1"]) <= 110
                    ]
                    if len(buddies) >= 4:
                        rx1 = min(prelim[k]["x1"] for k in buddies)
                        ry1 = min(prelim[k]["y1"] for k in buddies)
                        rx2 = max(prelim[k]["x2"] for k in buddies)
                        ry2 = max(prelim[k]["y2"] for k in buddies)
                        rw_b, rh_b = rx2 - rx1, ry2 - ry1
                        # Ensure box is valid widget size and encloses NO claimed solid card
                        in_box = np.zeros((h, w), dtype=bool)
                        in_box[ry1:ry2, rx1:rx2] = True
                        if 50 <= rw_b <= 230 and 35 <= rh_b <= 130 and not np.any(in_box & claimed_body_children):
                            comb_m = np.zeros((h, w), dtype=bool)
                            for k_i, wk in enumerate(prelim):
                                if not used[k_i] and wk["x1"] >= rx1 - 4 and wk["x2"] <= rx2 + 4 and wk["y1"] >= ry1 - 4 and wk["y2"] <= ry2 + 4:
                                    comb_m |= wk["mask"]
                                    used[k_i] = True
                            if np.count_nonzero(comb_m) >= 45:
                                merged_widgets.append(comb_m)
                                continue

            for k_i, wk in enumerate(prelim):
                if not used[k_i] and wk["area"] >= 45:
                    merged_widgets.append(wk["mask"])

            for widget_idx, gm in enumerate(merged_widgets, start=1):
                sub_layers.append(("Template Widget", 28 + widget_idx, panel_work_bgr, gm))
                claimed_body_children |= gm

    # ---- Sub-pass 2C: Build Clean Base Window Panel (erase ALL inner widgets cleanly!) ----
    erase_children = child_fg & body_inner
    base_bgr = comp_bgr.copy()
    if np.any(erase_children):
        erase_u8 = cv2.dilate(erase_children.astype(np.uint8) * 255, np.ones((7, 7), np.uint8))
        erase_u8[~body_inner] = 0
        clean_panel_pixels = body_inner & (erase_u8 == 0)
        if np.count_nonzero(clean_panel_pixels) >= 200:
            fill_bgr = np.median(comp_bgr[clean_panel_pixels], axis=0).astype(np.uint8)
            base_bgr[erase_u8 > 0] = fill_bgr
        else:
            inpainted_panel = cv2.inpaint(base_bgr, erase_u8, inpaintRadius=6, flags=cv2.INPAINT_TELEA)
            base_bgr[erase_u8 > 0] = inpainted_panel[erase_u8 > 0]

    sub_layers.insert(0, ("Template Window Frame", 10, base_bgr, body_mask))
    return sub_layers


def _segment_graphic_objects(comp_bgr, bg_mask, lab, hsv, grad, backdrop_labs=None):
    """
    Segments illustration / UI / poster designs into individually editable Canva-style layers:
    1. Enclosed Templates / UI Windows -> decomposed hierarchically into Base Frame + Header + Inner Cards + Widgets
    2. Standalone Composite Subjects (Girl hair+face+shirt+phone, Laptop+base, Pot+plant) without background leaks
    3. Detached Foliage / Thin Bars / Stickers & Accents
    """
    h, w = comp_bgr.shape[:2]
    fg_bool = ~bg_mask

    # Standardize layer tuple: (label, z_priority, src_bgr, mask_bool)
    objects = []
    claimed = np.zeros((h, w), dtype=bool)

    # ---- PASS 1: Enclosed Rectangular Templates / UI Windows / Cards ----
    smooth_light = fg_bool & (grad < 12.0) & (lab[:, :, 0] >= 165) & (hsv[:, :, 1] <= 75)
    if backdrop_labs:
        for bl in backdrop_labs:
            smooth_light &= (np.linalg.norm(lab - bl, axis=2) > 12.0)
    nl, ll, sl, _ = cv2.connectedComponentsWithStats(smooth_light.astype(np.uint8))

    smooth_fg_all = fg_bool & (grad < 14.0)
    ns, ls, ss, _ = cv2.connectedComponentsWithStats(smooth_fg_all.astype(np.uint8))

    panel_indices = sorted(range(1, nl), key=lambda idx: -int(sl[idx, 4]))
    accepted_boxes = []

    for i in panel_indices:
        x, y, bw, bh, area = [int(v) for v in sl[i]]
        if area < 3000:
            continue
        if x <= 3 or y <= 3 or x + bw >= w - 3 or y + bh >= h - 3:
            continue
        if (float(area) / max(1.0, float(bw * bh))) < 0.48:
            continue

        panel_mask = ll == i
        if any((np.count_nonzero(panel_mask & ab) / max(1, area)) >= 0.72 for ab in accepted_boxes):
            continue

        wx1 = max(0, x - 4)
        wy1 = max(0, y - 4)
        wx2 = min(w, x + bw + 4)
        wy2 = min(h, y + bh + 4)

        # Extend upward across contiguous attached header bar
        scan_top = max(0, y - 65)
        for row in range(y - 1, scan_top - 1, -1):
            row_fg = fg_bool[row, max(0, x - 2):min(w, x + bw + 2)]
            if row_fg.size > 0 and float(np.mean(row_fg)) >= 0.85:
                wy1 = row
            else:
                break
        wy1 = max(0, wy1 - 2)

        win_box = np.zeros((h, w), dtype=bool)
        win_box[wy1:wy2, wx1:wx2] = True

        # Guard against external overlapping objects (Girl, Laptop)
        ext_mask = np.zeros((h, w), dtype=bool)
        for j in range(1, ns):
            r_area = int(ss[j, 4])
            if r_area < 200:
                continue
            rm = ls == j
            if (np.count_nonzero(rm & win_box) / float(r_area)) < 0.72:
                ext_mask |= rm
        ext_mask = cv2.dilate(ext_mask.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0

        raw_win = win_box & fg_bool & (~ext_mask) & (~claimed)
        filled_win = _flood_fill_enclosed_holes(raw_win.astype(np.uint8) * 255) > 0
        nw_c, lw_c, sw_c, _ = cv2.connectedComponentsWithStats(filled_win.astype(np.uint8))
        if nw_c <= 1:
            continue
        best_c = 1 + int(np.argmax(sw_c[1:, 4]))
        c_mask = (lw_c == best_c) & (~ext_mask)
        c_area = np.count_nonzero(c_mask)
        if c_area < 3500:
            continue
        c_ys, c_xs = np.where(c_mask)
        c_rect_area = max(1, (int(c_xs.max()) - int(c_xs.min()) + 1) * (int(c_ys.max()) - int(c_ys.min()) + 1))
        if (c_area / float(c_rect_area)) < 0.55:
            continue

        accepted_boxes.append(win_box)
        claimed |= c_mask

        panel_bg_lab = np.median(lab[panel_mask], axis=0)
        # Decompose large composite templates (> 15,000px or containing internal cards/widgets) into editable objects!
        if c_area >= 14000:
            template_parts = _decompose_template_container(comp_bgr, c_mask, panel_bg_lab, lab, hsv, grad)
            objects.extend(template_parts)
        else:
            objects.append(("Card / Frame", 14, comp_bgr, c_mask))

    # ---- PASS 2: Cohesive Composite Subjects (Zero Background Leaf Leakage) ----
    rem_fg = fg_bool & (~claimed)
    nr, lr, sr, _ = cv2.connectedComponentsWithStats(rem_fg.astype(np.uint8))
    for i in range(1, nr):
        if sr[i, 4] < 150:
            rem_fg[lr == i] = False

    # Identify un-outlined thin foliage fronds cleanly using outer ring (`11x11` minus `5x5` past AA rim!)
    rem_smooth = rem_fg & (grad < 18.0)
    nrs, lrs, srs, _ = cv2.connectedComponentsWithStats(rem_smooth.astype(np.uint8))
    thin_fronds_mask = np.zeros((h, w), dtype=bool)
    k5 = np.ones((5, 5), np.uint8)
    k11 = np.ones((11, 11), np.uint8)
    for j in range(1, nrs):
        r_area = int(srs[j, 4])
        if r_area < 80 or r_area > 7000:
            continue
        rm = lrs == j
        if float(np.median(hsv[rm, 1])) <= 115:
            continue
        rm_d = cv2.distanceTransform(rm.astype(np.uint8), cv2.DIST_L2, 3)
        if float(rm_d.max()) <= 16.5:
            rm_u8 = rm.astype(np.uint8)
            d5 = cv2.dilate(rm_u8, k5) > 0
            d11 = cv2.dilate(rm_u8, k11) > 0
            ring_near = d5 & (~rm)
            ring_far = d11 & (~d5)
            dark_outline_ratio = float(np.mean(lab[ring_near, 0] < 95.0)) if ring_near.any() else 0.0
            bg_far_ratio = float(np.mean(bg_mask[ring_far])) if ring_far.any() else 0.0
            if dark_outline_ratio < 0.22 and bg_far_ratio >= 0.42:
                # Include 2px anti-aliased edge rim of the frond so zero cyan halo lingers on Girl!
                thin_fronds_mask |= (d5 & rem_fg)

    # Also protect against any non-frond thick region touching dark subject: ensure thin_fronds doesn't eat Girl's shoes
    core_input_u8 = (rem_fg & (~thin_fronds_mask)).astype(np.uint8) * 255
    dist = cv2.distanceTransform(core_input_u8, cv2.DIST_L2, 5)
    core_thresh = max(6.5, min(9.0, float(min(h, w)) * 0.015))
    cores = (dist >= core_thresh).astype(np.uint8)
    nc, lc, sc, _ = cv2.connectedComponentsWithStats(cores)

    core_claimed = np.zeros((h, w), dtype=bool)
    core_entries = []

    for i in sorted(range(1, nc), key=lambda idx: -int(sc[idx, 4])):
        if sc[i, 4] < 240:
            continue
        cm = lc == i
        dil_k = max(15, int(round(core_thresh * 2.3)) | 1)
        core_dil = cv2.dilate(cm.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (dil_k, dil_k))) > 0
        cand_grow = core_dil & rem_fg & (~core_claimed) & (~thin_fronds_mask)

        outside_fringe = rem_fg & (~core_dil)
        palm_leak = np.zeros((h, w), dtype=bool)
        for j in range(1, nrs):
            r_area = int(srs[j, 4])
            if r_area < 45:
                continue
            rm = lrs == j
            if (np.count_nonzero(rm & outside_fringe) / float(r_area)) > 0.35:
                palm_leak |= cv2.dilate(rm.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0

        rim_pixels = cand_grow & (~cm) & (~palm_leak)
        if np.any(rim_pixels):
            vivid_thin = rim_pixels & (hsv[:, :, 1] > 105) & (lab[:, :, 0] > 110)
            if np.any(vivid_thin):
                core_vivid = cm & (hsv[:, :, 1] > 90)
                if not np.any(core_vivid):
                    palm_leak |= vivid_thin
                else:
                    inv_cv = (~core_vivid).astype(np.uint8)
                    d_to_cv = cv2.distanceTransform(inv_cv, cv2.DIST_L2, 3)
                    palm_leak |= vivid_thin & (d_to_cv > 16.0)

        if backdrop_labs:
            for bl in backdrop_labs:
                same_bd = (cand_grow & (~cm)) & (np.linalg.norm(lab - bl, axis=2) <= 10.0)
                if np.any(same_bd):
                    palm_leak |= same_bd

        obj_mask = cm | (cand_grow & (~palm_leak))

        no, lo, so, _ = cv2.connectedComponentsWithStats(obj_mask.astype(np.uint8))
        if no > 1:
            best_o = 1 + int(np.argmax(so[1:, 4]))
            obj_mask = lo == best_o

        filled = _flood_fill_enclosed_holes(obj_mask.astype(np.uint8) * 255) > 0
        holes = filled & (~obj_mask)
        if np.any(holes):
            nh, lh, sh, _ = cv2.connectedComponentsWithStats(holes.astype(np.uint8))
            for hj in range(1, nh):
                if sh[hj, 4] < 1200:
                    obj_mask |= (lh == hj)

        # Merge touching dark flat base lip directly aligned underneath dark cores (exclude obj_mask itself!)
        core_L = float(np.median(lab[cm, 0]))
        if core_L < 95.0:
            obj_touch = cv2.dilate(obj_mask.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
            cand_dark = rem_fg & (~obj_mask) & (~core_claimed) & (lab[:, :, 0] < 90.0)
            nb, lb, sb, _ = cv2.connectedComponentsWithStats(cand_dark.astype(np.uint8))
            for bi in range(1, nb):
                bx, by, bbw, bbh, barea = [int(v) for v in sb[bi]]
                if 150 <= barea <= 5000 and bbh <= 28 and np.any((lb == bi) & obj_touch):
                    obj_mask |= (lb == bi)

        if np.count_nonzero(obj_mask) >= 300:
            core_claimed |= obj_mask
            core_entries.append(obj_mask)

    for cmask in core_entries:
        ys, xs = np.where(cmask)
        bw = int(xs.max() - xs.min() + 1)
        bh = int(ys.max() - ys.min() + 1)
        med_S = float(np.median(hsv[cmask, 1]))
        std_lab = float(np.mean(np.std(lab[cmask], axis=0)))
        if std_lab >= 24.0 and bh >= 120:
            lbl, zp = "Foreground Subject", 42
        elif med_S > 100 and max(bw, bh) < 220:
            lbl, zp = "Badge / Graphic Object", 40
        else:
            lbl, zp = "Foreground Object", 41
        objects.append((lbl, zp, comp_bgr, cmask))

    # ---- PASS 3: Remaining Foliage / Fronds / Thin Bars / Icons ----
    unclaimed = rem_fg & (~core_claimed)
    nu, lu, su, _ = cv2.connectedComponentsWithStats(unclaimed.astype(np.uint8))
    if nu > 1:
        clean_foliage = np.zeros((h, w), dtype=np.uint8)
        for i in range(1, nu):
            bx, by, bbw, bbh, barea = [int(v) for v in su[i]]
            if barea < 150:
                continue
            if bbw > 150 and bbh <= 24 and (bbw / max(1.0, float(bbh))) > 8.0:
                objects.append(("Divider / Bar", 8, comp_bgr, lu == i))
            else:
                clean_foliage[lu == i] = 255

        if np.count_nonzero(clean_foliage) > 0:
            grp = cv2.dilate(clean_foliage, np.ones((25, 25), np.uint8))
            ng, lg, _, _ = cv2.connectedComponentsWithStats(grp)
            for i in range(1, ng):
                gm = (clean_foliage > 0) & (lg == i)
                if np.count_nonzero(gm) >= 200:
                    ys, xs = np.where(gm)
                    med_l = float(np.median(lab[gm, 0]))
                    med_h = float(np.median(hsv[gm, 0]))
                    med_s = float(np.median(hsv[gm, 1]))
                    if med_l >= 70.0 and med_s > 90 and 78 <= med_h <= 128 and max(xs.max() - xs.min(), ys.max() - ys.min()) >= 65:
                        objects.append(("Palm Tree / Foliage", 5, comp_bgr, gm))
                    else:
                        objects.append(("Graphic Accent", 6, comp_bgr, gm))

    return objects


def _segment_photo_objects(comp_bgr, bg_mask):
    """Whole-subject GrabCut extraction for natural textured photographs."""
    h, w = comp_bgr.shape[:2]
    fg_init = (~bg_mask).astype(np.uint8) * 255
    mask_gc = np.full((h, w), cv2.GC_PR_BGD, dtype=np.uint8)
    mask_gc[bg_mask] = cv2.GC_BGD

    mx = max(4, int(w * 0.08))
    my = max(4, int(h * 0.08))
    if np.mean(bg_mask) < 0.08:
        rect = (mx, my, max(10, w - 2 * mx), max(10, h - 2 * my))
        bgd = np.zeros((1, 65), np.float64)
        fgd = np.zeros((1, 65), np.float64)
        try:
            cv2.grabCut(comp_bgr, mask_gc, rect, bgd, fgd, 3, cv2.GC_INIT_WITH_RECT)
        except Exception:
            return []
    else:
        mask_gc[fg_init > 0] = cv2.GC_PR_FGD
        eroded = cv2.erode(fg_init, np.ones((15, 15), np.uint8))
        if np.count_nonzero(eroded) > 400:
            mask_gc[eroded > 0] = cv2.GC_FGD
        bgd = np.zeros((1, 65), np.float64)
        fgd = np.zeros((1, 65), np.float64)
        try:
            cv2.grabCut(comp_bgr, mask_gc, None, bgd, fgd, 3, cv2.GC_INIT_WITH_MASK)
        except Exception:
            return []

    fg_final = ((mask_gc == cv2.GC_FGD) | (mask_gc == cv2.GC_PR_FGD)).astype(np.uint8)
    n, l, s, _ = cv2.connectedComponentsWithStats(fg_final)
    objs = []
    for i in sorted(range(1, n), key=lambda idx: -int(s[idx, 4])):
        if s[i, 4] < max(350, int(h * w * 0.004)):
            continue
        objs.append(("Photo Subject", 30, comp_bgr, l == i))
        if len(objs) >= 6:
            break
    return objs


def _get_lama_model():
    global _LAMA_MODEL
    if _LAMA_MODEL is not None:
        return _LAMA_MODEL
    if torch is None or not os.path.exists(LAMA_WEIGHTS_PATH):
        return None
    try:
        model = torch.jit.load(LAMA_WEIGHTS_PATH, map_location="cpu")
        model.eval()
        _LAMA_MODEL = model
        return _LAMA_MODEL
    except Exception as err:
        print(f"LaMa load warning: {err}", file=sys.stderr)
        return None


def _reconstruct_clean_background(comp_bgr, erase_mask):
    """
    Erases all separated foreground objects and text cleanly out of the Base Background
    using neural big-lama when cached locally, or multi-scale Pyramid Telea fallback.
    """
    h, w = comp_bgr.shape[:2]
    if np.count_nonzero(erase_mask) == 0:
        return comp_bgr.copy()

    dil_mask = cv2.dilate(erase_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)), iterations=1)

    lama = _get_lama_model()
    if lama is not None:
        try:
            scale = min(1.0, 512.0 / max(h, w))
            rw = max(8, (int(w * scale) // 8) * 8)
            rh = max(8, (int(h * scale) // 8) * 8)
            img_rs = cv2.resize(comp_bgr, (rw, rh), interpolation=cv2.INTER_AREA)
            msk_rs = cv2.resize(dil_mask, (rw, rh), interpolation=cv2.INTER_NEAREST)
            img_t = torch.from_numpy(img_rs[:, :, ::-1].copy()).float().permute(2, 0, 1).unsqueeze(0) / 255.0
            msk_t = (torch.from_numpy(msk_rs).float().unsqueeze(0).unsqueeze(0) > 127).float()
            with torch.no_grad():
                out_t = lama(img_t, msk_t)
            out_np = (out_t[0].permute(1, 2, 0).clamp(0, 1).numpy() * 255.0).astype(np.uint8)[:, :, ::-1]
            out_full = cv2.resize(out_np, (w, h), interpolation=cv2.INTER_CUBIC)
            final_bg = comp_bgr.copy()
            final_bg[dil_mask > 0] = out_full[dil_mask > 0]
            return final_bg
        except Exception as lama_err:
            print(f"LaMa inpaint fallback to Pyramid Telea: {lama_err}", file=sys.stderr)

    sw = max(32, w // 4)
    sh = max(32, h // 4)
    small_img = cv2.resize(comp_bgr, (sw, sh), interpolation=cv2.INTER_AREA)
    small_msk = cv2.resize(dil_mask, (sw, sh), interpolation=cv2.INTER_NEAREST)
    coarse = cv2.inpaint(small_img, small_msk, inpaintRadius=10, flags=cv2.INPAINT_TELEA)
    coarse_up = cv2.resize(coarse, (w, h), interpolation=cv2.INTER_CUBIC)

    seam_band = cv2.dilate(dil_mask, np.ones((9, 9), np.uint8)) & (~cv2.erode(dil_mask, np.ones((9, 9), np.uint8)))
    blended = comp_bgr.copy()
    blended[dil_mask > 0] = coarse_up[dil_mask > 0]
    seam_refined = cv2.inpaint(blended, seam_band, inpaintRadius=5, flags=cv2.INPAINT_TELEA)
    blended[seam_band > 0] = seam_refined[seam_band > 0]
    blended[dil_mask == 0] = comp_bgr[dil_mask == 0]
    return blended


def _hex(color):
    return "#%02x%02x%02x" % tuple(color.astype(np.uint8)[::-1])


def _panel_layers(original, cleaned, regions):
    """Recover flat infographic cards and their nested artwork before general segmentation."""
    if not regions:
        return []
    height, width = original.shape[:2]
    border = np.vstack((original[0], original[-1], original[:, 0], original[:, -1]))
    bg = np.median(border, axis=0)
    if np.mean(np.max(np.abs(border - bg), axis=1) < 14) < .72:
        return []
    gray = cv2.cvtColor(original, cv2.COLOR_BGR2GRAY)
    threshold = int(np.median(np.concatenate((gray[0], gray[-1]))))
    edges = (cv2.absdiff(gray, threshold) >= 17).astype(np.uint8)
    contours = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]
    layers = []
    for contour in contours:
        x, y, w, h = cv2.boundingRect(contour)
        if min(w, h) < 24 or w*h > width*height*.6 or cv2.contourArea(contour) < w*h*.88:
            continue
        inside = [r for r in regions if x <= r["left"] < x+w and y <= r["top"] < y+h]
        if not inside:
            continue
        patch = original[y:y+h, x:x+w]
        free = np.ones((h, w), bool)
        free[:2] = free[-2:] = free[:, :2] = free[:, -2:] = False
        for r in inside:
            a, b = r["left"]-x, r["top"]-y
            free[b:b+r["height"], a:a+r["width"]] = False
        if free.sum() < w*h*.14:
            continue
        color = np.median(patch[free], axis=0)
        distance = np.max(np.abs(patch.astype(np.int16) - color.astype(np.int16)), axis=2)
        if np.mean(distance[free] < 16) < .42:
            continue
        group = []
        def add(kind, name, left, top, bw, bh, **props):
            group.append(dict(type=kind, name=name, left=x+left, top=y+top,
                              width=bw, height=bh, id=f"panel-{x}-{y}-{len(group)}", **props))

        outlined = np.max(np.abs(color-bg)) < 14
        radius = min(round(np.sqrt(max(0, w*h-cv2.contourArea(contour)-w-h)/.86)), min(w,h)//3)
        add("rect", "Card", 0, 0, w, h, fill=_hex(color), radius=radius,
            stroke=_hex(np.median(patch[0, w//4:3*w//4], axis=0)) if outlined else None)
        # A header spans the card, including the gaps between the title letters.
        rows = np.median(patch[:, 3:-3], axis=1)
        head = np.median(rows[3:max(5,h//6)], axis=0)
        if np.max(np.abs(head-color)) > 15:
            ends = np.where(np.max(np.abs(rows-head), axis=1)[4:] > 13)[0]
            split = int(ends[0])+4 if ends.size else h
            if 8 <= split < h*.65:
                add("rect", "Header", 1, 1, w-2, split, fill=_hex(head), radius=2)
                distance[:split+2] = np.max(np.abs(patch[:split+2] - head), axis=2)
        # Exclude OCR strokes before looking for independent circles inside a card.
        candidates = ((distance > 45) & free).astype(np.uint8)
        for child in cv2.findContours(candidates, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]:
            a,b,c,d = cv2.boundingRect(child)
            if min(c,d)<12 or abs(c-d) > max(c,d)*.15 or not .66 < cv2.contourArea(child)/(c*d) < .86:
                continue
            tile = patch[b:b+d,a:a+c]
            yy,xx = np.ogrid[:d,:c]
            radial = ((xx+.5-c/2)/(c/2))**2 + ((yy+.5-d/2)/(d/2))**2
            badge = np.median(tile[(radial>.55)&(radial<.78)],axis=0)
            add("circle", "Badge", a,b,c,d, fill=_hex(badge))
            # Estimate antialiased ink opacity relative to the badge, keeping transparent gaps.
            delta = np.max(np.abs(tile.astype(np.float32)-badge),axis=2)
            ink = (radial < .72) & (delta > 25)
            if ink.sum() >= 8:
                iy,ix = np.where(ink)
                u,v = int(ix.min()),int(iy.min())
                iw,ih = int(ix.max())+1-u,int(iy.max())+1-v
                peak = np.percentile(delta[ink],95)
                icon = np.zeros((d,c,4), np.uint8)
                icon[:,:,:3] = np.median(tile[ink & (delta>=peak)],axis=0)
                icon[:,:,3] = np.where(ink, np.clip(delta/peak*255,0,255),0)
                add("image","Icon",a+u,b+v,iw,ih,src=encode_image_base64(icon[v:v+ih,u:u+iw]))
            free[b:b+d,a:a+c] = False
        # Preserve missed lettering and other artwork as transparent cutouts.
        remainder = ((distance > 38) & free).astype(np.uint8)
        if remainder.sum() > w*h*.22:
            continue
        joined = cv2.dilate(remainder, np.ones((3,5), np.uint8))
        count, labels, stats, _ = cv2.connectedComponentsWithStats(joined)
        if count > 40:
            continue
        for idx in range(1,count):
            a,b,c,d,area = map(int,stats[idx])
            corner = (a <= 2 or a+c >= w-2) and (b <= 2 or b+d >= h-2)
            if area < 24 or (corner and max(c,d) <= radius+2):
                continue
            part = (labels[b:b+d,a:a+c] == idx) & free[b:b+d,a:a+c]
            pixels = cv2.cvtColor(patch[b:b+d,a:a+c], cv2.COLOR_BGR2BGRA)
            pixels[:,:,3] = np.where(part & (distance[b:b+d,a:a+c] > 15), 255, 0)
            add("image","Detail",a,b,c,d,src=encode_image_base64(pixels))
        cleaned[y:y+h,x:x+w] = bg
        layers.extend(group)
    return layers


def split_flat_sign(crop, alpha):
    """Return a vector backing plus transparent symbol layers for flat signs."""
    h,w = alpha.shape
    if min(h,w) < 10:
        return None
    mask = alpha > 0
    yy,xx = np.ogrid[:h,:w]
    radial = ((xx+.5-w/2)/(w/2))**2 + ((yy+.5-h/2)/(h/2))**2
    circle = abs(w-h) <= .1*max(w,h) and np.mean(mask != (radial<=1)) < .045
    if not circle and mask.mean() < .95:
        return None
    pixels = crop.astype(np.int16)
    color = np.median(pixels[mask],axis=0).astype(np.int16)
    delta = np.max(np.abs(pixels-color),axis=2)
    ink = (delta>24) & mask
    if ink.sum() > .32*mask.sum():
        return None
    inner = cv2.erode(mask.astype(np.uint8),np.ones((5,5),np.uint8),
                      borderType=cv2.BORDER_CONSTANT,borderValue=0).astype(bool)
    count,labels,stats,_ = cv2.connectedComponentsWithStats((ink & inner).astype(np.uint8))
    if count > 16:
        return None
    symbols = []
    for i in range(1,count):
        x,y,bw,bh,area = map(int,stats[i])
        if area < max(9,.001*w*h):
            continue
        if not circle and min(x,y,w-x-bw,h-y-bh) <= 2:
            return None
        part = cv2.cvtColor(crop[y:y+bh,x:x+bw],cv2.COLOR_BGR2BGRA)
        part[:,:,3] = (labels[y:y+bh,x:x+bw]==i).astype(np.uint8)*255
        symbols.append(dict(type="image",name="Symbol",left=x,top=y,width=bw,height=bh,
                            src=encode_image_base64(part)))
    if not symbols and not circle:
        return None
    return dict(type="circle" if circle else "rect",fill=_hex(color),radius=0), symbols


def solid_box(crop, alpha):
    """Only vectorize flat, rectangular cutouts. Preserve icons and texture as pixels."""
    h, w = alpha.shape
    mask = alpha > 0
    if min(h, w) < 10 or mask.mean() < 0.94:
        return None
    pixels = crop[mask].astype(np.int16)
    color = np.median(pixels, axis=0).astype(np.int16)
    if np.mean(np.max(np.abs(pixels - color), axis=1) > 18) > 0.015:
        return None
    missing = mask.size - np.count_nonzero(mask)
    radius = min(round((missing / (4 - np.pi)) ** 0.5), min(h, w) // 2)
    return dict(type="rect", fill="#%02x%02x%02x" % tuple(color[::-1]), radius=radius)


def extract_qr_layers(image):
    """Keep QR modules at their original resolution, without following encoded links."""
    detector = cv2.QRCodeDetector()
    try:
        ok, points = detector.detectMulti(image)
        if not ok:
            ok, points = detector.detect(image)
    except cv2.error:
        return []
    if not ok or points is None:
        return []
    height, width = image.shape[:2]
    codes = []
    for quad in points.reshape(-1, 4, 2):
        x,y,w,h = cv2.boundingRect(quad)
        left,top = max(0,x-1),max(0,y-1)
        right,bottom = min(width,x+w+1),min(height,y+h+1)
        if min(right-left,bottom-top) < 12:
            continue
        crop = image[top:bottom,left:right]
        codes.append(dict(type="image",name="QR code",id=f"qr-{len(codes)}",
                          left=left,top=top,width=right-left,height=bottom-top,
                          src=encode_image_base64(crop)))
        border = image[max(0,top-2):bottom+2,max(0,left-2):right+2]
        crop[:] = np.median(np.vstack((border[0],border[-1],border[:,0],border[:,-1])),axis=0)
    return codes


def decompose_image_design(image_path, output_json_path, lines=None):
    """
    Decomposes a graphic design/template/illustration/photo into individually editable layers:
    - Clean Base Background (all foreground objects & text erased out cleanly)
    - Every individual object inside templates (window frame, header, cards, badges, widgets)
    - Clean cohesive subjects & foreground objects (with zero background leaf adhesion)
    - Editable Textbox layers at top z-order
    """
    comp_bgr, alpha_bg = _load_image_clean(image_path)
    h, w = comp_bgr.shape[:2]

    qr_layers = extract_qr_layers(comp_bgr)
    # 1. Text Detection + Stroke Removal FIRST
    clean_no_text, text_inpaint_mask, text_elements, regions = _detect_and_clean_text(comp_bgr, lines)
    panels = _panel_layers(comp_bgr, clean_no_text, regions)

    # 2. Backdrop vs Foreground Segmentation
    bg_mask, lab, hsv, grad, flat_ratio, backdrop_labs = _detect_backdrop_mask(clean_no_text, alpha_bg)

    # 3. Hierarchical Template & Cohesive Object Extraction
    if flat_ratio >= 0.42:
        raw_objects = _segment_graphic_objects(clean_no_text, bg_mask, lab, hsv, grad, backdrop_labs)
    else:
        raw_objects = _segment_photo_objects(clean_no_text, bg_mask)

    raw_objects.sort(key=lambda item: (item[1], -int(np.count_nonzero(item[3]))))

    graphic_elements = panels
    object_erase_mask = np.zeros((h, w), dtype=np.uint8)

    for label, z_pri, src_bgr, mask_bool in raw_objects:
        ys, xs = np.where(mask_bool)
        if ys.size == 0 or xs.size == 0:
            continue
        bx = int(xs.min())
        by = int(ys.min())
        bw = int(xs.max() - bx + 1)
        bh = int(ys.max() - by + 1)
        if bw < 6 or bh < 6:
            continue

        crop_bgr = src_bgr[by:by + bh, bx:bx + bw]
        local_alpha = mask_bool[by:by + bh, bx:bx + bw].astype(np.uint8) * 255
        blurred = cv2.GaussianBlur(local_alpha, (3, 3), 0)
        eroded_int = cv2.erode(local_alpha, np.ones((3, 3), np.uint8)) > 0
        final_alpha = np.where(eroded_int, 255, blurred).astype(np.uint8)

        obj_rgba = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2BGRA)
        obj_rgba[:, :, 3] = final_alpha

        obj_idx = len(graphic_elements) + 1
        sign = split_flat_sign(crop_bgr,local_alpha)
        geometry, symbols = sign if sign else (solid_box(crop_bgr, local_alpha), [])
        if geometry:
            label = "Circle" if geometry["type"] == "circle" else "Box"
        graphic_elements.append({
            "id": f"elem-obj-{obj_idx}",
            **(geometry or {"type": "image", "src": encode_image_base64(obj_rgba)}),
            "name": f"{label} {obj_idx}",
            "left": bx,
            "top": by,
            "width": bw,
            "height": bh,
            "selectable": True,
            "layerOrder": 5 + obj_idx,
        })

        for symbol in symbols:
            symbol["left"] += bx
            symbol["top"] += by
            symbol["id"] = f"symbol-{len(graphic_elements)}"
            graphic_elements.append(symbol)

        object_erase_mask[by:by + bh, bx:bx + bw] = np.maximum(
            object_erase_mask[by:by + bh, bx:bx + bw],
            local_alpha,
        )

    # 4. Clean Full Background Reconstruction
    # Keep any foreground pixels that were not returned as layers.
    inpainted_bg = _reconstruct_clean_background(clean_no_text, object_erase_mask)
    bg_b64 = encode_image_base64(inpainted_bg)

    # 5. Assemble Layer Hierarchy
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
            "layerOrder": 0,
        }
    ]
    graphic_elements.extend(qr_layers)
    all_elements.extend(graphic_elements)
    all_elements.extend(text_elements)

    result_payload = {
        "success": True,
        "canvas": {"width": w, "height": h},
        "elementCount": len(all_elements),
        "textCount": len(text_elements),
        "graphicsCount": len(graphic_elements),
        "elements": all_elements,
        "unaffectedPixelsPreserved": True,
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
        lines = json.loads(sys.stdin.buffer.read()) if "--stdin" in sys.argv else None
        decompose_image_design(input_img, out_json, lines)
        sys.exit(0)
    except Exception as e:
        print(f"Decomposition error: {e}", file=sys.stderr)
        sys.exit(1)
