process.env.NODE_ENV = "test";
const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const path = require("path");
const fs = require("fs");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../server");
const prisma = require("../lib/prisma");

let server;
let baseUrl;
let testToken = "";
let testUserId = null;
const uniqueTimestamp = Date.now();
const testEmail = `canva_tester_${uniqueTimestamp}@aiedito.test`;
const testPassword = "Password123!";

test.before(async () => {
    await new Promise((resolve) => {
        server = http.createServer(app);
        server.listen(0, () => {
            const port = server.address().port;
            baseUrl = `http://localhost:${port}`;
            resolve();
        });
    });

    // Create user and obtain token
    const res = await fetch(`${baseUrl}/api/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            fullName: "Canva Tester",
            email: testEmail,
            password: testPassword
        })
    });
    const data = await res.json();
    testToken = data.token;
    testUserId = data.user?.id;
});

test.after(async () => {
    if (testUserId) {
        await prisma.document.deleteMany({ where: { userId: testUserId } });
        await prisma.user.deleteMany({ where: { id: testUserId } });
    }
    await new Promise((resolve) => server.close(resolve));
});

test.describe("Canva Image AI & Design API Tests", () => {
    test("GET /api/image-ai/status returns status and supported capabilities", async () => {
        const res = await fetch(`${baseUrl}/api/image-ai/status`);
        assert.strictEqual(res.status, 200);
        const data = await res.json();
        assert.strictEqual(data.success, true);
        assert.ok(Array.isArray(data.supportedFeatures));
        assert.ok(data.supportedFeatures.includes("text-to-image"));
        assert.ok(data.supportedFeatures.includes("background-removal"));
        assert.ok(data.supportedFeatures.includes("ai-design-assistant"));
    });

    test("POST /api/image-ai/generate rejects missing authentication with 401", async () => {
        const res = await fetch(`${baseUrl}/api/image-ai/generate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt: "A glowing futuristic crystal" })
        });
        assert.strictEqual(res.status, 401);
    });

    test("POST /api/image-ai/generate rejects empty prompt with 400", async () => {
        const res = await fetch(`${baseUrl}/api/image-ai/generate`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${testToken}`
            },
            body: JSON.stringify({ prompt: "   " })
        });
        assert.strictEqual(res.status, 400);
    });

    test("POST /api/image-ai/remove-bg rejects missing image URL with 400", async () => {
        const res = await fetch(`${baseUrl}/api/image-ai/remove-bg`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${testToken}`
            },
            body: JSON.stringify({})
        });
        assert.strictEqual(res.status, 400);
    });

    test("POST /api/image-ai/inpaint rejects missing image URL with 400", async () => {
        const res = await fetch(`${baseUrl}/api/image-ai/inpaint`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${testToken}`
            },
            body: JSON.stringify({ prompt: "Replace with chair" })
        });
        assert.strictEqual(res.status, 400);
    });

    test("POST /api/image-ai/extract-text rejects missing image input with 400", async () => {
        const res = await fetch(`${baseUrl}/api/image-ai/extract-text`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${testToken}`
            },
            body: JSON.stringify({})
        });
        assert.strictEqual(res.status, 400);
        const data = await res.json();
        assert.strictEqual(data.success, false);
    });

    test("POST /api/image-ai/inpaint-text rejects missing image or regions with 400", async () => {
        const res = await fetch(`${baseUrl}/api/image-ai/inpaint-text`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${testToken}`
            },
            body: JSON.stringify({})
        });
        assert.strictEqual(res.status, 400);
    });

    test("POST /api/image-ai/inpaint-text performs localized background inpainting preserving unaffected pixels", async () => {
        const res = await fetch(`${baseUrl}/api/image-ai/inpaint-text`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${testToken}`
            },
            body: JSON.stringify({
                imageBase64: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
                regions: [{ left: 0, top: 0, width: 1, height: 1 }]
            })
        });
        assert.strictEqual(res.status, 200);
        const data = await res.json();
        assert.strictEqual(data.success, true);
        assert.ok(data.inpaintedImage);
        assert.strictEqual(data.unaffectedPixelsPreserved, true);
    });

    test("POST /api/image-ai/decompose-design rejects missing image input with 400", async () => {
        const res = await fetch(`${baseUrl}/api/image-ai/decompose-design`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${testToken}`
            },
            body: JSON.stringify({})
        });
        assert.strictEqual(res.status, 400);
    });

    test("POST /api/image-ai/decompose-design breaks poster into multi-layered Canva elements", async () => {
        const posterPath = path.join(__dirname, "../python/summer_sale_poster.png");
        if (!fs.existsSync(posterPath)) return;

        const posterBuf = fs.readFileSync(posterPath);
        const posterBase64 = `data:image/png;base64,${posterBuf.toString("base64")}`;

        const res = await fetch(`${baseUrl}/api/image-ai/decompose-design`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${testToken}`
            },
            body: JSON.stringify({ imageBase64: posterBase64 })
        });
        assert.strictEqual(res.status, 200);
        const data = await res.json();
        assert.strictEqual(data.success, true);
        assert.ok(data.canvas);
        assert.ok(data.elements.length >= 8);
        assert.strictEqual(data.unaffectedPixelsPreserved, true);

        // Verify key text elements and graphic layers are separated
        const elementNames = data.elements.map(e => e.name);
        assert.ok(elementNames.some(n => n.includes("Base Background")));
        assert.ok(elementNames.some(n => n.includes("Palm Tree")));
        assert.ok(elementNames.some(n => n.includes("Limited Offer")));
        assert.ok(elementNames.some(n => n.includes("Summer")));
        assert.ok(elementNames.some(n => n.includes("Sale")));
    });

    test("POST /api/image-ai/assistant provides headlines, colors, and fonts via Gemini", async () => {
        const res = await fetch(`${baseUrl}/api/image-ai/assistant`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${testToken}`
            },
            body: JSON.stringify({ prompt: "College Tech Symposium 2026" })
        });
        assert.strictEqual(res.status, 200);
        const data = await res.json();
        assert.strictEqual(data.success, true);
        assert.ok(data.result);
        assert.ok(typeof data.result.text === "string");
        assert.ok(Array.isArray(data.result.headlines));
        assert.ok(Array.isArray(data.result.colors));
        assert.ok(Array.isArray(data.result.fonts));
    });

    test("Design Persistence: Save and retrieve full Canva design JSON in database", async () => {
        const mockDesign = {
            title: "Summer Tech Conference",
            dimensions: { width: 1080, height: 1080 },
            backgroundColor: "#0d0f18",
            isTransparent: false,
            canvasData: {
                version: "7.4.0",
                objects: [
                    { type: "rect", left: 100, top: 100, width: 200, height: 200, fill: "#6366f1" },
                    { type: "textbox", left: 100, top: 350, text: "AI & Innovation Summit", fontSize: 36, fill: "#ffffff" }
                ]
            }
        };

        // 1. Create document with design JSON
        const createRes = await fetch(`${baseUrl}/api/documents/create`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${testToken}`
            },
            body: JSON.stringify({
                fileName: mockDesign.title,
                content: JSON.stringify(mockDesign)
            })
        });
        assert.strictEqual(createRes.status, 201);
        const createData = await createRes.json();
        const docId = createData.document.id;

        // 2. Retrieve document and verify structure
        const getRes = await fetch(`${baseUrl}/api/documents/${docId}`, {
            headers: { Authorization: `Bearer ${testToken}` }
        });
        assert.strictEqual(getRes.status, 200);
        const getData = await getRes.json();
        const parsed = JSON.parse(getData.document.editedContent);
        assert.strictEqual(parsed.title, "Summer Tech Conference");
        assert.strictEqual(parsed.dimensions.width, 1080);
        assert.strictEqual(parsed.canvasData.objects.length, 2);

        // 3. Update design document
        mockDesign.backgroundColor = "#1e1b4b";
        const updateRes = await fetch(`${baseUrl}/api/documents/${docId}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${testToken}`
            },
            body: JSON.stringify({
                fileName: "Updated Tech Summit",
                content: JSON.stringify(mockDesign)
            })
        });
        assert.strictEqual(updateRes.status, 200);
        const updateData = await updateRes.json();
        assert.strictEqual(updateData.document.fileName, "Updated Tech Summit");
        const updatedParsed = JSON.parse(updateData.document.editedContent);
        assert.strictEqual(updatedParsed.backgroundColor, "#1e1b4b");
    });
});
