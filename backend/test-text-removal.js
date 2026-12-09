require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { fal } = require("@fal-ai/client");

async function main() {
    try {
        if (!process.env.FAL_KEY) {
            throw new Error("FAL_KEY is not configured.");
        }

        const imagePath = path.join(
            __dirname,
            "uploads",
            "1790831845675-test-image.jpg"
        );

        if (!fs.existsSync(imagePath)) {
            throw new Error(
                `Image not found: ${imagePath}`
            );
        }

        console.log("Uploading original image...");

        const imageBuffer = fs.readFileSync(imagePath);

        const imageFile = new File(
            [imageBuffer],
            "test-image.jpg",
            {
                type: "image/jpeg",
            }
        );

        const imageUrl =
            await fal.storage.upload(imageFile);

        console.log("Image uploaded.");
        console.log("Starting text removal...");

        const result = await fal.subscribe(
            "fal-ai/image-editing/text-removal",
            {
                input: {
                    image_url: imageUrl,
                },
                logs: true,
                onQueueUpdate: (update) => {
                    if (
                        update.status === "IN_PROGRESS" &&
                        update.logs
                    ) {
                        update.logs.forEach((log) => {
                            console.log(log.message);
                        });
                    }
                },
            }
        );

        const outputUrl =
            result?.data?.images?.[0]?.url;

        if (!outputUrl) {
            throw new Error(
                "fal.ai did not return an output image."
            );
        }

        console.log(
            "Clean image URL received."
        );

        const response =
            await fetch(outputUrl);

        if (!response.ok) {
            throw new Error(
                `Unable to download result: ${response.status}`
            );
        }

        const outputBuffer =
            Buffer.from(
                await response.arrayBuffer()
            );

        const outputPath = path.join(
            __dirname,
            "python",
            "fal-clean-test-image.jpg"
        );

        fs.writeFileSync(
            outputPath,
            outputBuffer
        );

        console.log("");
        console.log(
            "SUCCESS - CLEAN IMAGE CREATED:"
        );
        console.log(outputPath);
        console.log("");
        console.log(
            "Open it with:"
        );
        console.log(
            "start .\\python\\fal-clean-test-image.jpg"
        );
    } catch (error) {
        console.error("");
        console.error(
            "TEXT REMOVAL ERROR:"
        );
        console.error(error);
    }
}

main();