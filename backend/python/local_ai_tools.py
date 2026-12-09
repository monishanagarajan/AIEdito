"""
Local OpenCV Mask Inpainting, Background Removal, & Upscale Tools for AIEdito.
"""
import sys
import json
import base64
import cv2
import numpy as np


def decode_data_url(data_str):
    if "," in data_str:
        data_str = data_str.split(",", 1)[1]
    raw = base64.b64decode(data_str)
    arr = np.frombuffer(raw, np.uint8)
    return cv2.imdecode(arr, cv2.IMREAD_UNCHANGED)


def encode_png_data_url(img):
    ok, buf = cv2.imencode(".png", img)
    if not ok:
        raise RuntimeError("Failed to encode output PNG.")
    b64 = base64.b64encode(buf.tobytes()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def run_mask_inpaint(payload):
    img = decode_data_url(payload["imageBase64"])
    if img is None:
        raise ValueError("Invalid source image.")

    has_alpha = img.ndim == 3 and img.shape[2] == 4
    bgr = img[:, :, :3].copy() if has_alpha else img.copy()
    h, w = bgr.shape[:2]

    mask_raw = decode_data_url(payload["maskBase64"])
    if mask_raw is None:
        raise ValueError("Invalid mask image.")

    if mask_raw.ndim == 3:
        if mask_raw.shape[2] == 4:
            gray = cv2.cvtColor(mask_raw[:, :, :3], cv2.COLOR_BGR2GRAY)
            alpha = mask_raw[:, :, 3]
            mask = np.maximum(gray, alpha)
        else:
            mask = cv2.cvtColor(mask_raw, cv2.COLOR_BGR2GRAY)
    else:
        mask = mask_raw

    if mask.shape[:2] != (h, w):
        mask = cv2.resize(mask, (w, h), interpolation=cv2.INTER_NEAREST)

    _, bin_mask = cv2.threshold(mask, 24, 255, cv2.THRESH_BINARY)
    if np.count_nonzero(bin_mask) == 0:
        raise ValueError("Painted mask is empty.")

    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    dilated = cv2.dilate(bin_mask, kernel, iterations=1)

    # Adaptive radius: tighter for thin strokes, wider for large lasso object removals
    mask_area_ratio = float(np.count_nonzero(dilated)) / max(1.0, float(h * w))
    radius = 8 if mask_area_ratio > 0.025 else 5
    inpainted = cv2.inpaint(bgr, dilated, inpaintRadius=radius, flags=cv2.INPAINT_TELEA)

    result_bgr = bgr.copy()
    fg = dilated > 0
    result_bgr[fg] = inpainted[fg]

    if has_alpha:
        out_img = np.dstack([result_bgr, img[:, :, 3]])
    else:
        out_img = result_bgr

    return {"success": True, "imageUrl": encode_png_data_url(out_img)}


def _dominant_border_color_lab(lab, border):
    """Finds the dominant perimeter color cluster instead of naive component median."""
    # Quantize LAB into coarse bins (step 12) to find largest mode on the image border
    q = (border // 12).astype(np.int32)
    packed = q[:, 0] * 10000 + q[:, 1] * 100 + q[:, 2]
    vals, counts = np.unique(packed, return_counts=True)
    best_code = vals[int(np.argmax(counts))]
    mode_mask = packed == best_code
    mode_ratio = float(np.mean(mode_mask))
    return np.median(border[mode_mask], axis=0), mode_ratio


def _border_backdrop_mask(bgr, tol=36, force_white=False):
    """
    Removes border-connected uniform backdrop pixels (white/solid/light backgrounds)
    without eating foreground objects or corner typography.
    Returns (alpha_mask_uint8, is_confident_uniform_bg).
    """
    h, w = bgr.shape[:2]
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB).astype(np.float32)

    if force_white:
        # Target bright white / near-white paper or studio backdrop specifically
        bg_mode = np.array([255.0, 128.0, 128.0], dtype=np.float32)
        uniform_ratio = 1.0
    else:
        # Sample all 4 outer perimeter borders (2px strip)
        top = lab[0:2, :, :].reshape(-1, 3)
        bot = lab[max(0, h - 2):h, :, :].reshape(-1, 3)
        left = lab[:, 0:2, :].reshape(-1, 3)
        right = lab[:, max(0, w - 2):w, :].reshape(-1, 3)
        border = np.vstack([top, bot, left, right])

        # Also check if bright white borders exist (>= 22% of perimeter) on graphic/product images
        white_ref = np.array([255.0, 128.0, 128.0], dtype=np.float32)
        white_ratio = float(np.mean(np.linalg.norm(border - white_ref, axis=1) <= tol))
        if white_ratio >= 0.22:
            bg_mode = white_ref
            uniform_ratio = max(white_ratio, 0.45)
        else:
            bg_mode, uniform_ratio = _dominant_border_color_lab(lab, border)

    # Color distance of every pixel to dominant border color
    dist_map = np.linalg.norm(lab - bg_mode, axis=2)
    candidate = (dist_map <= tol).astype(np.uint8)

    # Single-pass connected components: any component touching an image edge is background
    _, labels = cv2.connectedComponents(candidate, connectivity=4)
    edge_labels = np.unique(
        np.concatenate([labels[0, :], labels[-1, :], labels[:, 0], labels[:, -1]])
    )
    edge_labels = edge_labels[edge_labels > 0]
    visited_bg = np.isin(labels, edge_labels).astype(np.uint8)

    bg_binary = visited_bg * 255
    fg_mask = 255 - bg_binary

    edge_zone = cv2.dilate(bg_binary, np.ones((3, 3), np.uint8), iterations=1) & fg_mask
    soft_fg = fg_mask.astype(np.float32)
    fringe_ratio = np.clip((dist_map - tol * 0.55) / max(1.0, tol * 0.65), 0.15, 1.0)
    soft_fg[edge_zone > 0] = 255.0 * fringe_ratio[edge_zone > 0]

    alpha = np.clip(soft_fg, 0, 255).astype(np.uint8)
    alpha = cv2.GaussianBlur(alpha, (3, 3), 0)
    eroded_fg = cv2.erode(fg_mask, np.ones((3, 3), np.uint8), iterations=1)
    alpha[eroded_fg > 0] = 255

    fg_fraction = float(np.mean(fg_mask > 0))
    confident = uniform_ratio >= 0.30 and 0.05 < fg_fraction < 0.96
    return alpha, confident


def _salient_grabcut_mask(bgr):
    """
    Saliency + border-seeded GrabCut for complex/camera photos without uniform background.
    Protects vivid colorful badges/subjects and high-contrast foreground elements anywhere on canvas.
    """
    h, w = bgr.shape[:2]
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)

    border = np.vstack([
        lab[0:4, :, :].reshape(-1, 3),
        lab[max(0, h - 4):h, :, :].reshape(-1, 3),
        lab[:, 0:4, :].reshape(-1, 3),
        lab[:, max(0, w - 4):w, :].reshape(-1, 3)
    ])
    bg_med, _ = _dominant_border_color_lab(lab, border)
    diff = np.linalg.norm(lab - bg_med, axis=2)

    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 50, 150)
    edges_blur = cv2.GaussianBlur(edges.astype(np.float32), (13, 13), 0)
    vivid = hsv[:, :, 1].astype(np.float32)

    saliency = diff + edges_blur * 0.35 + vivid * 0.25
    p_low = np.percentile(saliency, 22)
    p_high = np.percentile(saliency, 68)

    gc_mask = np.full((h, w), cv2.GC_PR_BGD, dtype=np.uint8)
    gc_mask[saliency >= p_high] = cv2.GC_PR_FGD
    gc_mask[saliency >= np.percentile(saliency, 86)] = cv2.GC_FGD
    # Protect vivid objects & crisp contrast elements anywhere (even near corners!)
    gc_mask[(vivid > 80) | (diff > 45)] = cv2.GC_PR_FGD

    # Only thin 2px outer border pixels matching backdrop mode and low saliency are definite background
    border_low = (saliency <= p_low) & (diff < 26)
    gc_mask[0:2, :][border_low[0:2, :]] = cv2.GC_BGD
    gc_mask[h - 2:h, :][border_low[h - 2:h, :]] = cv2.GC_BGD
    gc_mask[:, 0:2][border_low[:, 0:2]] = cv2.GC_BGD
    gc_mask[:, w - 2:w][border_low[:, w - 2:w]] = cv2.GC_BGD

    bgd_model = np.zeros((1, 65), np.float64)
    fgd_model = np.zeros((1, 65), np.float64)
    try:
        cv2.grabCut(bgr, gc_mask, None, bgd_model, fgd_model, 4, cv2.GC_INIT_WITH_MASK)
    except Exception:
        rect = (2, 2, max(10, w - 4), max(10, h - 4))
        cv2.grabCut(bgr, gc_mask, rect, bgd_model, fgd_model, 3, cv2.GC_INIT_WITH_RECT)

    fg_mask = np.where((gc_mask == cv2.GC_FGD) | (gc_mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    fg_mask = cv2.morphologyEx(fg_mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    fg_mask = cv2.GaussianBlur(fg_mask, (3, 3), 0)
    return fg_mask


def run_local_remove_bg(payload):
    img = decode_data_url(payload["imageBase64"])
    if img is None:
        raise ValueError("Invalid image for background removal.")

    bgr = img[:, :, :3].copy() if (img.ndim == 3 and img.shape[2] == 4) else img.copy()
    mode = payload.get("mode", "auto")
    tol = int(payload.get("tolerance", 36))

    alpha, confident = _border_backdrop_mask(bgr, tol=tol, force_white=(mode == "white"))

    if mode == "subject" or (mode == "auto" and not confident):
        alpha = _salient_grabcut_mask(bgr)

    bgra = cv2.cvtColor(bgr, cv2.COLOR_BGR2BGRA)
    bgra[:, :, 3] = alpha

    return {"success": True, "imageUrl": encode_png_data_url(bgra)}


def _hex_to_bgr(hex_str):
    s = (hex_str or "#6366f1").strip().lstrip("#")
    if len(s) == 3:
        s = "".join(c * 2 for c in s)
    if len(s) != 6:
        return (241, 102, 99)
    r = int(s[0:2], 16)
    g = int(s[2:4], 16)
    b = int(s[4:6], 16)
    return (b, g, r)


def _decode_mask_aligned(mask_b64, h, w):
    mask_raw = decode_data_url(mask_b64)
    if mask_raw is None:
        raise ValueError("Invalid mask image.")
    if mask_raw.ndim == 3:
        if mask_raw.shape[2] == 4:
            gray = cv2.cvtColor(mask_raw[:, :, :3], cv2.COLOR_BGR2GRAY)
            mask = np.maximum(gray, mask_raw[:, :, 3])
        else:
            mask = cv2.cvtColor(mask_raw, cv2.COLOR_BGR2GRAY)
    else:
        mask = mask_raw
    if mask.shape[:2] != (h, w):
        mask = cv2.resize(mask, (w, h), interpolation=cv2.INTER_NEAREST)
    return mask


def run_selective_recolor(payload):
    """
    Naturally recolors skin, lips, shirts, hair, or specific objects inside a user mask
    using CIE LAB chrominance transfer + adaptive luminance so shading, folds, and texture stay intact.
    """
    img = decode_data_url(payload["imageBase64"])
    if img is None:
        raise ValueError("Invalid source image.")

    has_alpha = img.ndim == 3 and img.shape[2] == 4
    bgr = img[:, :, :3].copy() if has_alpha else img.copy()
    h, w = bgr.shape[:2]

    mask = _decode_mask_aligned(payload["maskBase64"], h, w)
    _, bin_mask = cv2.threshold(mask, 24, 255, cv2.THRESH_BINARY)
    if np.count_nonzero(bin_mask) == 0:
        raise ValueError("Selection mask is empty. Paint or lasso the area first.")

    target_bgr = np.uint8([[list(_hex_to_bgr(payload.get("targetColor", "#e11d48")))]])
    target_lab = cv2.cvtColor(target_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)[0, 0]

    recolor_mode = (payload.get("recolorMode") or "shirt").lower()
    intensity = float(payload.get("intensity", 0.72))
    intensity = max(0.05, min(1.0, intensity))
    brightness_shift = float(payload.get("brightnessShift", 0.0))  # -0.4 .. +0.4

    src_lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB).astype(np.float32)

    # Smart boundary refinement inside rough lasso/brush strokes
    refined = bin_mask.astype(np.float32) / 255.0
    if recolor_mode == "skin":
        # Protect eyes/teeth/hair via soft YCrCb skin-likelihood gate blended with user mask
        ycrcb = cv2.cvtColor(bgr, cv2.COLOR_BGR2YCrCb)
        cr = ycrcb[:, :, 1].astype(np.float32)
        cb = ycrcb[:, :, 2].astype(np.float32)
        skin_gate = ((cr >= 126) & (cr <= 185) & (cb >= 72) & (cb <= 138)).astype(np.float32)
        # Keep slight direct mask weight in case lighting is colored/extreme
        if np.sum(skin_gate * refined) > np.sum(refined) * 0.15:
            refined = refined * (0.25 + 0.75 * skin_gate)
    elif recolor_mode in ("shirt", "object") and payload.get("smartEdge", True):
        # Sample core pixels (eroded center of mask) to avoid bleeding onto adjacent skin/bg in rough lassos
        core = cv2.erode(bin_mask, np.ones((7, 7), np.uint8), iterations=1)
        if np.count_nonzero(core) < 25:
            core = bin_mask
        core_ab = src_lab[:, :, 1:3][core > 0]
        med_ab = np.median(core_ab, axis=0)
        dist_ab = np.linalg.norm(src_lab[:, :, 1:3] - med_ab, axis=2)
        chroma_gate = np.clip(1.0 - (dist_ab - 28.0) / 36.0, 0.0, 1.0)
        if np.mean(chroma_gate[bin_mask > 0]) > 0.20:
            refined = refined * chroma_gate

    # Smooth feathering for natural transition
    alpha = cv2.GaussianBlur(refined, (9, 9), 0) * intensity
    alpha = np.clip(alpha, 0.0, 1.0)

    out_lab = src_lab.copy()
    # Replace chrominance (a*, b*) naturally while retaining original texture & lighting (L*)
    if recolor_mode == "skin":
        # Natural skin blend shifts gradually toward target tone + gentle warmth/lightness
        out_lab[:, :, 1] = src_lab[:, :, 1] * (1.0 - alpha) + target_lab[1] * alpha
        out_lab[:, :, 2] = src_lab[:, :, 2] * (1.0 - alpha) + target_lab[2] * alpha
        l_target_delta = (target_lab[0] - float(np.median(src_lab[:, :, 0][bin_mask > 0]))) * 0.35
        out_lab[:, :, 0] = np.clip(
            src_lab[:, :, 0] + (l_target_delta + brightness_shift * 90.0) * alpha,
            0.0,
            255.0
        )
    elif recolor_mode == "lips":
        out_lab[:, :, 1] = src_lab[:, :, 1] * (1.0 - alpha) + target_lab[1] * alpha
        out_lab[:, :, 2] = src_lab[:, :, 2] * (1.0 - alpha) + target_lab[2] * alpha
        l_delta = (target_lab[0] - float(np.median(src_lab[:, :, 0][bin_mask > 0]))) * 0.25 + brightness_shift * 80.0
        out_lab[:, :, 0] = np.clip(src_lab[:, :, 0] + l_delta * alpha, 0.0, 255.0)
    else:
        # Shirt / hair / logo / general object recolor: transfer chroma + partial luminance match preserving folds
        src_med_l = float(np.median(src_lab[:, :, 0][bin_mask > 0]))
        l_diff = (target_lab[0] - src_med_l) * 0.50 + brightness_shift * 100.0
        out_lab[:, :, 1] = src_lab[:, :, 1] * (1.0 - alpha) + target_lab[1] * alpha
        out_lab[:, :, 2] = src_lab[:, :, 2] * (1.0 - alpha) + target_lab[2] * alpha
        out_lab[:, :, 0] = np.clip(src_lab[:, :, 0] + l_diff * alpha, 0.0, 255.0)

    out_bgr = cv2.cvtColor(out_lab.astype(np.uint8), cv2.COLOR_LAB2BGR)
    if has_alpha:
        out_img = np.dstack([out_bgr, img[:, :, 3]])
    else:
        out_img = out_bgr

    return {"success": True, "imageUrl": encode_png_data_url(out_img)}


def run_extract_layer(payload):
    """
    Extracts the user-selected Brush/Lasso region into an independent transparent PNG layer
    AND cleanly inpaints the parent image underneath so moving/deleting it causes zero damage.
    """
    img = decode_data_url(payload["imageBase64"])
    if img is None:
        raise ValueError("Invalid source image.")

    has_alpha = img.ndim == 3 and img.shape[2] == 4
    bgr = img[:, :, :3].copy() if has_alpha else img.copy()
    h, w = bgr.shape[:2]

    mask = _decode_mask_aligned(payload["maskBase64"], h, w)
    _, bin_mask = cv2.threshold(mask, 24, 255, cv2.THRESH_BINARY)
    ys, xs = np.where(bin_mask > 0)
    if ys.size == 0:
        raise ValueError("Selection mask is empty.")

    x1 = max(0, int(xs.min()) - 2)
    y1 = max(0, int(ys.min()) - 2)
    x2 = min(w, int(xs.max()) + 3)
    y2 = min(h, int(ys.max()) + 3)
    bw = max(1, x2 - x1)
    bh = max(1, y2 - y1)

    # Cutout PNG with soft edge alpha inside crop box
    crop_bgr = bgr[y1:y2, x1:x2]
    crop_mask = bin_mask[y1:y2, x1:x2]
    crop_alpha = cv2.GaussianBlur(crop_mask, (3, 3), 0)
    if has_alpha:
        crop_alpha = np.minimum(crop_alpha, img[y1:y2, x1:x2, 3])
    layer_bgra = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2BGRA)
    layer_bgra[:, :, 3] = crop_alpha

    # Heal background cleanly behind extracted object
    dilated = cv2.dilate(bin_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)), iterations=1)
    mask_area_ratio = float(np.count_nonzero(dilated)) / max(1.0, float(h * w))
    radius = 8 if mask_area_ratio > 0.025 else 5
    inpainted = cv2.inpaint(bgr, dilated, inpaintRadius=radius, flags=cv2.INPAINT_TELEA)
    bg_clean = bgr.copy()
    bg_clean[dilated > 0] = inpainted[dilated > 0]

    if has_alpha:
        bg_out = np.dstack([bg_clean, img[:, :, 3]])
    else:
        bg_out = bg_clean

    return {
        "success": True,
        "layerImageUrl": encode_png_data_url(layer_bgra),
        "cleanedBaseImageUrl": encode_png_data_url(bg_out),
        "bounds": {"left": x1, "top": y1, "width": bw, "height": bh}
    }


def run_local_upscale(payload):
    img = decode_data_url(payload["imageBase64"])
    if img is None:
        raise ValueError("Invalid image for upscaling.")

    h, w = img.shape[:2]
    upscaled = cv2.resize(img, (w * 2, h * 2), interpolation=cv2.INTER_CUBIC)

    if upscaled.ndim == 3 and upscaled.shape[2] >= 3:
        rgb = upscaled[:, :, :3]
        blurred = cv2.GaussianBlur(rgb, (0, 0), 1.2)
        sharpened = cv2.addWeighted(rgb, 1.25, blurred, -0.25, 0)
        upscaled[:, :, :3] = sharpened

    return {"success": True, "imageUrl": encode_png_data_url(upscaled)}


def main():
    raw = sys.stdin.read()
    payload = json.loads(raw)
    action = payload.get("action")

    if action == "inpaint":
        out = run_mask_inpaint(payload)
    elif action == "recolor":
        out = run_selective_recolor(payload)
    elif action == "extract-layer":
        out = run_extract_layer(payload)
    elif action == "remove-bg":
        out = run_local_remove_bg(payload)
    elif action == "upscale":
        out = run_local_upscale(payload)
    else:
        raise ValueError(f"Unknown action: {action}")

    sys.stdout.write(json.dumps(out))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        sys.stderr.write(str(exc))
        sys.exit(1)
