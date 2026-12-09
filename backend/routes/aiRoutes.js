const express = require("express");
const router = express.Router();

const { generateAIContent, chatWithDocument } = require("../services/geminiService");

// Process specific editing tasks (grammar, improve, summarize, rewrite, ideas, etc.)
router.post("/process", async (req, res) => {
    try {
        const { text, task, instruction } = req.body;

        if (!text || typeof text !== "string" || !text.trim()) {
            return res.status(400).json({
                success: false,
                message: "Please provide text to process."
            });
        }

        if (!task || typeof task !== "string") {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid AI task."
            });
        }

        const result = await generateAIContent(text, task, instruction);

        return res.json({
            success: true,
            task,
            result
        });
    } catch (error) {
        console.error("AI processing error:", error.message || error);
        const isRateLimit = error.message?.includes("Rate limit") || error.message?.includes("too_many_requests");
        return res.status(isRateLimit ? 429 : 500).json({
            success: false,
            isRateLimited: isRateLimit,
            message: error.message || "AI processing failed. Please check backend logs."
        });
    }
});

// Interactive AI Chat with Document Context
router.post("/chat", async (req, res) => {
    try {
        const { message, documentContext, history } = req.body;

        if (!message || typeof message !== "string" || !message.trim()) {
            return res.status(400).json({
                success: false,
                message: "Please provide a message for the AI."
            });
        }

        const reply = await chatWithDocument(message, documentContext || "", history || []);

        return res.json({
            success: true,
            reply
        });
    } catch (error) {
        console.error("AI chat error:", error.message || error);
        const isRateLimit = error.message?.includes("Rate limit") || error.message?.includes("too_many_requests");
        return res.status(isRateLimit ? 429 : 500).json({
            success: false,
            isRateLimited: isRateLimit,
            message: error.message || "AI Chat failed. Please check backend logs."
        });
    }
});

module.exports = router;
