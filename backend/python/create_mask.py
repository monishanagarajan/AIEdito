import sys
import json
import cv2
import numpy as np


def get_text_mask_from_roi(roi):
    """
    Try to detect only the text strokes inside an OCR word box.
    The whole OCR rectangle is NOT marked as text.
    """

    if roi.size == 0:
        return np.zeros(
            roi.shape[:2],
            dtype=np.uint8
        )

    gray = cv2.cvtColor(
        roi,
        cv2.COLOR_BGR2GRAY
    )

    # Small blur reduces tiny image noise.
    gray = cv2.GaussianBlur(
        gray,
        (3, 3),
        0
    )

    # Detect darker text on lighter background.
    dark_text = cv2.adaptiveThreshold(
        gray,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY_INV,
        11,
        5
    )

    # Detect lighter text on darker background.
    light_text = cv2.adaptiveThreshold(
        gray,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        11,
        5
    )

    # Keep only reasonably small connected components.
    def clean_components(binary):
        num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(
            binary,
            connectivity=8
        )

        result = np.zeros_like(binary)

        roi_height, roi_width = binary.shape

        for label in range(1, num_labels):
            x = stats[label, cv2.CC_STAT_LEFT]
            y = stats[label, cv2.CC_STAT_TOP]
            w = stats[label, cv2.CC_STAT_WIDTH]
            h = stats[label, cv2.CC_STAT_HEIGHT]
            area = stats[label, cv2.CC_STAT_AREA]

            # Ignore extremely tiny noise.
            if area < 2:
                continue

            # Ignore a component that occupies almost the
            # whole OCR box. That is probably background.
            if (
                w >= roi_width * 0.95
                and h >= roi_height * 0.95
            ):
                continue

            # Ignore huge background-like regions.
            if area > roi_width * roi_height * 0.65:
                continue

            # Text characters generally have useful height.
            if h < 2:
                continue

            result[labels == label] = 255

        return result

    dark_clean = clean_components(
        dark_text
    )

    light_clean = clean_components(
        light_text
    )

    # Pick the version containing fewer pixels.
    # This helps avoid marking the entire background.
    dark_count = cv2.countNonZero(
        dark_clean
    )

    light_count = cv2.countNonZero(
        light_clean
    )

    if dark_count == 0 and light_count == 0:
        return np.zeros(
            gray.shape,
            dtype=np.uint8
        )

    if dark_count == 0:
        selected = light_clean

    elif light_count == 0:
        selected = dark_clean

    else:
        selected = (
            dark_clean
            if dark_count <= light_count
            else light_clean
        )

    # Slight dilation makes sure the complete character stroke
    # is covered during inpainting.
    kernel = cv2.getStructuringElement(
        cv2.MORPH_ELLIPSE,
        (2, 2)
    )

    selected = cv2.dilate(
        selected,
        kernel,
        iterations=1
    )

    return selected


def create_mask(
    image_path,
    ocr_json_path,
    output_path
):
    image = cv2.imread(
        image_path,
        cv2.IMREAD_COLOR
    )

    if image is None:
        raise ValueError(
            f"Cannot read image: {image_path}"
        )

    with open(
        ocr_json_path,
        "r",
        encoding="utf-8"
    ) as file:
        ocr_data = json.load(file)

    words = ocr_data.get(
        "words",
        []
    )

    height, width = image.shape[:2]

    mask = np.zeros(
        (height, width),
        dtype=np.uint8
    )

    processed = 0

    for word in words:

        try:
            left = int(
                float(
                    word.get(
                        "left",
                        0
                    )
                )
            )

            top = int(
                float(
                    word.get(
                        "top",
                        0
                    )
                )
            )

            word_width = int(
                float(
                    word.get(
                        "width",
                        0
                    )
                )
            )

            word_height = int(
                float(
                    word.get(
                        "height",
                        0
                    )
                )
            )

            confidence = float(
                word.get(
                    "confidence",
                    0
                )
            )

            if (
                word_width <= 0
                or word_height <= 0
            ):
                continue

            # Ignore completely unreliable OCR boxes.
            if confidence < 25:
                continue

            # Very small padding.
            padding_x = max(
                1,
                int(word_width * 0.08)
            )

            padding_y = max(
                1,
                int(word_height * 0.20)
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
                width,
                left + word_width + padding_x
            )

            y2 = min(
                height,
                top + word_height + padding_y
            )

            if x2 <= x1 or y2 <= y1:
                continue

            roi = image[
                y1:y2,
                x1:x2
            ]

            roi_mask = get_text_mask_from_roi(
                roi
            )

            if roi_mask.size == 0:
                continue

            # Add only the detected text pixels
            # to the final image mask.
            current_area = mask[
                y1:y2,
                x1:x2
            ]

            mask[
                y1:y2,
                x1:x2
            ] = cv2.bitwise_or(
                current_area,
                roi_mask
            )

            processed += 1

        except (
            TypeError,
            ValueError,
            KeyError
        ):
            continue

    success = cv2.imwrite(
        output_path,
        mask
    )

    if not success:
        raise RuntimeError(
            "Could not save the mask image."
        )

    print(
        "PRECISE MASK CREATED"
    )

    print(
        "OCR WORDS FOUND:",
        len(words)
    )

    print(
        "OCR REGIONS PROCESSED:",
        processed
    )

    print(
        "MASK SAVED:",
        output_path
    )


if __name__ == "__main__":

    if len(sys.argv) != 4:

        print(
            "Usage:"
        )

        print(
            "python create_mask.py "
            "<image> "
            "<ocr_json> "
            "<output_mask>"
        )

        sys.exit(1)

    create_mask(
        sys.argv[1],
        sys.argv[2],
        sys.argv[3]
    )