const { fal } = require("@fal-ai/client");

async function removeTextFromImage(imageUrl, maskUrl) {
    if (!process.env.FAL_KEY) {
        throw new Error("FAL_KEY is not configured.");
    }

    const result = await fal.subscribe(
        "fal-ai/object-removal/mask",
        {
            input: {
                image_url: imageUrl,
                mask_url: maskUrl,
                model: "best_quality",
                mask_expansion: 5,
            },
        }
    );

    if (
        !result ||
        !result.data ||
        !result.data.images ||
        !result.data.images.length
    ) {
        throw new Error(
            "fal.ai did not return a processed image."
        );
    }

    return result.data.images[0].url;
}

module.exports = {
    removeTextFromImage,
};