import json
import sys
import statistics


INVALID_ICON_READS = {
    "olo", "elo", "eo", "ole", "0le", "ol0", "0l0",
    "o/o", "0/0", "o/0", "0/o", "%/", "/%", "0%", "o%", "%0", "%o", "/o", "o/"
}


def _is_valid_raw_region(region):
    text = (region.get("text") or "").strip()
    confidence = float(region.get("confidence", 0))
    if not text or confidence < 38:
        return False

    alnum_chars = sum(1 for c in text if c.isalnum())
    if alnum_chars == 0:
        return False

    low = text.lower()
    if low in INVALID_ICON_READS:
        return False
    if len(text) == 1 and text in {"0", "o", "O", "%", "/", "\\", "|"}:
        return False
    if "%" in text and not any(c in "123456789" for c in text):
        return False
    if len(text) == 1 and confidence < 85:
        return False
    if len(text) <= 2 and not any(c.isdigit() for c in text) and "%" not in text and confidence < 62:
        return False
    return True


def _merge_horizontal_line_fragments(regions, img_w=1080):
    """
    Reconstructs complete single lines when EasyOCR breaks one visual line into
    adjacent words/fragments. Strictly keeps distinct columns apart.
    """
    if not regions:
        return []

    ordered = sorted(regions, key=lambda r: (r["top"] + r["height"] * 0.5, r["left"]))
    lines = []

    for frag in ordered:
        f_cy = frag["top"] + frag["height"] * 0.5
        f_h = max(6.0, float(frag["height"]))
        merged = False

        for line in reversed(lines):
            l_cy = line["top"] + line["height"] * 0.5
            l_h = max(6.0, float(line["height"]))
            avg_h = (f_h + l_h) * 0.5

            v_overlap = max(0, min(frag["top"] + frag["height"], line["top"] + line["height"]) - max(frag["top"], line["top"]))
            if abs(f_cy - l_cy) > avg_h * 0.50 and v_overlap < min(f_h, l_h) * 0.45:
                continue

            # Keep larger heading text separate from smaller column subheadings/text
            if min(f_h, l_h) / max(f_h, l_h) < 0.72:
                continue

            if bool(frag.get("isDarkBg", False)) != bool(line.get("isDarkBg", False)):
                continue

            line_right = line["left"] + line["width"]
            frag_right = frag["left"] + frag["width"]
            h_gap = max(frag["left"] - line_right, line["left"] - fragRight if False else line["left"] - frag_right)
            if h_gap <= min(avg_h * 1.15, img_w * 0.06):
                parts = sorted(line["_fragments"] + [frag], key=lambda x: x["left"])
                new_left = min(p["left"] for p in parts)
                new_top = min(p["top"] for p in parts)
                new_right = max(p["left"] + p["width"] for p in parts)
                new_bottom = max(p["top"] + p["height"] for p in parts)
                line["_fragments"] = parts
                line["text"] = " ".join(p["text"] for p in parts)
                line["left"] = int(new_left)
                line["top"] = int(new_top)
                line["width"] = int(new_right - new_left)
                line["height"] = int(new_bottom - new_top)
                line["polygon"] = None
                line["confidence"] = round(sum(p["confidence"] for p in parts) / len(parts), 2)
                merged = True
                break

        if not merged:
            lines.append({
                "text": frag["text"],
                "confidence": frag["confidence"],
                "left": int(frag["left"]),
                "top": int(frag["top"]),
                "width": int(frag["width"]),
                "height": int(frag["height"]),
                "polygon": frag.get("polygon"),
                "isDarkBg": bool(frag.get("isDarkBg", False)),
                "bgColor": frag.get("bgColor", "#ffffff"),
                "bgLuminance": float(frag.get("bgLuminance", 245.0)),
                "_fragments": [frag],
            })

    for line in lines:
        line["words"] = []
        for p in line.get("_fragments", []):
            toks = [t for t in (p.get("text") or "").split() if t]
            if len(toks) <= 1:
                line["words"].append({
                    "text": p["text"].strip(),
                    "left": int(p["left"]),
                    "top": int(p["top"]),
                    "width": int(p["width"]),
                    "height": int(p["height"]),
                })
            else:
                ch_sum = sum(len(t) + 0.45 for t in toks)
                cx = float(p["left"])
                for t in toks:
                    sw = max(6, int(round((len(t) / max(1.0, ch_sum)) * p["width"])))
                    line["words"].append({
                        "text": t,
                        "left": int(round(cx)),
                        "top": int(p["top"]),
                        "width": sw,
                        "height": int(p["height"]),
                    })
                    cx += ((len(t) + 0.45) / max(1.0, ch_sum)) * p["width"]
        line.pop("_fragments", None)

    return lines


def _compute_median_line_height(lines):
    heights = [l["height"] for l in lines if l["height"] >= 8]
    if not heights:
        return 18.0
    return float(statistics.median(heights))


def _is_large_display_heading(line, body_h, img_h):
    """Only true prominent titles stay frozen out of paragraph merging."""
    txt = line["text"].strip()
    h = float(line["height"])
    words = txt.split()
    return h >= max(body_h * 1.38, img_h * 0.065) and len(words) <= 10


def _merge_lines_into_semantic_blocks(lines, img_w, img_h):
    """
    Groups consecutive lines belonging to the same paragraph/body section into
    a single whole editable block, while keeping distinct headings, subheadings,
    and cards strictly separate.
    """
    if not lines:
        return []

    body_h = _compute_median_line_height(lines)
    ordered = sorted(lines, key=lambda l: (l["top"], l["left"]))
    blocks = []

    for line in ordered:
        l_h = float(line["height"])
        l_is_display_heading = _is_large_display_heading(line, body_h, img_h)
        best_idx = -1
        best_gap = 1e9

        for idx, blk in enumerate(blocks):
            if blk["_isDisplayHeading"] or l_is_display_heading:
                continue

            last_line = blk["lines"][-1]
            prev_h = float(statistics.median([x["height"] for x in blk["lines"]]))
            avg_h = (prev_h + l_h) * 0.5

            # Background polarity and luminance check (never merge dark green card text with light card text!)
            if bool(line.get("isDarkBg", False)) != bool(blk.get("isDarkBg", False)):
                continue
            if abs(float(line.get("bgLuminance", 245)) - float(blk.get("bgLuminance", 245))) > 42.0:
                continue

            # Compatible font height within the same paragraph (keep prominent stat numbers like "80%" as subheadings)
            if min(prev_h, l_h) / max(prev_h, l_h) < 0.65:
                continue

            # Tight vertical line spacing inside a paragraph vs subheading->body divider gap
            v_gap = line["top"] - (last_line["top"] + last_line["height"])
            if v_gap < -avg_h * 0.40 or v_gap > avg_h * 0.85:
                continue

            # Column alignment check (never merge across columns)
            blk_right = blk["left"] + blk["width"]
            line_right = line["left"] + line["width"]
            h_overlap = max(0, min(blk_right, line_right) - max(blk["left"], line["left"]))
            min_w = max(1, min(blk["width"], line["width"]))
            left_diff = abs(line["left"] - blk["left"])
            if h_overlap < min_w * 0.25 and left_diff > avg_h * 2.5:
                continue
            if left_diff > max(blk["width"], img_w * 0.28) * 0.72:
                continue

            if v_gap < best_gap:
                best_gap = v_gap
                best_idx = idx

        if best_idx >= 0:
            blk = blocks[best_idx]
            blk["lines"].append(line)
            blk["text"] = " ".join(item["text"] for item in blk["lines"])
            new_left = min(blk["left"], line["left"])
            new_top = min(blk["top"], line["top"])
            new_right = max(blk["left"] + blk["width"], line["left"] + line["width"])
            new_bottom = max(blk["top"] + blk["height"], line["top"] + line["height"])
            blk["left"] = int(new_left)
            blk["top"] = int(new_top)
            blk["width"] = int(new_right - new_left)
            blk["height"] = int(new_bottom - new_top)
            blk["lineHeightPx"] = round(float(statistics.median([x["height"] for x in blk["lines"]])), 1)
            blk["confidence"] = round(sum(x["confidence"] for x in blk["lines"]) / len(blk["lines"]), 2)
            blk["words"] = [w_item for ln in blk["lines"] for w_item in ln.get("words", [])]
        else:
            blocks.append({
                "text": line["text"],
                "confidence": line["confidence"],
                "left": int(line["left"]),
                "top": int(line["top"]),
                "width": int(line["width"]),
                "height": int(line["height"]),
                "lineHeightPx": float(line["height"]),
                "polygon": line.get("polygon"),
                "isDarkBg": bool(line.get("isDarkBg", False)),
                "bgColor": line.get("bgColor", "#ffffff"),
                "bgLuminance": float(line.get("bgLuminance", 245.0)),
                "lines": [line],
                "words": list(line.get("words", [])),
                "_isDisplayHeading": l_is_display_heading,
            })

    if not blocks:
        return []

    line_heights = sorted([b["lineHeightPx"] for b in blocks])
    median_line_h = float(statistics.median(line_heights)) if line_heights else 16.0
    max_line_h = max(line_heights) if line_heights else median_line_h

    # Classify strictly: Headings -> Subheadings (titles above sections) -> Body Content
    for blk in blocks:
        n_lines = len(blk["lines"])
        words = blk["text"].strip().split()
        lh = blk["lineHeightPx"]

        has_body_below_same_col = any(
            other is not blk
            and len(other["lines"]) >= 2
            and other["top"] > blk["top"]
            and abs(other["left"] - blk["left"]) < max(other["width"], blk["width"], img_w * 0.25) * 0.55
            for other in blocks
        )

        is_callout_stat = (
            n_lines == 1
            and len(words) <= 2
            and any(c.isdigit() for c in blk["text"])
            and lh >= median_line_h * 1.12
        )
        if n_lines <= 2 and lh >= max(max_line_h * 0.80, median_line_h * 1.40) and len(words) <= 10 and not is_callout_stat:
            blk["role"] = "heading"
        elif is_callout_stat or (
            n_lines == 1
            and 2 <= len(words) <= 9
            and not blk["text"].strip().endswith(".")
            and (lh >= median_line_h * 1.18 or has_body_below_same_col)
        ):
            blk["role"] = "subheading"
        else:
            blk["role"] = "body"

        blk.pop("_isDisplayHeading", None)

    if not any(b["role"] == "heading" for b in blocks):
        top_single = [b for b in blocks if len(b["lines"]) <= 2]
        if top_single:
            primary = max(top_single, key=lambda b: (b["lineHeightPx"], -b["top"]))
            primary["role"] = "heading"

    role_priority = {"heading": 0, "subheading": 1, "body": 2}
    blocks.sort(key=lambda b: (
        role_priority.get(b["role"], 3),
        0 if (b["left"] + b["width"] * 0.5) < (img_w * 0.45) else 1,
        b["top"],
        b["left"]
    ))

    h_count = 0
    sub_count = 0
    body_count = 0
    total_headings = sum(1 for b in blocks if b["role"] == "heading")

    for index, blk in enumerate(blocks):
        blk["id"] = index
        if blk["role"] == "heading":
            h_count += 1
            blk["roleLabel"] = "Heading" if total_headings == 1 else f"Heading {h_count}"
        elif blk["role"] == "subheading":
            sub_count += 1
            blk["roleLabel"] = f"Subheading {sub_count}"
        else:
            body_count += 1
            blk["roleLabel"] = f"Body Content {body_count}"

    return blocks


def clean_ocr(input_path, output_path):
    with open(input_path, "r", encoding="utf-8") as file:
        data = json.load(file)

    raw_regions = data.get("regions", [])
    img_w = int(data.get("imageWidth") or 1080)
    img_h = int(data.get("imageHeight") or 720)

    valid_raw = [r for r in raw_regions if _is_valid_raw_region(r)]
    merged_lines = _merge_horizontal_line_fragments(valid_raw, img_w)
    semantic_blocks = _merge_lines_into_semantic_blocks(merged_lines, img_w, img_h)

    output = {
        "imageWidth": img_w,
        "imageHeight": img_h,
        "text": "\n\n".join(blk["text"] for blk in semantic_blocks),
        "regions": semantic_blocks,
        "objects": data.get("objects", []),
    }

    with open(output_path, "w", encoding="utf-8") as file:
        json.dump(output, file, indent=2, ensure_ascii=False)

    print("CLEAN OCR CREATED")
    print("ORIGINAL REGIONS:", len(raw_regions))
    print("MERGED LINES:", len(merged_lines))
    print("SEMANTIC BLOCKS:", len(semantic_blocks))
    print("VISUAL OBJECTS:", len(output["objects"]))
    print("SAVED:", output_path)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("Usage: python clean_ocr.py <input_json> <output_json>")
        sys.exit(1)

    clean_ocr(sys.argv[1], sys.argv[2])
