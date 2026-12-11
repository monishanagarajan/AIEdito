
const fs = require("fs");

const API_VERSION = "2024-11-30";
const MODEL_ID = "prebuilt-layout";
const REQUEST_TIMEOUT = 30000;
const POLL_INTERVAL = 1500;
const MAX_POLL_TIME = 120000;

function isAzureOcrConfigured() {
    return Boolean(
        process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT &&
        process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY
    );
}

function getAzureConfig() {
    const endpoint = process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT
        ?.trim()
        .replace(/\/+$/, "");

    const key = process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY?.trim();

    if (!endpoint || !key) {
        throw new Error("Azure Document Intelligence is not configured.");
    }

    return { endpoint, key };
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchWithTimeout(url, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

    try {
        return await fetch(url, {
            ...options,
            signal: controller.signal
        });
    } catch (error) {
        if (error.name === "AbortError") {
            throw new Error("Azure OCR request timed out.");
        }
        throw error;
    } finally {
        clearTimeout(timeout);
    }
}

function polygonToBounds(polygon, pageWidth, pageHeight) {
    if (!Array.isArray(polygon) || polygon.length < 8) {
        return null;
    }

    const points = [];

    for (let i = 0; i + 1 < polygon.length; i += 2) {
        points.push({
            x: Number(polygon[i]),
            y: Number(polygon[i + 1])
        });
    }

    if (points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) {
        return null;
    }

    const xs = points.map(p => p.x);
    const ys = points.map(p => p.y);

    const left = Math.max(0, Math.round(Math.min(...xs)));
    const top = Math.max(0, Math.round(Math.min(...ys)));
    const right = Math.min(pageWidth, Math.round(Math.max(...xs)));
    const bottom = Math.min(pageHeight, Math.round(Math.max(...ys)));

    if (right <= left || bottom <= top) {
        return null;
    }

    return {
        left,
        top,
        width: right - left,
        height: bottom - top,
        polygon: points.map(p => ({
            x: Math.round(p.x),
            y: Math.round(p.y)
        }))
    };
}

function classifyRole(paragraph) {
    const role = String(paragraph.role || "").toLowerCase();

    if (role.includes("title")) return "heading";
    if (role.includes("heading")) return "subheading";

    return "body";
}

function buildRegions(analyzeResult) {
    const pages = analyzeResult.pages || [];
    const paragraphs = analyzeResult.paragraphs || [];
    const regions = [];

    for (const paragraph of paragraphs) {
        const text = String(paragraph.content || "").trim();

        if (!text || !paragraph.boundingRegions?.length) {
            continue;
        }

        const boundingRegion = paragraph.boundingRegions[0];
        const page = pages.find(
            p => p.pageNumber === boundingRegion.pageNumber
        );

        if (!page) continue;

        const pageWidth = page.width;
        const pageHeight = page.height;

        const bounds = polygonToBounds(
            boundingRegion.polygon,
            pageWidth,
            pageHeight
        );

        if (!bounds) continue;

        const lines = (page.lines || [])
            .filter(line => {
                const lineText = String(line.content || "").trim();
                return lineText && paragraph.spans?.some(ps =>
                    line.spans?.some(ls =>
                        ls.offset < ps.offset + ps.length &&
                        ls.offset + ls.length > ps.offset
                    )
                );
            })
            .map(line => {
                const lineBounds = polygonToBounds(
                    line.polygon,
                    pageWidth,
                    pageHeight
                );

                if (!lineBounds) return null;

                return {
                    text: line.content || "",
                    left: lineBounds.left,
                    top: lineBounds.top,
                    width: lineBounds.width,
                    height: lineBounds.height
                };
            })
            .filter(Boolean);

        const wordConfidences = (page.words || [])
            .filter(word =>
                paragraph.spans?.some(ps =>
                    word.span?.offset < ps.offset + ps.length &&
                    word.span?.offset + word.span?.length > ps.offset
                )
            )
            .map(word => Number(word.confidence))
            .filter(Number.isFinite);
        const words = (page.words || [])
            .filter(word =>
                paragraph.spans?.some(ps =>
                    word.span?.offset < ps.offset + ps.length &&
                    word.span?.offset + word.span?.length > ps.offset
                )
            )
            .map(word => {
                const wordBounds = polygonToBounds(
                    word.polygon,
                    pageWidth,
                    pageHeight
                );

                if (!wordBounds) return null;

                return {
                    text: word.content || "",
                    left: wordBounds.left,
                    top: wordBounds.top,
                    width: wordBounds.width,
                    height: wordBounds.height,
                    confidence: Math.round((word.confidence || 0) * 100)
                };
            })
            .filter(Boolean);

        const confidence = wordConfidences.length
            ? Math.round(
                wordConfidences.reduce((sum, value) => sum + value, 0) /
                wordConfidences.length * 100
            )
            : 0;

        const lineHeights = lines.map(line => line.height).sort((a, b) => a - b);
        const lineHeightPx = lineHeights.length
            ? Math.round(lineHeights[Math.floor(lineHeights.length / 2)])
            : Math.max(10, Math.round(bounds.height));

        regions.push({
            id: regions.length,
            role: classifyRole(paragraph),
            roleLabel: "",
            rawText: text,
            text: text.replace(/\s+/g, " ").trim(),
            left: bounds.left,
            top: bounds.top,
            width: bounds.width,
            height: bounds.height,
            polygon: bounds.polygon,
            lineHeightPx,
            confidence,
            lines,
            words,
            pageNumber: boundingRegion.pageNumber
        });
    }

    let headingCount = 0;
    let subheadingCount = 0;
    let bodyCount = 0;

    for (const region of regions) {
        if (region.role === "heading") {
            headingCount++;
            region.roleLabel = `Heading ${headingCount}`;
        } else if (region.role === "subheading") {
            subheadingCount++;
            region.roleLabel = `Subheading ${subheadingCount}`;
        } else {
            bodyCount++;
            region.roleLabel = `Body Content ${bodyCount}`;
        }
    }

    return regions;
}

async function runAzureDocumentOCR(imagePath) {
    if (!fs.existsSync(imagePath)) {
        throw new Error("OCR image file was not found.");
    }

    const { endpoint, key } = getAzureConfig();

    const imageBuffer = fs.readFileSync(imagePath);

    if (!imageBuffer.length) {
        throw new Error("OCR image file is empty.");
    }

    const analyzeUrl =
        `${endpoint}/documentintelligence/documentModels/` +
        `${MODEL_ID}:analyze?api-version=${API_VERSION}`;

    const analyzeResponse = await fetchWithTimeout(analyzeUrl, {
        method: "POST",
        headers: {
            "Ocp-Apim-Subscription-Key": key,
            "Content-Type": "application/octet-stream"
        },
        body: imageBuffer
    });

    if (!analyzeResponse.ok) {
        const errorText = await analyzeResponse.text();
        throw new Error(
            `Azure OCR submission failed (${analyzeResponse.status}): ${errorText.slice(0, 500)}`
        );
    }

    const operationUrl = analyzeResponse.headers.get("operation-location");

    if (!operationUrl) {
        throw new Error("Azure OCR did not return an operation location.");
    }

    // Security check
    const parsedOperationUrl = new URL(operationUrl);
    const parsedEndpoint = new URL(endpoint);

    if (
        parsedOperationUrl.protocol !== "https:" ||
        parsedOperationUrl.origin !== parsedEndpoint.origin
    ) {
        throw new Error("Invalid Azure OCR operation URL.");
    }

    const startedAt = Date.now();
    let result;

    while (Date.now() - startedAt < MAX_POLL_TIME) {
        await sleep(POLL_INTERVAL);

        const pollResponse = await fetchWithTimeout(operationUrl, {
            method: "GET",
            headers: {
                "Ocp-Apim-Subscription-Key": key
            }
        });

        if (!pollResponse.ok) {
            throw new Error(
                `Azure OCR polling failed (${pollResponse.status}).`
            );
        }

        result = await pollResponse.json();

        if (result.status === "succeeded") break;

        if (result.status === "failed") {
            throw new Error(
                result.error?.message || "Azure OCR processing failed."
            );
        }
    }

    if (result?.status !== "succeeded") {
        throw new Error("Azure OCR processing timed out.");
    }

    const analyzeResult = result.analyzeResult || {};
    const regions = buildRegions(analyzeResult);

    const text = regions
        .map(region => region.text)
        .join("\n\n");

    const firstPage = analyzeResult.pages?.[0];

    return {
        text,
        regions,
        objects: [],
        imageWidth: firstPage
            ? Math.round(firstPage.width)
            : null,
        imageHeight: firstPage
            ? Math.round(firstPage.height)
            : null,
        ocrSource: "azure-document-intelligence"
    };
}

module.exports = {
    isAzureOcrConfigured,
    runAzureDocumentOCR
};
