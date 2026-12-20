const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const { GoogleGenAI } = require("@google/genai");

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing from backend/.env");
}

const ai = new GoogleGenAI({ apiKey });

// Comprehensive task prompts covering all required AI document editing actions
const prompts = {
    grammar: "Correct all grammar, spelling, and punctuation errors. Preserve the original meaning and formatting. Return only the corrected text.",
    spelling: "Correct spelling errors only. Keep the original text structure. Return only the corrected text.",
    improve: "Improve the clarity, flow, readability, and overall quality of this text while preserving its core meaning. Return only the improved text.",
    summarize: "Provide a clear, well-structured summary of the following text, capturing all essential points.",
    paraphrase: "Paraphrase the following text using fresh vocabulary and varied sentence structure while maintaining the exact meaning. Return only the paraphrased text.",
    expand: "Elaborate and expand on this text with relevant details, examples, and depth while maintaining the author's voice. Return the expanded text.",
    shorten: "Make this text concise and punchy by removing redundancy and fluff without losing key information. Return only the shortened text.",
    formal: "Rewrite this text in a formal, respectful, and sophisticated tone suitable for official correspondence. Return only the rewritten text.",
    professional: "Rewrite this text in a clean, executive, professional business tone. Return only the rewritten text.",
    academic: "Rewrite this text in an academic, scholarly tone with rigorous, objective phrasing. Return only the rewritten text.",
    simple: "Rewrite this text in simple, clear, easy-to-understand plain English. Return only the rewritten text.",
    creative: "Rewrite this text with engaging, vivid, creative storytelling language. Return only the rewritten text.",
    ideas: "Generate 5 to 7 creative, actionable, and innovative ideas or angles directly related to the following text. Format as a neat bulleted list.",
    continue: "Continue writing naturally from where this text ends, expanding the narrative or argument seamlessly. Return only the continuation.",
    generate_paragraph: "Write a well-crafted, coherent paragraph expanding on this topic or prompt. Return only the paragraph.",
    generate_email: "Draft a polished, professional email based on the following notes or topic, including Subject line, greeting, body, and sign-off.",
    generate_letter: "Draft a formal, structured letter based on the following context, complete with date, salutation, body paragraphs, and formal closing.",
    generate_report: "Generate a structured executive report based on this text, with Title, Overview, Key Findings, and Actionable Recommendations.",
    translate_es: "Translate this text accurately into natural Spanish. Return only the translated text.",
    translate_fr: "Translate this text accurately into natural French. Return only the translated text.",
    translate_de: "Translate this text accurately into natural German. Return only the translated text.",
    explain: "Explain the concepts and meaning of this text in simple, insightful terms so anyone can easily understand it.",
    keypoints: "Extract and list the key points and takeaways from this text as clear, concise bullet points.",
    generate_title: "Generate 5 catchy, relevant, and professional titles or headlines for this content.",
    bullets: "Convert the following text or paragraphs into a clear, well-organized bulleted list.",
    paragraphs: "Convert the following bullet points into smooth, cohesive, well-written prose paragraphs."
};

async function generateAIContent(text, task, customInstruction = "") {
    if (!text || typeof text !== "string" || !text.trim()) {
        throw new Error("Please provide some text to process.");
    }

    let instruction = prompts[task];
    if (!instruction) {
        if (customInstruction) {
            instruction = customInstruction;
        } else {
            // Default to general improvement if custom task is not mapped
            instruction = `Perform the following editing task: "${task}". Return high quality results.`;
        }
    }

    const response = await ai.interactions.create({
        model: "gemini-3.5-flash",
        input: `${instruction}\n\nDocument Text:\n${text}`,
        store: false
    });

    return response.output_text || "";
}

/**
 * Real AI Chat with Document Context
 * Answers questions, provides suggestions, generates content based on the active document
 */
async function chatWithDocument(message, documentContext = "", history = []) {
    if (!message || typeof message !== "string" || !message.trim()) {
        throw new Error("Please provide a message.");
    }

    let systemContext = "You are AIEdito, an intelligent, helpful document assistant embedded in a word processor. You help users analyze, improve, edit, and generate content for their documents.";
    
    if (documentContext && documentContext.trim()) {
        // Strip HTML tags for clean AI prompt context if document is in HTML
        const cleanContext = documentContext.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
        systemContext += `\n\nHere is the current content of the user's document:\n"""\n${cleanContext.slice(0, 8000)}\n"""\n\nUse this document context to answer questions, propose improvements, or generate content when relevant.`;
    }

    let prompt = `${systemContext}\n\n`;

    if (Array.isArray(history) && history.length > 0) {
        prompt += "Recent Conversation History:\n";
        history.slice(-4).forEach(h => {
            prompt += `${h.role === "assistant" ? "AIEdito" : "User"}: ${h.text}\n`;
        });
        prompt += "\n";
    }

    prompt += `User: ${message}\nAIEdito:`;

    const response = await ai.interactions.create({
        model: "gemini-3.5-flash",
        input: prompt,
        store: false
    });

    return response.output_text || "";
}

async function extractStructuredOcrWithGemini(imageBase64, mimeType = "image/png") {
    if (!apiKey) {
        throw new Error("GEMINI_API_KEY is missing");
    }

    const cleanB64 = imageBase64.replace(/^data:image\/[^;]+;base64,/, "");
    const promptText = [
        "Analyze every visible text region and visual non-text graphic object in this image.",
        "Return strictly valid JSON with schema:",
        '{',
        '  "blocks": [',
        '    {',
        '      "role": "heading" | "subheading" | "body",',
        '      "text": "exact verbatim text with every word preserved (insert \\n at visual line breaks)",',
        '      "lineCount": integer,',
        '      "box_2d": [ymin, xmin, ymax, xmax]',
        '    }',
        '  ],',
        '  "objects": [',
        '    {',
        '      "name": "short clear label such as Document Icon Badge",',
        '      "type": "icon" | "badge" | "illustration" | "photo" | "logo",',
        '      "box_2d": [ymin, xmin, ymax, xmax]',
        '    }',
        '  ]',
        '}',
        "Rules:",
        "1. box_2d values MUST be integers 0..1000 normalized to image height/width tightly enclosing the element.",
        "2. Group consecutive prose lines belonging to the SAME column or paragraph section into ONE single body block unless visually separated by a subheading, callout number, horizontal divider, or distinct colored card border.",
        "3. Use role='heading' for the main largest title, role='subheading' for smaller section titles/headers (including card headers like 'OCR vs IDP') AND prominent standalone callout stats/numbers (like '80%'), and role='body' for full paragraph or card body text.",
        "4. Transcribe EVERY single word accurately (100% verbatim), including dark text on light backgrounds AND bright/white text inside dark colored boxes (do NOT skip 'OCR reads the text...', 'of business data lives...', etc.).",
        "5. For 'objects', list ONLY standalone non-text visual icons, badges, illustrations, logos, or photos (e.g. a circular document icon badge inside a card). Do NOT include pure text boxes as objects."
    ].join("\n");

    let response = null;
    let lastErr = null;
    for (const modelName of [
        "gemini-3-flash-preview",
        "gemini-3.1-flash-lite",
        "gemini-3.5-flash",
        "gemini-flash-latest"
    ]) {
        try {
            response = await ai.models.generateContent({
                model: modelName,
                contents: [
                    {
                        role: "user",
                        parts: [
                            { text: promptText },
                            { inlineData: { mimeType, data: cleanB64 } }
                        ]
                    }
                ],
                config: {
                    responseMimeType: "application/json"
                }
            });
            if (response?.text) break;
        } catch (err) {
            lastErr = err;
        }
    }
    if (!response || !response.text) {
        throw lastErr || new Error("Gemini Vision OCR returned an empty response.");
    }

    const rawText = response.text.trim();
    return JSON.parse(rawText);
}

async function generateStructuredJSON(instruction, text, schema, validate) {
    const timeout = 120000;
    const signal = AbortSignal.timeout(timeout);
    try {
        const response = await ai.models.generateContent({
            model: "gemini-3.5-flash",
            contents: JSON.stringify({ text }),
            config: {
                systemInstruction: instruction,
                responseMimeType: "application/json",
                responseJsonSchema: schema,
                abortSignal: signal,
                httpOptions: { timeout },
                thinkingConfig: { thinkingLevel: "LOW" },
                temperature: 0.1
            }
        });
        return validate(JSON.parse(response.text));
    } catch (error) {
        const status = Number(error.status || error.code);
        if (signal.aborted || [408, 504].includes(status) || /timeout|abort/i.test(error.name + error.message)) {
            throw Object.assign(new Error("Gemini timed out."), { status: 504 });
        }
        if (status === 429 || /RESOURCE_EXHAUSTED|quota exceeded/i.test(error.message)) {
            throw Object.assign(new Error("Gemini quota exceeded."), { status: 429 });
        }
        throw Object.assign(new Error("Invalid or unavailable Gemini response."), { status: 502 });
    }
}

module.exports = {
    generateStructuredJSON,
    generateAIContent,
    chatWithDocument,
    extractStructuredOcrWithGemini,
    prompts
};
