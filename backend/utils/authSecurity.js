const crypto = require("crypto");

/**
 * Hash a sensitive token or secret with SHA-256 hex digest before DB lookup/storage.
 */
function sha256Hex(raw) {
    return crypto.createHash("sha256").update(String(raw)).digest("hex");
}

/**
 * Generate a PKCE code verifier and derive its S256 code challenge.
 */
function generatePkcePair() {
    const codeVerifier = crypto.randomBytes(32).toString("base64url");
    const codeChallenge = crypto
        .createHash("sha256")
        .update(codeVerifier)
        .digest("base64url");
    return { codeVerifier, codeChallenge };
}

/**
 * Parse Cookie header into key-value dictionary without extra dependencies.
 */
function parseCookies(req) {
    const header = req.headers?.cookie || "";
    const out = {};
    if (!header) return out;
    header.split(";").forEach((part) => {
        const idx = part.indexOf("=");
        if (idx > 0) {
            const key = part.slice(0, idx).trim();
            const val = part.slice(idx + 1).trim();
            try {
                out[key] = decodeURIComponent(val);
            } catch {
                out[key] = val;
            }
        }
    });
    return out;
}

/**
 * Set HTTP-only JWT session cookie + CSRF double-submit token cookie.
 */
function setSessionCookies(res, token, maxAgeMs = 7 * 24 * 60 * 60 * 1000) {
    const isProd = process.env.NODE_ENV === "production";
    const maxAgeSec = Math.floor(maxAgeMs / 1000);
    const csrfToken = crypto.randomBytes(24).toString("hex");
    const secureFlag = isProd ? "; Secure" : "";

    res.setHeader("Set-Cookie", [
        `aieditoSession=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${maxAgeSec}; SameSite=Lax${secureFlag}`,
        `aieditoCsrf=${encodeURIComponent(csrfToken)}; Path=/; Max-Age=${maxAgeSec}; SameSite=Lax${secureFlag}`
    ]);
    return csrfToken;
}

/**
 * Invalidate session and CSRF cookies on logout.
 */
function clearSessionCookies(res) {
    res.setHeader("Set-Cookie", [
        "aieditoSession=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax",
        "aieditoCsrf=; Path=/; Max-Age=0; SameSite=Lax"
    ]);
}

/**
 * Lightweight sliding-window rate limiter middleware (disabled during automated NODE_ENV=test).
 */
function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 30, message = "Too many attempts. Please wait a moment and try again." } = {}) {
    const buckets = new Map();

    return (req, res, next) => {
        if (process.env.NODE_ENV === "test") return next();

        const ip = req.ip || req.socket?.remoteAddress || "unknown";
        const key = `${req.path}:${ip}`;
        const now = Date.now();

        let timestamps = buckets.get(key) || [];
        timestamps = timestamps.filter((t) => now - t < windowMs);

        if (timestamps.length >= max) {
            const retrySec = Math.ceil((windowMs - (now - timestamps[0])) / 1000);
            res.setHeader("Retry-After", String(Math.max(1, retrySec)));
            return res.status(429).json({
                success: false,
                message
            });
        }

        timestamps.push(now);
        buckets.set(key, timestamps);
        return next();
    };
}

/**
 * Double-submit CSRF protection for cookie-based mutations.
 */
function verifyCsrfIfCookieAuth(req, res, next) {
    const method = (req.method || "GET").toUpperCase();
    if (["GET", "HEAD", "OPTIONS"].includes(method)) return next();

    const authHeader = req.headers?.authorization || "";
    const cookies = parseCookies(req);
    if (!cookies.aieditoSession || authHeader.startsWith("Bearer ")) {
        return next();
    }

    const headerCsrf = req.headers["x-csrf-token"];
    if (!headerCsrf || !cookies.aieditoCsrf || headerCsrf !== cookies.aieditoCsrf) {
        return res.status(403).json({
            success: false,
            message: "Invalid or missing CSRF token."
        });
    }
    return next();
}

module.exports = {
    sha256Hex,
    generatePkcePair,
    parseCookies,
    setSessionCookies,
    clearSessionCookies,
    createRateLimiter,
    verifyCsrfIfCookieAuth
};
