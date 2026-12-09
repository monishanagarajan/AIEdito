const express = require("express");
const router = express.Router();
const path = require("path");
const fs = require("fs");
const authMiddleware = require("../middleware/authMiddleware");
const { generateAIContent } = require("../services/geminiService");
const { runEasyOCR } = require("../services/easyOcrService");
const { inpaintImageText } = require("../services/textInpaintService");
const { decomposeDesign } = require("../services/designDecomposeService");
const { analyzeDesignIntelligence } = require("../services/designIntelligenceService");
const { runLocalAiTool, resolveImageInputToDataUrl } = require("../services/localAiToolsService");
const { fal } = require("@fal-ai/client");

// ============================================
// 1. GET AI STATUS & CAPABILITIES
// ============================================
router.get("/status", (req, res) => {
    res.json({
        success: true,
        falConfigured: !!process.env.FAL_KEY,
        geminiConfigured: !!process.env.GEMINI_API_KEY,
        supportedFeatures: [
            "text-to-image",
            "background-removal",
            "inpaint-magic-eraser",
            "image-upscaler",
            "ai-design-assistant",
            "image-text-extraction",
            "precise-text-inpaint",
            "design-decomposition"
        ]
    });
});

// ============================================
// 2. TEXT-TO-IMAGE GENERATION
// ============================================
router.post("/generate", authMiddleware, async (req, res) => {
    try {
        const { prompt, aspectRatio = "1:1" } = req.body;
        if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid prompt for image generation."
            });
        }

        if (!process.env.FAL_KEY) {
            return res.status(503).json({
                success: false,
                message: "FAL_KEY is not configured in backend/.env. Please configure your Fal.ai API key."
            });
        }

        let imageSize = "square_hd";
        if (aspectRatio === "16:9") imageSize = "landscape_16_9";
        if (aspectRatio === "9:16") imageSize = "portrait_16_9";
        if (aspectRatio === "4:3") imageSize = "landscape_4_3";

        console.log(`[AI Image Gen] Prompt: "${prompt}" | Aspect: ${aspectRatio}`);

        const result = await fal.subscribe("fal-ai/flux/schnell", {
            input: {
                prompt: prompt.trim(),
                image_size: imageSize,
                num_images: 1,
                enable_safety_checker: true
            }
        });

        const imageUrl = result?.data?.images?.[0]?.url;
        if (!imageUrl) {
            throw new Error("No image URL returned by generative model.");
        }

        res.json({
            success: true,
            imageUrl: imageUrl,
            prompt: prompt,
            aspectRatio: aspectRatio
        });
    } catch (error) {
        console.error("Image generation error:", error.message || error);
        res.status(500).json({
            success: false,
            message: error.message || "Failed to generate image via AI."
        });
    }
});

// ============================================
// 3. BACKGROUND REMOVAL (1-CLICK CUTOUT + LOCAL MATTE/GRABCUT FALLBACK)
// ============================================
router.post("/remove-bg", authMiddleware, async (req, res) => {
    try {
        const { imageUrl, mode = "auto", tolerance = 36 } = req.body;
        if (!imageUrl) {
            return res.status(400).json({
                success: false,
                message: "Image URL is required for background removal."
            });
        }

        console.log(`[AI Remove BG] Mode: ${mode} | Tol: ${tolerance} | Image: ${imageUrl.slice(0, 80)}...`);

        let processedUrl = null;
        if (mode !== "white" && process.env.FAL_KEY) {
            try {
                const falPromise = fal.subscribe("fal-ai/birefnet", {
                    input: { image_url: imageUrl }
                });
                const timeoutPromise = new Promise((_, reject) =>
                    setTimeout(() => reject(new Error("Fal timeout")), 6000)
                );
                const result = await Promise.race([falPromise, timeoutPromise]);
                const remoteUrl = result?.data?.image?.url || result?.data?.images?.[0]?.url;
                if (remoteUrl) {
                    processedUrl = await resolveImageInputToDataUrl(remoteUrl).catch(() => remoteUrl);
                }
            } catch (falErr) {
                console.warn("[AI Remove BG] Fal fallback to local OpenCV matte/GrabCut:", falErr.message);
            }
        }

        if (!processedUrl) {
            const safeDataUrl = await resolveImageInputToDataUrl(imageUrl);
            const localResult = await runLocalAiTool({
                action: "remove-bg",
                imageBase64: safeDataUrl,
                mode,
                tolerance: Number(tolerance) || 36
            });
            processedUrl = localResult.imageUrl;
        }

        res.json({
            success: true,
            imageUrl: processedUrl
        });
    } catch (error) {
        console.error("Background removal error:", error.message || error);
        res.status(500).json({
            success: false,
            message: error.message || "Failed to remove background."
        });
    }
});

// ============================================
// 4. MAGIC INPAINT & OBJECT REMOVAL / REPLACEMENT
// ============================================
router.post("/inpaint", authMiddleware, async (req, res) => {
    try {
        const { imageUrl, maskUrl, prompt, mode = "erase" } = req.body;
        if (!imageUrl) {
            return res.status(400).json({
                success: false,
                message: "Original image URL is required for inpainting."
            });
        }

        console.log(`[AI Inpaint] Mode: ${mode} | Prompt: "${prompt || ""}" | HasMask: ${Boolean(maskUrl)}`);

        const safeImageDataUrl = await resolveImageInputToDataUrl(imageUrl);
        let outputUrl = null;

        // If generative replace is requested (non-erase prompt) and FAL_KEY is available, try neural inpainting first
        const isRemovalPrompt = !prompt || /^\s*(remove|erase|delete|clean)/i.test(prompt);
        if (mode === "replace" && !isRemovalPrompt && process.env.FAL_KEY) {
            try {
                const falPromise = fal.subscribe("fal-ai/flux-general/inpainting", {
                    input: {
                        image_url: safeImageDataUrl,
                        mask_url: maskUrl || safeImageDataUrl,
                        prompt: prompt || "clean, seamlessly blended, high quality",
                        strength: 0.85
                    }
                });
                const timeoutPromise = new Promise((_, reject) =>
                    setTimeout(() => reject(new Error("Fal timeout")), 8000)
                );
                const result = await Promise.race([falPromise, timeoutPromise]);
                const remoteUrl = result?.data?.images?.[0]?.url;
                if (remoteUrl) {
                    outputUrl = await resolveImageInputToDataUrl(remoteUrl).catch(() => remoteUrl);
                }
            } catch (falErr) {
                console.warn("[AI Inpaint] Fal replace fallback to local OpenCV:", falErr.message);
            }
        }

        // Local precision OpenCV Telea mask erase (primary for Smart Erase and fallback when maskUrl exists)
        if (!outputUrl) {
            if (!maskUrl) {
                return res.status(400).json({
                    success: false,
                    message: "Please paint over the area you want to erase on the image first."
                });
            }
            const localResult = await runLocalAiTool({
                action: "inpaint",
                imageBase64: safeImageDataUrl,
                maskBase64: maskUrl
            });
            outputUrl = localResult.imageUrl;
        }

        res.json({
            success: true,
            imageUrl: outputUrl
        });
    } catch (error) {
        console.error("Inpainting error:", error.message || error);
        res.status(500).json({
            success: false,
            message: error.message || "Failed to process inpainting edit."
        });
    }
});

// ============================================
// 4B. SELECTIVE RECOLOR (SKIN, SHIRT, LIPS, OBJECT)
// ============================================
router.post("/recolor", authMiddleware, async (req, res) => {
    try {
        const { imageUrl, maskUrl, targetColor = "#e11d48", recolorMode = "shirt", intensity = 0.72, brightnessShift = 0 } = req.body;
        if (!imageUrl || !maskUrl) {
            return res.status(400).json({
                success: false,
                message: "Both image and selection mask are required to recolor."
            });
        }
        const safeImageDataUrl = await resolveImageInputToDataUrl(imageUrl);
        const result = await runLocalAiTool({
            action: "recolor",
            imageBase64: safeImageDataUrl,
            maskBase64: maskUrl,
            targetColor,
            recolorMode,
            intensity,
            brightnessShift
        });
        res.json({ success: true, imageUrl: result.imageUrl });
    } catch (error) {
        console.error("Recolor error:", error.message || error);
        res.status(500).json({
            success: false,
            message: error.message || "Failed to apply selective recolor."
        });
    }
});

// ============================================
// 4C. EXTRACT SELECTED OBJECT / LOGO / SYMBOL AS MOVABLE LAYER
// ============================================
router.post("/extract-layer", authMiddleware, async (req, res) => {
    try {
        const { imageUrl, maskUrl } = req.body;
        if (!imageUrl || !maskUrl) {
            return res.status(400).json({
                success: false,
                message: "Both image and selection mask are required to extract a layer."
            });
        }
        const safeImageDataUrl = await resolveImageInputToDataUrl(imageUrl);
        const result = await runLocalAiTool({
            action: "extract-layer",
            imageBase64: safeImageDataUrl,
            maskBase64: maskUrl
        });
        res.json({
            success: true,
            layerImageUrl: result.layerImageUrl,
            cleanedBaseImageUrl: result.cleanedBaseImageUrl,
            bounds: result.bounds
        });
    } catch (error) {
        console.error("Extract layer error:", error.message || error);
        res.status(500).json({
            success: false,
            message: error.message || "Failed to extract layer."
        });
    }
});

// ============================================
// 5. IMAGE UPSCALER & DETAIL ENHANCER (2X)
// ============================================
router.post("/upscale", authMiddleware, async (req, res) => {
    try {
        const { imageUrl } = req.body;
        if (!imageUrl) {
            return res.status(400).json({
                success: false,
                message: "Image URL is required for upscaling."
            });
        }

        console.log(`[AI Upscale] Processing: ${imageUrl.slice(0, 80)}...`);

        let outputUrl = null;
        if (process.env.FAL_KEY) {
            try {
                const result = await fal.subscribe("fal-ai/clarity-upscaler", {
                    input: {
                        image_url: imageUrl,
                        scale: 2
                    }
                });
                const remoteUrl = result?.data?.image?.url || result?.data?.images?.[0]?.url;
                if (remoteUrl) {
                    outputUrl = await resolveImageInputToDataUrl(remoteUrl).catch(() => remoteUrl);
                }
            } catch (falErr) {
                console.warn("[AI Upscale] Fal fallback to local 2x bicubic sharpen:", falErr.message);
            }
        }

        if (!outputUrl) {
            const safeDataUrl = await resolveImageInputToDataUrl(imageUrl);
            const localResult = await runLocalAiTool({
                action: "upscale",
                imageBase64: safeDataUrl
            });
            outputUrl = localResult.imageUrl;
        }

        res.json({
            success: true,
            imageUrl: outputUrl
        });
    } catch (error) {
        console.error("Upscaling error:", error.message || error);
        res.status(500).json({
            success: false,
            message: error.message || "Failed to upscale image."
        });
    }
});

// ============================================
// 6. AI DESIGN ASSISTANT (GEMINI COPILOT)
// ============================================
router.post("/assistant", authMiddleware, async (req, res) => {
    try {
        const { prompt } = req.body;
        if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
            return res.status(400).json({
                success: false,
                message: "Please provide a query for the design assistant."
            });
        }

        const systemPrompt = `You are an expert graphic design director for visual design software.
Provide creative suggestions for: "${prompt}".
Format as a clean JSON object containing:
{
  "text": "2-3 sentences of advice on layout and composition",
  "headlines": ["Headline 1", "Headline 2", "Headline 3"],
  "colors": ["#0f172a", "#6366f1", "#3b82f6", "#f8fafc"],
  "fonts": ["Montserrat", "Inter"]
}
Return only JSON.`;

        let parsed = null;
        if (process.env.GEMINI_API_KEY) {
            try {
                let rawOutput = await generateAIContent(prompt, "design_copilot", systemPrompt);
                rawOutput = rawOutput.replace(/```json/gi, "").replace(/```/g, "").trim();
                parsed = JSON.parse(rawOutput);
            } catch (apiErr) {
                console.warn("AI Assistant fallback triggered:", apiErr.message);
            }
        }

        if (!parsed) {
            const isTech = /tech|ai|code|software|summit|conference|data|symposium/i.test(prompt);
            const isFashion = /fashion|luxury|perfume|beauty|style|wedding|elegant/i.test(prompt);
            const isSale = /sale|offer|discount|summer|promo|shop|bakery|food/i.test(prompt);

            parsed = {
                text: isTech
                    ? "Opt for crisp dark or slate contrast with electric indigo accents. Use geometric sans-serif headings with clear visual hierarchy."
                    : isFashion
                    ? "Use generous negative space, editorial serif headings, and a warm neutral palette for timeless balance."
                    : isSale
                    ? "Anchor attention with bold heavyweight display text and high-contrast promotional badges against clean backgrounds."
                    : "Emphasize high contrast, readable display typography, and one dominant focal graphic.",
                headlines: isTech
                    ? ["The Future of Intelligence", "Next-Gen Innovation", "Build What Comes Next"]
                    : isFashion
                    ? ["Timeless Elegance", "Crafted For You", "Pure Modern Luxury"]
                    : isSale
                    ? ["LIMITED TIME OFFER", "BIGGER SAVINGS TODAY", "EXCLUSIVE SEASON SALE"]
                    : ["Crafted with Passion", "Designed to Stand Out", "Create Without Limits"],
                colors: isTech
                    ? ["#0d0f18", "#6366f1", "#38bdf8", "#f8fafc"]
                    : isFashion
                    ? ["#1c1917", "#d4af37", "#f5f5f4", "#a8a29e"]
                    : isSale
                    ? ["#0f172a", "#ec4899", "#3b82f6", "#ffffff"]
                    : ["#0f172a", "#6366f1", "#10b981", "#ffffff"],
                fonts: isTech
                    ? ["Montserrat", "Inter"]
                    : isFashion
                    ? ["Playfair Display", "Lato"]
                    : isSale
                    ? ["Fredoka", "Poppins"]
                    : ["Poppins", "Inter"]
            };
        }

        res.json({
            success: true,
            result: parsed
        });
    } catch (error) {
        console.error("AI Assistant error:", error.message || error);
        res.status(500).json({
            success: false,
            message: error.message || "Failed to query design assistant."
        });
    }
});

// ============================================
// 7. EXTRACT / GRAB TEXT FROM IMAGE (OCR)
// ============================================
router.post("/extract-text", authMiddleware, async (req, res) => {
    try {
        const { imageUrl, imageBase64 } = req.body;
        if (!imageUrl && !imageBase64) {
            return res.status(400).json({
                success: false,
                message: "Please provide an imageUrl or imageBase64 to extract text from."
            });
        }

        const tempDir = path.join(__dirname, "../python/runtime_ocr");
        fs.mkdirSync(tempDir, { recursive: true });

        const tempFilePath = path.join(
            tempDir,
            `extract-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`
        );

        if (imageBase64) {
            const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
            fs.writeFileSync(tempFilePath, Buffer.from(base64Data, "base64"));
        } else if (typeof imageUrl === "string" && imageUrl.startsWith("data:image/")) {
            const base64Data = imageUrl.replace(/^data:image\/\w+;base64,/, "");
            fs.writeFileSync(tempFilePath, Buffer.from(base64Data, "base64"));
        } else if (typeof imageUrl === "string" && (imageUrl.startsWith("http://") || imageUrl.startsWith("https://"))) {
            const response = await fetch(imageUrl);
            const arrayBuffer = await response.arrayBuffer();
            fs.writeFileSync(tempFilePath, Buffer.from(arrayBuffer));
        } else if (typeof imageUrl === "string") {
            const localPath = path.isAbsolute(imageUrl) ? imageUrl : path.join(__dirname, "..", imageUrl);
            if (fs.existsSync(localPath)) {
                fs.copyFileSync(localPath, tempFilePath);
            } else {
                return res.status(404).json({
                    success: false,
                    message: "Image file not found on server."
                });
            }
        }

        console.log(`[Image AI] Extracting text via EasyOCR from: ${tempFilePath}`);
        const ocrData = await runEasyOCR(tempFilePath);

        try {
            if (fs.existsSync(tempFilePath)) {
                fs.unlinkSync(tempFilePath);
            }
        } catch (cleanupErr) {
            console.warn("Temp image cleanup warning:", cleanupErr.message);
        }

        res.json({
            success: true,
            text: ocrData.text || "",
            regions: ocrData.regions || []
        });
    } catch (err) {
        console.error("Text extraction error:", err.message || err);
        res.status(500).json({
            success: false,
            message: err.message || "Failed to extract text from image."
        });
    }
});

// ============================================
// 8. PRECISE LOCALIZED TEXT INPAINTING (OPENCV)
// ============================================
router.post("/inpaint-text", authMiddleware, async (req, res) => {
    try {
        const { imageUrl, imageBase64, regions } = req.body;
        if (!imageUrl && !imageBase64) {
            return res.status(400).json({
                success: false,
                message: "Please provide an imageUrl or imageBase64 to inpaint."
            });
        }

        if (!regions || (Array.isArray(regions) && regions.length === 0)) {
            return res.status(400).json({
                success: false,
                message: "Please provide the text bounding box regions to inpaint."
            });
        }

        const tempDir = path.join(__dirname, "../python/runtime_ocr");
        fs.mkdirSync(tempDir, { recursive: true });

        const tempInputPath = path.join(
            tempDir,
            `inpaint-in-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`
        );

        if (imageBase64) {
            const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
            fs.writeFileSync(tempInputPath, Buffer.from(base64Data, "base64"));
        } else if (typeof imageUrl === "string" && imageUrl.startsWith("data:image/")) {
            const base64Data = imageUrl.replace(/^data:image\/\w+;base64,/, "");
            fs.writeFileSync(tempInputPath, Buffer.from(base64Data, "base64"));
        } else if (typeof imageUrl === "string" && (imageUrl.startsWith("http://") || imageUrl.startsWith("https://"))) {
            const response = await fetch(imageUrl);
            const arrayBuffer = await response.arrayBuffer();
            fs.writeFileSync(tempInputPath, Buffer.from(arrayBuffer));
        } else if (typeof imageUrl === "string") {
            const localPath = path.isAbsolute(imageUrl) ? imageUrl : path.join(__dirname, "..", imageUrl);
            if (fs.existsSync(localPath)) {
                fs.copyFileSync(localPath, tempInputPath);
            } else {
                return res.status(404).json({
                    success: false,
                    message: "Input image file not found on server."
                });
            }
        }

        console.log(`[Image AI] Running localized OpenCV text inpainting on: ${tempInputPath}`);
        const formattedRegions = Array.isArray(regions) ? regions : [regions];
        const inpaintResult = await inpaintImageText(tempInputPath, formattedRegions);

        // Read output image and convert to Base64 data URL
        const outputBuf = fs.readFileSync(inpaintResult.outputPath);
        const outputBase64 = `data:image/png;base64,${outputBuf.toString("base64")}`;

        // Cleanup temp files
        try {
            if (fs.existsSync(tempInputPath)) fs.unlinkSync(tempInputPath);
            if (fs.existsSync(inpaintResult.outputPath)) fs.unlinkSync(inpaintResult.outputPath);
        } catch (cleanupErr) {
            console.warn("Inpaint cleanup warning:", cleanupErr.message);
        }

        res.json({
            success: true,
            inpaintedImage: outputBase64,
            metadata: inpaintResult.metadata,
            unaffectedPixelsPreserved: true
        });
    } catch (err) {
        console.error("Text inpainting error:", err.message || err);
        res.status(500).json({
            success: false,
            message: err.message || "Failed to inpaint text regions."
        });
    }
});

// ============================================
// 9. SMART DESIGN ELEMENT DECOMPOSITION (CANVA MULTI-LAYER ENGINE)
// ============================================
router.post("/decompose-design", authMiddleware, async (req, res) => {
    try {
        const { imageUrl, imageBase64 } = req.body;
        if (!imageUrl && !imageBase64) {
            return res.status(400).json({
                success: false,
                message: "Please provide an imageUrl or imageBase64 to decompose into layers."
            });
        }

        const tempDir = path.join(__dirname, "../python/runtime_ocr");
        fs.mkdirSync(tempDir, { recursive: true });

        const tempInputPath = path.join(
            tempDir,
            `decompose-in-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`
        );

        if (imageBase64) {
            const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
            fs.writeFileSync(tempInputPath, Buffer.from(base64Data, "base64"));
        } else if (typeof imageUrl === "string" && imageUrl.startsWith("data:image/")) {
            const base64Data = imageUrl.replace(/^data:image\/\w+;base64,/, "");
            fs.writeFileSync(tempInputPath, Buffer.from(base64Data, "base64"));
        } else if (typeof imageUrl === "string" && (imageUrl.startsWith("http://") || imageUrl.startsWith("https://"))) {
            const response = await fetch(imageUrl);
            const arrayBuffer = await response.arrayBuffer();
            fs.writeFileSync(tempInputPath, Buffer.from(arrayBuffer));
        } else if (typeof imageUrl === "string") {
            const localPath = path.isAbsolute(imageUrl) ? imageUrl : path.join(__dirname, "..", imageUrl);
            if (fs.existsSync(localPath)) {
                fs.copyFileSync(localPath, tempInputPath);
            } else {
                return res.status(404).json({
                    success: false,
                    message: "Input image file not found on server."
                });
            }
        }

        console.log(`[Image AI] Running smart design decomposition on: ${tempInputPath}`);
        const decompositionResult = await decomposeDesign(tempInputPath);

        // Cleanup temp input file
        try {
            if (fs.existsSync(tempInputPath)) fs.unlinkSync(tempInputPath);
        } catch (cleanupErr) {
            console.warn("Decompose cleanup warning:", cleanupErr.message);
        }

        res.json({
            success: true,
            canvas: decompositionResult.canvas,
            elementCount: decompositionResult.elementCount,
            textCount: decompositionResult.textCount,
            graphicsCount: decompositionResult.graphicsCount,
            elements: decompositionResult.elements,
            unaffectedPixelsPreserved: true
        });
    } catch (err) {
        console.error("Design decomposition error:", err.message || err);
        res.status(500).json({
            success: false,
            message: err.message || "Failed to decompose design elements."
        });
    }
});

// ============================================
// 10. PHASE 1: DESIGN INTELLIGENCE MAP
// ============================================
router.post("/analyze-design", authMiddleware, async (req, res) => {
    let tempInputPath = null;
    try {
        const { imageUrl, imageBase64 } = req.body;
        if (!imageUrl && !imageBase64) {
            return res.status(400).json({
                success: false,
                message: "Please provide an imageUrl or imageBase64 to build the Design Intelligence Map."
            });
        }

        const tempDir = path.join(__dirname, "../python/runtime_ocr");
        fs.mkdirSync(tempDir, { recursive: true });
        tempInputPath = path.join(
            tempDir,
            `map-in-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`
        );

        const dataUrl = imageBase64 || await resolveImageInputToDataUrl(imageUrl);
        if (!dataUrl || !dataUrl.includes(",")) {
            return res.status(400).json({
                success: false,
                message: "Unable to read input image for design analysis."
            });
        }
        const base64Data = dataUrl.replace(/^data:image\/\w+;base64,/, "");
        fs.writeFileSync(tempInputPath, Buffer.from(base64Data, "base64"));

        const analysis = await analyzeDesignIntelligence(tempInputPath);
        res.json(analysis);
    } catch (err) {
        console.error("Design Intelligence Map error:", err.message || err);
        res.status(500).json({
            success: false,
            message: err.message || "Failed to analyze design."
        });
    } finally {
        if (tempInputPath && fs.existsSync(tempInputPath)) {
            try {
                fs.unlinkSync(tempInputPath);
            } catch (_) {}
        }
    }
});

module.exports = router;
