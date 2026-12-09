import json
import sys


def clean_ocr(input_path, output_path):
    with open(
        input_path,
        "r",
        encoding="utf-8"
    ) as file:
        data = json.load(file)

    regions = data.get("regions", [])

    cleaned = []

    for region in regions:
        text = region.get("text", "").strip()
        confidence = float(
            region.get("confidence", 0)
        )

        if not text:
            continue

        # Remove extremely unreliable OCR results.
        if confidence < 45:
            continue

        # Remove single-character or short decorative icon false positives (e.g., % icons misread as "olo", "eo", "0le")
        alnum_chars = sum(1 for c in text if c.isalnum())
        if alnum_chars == 0:
            continue
        if len(text) == 1 and confidence < 85:
            continue
        if len(text) <= 3 and not any(c.isdigit() for c in text) and "%" not in text and confidence < 68:
            continue
        if len(text) <= 3 and ("0l" in text.lower() or text.lower() in {"olo", "eo", "ole", "o0", "oo", "o/o", "0/0", "o/0", "0/o", "%/"}) and confidence < 92:
            continue

        cleaned.append(region)

    # Sort from top to bottom, then left to right.
    cleaned.sort(
        key=lambda item: (
            item.get("top", 0),
            item.get("left", 0)
        )
    )

    # Give the remaining regions new IDs.
    for index, region in enumerate(cleaned):
        region["id"] = index

    output = {
        "text": "\n".join(
            region["text"]
            for region in cleaned
        ),
        "regions": cleaned
    }

    with open(
        output_path,
        "w",
        encoding="utf-8"
    ) as file:
        json.dump(
            output,
            file,
            indent=2,
            ensure_ascii=False
        )

    print("CLEAN OCR CREATED")
    print("ORIGINAL REGIONS:", len(regions))
    print("CLEAN REGIONS:", len(cleaned))
    print("SAVED:", output_path)


if __name__ == "__main__":

    if len(sys.argv) != 3:
        print(
            "Usage: python clean_ocr.py "
            "<input_json> <output_json>"
        )
        sys.exit(1)

    clean_ocr(
        sys.argv[1],
        sys.argv[2]
    )