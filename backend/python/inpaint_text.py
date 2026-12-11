import sys
import json
import os
import cv2
import numpy as np


def extract_text_stroke_mask(img, rx, ry, rw, rh):
    """
    Segments ONLY the actual text letter strokes inside (rx, ry, rw, rh)
    using morphological top-hat/black-hat + LAB contrast against the local border,
    leaving all background gradients, palm fronds, and shapes between letters untouched.
    """
    h, w = img.shape[:2]
    pad = 6
    sx = max(0, rx - pad)
    sy = max(0, ry - pad)
    ex = min(w, rx + rw + pad)
    ey = min(h, ry + rh + pad)

    crop = img[sy:ey, sx:ex]
    ch, cw = crop.shape[:2]
    if ch < 3 or cw < 3:
        empty = np.zeros((rh, rw), dtype=np.uint8)
        return empty, empty

    ix1, iy1 = rx - sx, ry - sy
    ix2, iy2 = ix1 + rw, iy1 + rh

    lab = cv2.cvtColor(crop, cv2.COLOR_BGR2LAB).astype(np.float32)
    L = lab[:, :, 0]
    a_ch = lab[:, :, 1]
    b_ch = lab[:, :, 2]

    # Sample perimeter border pixels outside the inner text box
    border_mask = np.ones((ch, cw), dtype=bool)
    border_mask[iy1:iy2, ix1:ix2] = False
    if np.any(border_mask):
        border_L = float(np.median(L[border_mask]))
        border_a = float(np.median(a_ch[border_mask]))
        border_b = float(np.median(b_ch[border_mask]))
    else:
        border_L = float(np.median(L))
        border_a = float(np.median(a_ch))
        border_b = float(np.median(b_ch))

    inner_L = L[iy1:iy2, ix1:ix2]
    if inner_L.size == 0:
        empty = np.zeros((rh, rw), dtype=np.uint8)
        return empty, empty

    p92_L = float(np.percentile(inner_L, 92))
    p08_L = float(np.percentile(inner_L, 8))
    bright_gain = p92_L - border_L
    dark_gain = border_L - p08_L

    # Kernel larger than stroke thickness (~35-45% of text height) so strokes pop cleanly while gradients vanish
    k_size = max(9, int(min(rw, rh) * 0.48))
    if k_size % 2 == 0:
        k_size += 1
    k_size = min(k_size, 45)
    se = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_size, k_size))

    L_u8 = np.clip(L, 0, 255).astype(np.uint8)

    if bright_gain >= dark_gain and bright_gain >= 14:
        # Bright text on darker/colored background (e.g. white SUMMER SALE on blue/pink)
        resp_full = cv2.morphologyEx(L_u8, cv2.MORPH_TOPHAT, se)
        resp_inner = resp_full[iy1:iy2, ix1:ix2]
    elif dark_gain > bright_gain and dark_gain >= 14:
        # Dark or saturated colored text on lighter background (e.g. blue UP TO 50% on white)
        resp_full = cv2.morphologyEx(L_u8, cv2.MORPH_BLACKHAT, se)
        resp_inner = resp_full[iy1:iy2, ix1:ix2]
    else:
        # Chromatic text at similar luminance (use LAB distance from perimeter median)
        diff = np.sqrt((L - border_L) ** 2 + (a_ch - border_a) ** 2 + (b_ch - border_b) ** 2)
        resp_inner = np.clip(diff[iy1:iy2, ix1:ix2], 0, 255).astype(np.uint8)

    if resp_inner.max() < 12:
        # Fallback if contrast is ultra-low: gentle interior mask (shrunk slightly from box edges)
        fallback = np.zeros((rh, rw), dtype=np.uint8)
        cv2.rectangle(fallback, (1, 1), (max(1, rw - 2), max(1, rh - 2)), 255, -1)
        return fallback, fallback

    otsu_val, _ = cv2.threshold(resp_inner, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    thresh_val = max(16, int(otsu_val * 0.72))
    _, stroke_mask = cv2.threshold(resp_inner, thresh_val, 255, cv2.THRESH_BINARY)

    # Remove tiny 1-3px isolated speckles, keep real letter components
    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(stroke_mask, connectivity=8)
    cleaned = np.zeros_like(stroke_mask)
    min_area = 4 if min(rw, rh) < 25 else 8
    for lbl in range(1, num_labels):
        if stats[lbl, cv2.CC_STAT_AREA] >= min_area:
            cleaned[labels == lbl] = 255

    if np.count_nonzero(cleaned) == 0:
        cv2.rectangle(cleaned, (1, 1), (max(1, rw - 2), max(1, rh - 2)), 255, -1)
        return cleaned, cleaned

    # Dilate strokes tightly (2px) to cover anti-aliased letter fringes while keeping background sharp
    dilate_px = 3 if rh < 34 else 4
    dilate_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (dilate_px, dilate_px))
    dilated = cv2.dilate(cleaned, dilate_kernel, iterations=1)
    return cleaned, dilated


def analyze_region_font_style(img, rx, ry, rw, rh, core_stroke_mask, text_str=""):
    """
    Estimates original typography attributes (inkColor, fontWeight, fontFamily,
    fontStyle, exactFontSize, hasShadow) directly from the untouched glyph pixels.
    """
    h, w = img.shape[:2]
    crop = img[ry:ry + rh, rx:rx + rw]
    if crop.size == 0 or np.count_nonzero(core_stroke_mask) == 0:
        return {
            "inkColor": "#111827",
            "fontWeight": "700",
            "fontFamily": "Montserrat",
            "fontStyle": "normal",
            "exactFontSize": max(14, int(rh * 0.85)),
            "hasShadow": False,
        }

    # 1. Exact Ink Color from core glyph pixels (median BGR avoids edge blending)
    fg_pixels = crop[core_stroke_mask > 0]
    med_b, med_g, med_r = [int(v) for v in np.median(fg_pixels, axis=0)]
    if med_r > 220 and med_g > 220 and med_b > 220:
        ink_hex = "#ffffff"
    elif med_r < 32 and med_g < 32 and med_b < 32:
        ink_hex = "#0f172a"
    else:
        ink_hex = f"#{med_r:02x}{med_g:02x}{med_b:02x}"

    # 2. Exact Cap/Glyph Height -> Canvas2D em-square fontSize (~1.22x cap height)
    ys, xs = np.where(core_stroke_mask > 0)
    ink_h = int(ys.max() - ys.min() + 1) if ys.size > 0 else rh
    has_descenders = any(c in "gjpqy" for c in (text_str or "")) and not (text_str or "").isupper()
    has_ascenders = any(c in "ABCDEFGHIJKLMNOPQRSTUVWXYZbdfhklt0123456789" for c in (text_str or ""))
    if has_descenders and has_ascenders:
        # Both ascenders + descenders span full em-box (~1.02x)
        exact_font_size = max(12, min(int(rh * 1.22), int(ink_h * 1.00)))
    elif has_descenders:
        # Lowercase x-height + descender (~0.98x matches neighbor cap-height lines)
        exact_font_size = max(12, min(int(rh * 1.18), int(ink_h * 0.98)))
    else:
        exact_font_size = max(12, min(int(rh * 1.28), int(ink_h * 1.22)))

    # 3. Stroke Thickness Ratio via Distance Transform
    dist = cv2.distanceTransform((core_stroke_mask > 0).astype(np.uint8), cv2.DIST_L2, 3)
    fg_dist = dist[core_stroke_mask > 0]
    stroke_radius = float(np.percentile(fg_dist, 75)) if fg_dist.size > 0 else 2.0
    stroke_width = stroke_radius * 2.0
    stroke_ratio = stroke_width / max(10.0, float(ink_h))

    if stroke_ratio >= 0.19:
        font_weight = "900"
    elif stroke_ratio >= 0.145:
        font_weight = "800"
    elif stroke_ratio >= 0.115:
        font_weight = "700"
    elif stroke_ratio >= 0.085:
        font_weight = "500"
    else:
        font_weight = "400"

    # 4. Detect Drop Shadow (dark ring offset slightly down-right next to bright glyphs)
    has_shadow = False
    if med_r > 200 and med_g > 200 and med_b > 200 and ink_h >= 22:
        gray_crop = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY).astype(np.float32)
        bg_only = gray_crop[core_stroke_mask == 0]
        if bg_only.size > 15:
            p10_bg = float(np.percentile(bg_only, 10))
            med_bg = float(np.median(bg_only))
            if med_bg - p10_bg > 38:
                has_shadow = True

    # 5. Detect Slant (Italic) & Font Family Category
    font_style = "normal"
    if ys.size > 20:
        # Check horizontal shear of top half vs bottom half centroids across characters
        mid_y = (ys.min() + ys.max()) / 2.0
        top_xs = xs[ys < mid_y]
        bot_xs = xs[ys >= mid_y]
        if top_xs.size > 10 and bot_xs.size > 10 and (np.mean(top_xs) - np.mean(bot_xs)) > ink_h * 0.12:
            font_style = "italic"

    # Match typography style family cleanly
    stripped = (text_str or "").strip()
    is_upper = stripped.isupper() and any(c.isalpha() for c in stripped)
    if stroke_ratio >= 0.17 and (is_upper or rh >= 32):
        # Heavy chunky display poster headline (e.g. SUMMER SALE, 50%)
        font_family = "Fredoka" if rh >= 34 else "Poppins"
    elif stroke_ratio >= 0.12:
        font_family = "Poppins"
    elif stroke_ratio < 0.095:
        # Clean light geometric sans (e.g. LIMITED OFFER, UP TO)
        font_family = "Montserrat"
    else:
        font_family = "Montserrat"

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
            if "polygon" in sub and isinstance(sub["polygon"], list) and len(sub["polygon"]) >= 3:
                pts = np.array(sub["polygon"], np.int32)
                rx = max(0, int(np.min(pts[:, 0])))
                ry = max(0, int(np.min(pts[:, 1])))
                rw = min(w - rx, int(np.max(pts[:, 0])) - rx)
                rh = min(h - ry, int(np.max(pts[:, 1])) - ry)
                poly_clip = np.zeros((rh, rw), dtype=np.uint8)
                if rw > 0 and rh > 0:
                    shifted_pts = (pts - np.array([rx, ry])).reshape((-1, 1, 2))
                    cv2.fillPoly(poly_clip, [shifted_pts], 255)
            else:
                rx = max(0, int(sub.get("left", 0)))
                ry = max(0, int(sub.get("top", 0)))
                rw = min(w - rx, int(sub.get("width", 0)))
                rh = min(h - ry, int(sub.get("height", 0)))
                poly_clip = None

            if rw > 0 and rh > 0:
                core_mask, stroke_mask = extract_text_stroke_mask(img, rx, ry, rw, rh)
                if poly_clip is not None:
                    core_mask = cv2.bitwise_and(core_mask, poly_clip)
                    stroke_mask = cv2.bitwise_and(stroke_mask, poly_clip)
                if rep_style is None:
                    rep_style = analyze_region_font_style(img, rx, ry, rw, rh, core_mask, sub.get("text", reg.get("text", "")))
                mask[ry:ry + rh, rx:rx + rw] = cv2.bitwise_or(
                    mask[ry:ry + rh, rx:rx + rw],
                    stroke_mask
                )

        if rep_style is not None and reg.get("lineHeightPx"):
            # Ensure font size for multi-line blocks stays anchored to real line height
            rep_style["exactFontSize"] = max(11, min(int(round(float(reg["lineHeightPx"]) * 1.05)), rep_style["exactFontSize"]))
        region_styles.append(rep_style)

    # Tight 2px radius keeps palm fronds, gradients, and background details sharp with zero blur
    inpainted = cv2.inpaint(img, mask, inpaintRadius=2, flags=cv2.INPAINT_TELEA)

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
