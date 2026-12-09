import os
import sys

BASE_OCR_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.easyocr-models"))
MODEL_DIR = BASE_OCR_DIR
USER_NETWORK_DIR = os.path.join(BASE_OCR_DIR, "user_network")
os.makedirs(MODEL_DIR, exist_ok=True)
os.makedirs(USER_NETWORK_DIR, exist_ok=True)
os.environ["EASYOCR_MODULE_PATH"] = BASE_OCR_DIR

import json
import easyocr


def detect_text(image_path, output_path):
    print("Starting EasyOCR...")

    reader = easyocr.Reader(
        ["en"],
        gpu=False,
        model_storage_directory=MODEL_DIR,
        user_network_directory=USER_NETWORK_DIR
    )

    print("Reading image...")

    results = reader.readtext(
        image_path
    )

    text_regions = []

    for index, result in enumerate(results):

        box, text, confidence = result

        text = text.strip()

        if not text:
            continue

        points = []

        for point in box:
            points.append([
                int(point[0]),
                int(point[1])
            ])

        left = min(
            point[0]
            for point in points
        )

        top = min(
            point[1]
            for point in points
        )

        right = max(
            point[0]
            for point in points
        )

        bottom = max(
            point[1]
            for point in points
        )

        width = right - left
        height = bottom - top

        text_regions.append({
            "id": index,
            "text": text,
            "confidence": round(
                float(confidence) * 100,
                2
            ),
            "left": left,
            "top": top,
            "width": width,
            "height": height,
            "polygon": points
        })

    data = {
        "text": "\n".join(
            item["text"]
            for item in text_regions
        ),
        "regions": text_regions
    }

    with open(
        output_path,
        "w",
        encoding="utf-8"
    ) as file:
        json.dump(
            data,
            file,
            indent=2,
            ensure_ascii=False
        )

    print("")
    print(
        "EASYOCR SUCCESS"
    )
    print(
        "TEXT REGIONS:",
        len(text_regions)
    )
    print(
        "JSON SAVED:",
        output_path
    )


if __name__ == "__main__":

    if len(sys.argv) != 3:
        print(
            "Usage:"
        )
        print(
            "python easyocr_detect.py "
            "<image> <output_json>"
        )
        sys.exit(1)

    detect_text(
        sys.argv[1],
        sys.argv[2]
    )