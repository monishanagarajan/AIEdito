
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

function spanOverlaps(spanA, spanB) {
    if (!spanA || !spanB) return false;
    const aStart = Number(spanA.offset || 0);
    const aEnd = aStart + Number(spanA.length || 0);
    const bStart = Number(spanB.offset || 0);
    const bEnd = bStart + Number(spanB.length || 0);
    return aStart < bEnd && aEnd > bStart;
}

function splitLinesByTypography(lines) {
    if (!Array.isArray(lines) || lines.length <= 1) {
        return Array.isArray(lines) && lines.length ? [lines] : [];
    }

    const sorted = [...lines].sort((a, b) => a.top - b.top || a.left - b.left);
    const groups = [[sorted[0]]];

    for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[i - 1];
        const cur = sorted[i];
        const prevH = Math.max(4, Number(prev.height) || 10);
        const curH = Math.max(4, Number(cur.height) || 10);
        const heightRatio = Math.min(prevH, curH) / Math.max(prevH, curH);
        const vGap = cur.top - (prev.top + prev.height);

        const sharpSizeJump = heightRatio < 0.74 && Math.abs(prevH - curH) >= 3;
        const bigVerticalBreak = vGap > Math.max(prevH, curH) * 1.15;

        if (sharpSizeJump || bigVerticalBreak) {
            groups.push([cur]);
        } else {
            groups[groups.length - 1].push(cur);
        }
    }

    return groups;
}

function medianNumber(values, fallback = 12) {
    if (!values || !values.length) return fallback;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0
        ? sorted[mid]
        : (sorted[mid - 1] + sorted[mid]) / 2;
}

function classifyRegionRole(region, rawAzureRole, medLineH, maxLineH) {
    const azureRole = String(rawAzureRole || "").toLowerCase();
    const nLines = region.lines?.length || 1;
    const wordTokens = String(region.text || "").trim().split(/\s+/).filter(Boolean);
    const lh = Number(region.lineHeightPx) || 12;

    const isCalloutStat =
        nLines === 1 &&
        wordTokens.length <= 3 &&
        /\d/.test(region.text || "") &&
        lh >= medLineH * 1.15;

    // Prominent primary display heading
    if (
        (azureRole.includes("title") && lh >= Math.max(maxLineH * 0.72, medLineH * 1.35)) ||
        (nLines <= 2 && wordTokens.length <= 10 && lh >= Math.max(maxLineH * 0.80, medLineH * 1.48) && !isCalloutStat)
    ) {
        return "heading";
    }

    if (
        azureRole.includes("heading") ||
        isCalloutStat ||
        (nLines === 1 &&
            wordTokens.length <= 9 &&
            !String(region.text || "").trim().endsWith(".") &&
            (lh >= medLineH * 1.12 || azureRole.includes("title")))
    ) {
        return "subheading";
    }

    return "body";
}

function buildRegions(analyzeResult) {
    const pages = analyzeResult.pages || [];
    const paragraphs = [...(analyzeResult.paragraphs || [])];
    // Azure can return standalone labels in lines or words without a paragraph.
    for (const page of pages) {
        const spans = paragraphs.filter(p=>p.boundingRegions?.[0]?.pageNumber === page.pageNumber)
            .flatMap(p=>p.spans || []);
        for (const item of [...(page.lines || []), ...(page.words || [])]) {
            const parts = item.spans || (item.span ? [item.span] : []);
            if (!item.content || !item.polygon || !parts.length ||
                parts.some(part=>spans.some(span=>spanOverlaps(part,span)))) continue;
            paragraphs.push({content:item.content, spans:parts,
                boundingRegions:[{pageNumber:page.pageNumber,polygon:item.polygon}]});
            spans.push(...parts);
        }
    }
    const candidateRegions = [];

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

        const paraLines = (page.lines || [])
            .filter(line => {
                const lineText = String(line.content || "").trim();
                return lineText && paragraph.spans?.some(ps =>
                    line.spans?.some(ls => spanOverlaps(ls, ps))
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
                    spans: line.spans || [],
                    left: lineBounds.left,
                    top: lineBounds.top,
                    width: lineBounds.width,
                    height: lineBounds.height,
                    polygon: lineBounds.polygon
                };
            })
            .filter(Boolean);

        const paraWords = (page.words || [])
            .filter(word =>
                paragraph.spans?.some(ps => spanOverlaps(word.span, ps))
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
                    span: word.span || null,
                    left: wordBounds.left,
                    top: wordBounds.top,
                    width: wordBounds.width,
                    height: wordBounds.height,
                    polygon: wordBounds.polygon,
                    rawConfidence: Number(word.confidence),
                    confidence: Math.round((word.confidence || 0) * 100)
                };
            })
            .filter(Boolean);

        const lineGroups = splitLinesByTypography(paraLines);

        if (lineGroups.length === 0) {
            const bounds = polygonToBounds(
                boundingRegion.polygon,
                pageWidth,
                pageHeight
            );
            if (!bounds) continue;

            const wordConfs = paraWords.map(w => w.rawConfidence).filter(Number.isFinite);
            const confidence = wordConfs.length
                ? Math.round((wordConfs.reduce((s, v) => s + v, 0) / wordConfs.length) * 100)
                : 0;

            candidateRegions.push({
                rawAzureRole: paragraph.role || "",
                rawText: text,
                text: text.replace(/\s+/g, " ").trim(),
                left: bounds.left,
                top: bounds.top,
                width: bounds.width,
                height: bounds.height,
                polygon: bounds.polygon,
                lineHeightPx: Math.max(8, Math.round(bounds.height)),
                confidence,
                lines: [],
                words: paraWords.map(({ span, rawConfidence, ...rest }) => rest),
                pageNumber: boundingRegion.pageNumber
            });
            continue;
        }

        for (const groupLines of lineGroups) {
            const gLeft = Math.min(...groupLines.map(l => l.left));
            const gTop = Math.min(...groupLines.map(l => l.top));
            const gRight = Math.max(...groupLines.map(l => l.left + l.width));
            const gBottom = Math.max(...groupLines.map(l => l.top + l.height));

            const groupWords = paraWords.filter(w => {
                const bySpan = groupLines.some(l => l.spans?.some(ls => spanOverlaps(w.span, ls)));
                if (bySpan) return true;
                const wCx = w.left + w.width * 0.5;
                const wCy = w.top + w.height * 0.5;
                return wCx >= gLeft - 4 && wCx <= gRight + 4 && wCy >= gTop - 3 && wCy <= gBottom + 3;
            });

            const wordConfs = groupWords.map(w => w.rawConfidence).filter(Number.isFinite);
            const confidence = wordConfs.length
                ? Math.round((wordConfs.reduce((s, v) => s + v, 0) / wordConfs.length) * 100)
                : 0;

            const cleanLines = groupLines.map(({ spans, ...rest }) => rest);
            const cleanWords = groupWords.map(({ span, rawConfidence, ...rest }) => rest);
            const lineHeightPx = Math.max(
                6,
                Math.round(medianNumber(cleanLines.map(l => l.height), gBottom - gTop))
            );
            const groupText = cleanLines.map(l => l.text).join(" ").replace(/\s+/g, " ").trim();
            if (!groupText) continue;

            candidateRegions.push({
                rawAzureRole: paragraph.role || "",
                rawText: groupText,
                text: groupText,
                left: gLeft,
                top: gTop,
                width: Math.max(4, gRight - gLeft),
                height: Math.max(6, gBottom - gTop),
                polygon: cleanLines.length === 1 && cleanLines[0].polygon
                    ? cleanLines[0].polygon
                    : [
                        { x: gLeft, y: gTop },
                        { x: gRight, y: gTop },
                        { x: gRight, y: gBottom },
                        { x: gLeft, y: gBottom }
                    ],
                lineHeightPx,
                confidence,
                lines: cleanLines,
                words: cleanWords,
                pageNumber: boundingRegion.pageNumber
            });
        }
    }

    const allLineHeights = candidateRegions.flatMap(r =>
        r.lines && r.lines.length ? r.lines.map(l => l.height) : [r.lineHeightPx]
    );
    const medLineH = medianNumber(allLineHeights, 12);
    const maxLineH = allLineHeights.length ? Math.max(...allLineHeights) : medLineH;

    const regions = candidateRegions.map((reg, idx) => {
        const { rawAzureRole, ...rest } = reg;
        return {
            id: idx,
            ...rest,
            role: classifyRegionRole(reg, rawAzureRole, medLineH, maxLineH),
            roleLabel: ""
        };
    });

    // Guarantee at least one primary heading exists
    if (regions.length > 0 && !regions.some(r => r.role === "heading")) {
        const topCandidate = regions.reduce((best, cur) =>
            cur.lineHeightPx > best.lineHeightPx || (cur.lineHeightPx === best.lineHeightPx && cur.top < best.top)
                ? cur
                : best
        );
        topCandidate.role = "heading";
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
