
const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { PDFParse } = require("pdf-parse");
const mammoth = require("mammoth");

const prisma = require("../lib/prisma");
const authMiddleware = require("../middleware/authMiddleware");

const { runEasyOCR } = require("../services/easyOcrService");

const {
    isAzureOcrConfigured,
    runAzureDocumentOCR
} = require("../services/azureDocumentOcrService");

const router = express.Router();

// =========================
// MULTER FILE STORAGE
// =========================

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = path.join(__dirname, "../uploads", file.mimetype==="application/pdf" ? ".pdfs" : "");

        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }

        cb(null, uploadDir);
    },

    filename: (req, file, cb) => {
        const sanitized = file.originalname.replace(
            /[^a-zA-Z0-9._-]/g,
            "_"
        );

        const uniqueName = require("node:crypto").randomUUID() + "-" + sanitized.slice(-140);

        cb(null, uniqueName);
    }
});

const upload = multer({
    storage: storage,

    limits: {
        fileSize: 25 * 1024 * 1024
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

        if (allowedTypes.includes(file.mimetype) &&
            (/\.pdf$/i.test(file.originalname) === (file.mimetype==="application/pdf"))) {
            cb(null, true);
        } else {
            cb(
                new Error(
                    "Unsupported file type. Supported: PDF, DOCX, TXT, PNG, JPG"
                )
            );
        }
    }
});

// =========================
// TEXT EXTRACTION FUNCTION
// =========================

const escapeText = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const extractTextFromFile = async (
    filePath,
    mimeType,
    originalName
) => {
    const extension = path.extname(originalName).toLowerCase();

    // =========================
    // TXT EXTRACTION
    // =========================

    if (extension === ".txt") {
        return escapeText(fs.readFileSync(filePath, "utf8")).split(/\r?\n/).map(line => "<p>" + (line || "<br>") + "</p>").join("");
    }

    // =========================
    // PDF EXTRACTION
    // =========================

    if (extension === ".pdf") {
        let parser;

        try {
            parser = new PDFParse({
                data: fs.readFileSync(filePath)
            });

            const res = await parser.getText();

            if (res.pages?.length && !res.pages.some(page => page.text?.trim()) && isAzureOcrConfigured()) {
                const scan = await runAzureDocumentOCR(filePath);
                if (scan.text?.trim()) return escapeText(scan.text).split(/\r?\n/)
                    .map(line => "<p>" + (line || "<br>") + "</p>").join("");
            }
            if (res.pages?.length) {
                return res.pages.map(page => escapeText(page.text || "").split(/\r?\n/)
                    .map(line => "<p>" + (line || "<br>") + "</p>").join(""))
                    .join('<div class="word-page-break" data-page-split="true"></div>');
            }
            const rawText = escapeText(res?.text || "");

            const paragraphs = rawText
                .split(/\r?\n\s*\r?\n/)
                .map(p => p.trim())
                .filter(Boolean);

            if (paragraphs.length > 0) {
                return paragraphs
                    .map(
                        p =>
                            `<p>${p.replace(/\r?\n/g, "<br>")}</p>`
                    )
                    .join("");
            }

            return rawText
                ? `<p>${rawText.replace(/\r?\n/g, "<br>")}</p>`
                : "";

        } catch (pdfErr) {
            console.error(
                "PDF Extraction error:",
                pdfErr.message
            );

            return "";

        } finally {
            if (parser) {
                try {
                    await parser.destroy();
                } catch (destroyErr) {
                    console.warn(
                        "PDF parser cleanup warning:",
                        destroyErr.message
                    );
                }
            }
        }
    }

    // =========================
    // DOCX EXTRACTION
    // =========================

    if (extension === ".docx") {
        try {
            const result = await mammoth.convertToHtml({
                path: filePath
            });

            return result.value || "";

        } catch (docxErr) {
            console.error(
                "DOCX Extraction error:",
                docxErr.message
            );

            return "";
        }
    }

    // =========================
    // IMAGE OCR
    // AZURE PRIMARY
    // EASYOCR FALLBACK
    // =========================

    if (
        mimeType === "image/png" ||
        mimeType === "image/jpeg" ||
        mimeType === "image/jpg"
    ) {
        let ocrData = null;

        // 1. AZURE DOCUMENT INTELLIGENCE

        if (isAzureOcrConfigured()) {
            try {
                console.log(
                    "[Document OCR] Using Azure Document Intelligence..."
                );

                const azureData = await runAzureDocumentOCR(filePath);

                if (
                    azureData &&
                    Array.isArray(azureData.regions) &&
                    azureData.regions.length > 0
                ) {
                    ocrData = {
                        ...azureData,
                        ocrSource: "azure-document-intelligence"
                    };

                    console.log(
                        "[Document OCR] Azure OCR regions:",
                        ocrData.regions.length
                    );
                } else {
                    console.warn(
                        "[Document OCR] Azure returned no text regions. Trying EasyOCR."
                    );
                }

            } catch (azureError) {
                console.error(
                    "[Document OCR] Azure OCR failed:",
                    azureError.message
                );
            }
        } else {
            console.log(
                "[Document OCR] Azure is not configured. Using EasyOCR fallback."
            );
        }

        // 2. EASYOCR FALLBACK

        if (!ocrData) {
            try {
                console.log(
                    "[Document OCR] Using EasyOCR fallback..."
                );

                const easyOcrData = await runEasyOCR(filePath);

                ocrData = {
                    ...easyOcrData,
                    ocrSource: "easyocr"
                };

                console.log(
                    "[Document OCR] EasyOCR regions:",
                    ocrData.regions?.length || 0
                );

            } catch (ocrError) {
                console.error(
                    "[Document OCR] EasyOCR failed:",
                    ocrError.message
                );

                ocrData = {
                    text: "",
                    regions: [],
                    objects: [],
                    imageWidth: null,
                    imageHeight: null,
                    ocrSource: "none"
                };
            }
        }

        return JSON.stringify(ocrData);
    }

    return "";
};

// =========================
// UPLOAD DOCUMENT
// =========================

router.post(
    "/upload",
    authMiddleware,
    (req,res,next) => upload.single("document")(req,res,error=>{
        if (!error) return next();
        const large = error.code === "LIMIT_FILE_SIZE";
        return res.status(large ? 413 : 400).json({success:false,message:large ? "Maximum file size is 25 MB." : "Unsupported upload."});
    }),

    async (req, res) => {
        try {
            // Check uploaded file

            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: "Please select a valid document to upload."
                });
            }

            if (req.file.mimetype==="application/pdf") {
                const header = Buffer.alloc(5);
                const file = await fs.promises.open(req.file.path, "r");
                try { await file.read(header,0,5,0); } finally { await file.close(); }
                if (header.toString()!=="%PDF-") {
                    await fs.promises.unlink(req.file.path);
                    return res.status(400).json({success:false,message:"Invalid PDF file."});
                }
            }
            const userId = req.user.userId;

            // Verify user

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

            const skipOcr =
                req.body?.skipOcr === "true" ||
                req.body?.skipOcr === true;

            // Extract document content

            const extractedText = skipOcr
                ? ""
                : await extractTextFromFile(
                    filePath,
                    req.file.mimetype,
                    req.file.originalname
                );

            // Save document information

            const document = await prisma.document.create({
                data: {
                    userId: Number(userId),
                    fileName: req.file.originalname,
                    fileType: req.file.mimetype,
                    fileSize: req.file.size,
                    originalFile: req.file.mimetype==="application/pdf" ? ".pdfs/"+req.file.filename : req.file.filename,
                    extractedText: extractedText,
                    processingStatus: "processed"
                }
            });

            return res.status(201).json({
                success: true,
                message: "Document uploaded successfully!",
                document: document
            });

        } catch (error) {
            console.error(
                "Document upload error:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    error.message ||
                    "Unable to upload document."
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

                fileName:
                    fileName && fileName.trim()
                        ? fileName.trim()
                        : "Untitled Document",

                fileType: "text/html",

                fileSize: content
                    ? Buffer.byteLength(content, "utf8")
                    : 0,

                editedContent: content || "",
                extractedText: content || "",
                processingStatus: "edited"
            }
        });

        return res.status(201).json({
            success: true,
            message: "Document created successfully!",
            document: document
        });

    } catch (error) {
        console.error(
            "Create document error:",
            error
        );

        return res.status(500).json({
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
            ...(req.query.summary === "1" && {
                select: { id: true, fileName: true, fileType: true, fileSize: true, updatedAt: true }
            }),
            where: {
                userId: userId
            },

            orderBy: {
                updatedAt: "desc"
            }
        });

        return res.status(200).json({
            success: true,
            documents: documents
        });

    } catch (error) {
        console.error(
            "Get documents error:",
            error
        );

        return res.status(500).json({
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

        return res.status(200).json({
            success: true,
            document: document
        });

    } catch (error) {
        console.error(
            "Get document error:",
            error
        );

        return res.status(500).json({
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

        const {
            editedContent,
            content,
            fileName,
            extractedText
        } = req.body;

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

        const resolvedContent =
            editedContent !== undefined
                ? editedContent
                : content;

        const updateData = {};

        if (resolvedContent !== undefined) {
            updateData.editedContent = resolvedContent;
            updateData.processingStatus = "edited";
        }

        if (extractedText !== undefined) {
            updateData.extractedText = extractedText;
        }

        if (
            fileName &&
            typeof fileName === "string" &&
            fileName.trim()
        ) {
            updateData.fileName = fileName.trim();
        }

        const updatedDocument = await prisma.document.update({
            where: {
                id: documentId
            },

            data: updateData
        });

        return res.status(200).json({
            success: true,
            message: "Document saved successfully!",
            document: updatedDocument
        });

    } catch (error) {
        console.error(
            "Update document error:",
            error
        );

        return res.status(500).json({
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

        // Delete from database

        await prisma.document.delete({
            where: {
                id: documentId
            }
        });

        // Remove physical file

        if (document.originalFile) {
            const diskPath = path.join(
                __dirname,
                "../uploads",
                document.originalFile
            );

            if (fs.existsSync(diskPath)) {
                try {
                    fs.unlinkSync(diskPath);

                } catch (unlinkErr) {
                    console.warn(
                        "Unable to remove physical file:",
                        unlinkErr.message
                    );
                }
            }
        }

        return res.status(200).json({
            success: true,
            message: "Document deleted successfully!"
        });

    } catch (error) {
        console.error(
            "Delete document error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Unable to delete document."
        });
    }
});

module.exports = router;
