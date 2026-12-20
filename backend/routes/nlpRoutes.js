const router = require("express").Router();
const auth = require("../middleware/authMiddleware");
const { run, tasks, tones } = require("../services/nlpService");

for (const task of Object.keys(tasks)) {
    router.post("/" + task, auth, async (req, res) => {
        const { text, tone } = req.body || {};
        if (typeof text !== "string" || !text.trim() || text.length > 20000) {
            return res.status(400).json({ success: false, message: "Provide 1–20000 characters of nonblank text." });
        }
        if (tone !== undefined && (task !== "improve-writing" || !tones.includes(tone))) {
            return res.status(400).json({ success: false, message: "Invalid tone for this task." });
        }
        try {
            const result = await run(task, text, tone);
            return res.json({ success: true, task, result });
        } catch (error) {
            const status = [429, 502, 504].includes(error.status) ? error.status : 500;
            const messages = {
                429: "Gemini quota exceeded. Try again later.",
                502: "Gemini returned an invalid response or is unavailable.",
                504: "Gemini timed out. Please retry."
            };
            return res.status(status).json({
                success: false, isRateLimited: status === 429,
                message: messages[status] || "NLP processing failed."
            });
        }
    });
}

module.exports = router;
