import sys
import json
import cv2
import numpy as np
from pathlib import Path


def create_text_mask(image_shape, words):
    """
    Create a mask covering OCR-detected text areas.
    """

    height, width = image_shape[:2]

    mask = np.zeros(
        (height, width),
        dtype=np.uint8
    )

    for word in words:
        try:
            left = int(float(word.get("left", 0)))
            top = int(float(word.get("top", 0)))
            word_width = int(float(word.get("width", 0)))
            word_height = int(float(word.get("height", 0)))

            if word_width <= 0 or word_height <= 0:
                continue

            # Small padding around each OCR box.
            padding_x = max(
                2,
                int(word_width * 0.10)
            )

            padding_y = max(
                2,
                int(word_height * 0.30)
            )

            x1 = max(
                0,
                left - padding_x
            )

            y1 = max(
                0,
                top - padding_y
            )

            x2 = min(
                width - 1,
                left + word_width + padding_x
            )

            y2 = min(
                height - 1,
                top + word_height + padding_y
            )

            cv2.rectangle(
                mask,
                (x1, y1),
                (x2, y2),
                255,
                -1
            )

        except (TypeError, ValueError):
            continue

    return mask


def remove_text(image_path, ocr_json_path, output_path):
    """
    Remove OCR-detected text from the image using OpenCV inpainting.
    """

    image_path = Path(image_path)
    ocr_json_path = Path(ocr_json_path)
    output_path = Path(output_path)

    if not image_path.exists():
        raise FileNotFoundError(
            f"Image not found: {image_path}"
        )

    if not ocr_json_path.exists():
        raise FileNotFoundError(
            f"OCR JSON not found: {ocr_json_path}"
        )

    image = cv2.imread(
        str(image_path),
        cv2.IMREAD_COLOR
    )

    if image is None:
        raise ValueError(
            f"Unable to read image: {image_path}"
        )

    with open(
        ocr_json_path,
        "r",
        encoding="utf-8"
    ) as file:
        ocr_data = json.load(file)

    words = ocr_data.get("words", [])

    if not isinstance(words, list):
        raise ValueError(
            "OCR JSON must contain a 'words' array."
        )

    mask = create_text_mask(
        image.shape,
        words
    )

    # TELEA is a practical first inpainting method.
    cleaned_image = cv2.inpaint(
        image,
        mask,
        3,
        cv2.INPAINT_TELEA
    )

    output_path.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    success = cv2.imwrite(
        str(output_path),
        cleaned_image
    )

    if not success:
        raise RuntimeError(
            f"Unable to save output image: {output_path}"
        )

    print(
        json.dumps(
            {
                "success": True,
                "message": "Text removed successfully.",
                "output": str(output_path),
                "wordsProcessed": len(words)
            }
        )
    )


def main():
    if len(sys.argv) != 4:
        print(
            json.dumps(
                {
                    "success": False,
                    "message": (
                        "Usage: "
                        "python remove_text.py "
                        "<image> <ocr_json> <output>"
                    )
                }
            )
        )
        sys.exit(1)

    image_path = sys.argv[1]
    ocr_json_path = sys.argv[2]
    output_path = sys.argv[3]

    try:
        remove_text(
            image_path,
            ocr_json_path,
            output_path
        )

    except Exception as error:
        print(
            json.dumps(
                {
                    "success": False,
                    "message": str(error)
                }
            )
        )
        sys.exit(1)


if __name__ == "__main__":
    main()