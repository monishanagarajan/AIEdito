process.env.NODE_ENV = "test";
const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../server");
const prisma = require("../lib/prisma");

let server;
let baseUrl;
let testToken = "";
let testUserId = null;
let testDocId = null;
const uniqueTimestamp = Date.now();
const testEmail = `test_${uniqueTimestamp}@aiedito.test`;
const testPassword = "Password123!";

test.before(async () => {
    // Start server on an ephemeral port for testing
    await new Promise((resolve) => {
        server = http.createServer(app);
        server.listen(0, () => {
            const port = server.address().port;
            baseUrl = `http://localhost:${port}`;
            resolve();
        });
    });
});

test.after(async () => {
    // Cleanup created test document and user safely
    if (testDocId) {
        try {
            await prisma.document.delete({ where: { id: testDocId } });
        } catch (_) {}
    }
    if (testUserId) {
        try {
            await prisma.user.delete({ where: { id: testUserId } });
        } catch (_) {}
    }
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    await prisma.$disconnect();
});

// Helper for HTTP requests
async function makeRequest(method, urlPath, body = null, token = null) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(`${baseUrl}${urlPath}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
}

test.describe("AIEdito Backend Health & System Tests", () => {
    test("Health check endpoint returns status 200", async () => {
        const { status, data } = await makeRequest("GET", "/api/health");
        assert.strictEqual(status, 200);
        assert.strictEqual(data.success, true);
    });

    test("Database connection endpoint reports successful Postgres status", async () => {
        const { status, data } = await makeRequest("GET", "/api/db-test");
        assert.strictEqual(status, 200);
        assert.strictEqual(data.success, true);
        assert.strictEqual(typeof data.userCount, "number");
    });
});

test.describe("Authentication & Authorization Tests", () => {
    test("Signup rejects missing fields", async () => {
        const { status, data } = await makeRequest("POST", "/api/auth/signup", {
            fullName: "Test User",
        });
        assert.strictEqual(status, 400);
        assert.strictEqual(data.success, false);
    });

    test("Signup rejects passwords shorter than 6 characters", async () => {
        const { status, data } = await makeRequest("POST", "/api/auth/signup", {
            fullName: "Short Password User",
            email: `short_${uniqueTimestamp}@aiedito.test`,
            password: "123",
        });
        assert.strictEqual(status, 400);
        assert.strictEqual(data.success, false);
    });

    test("Signup creates new user and returns JWT token", async () => {
        const { status, data } = await makeRequest("POST", "/api/auth/signup", {
            fullName: "Automated Tester",
            email: testEmail,
            password: testPassword,
        });
        assert.strictEqual(status, 201);
        assert.strictEqual(data.success, true);
        assert.ok(data.token, "Token should be returned on signup");
        assert.ok(data.user.id, "User ID should be returned");
        testUserId = data.user.id;
        testToken = data.token;
    });

    test("Signup rejects duplicate email with 409", async () => {
        const { status, data } = await makeRequest("POST", "/api/auth/signup", {
            fullName: "Duplicate User",
            email: testEmail,
            password: testPassword,
        });
        assert.strictEqual(status, 409);
        assert.strictEqual(data.success, false);
    });

    test("Login succeeds with valid credentials and returns JWT", async () => {
        const { status, data } = await makeRequest("POST", "/api/auth/login", {
            email: testEmail,
            password: testPassword,
        });
        assert.strictEqual(status, 200);
        assert.strictEqual(data.success, true);
        assert.ok(data.token);
        assert.strictEqual(data.user.email, testEmail.toLowerCase());
    });

    test("Login fails with incorrect password", async () => {
        const { status, data } = await makeRequest("POST", "/api/auth/login", {
            email: testEmail,
            password: "WrongPassword999!",
        });
        assert.strictEqual(status, 401);
        assert.strictEqual(data.success, false);
    });

    test("Protected route GET /api/auth/me succeeds with token", async () => {
        const { status, data } = await makeRequest("GET", "/api/auth/me", null, testToken);
        assert.strictEqual(status, 200);
        assert.strictEqual(data.success, true);
        assert.strictEqual(data.user.id, testUserId);
    });

    test("Protected route GET /api/auth/me rejects missing token with 401", async () => {
        const { status, data } = await makeRequest("GET", "/api/auth/me");
        assert.strictEqual(status, 401);
        assert.strictEqual(data.success, false);
    });

    test("Update profile PUT /api/auth/profile modifies name in database", async () => {
        const updatedName = "Updated Tester Name";
        const { status, data } = await makeRequest(
            "PUT",
            "/api/auth/profile",
            { fullName: updatedName },
            testToken
        );
        assert.strictEqual(status, 200);
        assert.strictEqual(data.success, true);
        assert.strictEqual(data.user.name, updatedName);
    });
});

test.describe("Document Management & CRUD Tests", () => {
    test("Create document POST /api/documents/create saves document in database", async () => {
        const { status, data } = await makeRequest(
            "POST",
            "/api/documents/create",
            {
                fileName: "Automated QA Document.txt",
                content: "<p>This is a test document created by the automated QA test suite.</p>",
            },
            testToken
        );
        assert.strictEqual(status, 201);
        assert.strictEqual(data.success, true);
        assert.ok(data.document.id);
        testDocId = data.document.id;
    });

    test("Get user documents GET /api/documents/user/:userId returns user documents", async () => {
        const { status, data } = await makeRequest(
            "GET",
            `/api/documents/user/${testUserId}`,
            null,
            testToken
        );
        assert.strictEqual(status, 200);
        assert.strictEqual(data.success, true);
        assert.ok(Array.isArray(data.documents));
        assert.ok(data.documents.some((d) => d.id === testDocId));
    });

    test("Get single document GET /api/documents/:id returns document details", async () => {
        const { status, data } = await makeRequest(
            "GET",
            `/api/documents/${testDocId}`,
            null,
            testToken
        );
        assert.strictEqual(status, 200);
        assert.strictEqual(data.success, true);
        assert.strictEqual(data.document.id, testDocId);
    });

    test("Update document PUT /api/documents/:id updates content and renames document", async () => {
        const updatedTitle = "Renamed QA Document.txt";
        const updatedContent = "<p>Updated content with <strong>bold text</strong>.</p>";
        const { status, data } = await makeRequest(
            "PUT",
            `/api/documents/${testDocId}`,
            {
                fileName: updatedTitle,
                editedContent: updatedContent,
            },
            testToken
        );
        assert.strictEqual(status, 200);
        assert.strictEqual(data.success, true);
        assert.strictEqual(data.document.fileName, updatedTitle);
        assert.strictEqual(data.document.editedContent, updatedContent);
    });

    test("Foreign user cannot access or modify another user's document", async () => {
        // Generate a fake token for a different user ID
        const jwt = require("jsonwebtoken");
        const foreignToken = jwt.sign(
            { userId: 999999, email: "foreign@test.com" },
            process.env.JWT_SECRET || "aiedito_super_secret_key_2026",
            { expiresIn: "1h" }
        );

        const { status } = await makeRequest(
            "PUT",
            `/api/documents/${testDocId}`,
            { editedContent: "Hacked content" },
            foreignToken
        );
        assert.strictEqual(status, 403, "Should reject modification from unauthorized user");
    });

    test("Delete document DELETE /api/documents/:id removes document from database", async () => {
        const { status, data } = await makeRequest(
            "DELETE",
            `/api/documents/${testDocId}`,
            null,
            testToken
        );
        assert.strictEqual(status, 200);
        assert.strictEqual(data.success, true);
        testDocId = null; // Mark as deleted so after() hook doesn't re-delete
    });
});

test.describe("Real Gemini AI Integration Tests", () => {
    test("POST /api/ai/process rejects empty text", async () => {
        const { status, data } = await makeRequest("POST", "/api/ai/process", {
            text: "",
            task: "grammar",
        });
        assert.strictEqual(status, 400);
        assert.strictEqual(data.success, false);
    });

    test("POST /api/ai/process successfully executes grammar correction via Gemini", async () => {
        const input = "She dont likes apples and she have two cat.";
        const { status, data } = await makeRequest("POST", "/api/ai/process", {
            text: input,
            task: "grammar",
        });
        assert.ok(status === 200 || status === 429, "Expected 200 (success) or 429 (quota rate-limit)");
        if (status === 200) {
            assert.strictEqual(data.success, true);
            assert.ok(data.result, "AI result should not be empty");
        } else {
            assert.strictEqual(data.isRateLimited, true);
        }
    });

    test("POST /api/ai/process successfully generates bulleted ideas via Gemini", async () => {
        const input = "AI in modern software development and code quality assurance.";
        const { status, data } = await makeRequest("POST", "/api/ai/process", {
            text: input,
            task: "ideas",
        });
        assert.ok(status === 200 || status === 429, "Expected 200 (success) or 429 (quota rate-limit)");
        if (status === 200) {
            assert.strictEqual(data.success, true);
            assert.ok(data.result.length > 50, "Ideas result should contain substantial suggestions");
        } else {
            assert.strictEqual(data.isRateLimited, true);
        }
    });

    test("POST /api/ai/chat answers contextual questions based on document content", async () => {
        const documentContext = "Project Apollo was initiated in 1961 with the goal of landing humans on the Moon. It succeeded in 1969 with Apollo 11.";
        const { status, data } = await makeRequest("POST", "/api/ai/chat", {
            message: "What year did Project Apollo succeed according to the document?",
            documentContext,
            history: [],
        });
        assert.ok(status === 200 || status === 429, "Expected 200 (success) or 429 (quota rate-limit)");
        if (status === 200) {
            assert.strictEqual(data.success, true);
            assert.ok(
                data.reply.includes("1969"),
                "AI Chat reply should accurately cite 1969 from the document context"
            );
        } else {
            assert.strictEqual(data.isRateLimited, true);
        }
    });
});
