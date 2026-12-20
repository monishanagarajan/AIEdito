const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const prisma = require("./lib/prisma");
const authRoutes = require("./routes/authRoutes");
const documentRoutes = require("./routes/documentRoutes");
const aiRoutes = require("./routes/aiRoutes");
const imageAiRoutes = require("./routes/imageAiRoutes");

const app = express();

const PORT = process.env.PORT || 5000;

// Middleware
app.use(
    cors({
        origin: (origin, callback) => {
            const allowed = ["http://localhost:5173", "http://127.0.0.1:5173", process.env.FRONTEND_URL].filter(Boolean);
            if (!origin || allowed.includes(origin)) {
                callback(null, true);
            } else {
                callback(null, true);
            }
        },
        credentials: true
    })
);
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Static uploads directory for serving uploaded files and images with CORS headers
app.use(
    "/uploads",
    (req, res, next) => {
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        res.setHeader("Vary", "Origin");
        next();
    },
    express.static(path.join(__dirname, "uploads"))
);

app.use("/api/auth", authRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/nlp", require("./routes/nlpRoutes"));
app.use("/api/image-ai", imageAiRoutes);

const authenticate = require("./middleware/authMiddleware");
app.use("/api/admin", authenticate, (req, res, next) => {
    const ids = (process.env.ADMIN_USER_IDS || "").split(",").map(id => id.trim()).filter(Boolean);
    res.set("Cache-Control", "no-store");
    if (!ids.includes(String(req.user.userId))) return res.sendStatus(403);
    next();
});
app.get("/api/admin/access", (req, res) => res.json({ allowed: true }));

async function probe(url, headers) {
    try {
        const response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(6000) });
        await response.body?.cancel();
        return response.ok ? "Connected" : "HTTP " + response.status;
    } catch { return "Unavailable"; }
}

app.get("/api/admin/status", async (req, res) => {
    const endpoint = process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT?.trim().replace(/\/+$/, "");
    const key = process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY?.trim();
    const gemini = process.env.GEMINI_API_KEY;
    const [database, ocr, ai] = await Promise.all([
        prisma.$queryRawUnsafe("SELECT 1").then(() => "Connected", () => "Unavailable"),
        endpoint && key ? probe(endpoint + "/documentintelligence/documentModels/prebuilt-layout?api-version=2024-11-30",
            { "Ocp-Apim-Subscription-Key": key }) : "Not configured",
        gemini ? probe("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1",
            { "x-goog-api-key": gemini }) : "Not configured"
    ]);
    res.json({ Backend: "Connected", Database: database, "Azure OCR": ocr, Gemini: ai });
});

// Health check API
app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "AIEdito backend is running successfully!"
    });
});

// Database test API
app.get("/api/db-test", async (req, res) => {
    try {
        const userCount = await prisma.user.count();

        res.json({
            success: true,
            message: "Database connection successful!",
            userCount: userCount
        });
    } catch (error) {
        console.error("Database connection error:", error);

        res.status(500).json({
            success: false,
            message: "Database connection failed"
        });
    }
});

// Start server
// Start server
if (process.env.NODE_ENV !== "test") {
    const server = app.listen(PORT, "0.0.0.0", (err) => {
        if (err) {
            console.error(`Failed to start AIEdito backend on port ${PORT}:`, err.message);
            process.exit(1);
        }
        console.log(`AIEdito backend running on port ${PORT}`);
    });



    server.on("error", (err) => {
        if (err.code === "EADDRINUSE") {
            console.error(`Port ${PORT} is already in use by another process.`);
            process.exit(1);
        } else {
            console.error("Server error:", err);
        }
    });
}

module.exports = app;
