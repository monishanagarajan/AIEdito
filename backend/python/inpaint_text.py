import sys
import json
import os
import cv2
import numpy as np


def _estimate_clean_bg(crop_lab, ix1, iy1, ix2, iy2):
    ch, cw = crop_lab.shape[:2]
    L = crop_lab[:, :, 0]
    a_ch = crop_lab[:, :, 1]
    b_ch = crop_lab[:, :, 2]

    border_mask = np.ones((ch, cw), dtype=bool)
    border_mask[iy1:iy2, ix1:ix2] = False
    if not np.any(border_mask):
        return float(np.median(L)), float(np.median(a_ch)), float(np.median(b_ch))

    bL = L[border_mask]
    ba = a_ch[border_mask]
    bb = b_ch[border_mask]
    inner_L = L[iy1:iy2, ix1:ix2]

    med_inner = float(np.median(inner_L)) if inner_L.size else float(np.median(bL))
    p10_inner = float(np.percentile(inner_L, 10)) if inner_L.size else med_inner
    p90_inner = float(np.percentile(inner_L, 90)) if inner_L.size else med_inner

    # If inner has darker strokes than border 75th percentile, exclude accidental dark neighbor-word border pixels
    b_p70 = float(np.percentile(bL, 70))
    b_p30 = float(np.percentile(bL, 30))
    if (b_p70 - p10_inner) >= (p90_inner - b_p30):
        clean = bL >= np.percentile(bL, 55)
    else:
        clean = bL <= np.percentile(bL, 45)

    if np.count_nonzero(clean) >= 4:
        return float(np.median(bL[clean])), float(np.median(ba[clean])), float(np.median(bb[clean]))
    return float(np.median(bL)), float(np.median(ba)), float(np.median(bb))


def extract_text_stroke_mask(img, rx, ry, rw, rh):
    """
    Segments ALL text letter strokes and anti-aliased glyph fringes inside (rx, ry, rw, rh)
    using contrast against the true local clean background, leaving background shapes sharp.
    """
    h, w = img.shape[:2]
    pad = 2 if min(rw, rh) < 20 else 4
    sx = max(0, rx - pad)
    sy = max(0, ry - pad)
    ex = min(w, rx + rw + pad)
    ey = min(h, ry + rh + pad)

    crop = img[sy:ey, sx:ex]
    ch, cw = crop.shape[:2]
    if ch < 2 or cw < 2:
        empty = np.zeros((rh, rw), dtype=np.uint8)
        return empty, empty

    ix1, iy1 = rx - sx, ry - sy
    ix2, iy2 = ix1 + rw, iy1 + rh

    lab = cv2.cvtColor(crop, cv2.COLOR_BGR2LAB).astype(np.float32)
    L = lab[:, :, 0]
    a_ch = lab[:, :, 1]
    b_ch = lab[:, :, 2]

    border_L, border_a, border_b = _estimate_clean_bg(lab, ix1, iy1, ix2, iy2)

    inner_L = L[iy1:iy2, ix1:ix2]
    if inner_L.size == 0:
        empty = np.zeros((rh, rw), dtype=np.uint8)
        return empty, empty

    p92_L = float(np.percentile(inner_L, 92))
    p08_L = float(np.percentile(inner_L, 8))
    bright_gain = p92_L - border_L
    dark_gain = border_L - p08_L

    k_size = max(7, int(min(rw, rh) * 0.55))
    if k_size % 2 == 0:
        k_size += 1
    k_size = min(k_size, 45)
    se = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_size, k_size))

    L_u8 = np.clip(L, 0, 255).astype(np.uint8)

    if bright_gain >= dark_gain and bright_gain >= 12:
        resp_full = cv2.morphologyEx(L_u8, cv2.MORPH_TOPHAT, se)
        resp_inner = resp_full[iy1:iy2, ix1:ix2]
    elif dark_gain > bright_gain and dark_gain >= 12:
        resp_full = cv2.morphologyEx(L_u8, cv2.MORPH_BLACKHAT, se)
        resp_inner = resp_full[iy1:iy2, ix1:ix2]
    else:
        diff = np.sqrt((L - border_L) ** 2 + (a_ch - border_a) ** 2 + (b_ch - border_b) ** 2)
        resp_inner = np.clip(diff[iy1:iy2, ix1:ix2], 0, 255).astype(np.uint8)

    # Combine morphological contrast with LAB distance against true clean bg so gray AA edges are also masked
    lab_diff_inner = np.sqrt(
        (L[iy1:iy2, ix1:ix2] - border_L) ** 2 +
        (a_ch[iy1:iy2, ix1:ix2] - border_a) ** 2 +
        (b_ch[iy1:iy2, ix1:ix2] - border_b) ** 2
    )

    if max(float(resp_inner.max()), float(lab_diff_inner.max())) < 10:
        fallback = np.zeros((rh, rw), dtype=np.uint8)
        cv2.rectangle(fallback, (0, 0), (max(1, rw - 1), max(1, rh - 1)), 255, -1)
        return fallback, fallback

    otsu_val, _ = cv2.threshold(resp_inner, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    thresh_val = max(10, int(otsu_val * 0.55))
    _, morph_mask = cv2.threshold(resp_inner, thresh_val, 255, cv2.THRESH_BINARY)
    aa_thresh = max(14.0, float(np.percentile(lab_diff_inner, 78)) * 0.45)
    diff_mask = ((lab_diff_inner >= aa_thresh) & (lab_diff_inner >= 14.0)).astype(np.uint8) * 255
    stroke_mask = cv2.bitwise_or(morph_mask, diff_mask)

    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(stroke_mask, connectivity=8)
    cleaned = np.zeros_like(stroke_mask)
    min_area = 2 if min(rw, rh) < 20 else 6
    for lbl in range(1, num_labels):
        if stats[lbl, cv2.CC_STAT_AREA] >= min_area:
            cleaned[labels == lbl] = 255

    if np.count_nonzero(cleaned) == 0:
        cv2.rectangle(cleaned, (0, 0), (max(1, rw - 1), max(1, rh - 1)), 255, -1)
        return cleaned, cleaned

    dilate_px = 3 if rh < 34 else 4
    dilate_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (dilate_px, dilate_px))
    dilated = cv2.dilate(cleaned, dilate_kernel, iterations=1)
    return cleaned, dilated


def analyze_region_font_style(img, rx, ry, rw, rh, core_stroke_mask, text_str="", role=""):
    """
    Estimates original typography attributes (inkColor, fontWeight, fontFamily,
    fontStyle, exactFontSize, hasShadow) directly from the untouched glyph pixels.
    """
    h, w = img.shape[:2]
    crop = img[ry:ry + rh, rx:rx + rw]
    role_lower = str(role or "").lower()
    if crop.size == 0 or np.count_nonzero(core_stroke_mask) == 0:
        return {
            "inkColor": "#111827",
            "fontWeight": "700" if role_lower in ("heading", "subheading") else "400",
            "fontFamily": "Inter",
            "fontStyle": "normal",
            "exactFontSize": max(6, int(round(rh * 0.90))),
            "hasShadow": False,
        }

    # 1. Exact Ink Color from core glyph pixels (median BGR avoids anti-aliased edge blending)
    fg_pixels = crop[core_stroke_mask > 0]
    med_b, med_g, med_r = [int(v) for v in np.median(fg_pixels, axis=0)]
    if med_r > 222 and med_g > 222 and med_b > 222:
        ink_hex = "#ffffff"
    elif med_r < 32 and med_g < 32 and med_b < 32:
        ink_hex = "#0f172a"
    else:
        ink_hex = f"#{med_r:02x}{med_g:02x}{med_b:02x}"

    # 2. Exact Cap/Glyph Height -> Canvas2D em-square fontSize
    ys, xs = np.where(core_stroke_mask > 0)
    ink_h = int(ys.max() - ys.min() + 1) if ys.size > 0 else rh
    has_descenders = any(c in "gjpqy" for c in (text_str or "")) and not (text_str or "").isupper()
    has_ascenders = any(c in "ABCDEFGHIJKLMNOPQRSTUVWXYZbdfhklt0123456789" for c in (text_str or ""))
    if has_descenders and has_ascenders:
        exact_font_size = max(6, min(int(round(rh * 1.10)), int(round(ink_h * 0.96))))
    elif has_descenders:
        exact_font_size = max(6, min(int(round(rh * 1.08)), int(round(ink_h * 0.95))))
    else:
        exact_font_size = max(6, min(int(round(rh * 1.15)), int(round(ink_h * 1.14))))

    # 3. Stroke Thickness Ratio via Distance Transform (calibrated so small 7-12px body text isn't misread as Black 900)
    dist = cv2.distanceTransform((core_stroke_mask > 0).astype(np.uint8), cv2.DIST_L2, 3)
    fg_dist = dist[core_stroke_mask > 0]
    stroke_radius = float(np.percentile(fg_dist, 75)) if fg_dist.size > 0 else 1.2
    stroke_width = stroke_radius * 2.0
    stroke_ratio = stroke_width / max(float(ink_h), 6.0)

    if ink_h < 15 and role_lower == "body":
        # Small rasterized body glyphs appear slightly thicker due to subpixel antialiasing
        if stroke_ratio >= 0.34:
            font_weight = "700"
        elif stroke_ratio >= 0.25:
            font_weight = "500"
        else:
            font_weight = "400"
    elif stroke_ratio >= 0.23:
        font_weight = "800" if ink_h >= 24 else "700"
    elif stroke_ratio >= 0.165:
        font_weight = "700"
    elif stroke_ratio >= 0.12:
        font_weight = "600" if role_lower in ("heading", "subheading") else "500"
    else:
        font_weight = "400"

    # 4. Detect Drop Shadow
    has_shadow = False
    if med_r > 200 and med_g > 200 and med_b > 200 and ink_h >= 22:
        gray_crop = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY).astype(np.float32)
        bg_only = gray_crop[core_stroke_mask == 0]
        if bg_only.size > 15:
            p10_bg = float(np.percentile(bg_only, 10))
            med_bg = float(np.median(bg_only))
            if med_bg - p10_bg > 38:
                has_shadow = True

    # 5. Conservative Italic check (never trigger falsely on short/small words)
    font_style = "normal"
    if ys.size >= 70 and rw >= 28 and ink_h >= 14:
        mid_y = (ys.min() + ys.max()) / 2.0
        top_xs = xs[ys < mid_y]
        bot_xs = xs[ys >= mid_y]
        if top_xs.size > 15 and bot_xs.size > 15 and (np.mean(top_xs) - np.mean(bot_xs)) > ink_h * 0.20:
            font_style = "italic"

    stripped = (text_str or "").strip()
    is_upper = stripped.isupper() and any(c.isalpha() for c in stripped)
    if stroke_ratio >= 0.20 and (is_upper or rh >= 28):
        font_family = "Poppins"
    elif role_lower in ("heading", "subheading"):
        font_family = "Poppins"
    else:
        font_family = "Inter"

    return {
        "inkColor": ink_hex,
        "fontWeight": font_weight,
        "fontFamily": font_family,
        "fontStyle": font_style,
        "exactFontSize": exact_font_size,
        "hasShadow": has_shadow,
    }


def inpaint_text_regions(image_path, regions_json_path, output_path):
    if not os.path.exists(image_path):
        raise FileNotFoundError(f"Input image does not exist: {image_path}")

    img = cv2.imread(image_path)
    if img is None:
        raise ValueError(f"Could not decode image from: {image_path}")

    h, w = img.shape[:2]
    mask = np.zeros((h, w), dtype=np.uint8)
    region_styles = []

    with open(regions_json_path, "r", encoding="utf-8") as f:
        regions = json.load(f)

    if not isinstance(regions, list):
        regions = [regions]

    for reg in regions:
        sub_lines = reg.get("lines") if isinstance(reg.get("lines"), list) and len(reg.get("lines")) > 0 else [reg]
        rep_style = None

        for sub in sub_lines:
            raw_poly = sub.get("polygon")
            parsed_pts = []
            if isinstance(raw_poly, list) and len(raw_poly) >= 3:
                for pt in raw_poly:
                    if isinstance(pt, dict) and "x" in pt and "y" in pt:
                        parsed_pts.append([int(round(float(pt["x"]))), int(round(float(pt["y"])))])
                    elif isinstance(pt, (list, tuple)) and len(pt) >= 2:
                        parsed_pts.append([int(round(float(pt[0]))), int(round(float(pt[1])))])

            if len(parsed_pts) >= 3:
                pts = np.array(parsed_pts, np.int32)
                rx = max(0, int(np.min(pts[:, 0])) - 1)
                ry = max(0, int(np.min(pts[:, 1])) - 1)
                rx2 = min(w, int(np.max(pts[:, 0])) + 1)
                ry2 = min(h, int(np.max(pts[:, 1])) + 1)
                rw = max(0, rx2 - rx)
                rh = max(0, ry2 - ry)
                poly_clip = np.zeros((rh, rw), dtype=np.uint8)
                if rw > 0 and rh > 0:
                    shifted_pts = (pts - np.array([rx, ry])).reshape((-1, 1, 2))
                    cv2.fillPoly(poly_clip, [shifted_pts], 255)
                    poly_clip = cv2.dilate(poly_clip, np.ones((3, 3), dtype=np.uint8), iterations=1)
            else:
                rx = max(0, int(sub.get("left", 0)) - 1)
                ry = max(0, int(sub.get("top", 0)) - 1)
                rx2 = min(w, int(sub.get("left", 0)) + int(sub.get("width", 0)) + 1)
                ry2 = min(h, int(sub.get("top", 0)) + int(sub.get("height", 0)) + 1)
                rw = max(0, rx2 - rx)
                rh = max(0, ry2 - ry)
                poly_clip = None

            if rw > 0 and rh > 0:
                core_mask, stroke_mask = extract_text_stroke_mask(img, rx, ry, rw, rh)
                if poly_clip is not None:
                    core_mask = cv2.bitwise_and(core_mask, poly_clip)
                    stroke_mask = cv2.bitwise_and(stroke_mask, poly_clip)
                if rep_style is None:
                    rep_style = analyze_region_font_style(
                        img,
                        rx,
                        ry,
                        rw,
                        rh,
                        core_mask,
                        sub.get("text", reg.get("text", "")),
                        reg.get("role", ""),
                    )
                mask[ry:ry + rh, rx:rx + rw] = cv2.bitwise_or(
                    mask[ry:ry + rh, rx:rx + rw],
                    stroke_mask
                )

        if rep_style is not None and reg.get("lineHeightPx"):
            # Ensure font size stays anchored to actual line height without inflating small image fonts
            rep_style["exactFontSize"] = max(6, min(int(round(float(reg["lineHeightPx"]) * 1.05)), rep_style["exactFontSize"]))
        region_styles.append(rep_style)

    # Clean 3px Telea inpaint preserves background card gradients with zero leftover glyph edges
    inpainted = cv2.inpaint(img, mask, inpaintRadius=3, flags=cv2.INPAINT_TELEA)

    # STRICT GUARANTEE: Exactly 100% of all unmasked pixels remain bit-for-bit identical to original
    final = img.copy()
    final[mask > 0] = inpainted[mask > 0]

    cv2.imwrite(output_path, final)

    total_pixels = h * w
    masked_pixels = int(np.count_nonzero(mask))
    unaffected_pixels = total_pixels - masked_pixels
    preservation_ratio = round((unaffected_pixels / total_pixels) * 100, 2)

    result = {
        "success": True,
        "totalPixels": total_pixels,
        "maskedPixels": masked_pixels,
        "unaffectedPixels": unaffected_pixels,
        "preservationPercentage": preservation_ratio,
        "styles": region_styles
    }
    print(json.dumps(result))

if __name__ == "__main__":
    if len(sys.argv) < 4:
        print(json.dumps({"error": "Usage: python inpaint_text.py <image_path> <regions_json> <output_path>"}))
        sys.exit(1)

    try:
        inpaint_text_regions(sys.argv[1], sys.argv[2], sys.argv[3])
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)
