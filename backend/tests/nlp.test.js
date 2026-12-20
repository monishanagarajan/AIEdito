process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = "nlp-test-only";
process.env.GEMINI_API_KEY = "test-only";
const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const app = require("../server");
const request = global.fetch;
const token = jwt.sign({ id: "test" }, process.env.SESSION_SECRET);
let server, url, output, calls;

test.before(async () => {
    server = app.listen(0, "127.0.0.1");
    await require("node:events").once(server, "listening");
    url = "http://127.0.0.1:" + server.address().port + "/api/nlp/";
    global.fetch = async () => {
        calls++;
        if (output instanceof Error) throw output;
        if (output === 429) return Response.json({ error: { code: 429, message: "quota" } }, { status: 429 });
        const text = typeof output === "string" ? output : JSON.stringify(output);
        return Response.json({ candidates: [{ content: { role: "model", parts: [{ text }] } }] });
    };
});
test.after(() => {
    global.fetch = request;
    server.close();
});

async function post(task, text, fixture, status = 200, tone, auth = true) {
    output = fixture;
    calls = 0;
    const response = await request(url + task, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: auth ? "Bearer " + token : "" },
        body: JSON.stringify({ text, tone })
    });
    const body = await response.json();
    assert.equal(response.status, status, JSON.stringify(body));
    assert.equal(body.success, status === 200);
    assert.equal(calls, [400, 401].includes(status) ? 0 : 1);
    if (body.success) assert.equal(body.result.originalText, text);
    return body.result;
}

const span = original => ({ original, occurrence: 1 });
const edit = (kind, original, replacement, occurrence = 1) => ({
    suggestions: [{ kind, original, occurrence, replacement, reason: "Check context" }]
});

test("authentication, input and tone validation before generation", async () => {
    await post("analyze", "x", null, 401, undefined, false);
    for (const text of [" ", null, {}, "a".repeat(20001)]) await post("analyze", text, null, 400);
    await post("improve-writing", "Hello", null, 400, "invalid");
});

test("correct text and repeated UTF-16 offsets", async () => {
    const clean = await post("check-grammar", "She runs.", { suggestions: [] });
    assert.deepEqual(clean.suggestions, []);
    const result = await post("check-grammar", "🙂 I are here. We are here.",
        edit("grammar", "are", "am"));
    assert.equal(result.suggestions[0].start, 5);
    const repeated = await post("check-spelling", "teh teh", edit("spelling", "teh", "the", 2));
    assert.equal(repeated.suggestions[0].start, 4);
    assert.equal(repeated.suggestions[0].end, 7);
});

test("OCR and vocabulary require review, all tones supported", async () => {
    const ocr = await post("analyze-ocr", "We received the inv0ice today.", edit("ocr", "inv0ice", "invoice"));
    assert.equal(ocr.suggestions[0].start, 16);
    assert.equal(ocr.suggestions[0].requiresReview, true);
    assert.equal(ocr.suggestions[0].replacement, "invoice");
    await post("suggest-words", "good", edit("vocabulary", "good", "excellent"));
    for (const tone of ["simple", "professional", "formal", "creative"]) {
        await post("improve-writing", "Hi.", edit("rewrite", "Hi.", "Hello."), 200, tone);
    }
});

test("structured entities retain exact source values and offsets", async () => {
    const values = { person: "Maya Rao", organization: "Acme", email: "a@example.org",
        phone: "+91 1234567890", date: "2026-01-02", money: "$100.25", account: "000123" };
    const text = Object.values(values).join(" ");
    const entities = Object.entries(values).map(([type, value]) => ({ type, ...span(value) }));
    const result = await post("analyze", text, { entities, suggestions: [], language: "English", tone: "neutral" });
    for (const entity of result.entities) {
        assert.equal(text.slice(entity.start, entity.end), values[entity.type]);
        assert.ok(entity.requiresReview);
    }
    for (const value of Object.values(values).slice(2)) {
        const r = await post("improve-writing", value, edit("rewrite", value, "changed"));
        assert.equal(r.suggestions[0].replacement, null);
    }
});

test("summary excerpts must exist in source", async () => {
    const result = await post("summarize", "One. Two.", { excerpts: [span("Two.")] });
    assert.equal(result.summary, "Two.");
    await post("summarize", "One.", { excerpts: [span("Missing.")] }, 502);
});

test("malformed, ungrounded, timeout and quota responses", async () => {
    for (const fixture of ["{", {}, { suggestions: "bad" }, edit("ocr", "absent", "word"),
        edit("ocr", "???", "word"), edit("grammar", "abc", "def")]) {
        await post("analyze-ocr", "abc ???", fixture, 502);
    }
    await post("analyze", "abc", new Error("AbortError"), 504);
    await post("analyze", "abc", 429, 429);
});
