const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { PDFParse } = require("pdf-parse");
const mammoth = require("mammoth");

const prisma = require("../lib/prisma");
const authMiddleware = require("../middleware/authMiddleware");
const { runEasyOCR } = require("../services/easyOcrService");

const router = express.Router();

// =========================
// MULTER FILE STORAGE
// =========================

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = path.join(__dirname, "../uploads");
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        // Sanitize original file name
        const sanitized = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
        const uniqueName = Date.now() + "-" + sanitized;
        cb(null, uniqueName);
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 25 * 1024 * 1024 // 25 MB max limit
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = [
            "text/plain",
            "application/pdf",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "image/png",
            "image/jpeg",
            "image/jpg"
        ];

        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Unsupported file type. Supported: PDF, DOCX, TXT, PNG, JPG"));
        }
    }
});

const extractTextFromFile = async (filePath, mimeType, originalName) => {
    const extension = path.extname(originalName).toLowerCase();

    // TXT
    if (extension === ".txt") {
        return fs.readFileSync(filePath, "utf8");
    }

    // PDF
    if (extension === ".pdf") {
        try {
            const parser = new PDFParse({ data: fs.readFileSync(filePath) });
            const res = await parser.getText();
            await parser.destroy();
            const rawText = res?.text || "";

            const paragraphs = rawText
                .split(/\r?\n\s*\r?\n/)
                .map(p => p.trim())
                .filter(Boolean);

            if (paragraphs.length > 0) {
                return paragraphs.map(p => `<p>${p.replace(/\r?\n/g, "<br>")}</p>`).join("");
            }
            return rawText ? `<p>${rawText.replace(/\r?\n/g, "<br>")}</p>` : "";
        } catch (pdfErr) {
            console.error("PDF Extraction error:", pdfErr);
            return "";
        }
    }

    // DOCX
    if (extension === ".docx") {
        try {
            const result = await mammoth.convertToHtml({ path: filePath });
            return result.value || "";
        } catch (docxErr) {
            console.error("DOCX Extraction error:", docxErr);
            return "";
        }
    }

    // IMAGE OCR - EASYOCR
    if (
        mimeType === "image/png" ||
        mimeType === "image/jpeg" ||
        mimeType === "image/jpg"
    ) {
        console.log("IMAGE DETECTED - USING EASYOCR");
        try {
            const ocrData = await runEasyOCR(filePath);
            console.log("EASYOCR TEXT REGIONS:", ocrData.regions?.length || 0);
            return JSON.stringify(ocrData);
        } catch (ocrError) {
            console.error("OCR extraction failed:", ocrError.message);
            return JSON.stringify({ regions: [] });
        }
    }

    return "";
};

// =========================
// UPLOAD DOCUMENT
// =========================

router.post(
    "/upload",
    authMiddleware,
    upload.single("document"),
    async (req, res) => {
        try {
            // Check uploaded file
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: "Please select a valid document to upload."
                });
            }

            const userId = req.user.userId;

            // Verify whether user exists
            const user = await prisma.user.findUnique({
                where: {
                    id: Number(userId)
                }
            });

            if (!user) {
                return res.status(404).json({
                    success: false,
                    message: "User not found."
                });
            }

            const filePath = req.file.path;
            const skipOcr = req.body?.skipOcr === "true" || req.body?.skipOcr === true;

            const extractedText = skipOcr
                ? ""
                : await extractTextFromFile(
                      filePath,
                      req.file.mimetype,
                      req.file.originalname
                  );

            // Save document information in database
            const document = await prisma.document.create({
                data: {
                    userId: Number(userId),
                    fileName: req.file.originalname,
                    fileType: req.file.mimetype,
                    fileSize: req.file.size,
                    originalFile: req.file.filename,
                    extractedText: extractedText,
                    processingStatus: "processed"
                }
            });

            res.status(201).json({
                success: true,
                message: "Document uploaded successfully!",
                document: document
            });

        } catch (error) {
            console.error("Document upload error:", error);

            res.status(500).json({
                success: false,
                message: error.message || "Unable to upload document."
            });
        }
    }
);

// =========================
// CREATE NEW DOCUMENT
// =========================

router.post("/create", authMiddleware, async (req, res) => {
    try {
        const { fileName, content } = req.body;
        const userId = req.user.userId;

        const document = await prisma.document.create({
            data: {
                userId: Number(userId),
                fileName: fileName && fileName.trim() ? fileName.trim() : "Untitled Document",
                fileType: "text/html",
                fileSize: content ? Buffer.byteLength(content, "utf8") : 0,
                editedContent: content || "",
                extractedText: content || "",
                processingStatus: "edited"
            }
        });

        res.status(201).json({
            success: true,
            message: "Document created successfully!",
            document: document
        });
    } catch (error) {
        console.error("Create document error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to create document."
        });
    }
});

// =========================
// GET USER DOCUMENTS
// =========================

router.get("/user/:userId", authMiddleware, async (req, res) => {
    try {
        const userId = Number(req.params.userId);

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: "Valid user ID is required."
            });
        }

        if (req.user.userId !== userId) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to access these documents."
            });
        }

        const documents = await prisma.document.findMany({
            where: {
                userId: userId
            },
            orderBy: {
                updatedAt: "desc"
            }
        });

        res.status(200).json({
            success: true,
            documents: documents
        });

    } catch (error) {
        console.error("Get documents error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch documents."
        });
    }
});

// =========================
// GET SINGLE DOCUMENT
// =========================

router.get("/:id", authMiddleware, async (req, res) => {
    try {
        const documentId = Number(req.params.id);

        if (!documentId) {
            return res.status(400).json({
                success: false,
                message: "Valid document ID is required."
            });
        }

        const document = await prisma.document.findUnique({
            where: {
                id: documentId
            }
        });

        if (!document) {
            return res.status(404).json({
                success: false,
                message: "Document not found."
            });
        }

        if (document.userId !== req.user.userId) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to access this document."
            });
        }

        res.status(200).json({
            success: true,
            document: document
        });
    } catch (error) {
        console.error("Get document error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to fetch document."
        });
    }
});

// =========================
// UPDATE DOCUMENT
// =========================

router.put("/:id", authMiddleware, async (req, res) => {
    try {
        const documentId = Number(req.params.id);
        const { editedContent, content, fileName, extractedText } = req.body;

        if (!documentId) {
            return res.status(400).json({
                success: false,
                message: "Valid document ID is required."
            });
        }

        const document = await prisma.document.findUnique({
            where: {
                id: documentId
            }
        });

        if (!document) {
            return res.status(404).json({
                success: false,
                message: "Document not found."
            });
        }

        // Ownership verification
        if (document.userId !== req.user.userId) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to update this document."
            });
        }

        const resolvedContent = editedContent !== undefined ? editedContent : content;
        const updateData = {};
        if (resolvedContent !== undefined) {
            updateData.editedContent = resolvedContent;
            updateData.processingStatus = "edited";
        }
        if (extractedText !== undefined) {
            updateData.extractedText = extractedText;
        }

        if (fileName && typeof fileName === "string" && fileName.trim()) {
            updateData.fileName = fileName.trim();
        }

        const updatedDocument = await prisma.document.update({
            where: {
                id: documentId
            },
            data: updateData
        });

        res.status(200).json({
            success: true,
            message: "Document saved successfully!",
            document: updatedDocument
        });

    } catch (error) {
        console.error("Update document error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to save document."
        });
    }
});

// =========================
// DELETE DOCUMENT
// =========================

router.delete("/:id", authMiddleware, async (req, res) => {
    try {
        const documentId = Number(req.params.id);

        if (!documentId) {
            return res.status(400).json({
                success: false,
                message: "Valid document ID is required."
            });
        }

        const document = await prisma.document.findUnique({
            where: {
                id: documentId
            }
        });

        if (!document) {
            return res.status(404).json({
                success: false,
                message: "Document not found."
            });
        }

        // Ownership verification
        if (document.userId !== req.user.userId) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to delete this document."
            });
        }

        // Delete from DB
        await prisma.document.delete({
            where: {
                id: documentId
            }
        });

        // Safely remove physical file from disk if it exists
        if (document.originalFile) {
            const diskPath = path.join(__dirname, "../uploads", document.originalFile);
            if (fs.existsSync(diskPath)) {
                try {
                    fs.unlinkSync(diskPath);
                } catch (unlinkErr) {
                    console.warn("Unable to remove physical file:", unlinkErr.message);
                }
            }
        }

        res.status(200).json({
            success: true,
            message: "Document deleted successfully!"
        });

    } catch (error) {
        console.error("Delete document error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to delete document."
        });
    }
});

module.exports = router;
