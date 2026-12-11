import sys
import json
import base64
import cv2
import numpy as np


def _load_bgr(image_path):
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


def _encode_png(bgra):
    ok, buf = cv2.imencode(".png", bgra)
    if not ok:
        return ""
    return "data:image/png;base64," + base64.b64encode(buf).decode("utf-8")


def _extract_word_boxes_for_region(img_bgr, reg):
    """
    Given a semantic text block (left, top, width, height, text, lineCount),
    uses real ink contrast projections to detect horizontal text lines inside the block
    and splits each line cleanly into individual clickable word boxes.
    """
    h, w = img_bgr.shape[:2]
    rx = max(0, min(w - 2, int(reg.get("left", 0))))
    ry = max(0, min(h - 2, int(reg.get("top", 0))))
    rw = max(4, min(w - rx, int(reg.get("width", 10))))
    rh = max(4, min(h - ry, int(reg.get("height", 10))))
    text = (reg.get("text") or "").strip()
    all_words = [tok for tok in text.split() if tok]
    if not all_words:
        return [], []

    crop = img_bgr[ry:ry + rh, rx:rx + rw]
    lab = cv2.cvtColor(crop, cv2.COLOR_BGR2LAB).astype(np.float32)
    border_pixels = []
    if ry > 1:
        border_pixels.append(img_bgr[max(0, ry - 2):ry, rx:rx + rw].reshape(-1, 3))
    if ry + rh + 2 <= h:
        border_pixels.append(img_bgr[ry + rh:min(h, ry + rh + 2), rx:rx + rw].reshape(-1, 3))
    if border_pixels:
        bg_bgr = np.median(np.concatenate(border_pixels, axis=0), axis=0)
    else:
        bg_bgr = np.median(crop.reshape(-1, 3), axis=0)
    bg_lab = cv2.cvtColor(np.uint8([[bg_bgr]]), cv2.COLOR_BGR2LAB).astype(np.float32)[0, 0]

    ink_dist = np.linalg.norm(lab - bg_lab[None, None, :], axis=2)
    ink_mask = (ink_dist > 18.0).astype(np.uint8)

    # Project horizontally to find real visual text rows inside the block
    row_sum = ink_mask.sum(axis=1)
    active_rows = row_sum > max(1, int(rw * 0.02))
    detected_rows = []
    in_row = False
    r_start = 0
    for y in range(rh):
        if active_rows[y] and not in_row:
            in_row = True
            r_start = y
        elif not active_rows[y] and in_row:
            in_row = False
            if y - r_start >= 4:
                detected_rows.append((r_start, y))
    if in_row and (rh - r_start) >= 4:
        detected_rows.append((r_start, rh))

    expected_lines = max(1, len(reg.get("lines") or []) or int(reg.get("lineCount") or 1))
    if len(detected_rows) == 0 or abs(len(detected_rows) - expected_lines) > max(2, expected_lines // 2):
        # Fallback to clean even horizontal rows when ink projection merges tight rows
        row_h = rh / float(expected_lines)
        detected_rows = [
            (int(round(i * row_h)), int(round((i + 1) * row_h)))
            for i in range(expected_lines)
        ]

    raw_text = (reg.get("rawText") or reg.get("text") or "").strip()
    explicit_lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    n_rows = len(detected_rows)
    use_explicit_lines = len(explicit_lines) == n_rows and n_rows > 1

    # Assign words cleanly across detected rows
    row_ink_spans = []
    for y1, y2 in detected_rows:
        sub = ink_mask[y1:y2, :]
        col_active = np.where(sub.sum(axis=0) > 0)[0]
        if col_active.size > 0:
            x1 = int(col_active[0])
            x2 = int(col_active[-1]) + 1
        else:
            x1, x2 = 0, rw
        row_ink_spans.append((x1, max(x1 + 4, x2)))

    total_span_chars = sum(max(1, x2 - x1) for x1, x2 in row_ink_spans)
    total_text_chars = sum(len(wd) + 1 for wd in all_words)

    lines_out = []
    words_out = []
    word_cursor = 0

    for r_idx, (y1, y2) in enumerate(detected_rows):
        x1, x2 = row_ink_spans[r_idx]
        span_w = max(4, x2 - x1)
        if use_explicit_lines:
            row_words = [t for t in explicit_lines[r_idx].split() if t]
        elif r_idx == n_rows - 1:
            row_words = all_words[word_cursor:]
        else:
            target_chars = max(1, int(round((span_w / max(1.0, float(total_span_chars))) * total_text_chars)))
            row_words = []
            acc = 0
            while word_cursor < len(all_words):
                w_tok = all_words[word_cursor]
                if row_words and (acc + len(w_tok) * 0.5) > target_chars:
                    break
                row_words.append(w_tok)
                acc += len(w_tok) + 1
                word_cursor += 1
                if (len(all_words) - word_cursor) <= (n_rows - r_idx - 1):
                    break

        if not row_words:
            continue

        row_text = " ".join(row_words)
        abs_top = ry + y1
        abs_h = max(6, y2 - y1)
        lines_out.append({
            "text": row_text,
            "left": rx + x1,
            "top": abs_top,
            "width": span_w,
            "height": abs_h,
        })

        # Split each row cleanly into individual words with subtle non-overlapping horizontal gaps
        sub_mask = ink_mask[y1:y2, x1:x2]
        col_sums = sub_mask.sum(axis=0)
        ink_segs = []
        in_seg = False
        s_x = 0
        gap_count = 0
        for cx in range(span_w):
            if col_sums[cx] > 0:
                if not in_seg:
                    in_seg = True
                    s_x = cx
                gap_count = 0
            else:
                if in_seg:
                    gap_count += 1
                    if gap_count >= 2:
                        ink_segs.append((s_x, cx - gap_count + 1))
                        in_seg = False
        if in_seg:
            ink_segs.append((s_x, span_w))

        if len(ink_segs) == len(row_words):
            for wi, tok in enumerate(row_words):
                sx1, sx2 = ink_segs[wi]
                words_out.append({
                    "text": tok,
                    "left": rx + x1 + sx1,
                    "top": abs_top,
                    "width": max(4, sx2 - sx1),
                    "height": abs_h,
                })
        else:
            row_chars = sum(len(tok) + 0.55 for tok in row_words)
            cur_x = float(rx + x1)
            for wi, tok in enumerate(row_words):
                raw_share = (len(tok) / max(1.0, row_chars)) * span_w
                w_left = int(round(cur_x))
                w_width = max(4, int(round(raw_share)) - 1)
                words_out.append({
                    "text": tok,
                    "left": w_left,
                    "top": abs_top,
                    "width": min(rx + x2 - w_left, w_width) if w_left < rx + x2 else w_width,
                    "height": abs_h,
                })
                cur_x += ((len(tok) + 0.55) / max(1.0, row_chars)) * span_w

    return lines_out, words_out


def main():
    action = sys.argv[1]
    image_path = sys.argv[2]
    img = _load_bgr(image_path)
    h, w = img.shape[:2]

    if action == "dims":
        print(json.dumps({"width": w, "height": h}))
        return

    if action == "refine_layout":
        payload_path = sys.argv[3]
        with open(payload_path, "r", encoding="utf-8") as f:
            payload = json.load(f)

        refined_regions = []
        for reg in payload.get("regions", []):
            lines_out, words_out = _extract_word_boxes_for_region(img, reg)
            reg_copy = dict(reg)
            if lines_out:
                reg_copy["lines"] = lines_out
            if words_out:
                reg_copy["words"] = words_out
            refined_regions.append(reg_copy)

        out_objs = []
        for idx, obj in enumerate(payload.get("objects", [])):
            bx = max(0, min(w - 2, int(obj.get("left", 0))))
            by = max(0, min(h - 2, int(obj.get("top", 0))))
            bw = max(4, min(w - bx, int(obj.get("width", 10))))
            bh = max(4, min(h - by, int(obj.get("height", 10))))
            crop = img[by:by + bh, bx:bx + bw]
            bgra = cv2.cvtColor(crop, cv2.COLOR_BGR2BGRA)
            ch, cw = crop.shape[:2]
            if ch >= 8 and cw >= 8:
                lab = cv2.cvtColor(crop, cv2.COLOR_BGR2LAB).astype(np.float32)
                border = np.concatenate([
                    lab[0, :, :], lab[-1, :, :], lab[:, 0, :], lab[:, -1, :]
                ], axis=0)
                b_med = np.median(border, axis=0)
                dist = np.linalg.norm(lab - b_med[None, None, :], axis=2)
                fg = (dist > 14).astype(np.uint8) * 255
                fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
                contours, _ = cv2.findContours(fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
                filled = np.zeros_like(fg)
                cv2.drawContours(filled, contours, -1, 255, thickness=-1)
                if np.count_nonzero(filled) > cw * ch * 0.15:
                    bgra[:, :, 3] = filled

            out_objs.append({
                "id": obj.get("id", f"obj-{idx + 1}"),
                "name": obj.get("name", f"Object {idx + 1}"),
                "type": obj.get("type", "graphic"),
                "left": bx,
                "top": by,
                "width": bw,
                "height": bh,
                "previewSrc": _encode_png(bgra),
            })

        print(json.dumps({"width": w, "height": h, "regions": refined_regions, "objects": out_objs}))
        return

    if action == "crop_objects":
        objs_json_path = sys.argv[3]
        with open(objs_json_path, "r", encoding="utf-8") as f:
            raw_objs = json.load(f)

        out = []
        for idx, obj in enumerate(raw_objs):
            bx = max(0, min(w - 2, int(obj.get("left", 0))))
            by = max(0, min(h - 2, int(obj.get("top", 0))))
            bw = max(4, min(w - bx, int(obj.get("width", 10))))
            bh = max(4, min(h - by, int(obj.get("height", 10))))
            crop = img[by:by + bh, bx:bx + bw]
            bgra = cv2.cvtColor(crop, cv2.COLOR_BGR2BGRA)
            ch, cw = crop.shape[:2]
            if ch >= 8 and cw >= 8:
                lab = cv2.cvtColor(crop, cv2.COLOR_BGR2LAB).astype(np.float32)
                border = np.concatenate([
                    lab[0, :, :], lab[-1, :, :], lab[:, 0, :], lab[:, -1, :]
                ], axis=0)
                b_med = np.median(border, axis=0)
                dist = np.linalg.norm(lab - b_med[None, None, :], axis=2)
                fg = (dist > 14).astype(np.uint8) * 255
                fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
                contours, _ = cv2.findContours(fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
                filled = np.zeros_like(fg)
                cv2.drawContours(filled, contours, -1, 255, thickness=-1)
                if np.count_nonzero(filled) > cw * ch * 0.15:
                    bgra[:, :, 3] = filled

            out.append({
                "id": obj.get("id", f"obj-{idx + 1}"),
                "name": obj.get("name", f"Object {idx + 1}"),
                "type": obj.get("type", "graphic"),
                "left": bx,
                "top": by,
                "width": bw,
                "height": bh,
                "previewSrc": _encode_png(bgra),
            })

        print(json.dumps({"width": w, "height": h, "objects": out}))


if __name__ == "__main__":
    main()
