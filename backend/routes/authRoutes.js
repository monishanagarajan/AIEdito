const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const prisma = require("../lib/prisma");
const authMiddleware = require("../middleware/authMiddleware");
const {
    sha256Hex,
    generatePkcePair,
    parseCookies,
    setSessionCookies,
    clearSessionCookies,
    createRateLimiter,
    verifyCsrfIfCookieAuth
} = require("../utils/authSecurity");

const router = express.Router();

const SESSION_SECRET = () =>
    process.env.SESSION_SECRET || process.env.JWT_SECRET || "aiedito_super_secret_key_2026";
const FRONTEND_URL = () => process.env.FRONTEND_URL || "http://localhost:5173";
const BACKEND_URL = () => process.env.BACKEND_URL || "http://localhost:5000";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const authStrictLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 35,
    message: "Too many authentication attempts. Please try again shortly."
});

// In-memory CSRF state + PKCE verifier store for OAuth 2.0 (10-minute TTL)
const oauthStateStore = new Map();
function createOAuthState(provider, codeVerifier) {
    const state = crypto.randomBytes(24).toString("hex");
    oauthStateStore.set(state, { provider, codeVerifier, createdAt: Date.now() });
    const now = Date.now();
    for (const [k, v] of oauthStateStore.entries()) {
        if (now - v.createdAt > 10 * 60 * 1000) oauthStateStore.delete(k);
    }
    return state;
}

function consumeOAuthState(state, expectedProvider) {
    if (!state || !oauthStateStore.has(state)) return null;
    const entry = oauthStateStore.get(state);
    oauthStateStore.delete(state);
    if (Date.now() - entry.createdAt > 10 * 60 * 1000) return null;
    if (entry.provider !== expectedProvider) return null;
    return entry;
}

const formatUserResponse = (user) => ({
    id: user.id,
    fullName: user.fullName,
    name: user.fullName,
    email: user.email,
    profileImage: user.profileImage || null,
    emailVerified: Boolean(user.emailVerified),
    isEmailVerified: Boolean(user.emailVerified),
    authProvider: user.authProvider || "email",
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    linkedProviders: Array.isArray(user.accounts)
        ? user.accounts.map((acc) => ({
              provider: acc.provider,
              email: acc.email,
              createdAt: acc.createdAt
          }))
        : []
});

/**
 * Send transactional auth email via Resend API when EMAIL_SERVICE_API_KEY is configured.
 * Falls back cleanly to server-side dev logging without throwing if mail key is absent.
 */
async function sendTransactionalEmail({ to, subject, html }) {
    const apiKey = process.env.EMAIL_SERVICE_API_KEY;
    const from = process.env.EMAIL_FROM || "AIEdito <onboarding@resend.dev>";
    if (!apiKey) {
        if (process.env.NODE_ENV !== "test") {
            console.log(`[AuthEmail skipped - no EMAIL_SERVICE_API_KEY] To: ${to} | Subject: ${subject}`);
        }
        return false;
    }

    try {
        const res = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ from, to: [to], subject, html })
        });
        return res.ok;
    } catch (err) {
        console.error("Email delivery failed:", err.message);
        return false;
    }
}

/**
 * Create a PostgreSQL stateful Session row, sign JWT with sid, and set HTTP-only + CSRF cookies.
 */
async function issueSessionAndCookies(req, res, user, rememberMe = false) {
    const maxAgeMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + maxAgeMs);
    const sessionId = crypto.randomUUID();

    const token = jwt.sign(
        {
            userId: user.id,
            email: user.email,
            sid: sessionId
        },
        SESSION_SECRET(),
        { expiresIn: rememberMe ? "30d" : "7d" }
    );

    await prisma.session.create({
        data: {
            id: sessionId,
            userId: user.id,
            tokenHash: sha256Hex(token),
            userAgent: String(req.headers["user-agent"] || "").slice(0, 250) || null,
            ipAddress: String(req.ip || req.socket?.remoteAddress || "").slice(0, 64) || null,
            expiresAt
        }
    });

    const csrfToken = setSessionCookies(res, token, maxAgeMs);
    return { token, csrfToken };
}

// ============================================================
// 1. REGISTRATION (POST /api/auth/register & alias /signup)
// ============================================================
async function handleRegister(req, res) {
    try {
        const fullNameInput = req.body?.fullName || req.body?.name;
        const { email, password } = req.body;

        if (!fullNameInput || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "Full name, email and password are required."
            });
        }

        const trimmedName = String(fullNameInput).trim();
        const normalizedEmail = String(email).toLowerCase().trim();

        if (trimmedName.length < 2) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid full name."
            });
        }

        if (!EMAIL_RE.test(normalizedEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address."
            });
        }

        if (String(password).length < 6) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 6 characters long."
            });
        }

        const existingUser = await prisma.user.findUnique({
            where: { email: normalizedEmail }
        });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists."
            });
        }

        const passwordHash = await bcrypt.hash(String(password), 12);
        const rawVerifyToken = crypto.randomBytes(32).toString("hex");
        const verifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
        const now = new Date();

        const user = await prisma.user.create({
            data: {
                fullName: trimmedName,
                email: normalizedEmail,
                passwordHash,
                emailVerified: false,
                authProvider: "email",
                providerUserId: normalizedEmail,
                lastLoginAt: now,
                accounts: {
                    create: {
                        provider: "email",
                        providerAccountId: normalizedEmail,
                        email: normalizedEmail
                    }
                },
                tokens: {
                    create: {
                        type: "verify_email",
                        tokenHash: sha256Hex(rawVerifyToken),
                        expiresAt: verifyExpires
                    }
                }
            },
            include: { accounts: true }
        });

        const verifyUrl = `${BACKEND_URL()}/api/auth/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;
        await sendTransactionalEmail({
            to: normalizedEmail,
            subject: "Verify your AIEdito email address",
            html: `<p>Welcome to AIEdito, ${trimmedName}!</p><p><a href="${verifyUrl}">Verify Email Address</a></p>`
        });

        const { token, csrfToken } = await issueSessionAndCookies(req, res, user, false);

        res.status(201).json({
            success: true,
            message: "Account created! Please verify your email address.",
            token,
            csrfToken,
            verificationRequired: true,
            devVerificationToken:
                process.env.NODE_ENV !== "production" && !process.env.EMAIL_SERVICE_API_KEY
                    ? rawVerifyToken
                    : undefined,
            user: formatUserResponse(user)
        });
    } catch (error) {
        console.error("Register error:", error);
        res.status(500).json({
            success: false,
            message: "Something went wrong while creating your account."
        });
    }
}

router.post("/register", authStrictLimiter, handleRegister);
router.post("/signup", authStrictLimiter, handleRegister);

// ============================================================
// 2. EMAIL VERIFICATION
// ============================================================
async function consumeVerificationToken(rawToken) {
    const tokenHash = sha256Hex(rawToken);
    const record = await prisma.authToken.findUnique({
        where: { tokenHash },
        include: { user: { include: { accounts: true } } }
    });

    if (!record || record.type !== "verify_email" || record.usedAt || record.expiresAt < new Date()) {
        return null;
    }

    const [, updatedUser] = await prisma.$transaction([
        prisma.authToken.update({
            where: { id: record.id },
            data: { usedAt: new Date() }
        }),
        prisma.user.update({
            where: { id: record.userId },
            data: { emailVerified: true },
            include: { accounts: true }
        })
    ]);

    return updatedUser;
}

router.post("/verify-email", authStrictLimiter, async (req, res) => {
    try {
        const rawToken = req.body?.token || req.query?.token;
        if (!rawToken) {
            return res.status(400).json({ success: false, message: "Verification token is required." });
        }

        const updatedUser = await consumeVerificationToken(rawToken);
        if (!updatedUser) {
            return res.status(400).json({
                success: false,
                message: "Verification token is invalid or has expired."
            });
        }

        res.json({
            success: true,
            message: "Email verified successfully!",
            user: formatUserResponse(updatedUser)
        });
    } catch (error) {
        console.error("Verify email POST error:", error);
        res.status(500).json({ success: false, message: "Unable to verify email." });
    }
});

router.get("/verify-email", async (req, res) => {
    const rawToken = req.query?.token;
    if (!rawToken) {
        return res.redirect(`${FRONTEND_URL()}/login?verifyError=missing_token`);
    }
    try {
        const updatedUser = await consumeVerificationToken(rawToken);
        if (!updatedUser) {
            return res.redirect(`${FRONTEND_URL()}/login?verifyError=invalid_or_expired`);
        }
        return res.redirect(`${FRONTEND_URL()}/login?verified=1`);
    } catch (error) {
        console.error("Verify email GET error:", error);
        return res.redirect(`${FRONTEND_URL()}/login?verifyError=server_error`);
    }
});

router.post("/resend-verification", authStrictLimiter, async (req, res) => {
    try {
        const normalizedEmail = String(req.body?.email || "").toLowerCase().trim();
        if (!EMAIL_RE.test(normalizedEmail)) {
            return res.status(400).json({ success: false, message: "Please provide a valid email." });
        }

        const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
        let devVerificationToken;

        if (user && !user.emailVerified) {
            const rawToken = crypto.randomBytes(32).toString("hex");
            await prisma.authToken.create({
                data: {
                    userId: user.id,
                    type: "verify_email",
                    tokenHash: sha256Hex(rawToken),
                    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
                }
            });

            const verifyUrl = `${BACKEND_URL()}/api/auth/verify-email?token=${encodeURIComponent(rawToken)}`;
            await sendTransactionalEmail({
                to: normalizedEmail,
                subject: "Verify your AIEdito email address",
                html: `<p><a href="${verifyUrl}">Click here to verify your email</a></p>`
            });

            if (process.env.NODE_ENV !== "production" && !process.env.EMAIL_SERVICE_API_KEY) {
                devVerificationToken = rawToken;
            }
        }

        res.json({
            success: true,
            message: "If your email requires verification, a verification link has been sent.",
            devVerificationToken
        });
    } catch (error) {
        console.error("Resend verification error:", error);
        res.status(500).json({ success: false, message: "Unable to resend verification email." });
    }
});

// ============================================================
// 3. LOGIN (Email + Password + Stateful Session + HTTP-only Cookie)
// ============================================================
router.post("/login", authStrictLimiter, async (req, res) => {
    try {
        const { email, password, rememberMe } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required."
            });
        }

        const normalizedEmail = String(email).toLowerCase().trim();
        const user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            include: { accounts: true }
        });

        if (!user || !user.passwordHash) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const passwordMatch = await bcrypt.compare(String(password), user.passwordHash);
        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const updatedUser = await prisma.user.update({
            where: { id: user.id },
            data: { lastLoginAt: new Date() },
            include: { accounts: true }
        });

        const { token, csrfToken } = await issueSessionAndCookies(req, res, updatedUser, Boolean(rememberMe));

        res.status(200).json({
            success: true,
            message: "Login successful!",
            token,
            csrfToken,
            user: formatUserResponse(updatedUser)
        });
    } catch (error) {
        console.error("Login error:", error);
        res.status(500).json({
            success: false,
            message: "Something went wrong while logging in."
        });
    }
});

// ============================================================
// 4. FORGOT PASSWORD & RESET PASSWORD (Non-Enumerating + Session Revoke)
// ============================================================
router.post("/forgot-password", authStrictLimiter, async (req, res) => {
    try {
        const normalizedEmail = String(req.body?.email || "").toLowerCase().trim();
        if (!EMAIL_RE.test(normalizedEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address."
            });
        }

        const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
        let devResetToken;

        if (user) {
            const rawToken = crypto.randomBytes(32).toString("hex");
            await prisma.authToken.create({
                data: {
                    userId: user.id,
                    type: "reset_password",
                    tokenHash: sha256Hex(rawToken),
                    expiresAt: new Date(Date.now() + 15 * 60 * 1000)
                }
            });

            const resetLink = `${FRONTEND_URL()}/login?resetToken=${encodeURIComponent(rawToken)}`;
            await sendTransactionalEmail({
                to: normalizedEmail,
                subject: "Reset your AIEdito password",
                html: `<p>Use this link within 15 minutes to reset your password:</p><p><a href="${resetLink}">${resetLink}</a></p>`
            });

            if (process.env.NODE_ENV !== "production" && !process.env.EMAIL_SERVICE_API_KEY) {
                devResetToken = rawToken;
            }
        }

        // Never disclose whether the email exists in PostgreSQL
        res.status(200).json({
            success: true,
            message: "If an account exists for that email address, password reset instructions have been sent.",
            devResetToken
        });
    } catch (error) {
        console.error("Forgot password error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to process forgot password request."
        });
    }
});

router.post("/reset-password", authStrictLimiter, async (req, res) => {
    try {
        const { token, newPassword } = req.body;
        if (!token || !newPassword || String(newPassword).trim().length < 6) {
            return res.status(400).json({
                success: false,
                message: "A valid reset token and new password (min 6 characters) are required."
            });
        }

        const record = await prisma.authToken.findUnique({
            where: { tokenHash: sha256Hex(token) }
        });

        if (!record || record.type !== "reset_password" || record.usedAt || record.expiresAt < new Date()) {
            return res.status(400).json({
                success: false,
                message: "Password reset token is invalid or has expired."
            });
        }

        const newHash = await bcrypt.hash(String(newPassword).trim(), 12);
        const now = new Date();

        // Update password, consume token, and revoke all existing active sessions
        await prisma.$transaction([
            prisma.user.update({
                where: { id: record.userId },
                data: { passwordHash: newHash }
            }),
            prisma.authToken.update({
                where: { id: record.id },
                data: { usedAt: now }
            }),
            prisma.session.updateMany({
                where: { userId: record.userId, revokedAt: null },
                data: { revokedAt: now }
            })
        ]);

        clearSessionCookies(res);

        res.json({
            success: true,
            message: "Password updated successfully! Please sign in with your new password."
        });
    } catch (error) {
        console.error("Reset password error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to reset password."
        });
    }
});

// ============================================================
// 5. LOGOUT & CURRENT USER SESSION
// ============================================================
router.post("/logout", async (req, res) => {
    try {
        const authHeader = req.headers.authorization;
        const cookies = parseCookies(req);
        const token =
            authHeader && authHeader.startsWith("Bearer ")
                ? authHeader.split(" ")[1]
                : cookies.aieditoSession;

        if (token) {
            try {
                const decoded = jwt.verify(token, SESSION_SECRET());
                if (decoded?.sid) {
                    await prisma.session.updateMany({
                        where: { id: String(decoded.sid), revokedAt: null },
                        data: { revokedAt: new Date() }
                    });
                }
            } catch {
                // Ignore expired/invalid token on logout cleanup
            }
        }
    } catch (err) {
        console.error("Logout session revoke warning:", err);
    }

    clearSessionCookies(res);
    res.json({
        success: true,
        message: "Logged out and session invalidated."
    });
});

router.get("/me", authMiddleware, async (req, res) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user.userId },
            include: { accounts: true }
        });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        res.json({
            success: true,
            user: formatUserResponse(user)
        });
    } catch (error) {
        console.error("GET /me error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to fetch current user profile."
        });
    }
});

router.put("/profile", authMiddleware, verifyCsrfIfCookieAuth, async (req, res) => {
    try {
        const { fullName, email, password } = req.body;
        const userId = req.user.userId;

        const updateData = {};
        if (fullName && typeof fullName === "string" && fullName.trim()) {
            updateData.fullName = fullName.trim();
        }

        if (email && typeof email === "string" && email.trim()) {
            const normalizedEmail = email.toLowerCase().trim();
            if (!EMAIL_RE.test(normalizedEmail)) {
                return res.status(400).json({ success: false, message: "Invalid email format." });
            }
            const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
            if (existing && existing.id !== userId) {
                return res.status(409).json({
                    success: false,
                    message: "Email is already taken by another account."
                });
            }
            updateData.email = normalizedEmail;
        }

        if (password && typeof password === "string" && password.trim().length >= 6) {
            updateData.passwordHash = await bcrypt.hash(password.trim(), 12);
        }

        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: updateData,
            include: { accounts: true }
        });

        res.json({
            success: true,
            message: "Profile updated successfully!",
            user: formatUserResponse(updatedUser)
        });
    } catch (error) {
        console.error("Profile update error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to update profile."
        });
    }
});

// ============================================================
// 6. OFFICIAL OAUTH 2.0 / OIDC WITH PKCE (NO FACEBOOK)
// ============================================================
const getOAuthConfig = (provider) => {
    switch (provider) {
        case "google":
            return {
                clientId: process.env.GOOGLE_CLIENT_ID,
                clientSecret: process.env.GOOGLE_CLIENT_SECRET,
                authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
                tokenUrl: "https://oauth2.googleapis.com/token",
                scope: "openid email profile",
                supportsPkce: true,
                envKeys: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]
            };
        case "github":
            return {
                clientId: process.env.GITHUB_CLIENT_ID,
                clientSecret: process.env.GITHUB_CLIENT_SECRET,
                authUrl: "https://github.com/login/oauth/authorize",
                tokenUrl: "https://github.com/login/oauth/access_token",
                scope: "read:user user:email",
                supportsPkce: true,
                envKeys: ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"]
            };
        case "linkedin":
            return {
                clientId: process.env.LINKEDIN_CLIENT_ID,
                clientSecret: process.env.LINKEDIN_CLIENT_SECRET,
                authUrl: "https://www.linkedin.com/oauth/v2/authorization",
                tokenUrl: "https://www.linkedin.com/oauth/v2/accessToken",
                scope: "openid profile email",
                supportsPkce: false,
                envKeys: ["LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"]
            };
        case "microsoft":
            return {
                clientId: process.env.MICROSOFT_CLIENT_ID,
                clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
                authUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
                tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
                scope: "openid profile email User.Read",
                supportsPkce: true,
                envKeys: ["MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET"]
            };
        case "apple":
            return {
                clientId: process.env.APPLE_CLIENT_ID,
                clientSecret: process.env.APPLE_CLIENT_SECRET,
                authUrl: "https://appleid.apple.com/auth/authorize",
                tokenUrl: "https://appleid.apple.com/auth/token",
                scope: "name email",
                supportsPkce: false,
                envKeys: ["APPLE_CLIENT_ID", "APPLE_CLIENT_SECRET"]
            };
        default:
            return null;
    }
};

function validateOidcIdToken(idToken, expectedClientId) {
    if (!idToken) return null;
    const claims = jwt.decode(idToken);
    if (!claims) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (claims.exp && claims.exp < nowSec) {
        throw new Error("OAuth ID token is expired.");
    }
    if (claims.aud && expectedClientId) {
        const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
        if (!audiences.includes(expectedClientId)) {
            throw new Error("OAuth ID token audience mismatch.");
        }
    }
    return claims;
}

async function findOrCreateOAuthUser({ provider, providerAccountId, email, fullName, profileImage }) {
    const normalizedEmail = String(email).toLowerCase().trim();
    const safeProviderId = String(providerAccountId || normalizedEmail);
    const now = new Date();

    const existingAccount = await prisma.oAuthAccount.findUnique({
        where: {
            provider_providerAccountId: {
                provider,
                providerAccountId: safeProviderId
            }
        },
        include: { user: { include: { accounts: true } } }
    });

    if (existingAccount?.user) {
        return prisma.user.update({
            where: { id: existingAccount.user.id },
            data: {
                lastLoginAt: now,
                emailVerified: true,
                profileImage: existingAccount.user.profileImage || profileImage || null
            },
            include: { accounts: true }
        });
    }

    const existingUser = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        include: { accounts: true }
    });

    if (existingUser) {
        return prisma.user.update({
            where: { id: existingUser.id },
            data: {
                lastLoginAt: now,
                emailVerified: true,
                profileImage: existingUser.profileImage || profileImage || null,
                accounts: {
                    create: {
                        provider,
                        providerAccountId: safeProviderId,
                        email: normalizedEmail,
                        avatarUrl: profileImage || null
                    }
                }
            },
            include: { accounts: true }
        });
    }

    // Social-only user created cleanly with nullable passwordHash = null
    return prisma.user.create({
        data: {
            fullName: (fullName && String(fullName).trim()) || normalizedEmail.split("@")[0],
            email: normalizedEmail,
            passwordHash: null,
            profileImage: profileImage || null,
            emailVerified: true,
            authProvider: provider,
            providerUserId: safeProviderId,
            lastLoginAt: now,
            accounts: {
                create: {
                    provider,
                    providerAccountId: safeProviderId,
                    email: normalizedEmail,
                    avatarUrl: profileImage || null
                }
            }
        },
        include: { accounts: true }
    });
}

router.get("/providers", (req, res) => {
    const list = ["google", "github", "linkedin", "microsoft", "apple"];
    const oauthConfigured = {};
    const setupDetails = {};

    list.forEach((p) => {
        const cfg = getOAuthConfig(p);
        oauthConfigured[p] = Boolean(cfg?.clientId && cfg?.clientSecret);
        setupDetails[p] = {
            configured: oauthConfigured[p],
            callbackUrl: `${BACKEND_URL()}/api/auth/oauth/${p}/callback`,
            envKeys: cfg?.envKeys || []
        };
    });

    res.json({ success: true, oauthConfigured, setupDetails });
});

router.get("/oauth/:provider", (req, res) => {
    const provider = String(req.params.provider || "").toLowerCase();
    const cfg = getOAuthConfig(provider);

    if (!cfg) {
        return res.status(400).json({ success: false, message: "Unsupported OAuth provider." });
    }

    if (!cfg.clientId || !cfg.clientSecret) {
        return res.redirect(`${FRONTEND_URL()}/login?oauthMissing=${encodeURIComponent(provider)}`);
    }

    const { codeVerifier, codeChallenge } = generatePkcePair();
    const state = createOAuthState(provider, codeVerifier);
    const redirectUri = `${BACKEND_URL()}/api/auth/oauth/${provider}/callback`;

    const params = new URLSearchParams({
        client_id: cfg.clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: cfg.scope,
        state
    });

    if (cfg.supportsPkce) {
        params.set("code_challenge", codeChallenge);
        params.set("code_challenge_method", "S256");
    }

    if (provider === "google") {
        params.set("access_type", "offline");
        params.set("prompt", "select_account");
    } else if (provider === "apple") {
        params.set("response_mode", "form_post");
    }

    return res.redirect(`${cfg.authUrl}?${params.toString()}`);
});

async function handleOAuthCallback(req, res, sourceParams) {
    const provider = String(req.params.provider || "").toLowerCase();
    const { code, state, error: oauthErr } = sourceParams;
    const cfg = getOAuthConfig(provider);
    const stateEntry = consumeOAuthState(state, provider);

    if (!cfg || oauthErr || !code || !stateEntry) {
        return res.redirect(
            `${FRONTEND_URL()}/login?oauthError=${encodeURIComponent(
                oauthErr || "OAuth state validation failed or authorization was cancelled."
            )}`
        );
    }

    if (!cfg.clientId || !cfg.clientSecret) {
        return res.redirect(`${FRONTEND_URL()}/login?oauthMissing=${encodeURIComponent(provider)}`);
    }

    try {
        const redirectUri = `${BACKEND_URL()}/api/auth/oauth/${provider}/callback`;
        const tokenBody = new URLSearchParams({
            client_id: cfg.clientId,
            client_secret: cfg.clientSecret,
            code: String(code),
            redirect_uri: redirectUri,
            grant_type: "authorization_code"
        });
        if (cfg.supportsPkce && stateEntry.codeVerifier) {
            tokenBody.set("code_verifier", stateEntry.codeVerifier);
        }

        const tokenRes = await fetch(cfg.tokenUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                Accept: "application/json"
            },
            body: tokenBody
        });
        const tokenData = await tokenRes.json();
        if (!tokenRes.ok || tokenData.error) {
            throw new Error(tokenData.error_description || tokenData.error || "OAuth token exchange failed.");
        }
        const accessToken = tokenData.access_token;

        const idClaims = validateOidcIdToken(tokenData.id_token, cfg.clientId);

        let email = idClaims?.email || "";
        let fullName = idClaims?.name || "";
        let profileImage = idClaims?.picture || null;
        let providerAccountId = idClaims?.sub || "";

        if (provider === "google" && accessToken) {
            const uRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
                headers: { Authorization: `Bearer ${accessToken}` }
            });
            const u = await uRes.json();
            email = u.email || email;
            fullName = u.name || fullName;
            profileImage = u.picture || profileImage;
            providerAccountId = u.sub || providerAccountId;
        } else if (provider === "github" && accessToken) {
            const uRes = await fetch("https://api.github.com/user", {
                headers: { Authorization: `Bearer ${accessToken}`, "User-Agent": "AIEdito" }
            });
            const u = await uRes.json();
            providerAccountId = String(u.id || u.login || "");
            fullName = u.name || u.login || "";
            profileImage = u.avatar_url || null;
            email = u.email || "";
            if (!email) {
                const eRes = await fetch("https://api.github.com/user/emails", {
                    headers: { Authorization: `Bearer ${accessToken}`, "User-Agent": "AIEdito" }
                });
                const emails = await eRes.json();
                const primary = Array.isArray(emails)
                    ? emails.find((x) => x.primary && x.verified) ||
                      emails.find((x) => x.verified) ||
                      emails.find((x) => x.primary) ||
                      emails[0]
                    : null;
                email = primary?.email || "";
            }
        } else if (provider === "linkedin" && accessToken) {
            const uRes = await fetch("https://api.linkedin.com/v2/userinfo", {
                headers: { Authorization: `Bearer ${accessToken}` }
            });
            const u = await uRes.json();
            email = u.email || email;
            fullName = u.name || `${u.given_name || ""} ${u.family_name || ""}`.trim() || fullName;
            profileImage = u.picture || profileImage;
            providerAccountId = u.sub || providerAccountId;
        } else if (provider === "microsoft" && accessToken) {
            const uRes = await fetch("https://graph.microsoft.com/v1.0/me", {
                headers: { Authorization: `Bearer ${accessToken}` }
            });
            const u = await uRes.json();
            const cleanUpn = u.userPrincipalName && !u.userPrincipalName.includes("#EXT#") ? u.userPrincipalName : "";
            email = u.mail || idClaims?.email || idClaims?.preferred_username || cleanUpn || email || u.userPrincipalName || "";
            fullName = u.displayName || idClaims?.name || fullName;
            providerAccountId = u.id || providerAccountId;
        } else if (provider === "apple" && sourceParams.user) {
            try {
                const postedUser = JSON.parse(sourceParams.user);
                if (postedUser?.name) {
                    fullName = `${postedUser.name.firstName || ""} ${postedUser.name.lastName || ""}`.trim() || fullName;
                }
            } catch {
                // ignore optional Apple user name payload
            }
        }

        if (!email) {
            throw new Error("Verified email address was not returned by the OAuth provider.");
        }

        const user = await findOrCreateOAuthUser({
            provider,
            providerAccountId,
            email,
            fullName,
            profileImage
        });

        // Issue HTTP-only stateful session cookie and redirect directly to protected Dashboard (no token in URL!)
        await issueSessionAndCookies(req, res, user, true);
        return res.redirect(`${FRONTEND_URL()}/dashboard`);
    } catch (err) {
        console.error(`${provider} OAuth callback error:`, err);
        return res.redirect(
            `${FRONTEND_URL()}/login?oauthError=${encodeURIComponent(err.message || "OAuth sign-in failed.")}`
        );
    }
}

router.get("/oauth/:provider/callback", (req, res) =>
    handleOAuthCallback(req, res, req.query)
);
router.post("/oauth/:provider/callback", (req, res) =>
    handleOAuthCallback(req, res, { ...req.query, ...req.body })
);

// ============================================================
// 7. ENTERPRISE SINGLE SIGN-ON (OIDC DISCOVERY + PKCE + DOMAIN ROUTING)
// ============================================================
function extractDomain(emailOrDomain) {
    const raw = String(emailOrDomain || "").trim().toLowerCase();
    if (!raw) return "";
    const parts = raw.split("@");
    return (parts.length > 1 ? parts[1] : parts[0]).replace(/^https?:\/\//, "").replace(/\/.*$/, "");
}

async function resolveSsoConfigForDomain(domainOrEmail) {
    const domain = extractDomain(domainOrEmail);
    if (domain) {
        const dbConn = await prisma.ssoConnection.findUnique({ where: { domain } });
        if (dbConn && dbConn.enabled) {
            return {
                organizationName: dbConn.organizationName,
                domain: dbConn.domain,
                issuerUrl: dbConn.issuerUrl,
                clientId: dbConn.clientId,
                clientSecret: dbConn.clientSecret
            };
        }
    }

    const envIssuer = process.env.SSO_ISSUER_URL;
    const envClientId = process.env.SSO_CLIENT_ID;
    const envClientSecret = process.env.SSO_CLIENT_SECRET;
    const envDomain = extractDomain(process.env.SSO_DOMAIN || "");

    if (envIssuer && envClientId && envClientSecret) {
        if (!envDomain || !domain || envDomain === domain) {
            return {
                organizationName: envDomain || "Workspace SSO",
                domain: envDomain || domain || "workspace",
                issuerUrl: envIssuer,
                clientId: envClientId,
                clientSecret: envClientSecret
            };
        }
    }

    return null;
}

async function discoverOidcEndpoints(issuerUrl) {
    const cleanBase = String(issuerUrl || "").replace(/\/+$/, "");
    const discoveryUrl = cleanBase.endsWith("/.well-known/openid-configuration")
        ? cleanBase
        : `${cleanBase}/.well-known/openid-configuration`;

    const res = await fetch(discoveryUrl, { headers: { Accept: "application/json" } });
    if (!res.ok) {
        throw new Error(`OIDC discovery failed (${res.status}) at ${discoveryUrl}`);
    }
    const doc = await res.json();
    if (!doc.authorization_endpoint || !doc.token_endpoint) {
        throw new Error("OIDC discovery document missing authorization_endpoint or token_endpoint.");
    }
    return doc;
}

router.post("/sso/discover", authStrictLimiter, async (req, res) => {
    try {
        const input = req.body?.emailOrDomain || req.body?.email || req.body?.domain || "";
        const domain = extractDomain(input);
        const cfg = await resolveSsoConfigForDomain(input);

        if (!cfg) {
            return res.json({
                success: true,
                configured: false,
                domain,
                callbackUrl: `${BACKEND_URL()}/api/auth/sso/callback`,
                message: domain
                    ? `No Enterprise SSO provider configured for "${domain}" yet.`
                    : "Enter your work email or domain to check SSO."
            });
        }

        return res.json({
            success: true,
            configured: true,
            domain: cfg.domain,
            organizationName: cfg.organizationName,
            loginUrl: `${BACKEND_URL()}/api/auth/sso/login?domain=${encodeURIComponent(cfg.domain)}`,
            callbackUrl: `${BACKEND_URL()}/api/auth/sso/callback`
        });
    } catch (error) {
        console.error("SSO discover error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to check SSO configuration."
        });
    }
});

router.get("/sso/login", async (req, res) => {
    const input = req.query?.domain || req.query?.email || "";
    const domain = extractDomain(input);

    try {
        const cfg = await resolveSsoConfigForDomain(input);
        if (!cfg) {
            return res.redirect(
                `${FRONTEND_URL()}/login?ssoMissing=${encodeURIComponent(domain || "workspace")}`
            );
        }

        const discovery = await discoverOidcEndpoints(cfg.issuerUrl);
        const { codeVerifier, codeChallenge } = generatePkcePair();
        const nonce = crypto.randomBytes(16).toString("hex");
        const state = crypto.randomBytes(24).toString("hex");

        oauthStateStore.set(state, {
            provider: "sso",
            domain: cfg.domain,
            codeVerifier,
            nonce,
            cfg,
            createdAt: Date.now()
        });

        const redirectUri = `${BACKEND_URL()}/api/auth/sso/callback`;
        const params = new URLSearchParams({
            client_id: cfg.clientId,
            redirect_uri: redirectUri,
            response_type: "code",
            scope: "openid profile email",
            state,
            nonce,
            code_challenge: codeChallenge,
            code_challenge_method: "S256"
        });

        if (String(input).includes("@")) {
            params.set("login_hint", String(input).trim());
        }

        return res.redirect(`${discovery.authorization_endpoint}?${params.toString()}`);
    } catch (err) {
        console.error("SSO login redirect error:", err);
        return res.redirect(
            `${FRONTEND_URL()}/login?oauthError=${encodeURIComponent(err.message || "Unable to initiate SSO login.")}`
        );
    }
});

async function handleSsoCallback(req, res, sourceParams) {
    const { code, state, error: ssoErr, error_description: ssoDesc } = sourceParams;
    const stateEntry = consumeOAuthState(state, "sso");

    if (ssoErr || !code || !stateEntry?.cfg) {
        return res.redirect(
            `${FRONTEND_URL()}/login?oauthError=${encodeURIComponent(
                ssoDesc || ssoErr || "SSO state validation failed or login was cancelled."
            )}`
        );
    }

    const { cfg, codeVerifier, nonce } = stateEntry;
    try {
        const discovery = await discoverOidcEndpoints(cfg.issuerUrl);
        const redirectUri = `${BACKEND_URL()}/api/auth/sso/callback`;

        const tokenRes = await fetch(discovery.token_endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                Accept: "application/json"
            },
            body: new URLSearchParams({
                grant_type: "authorization_code",
                code: String(code),
                redirect_uri: redirectUri,
                client_id: cfg.clientId,
                client_secret: cfg.clientSecret,
                code_verifier: codeVerifier
            })
        });
        const tokenData = await tokenRes.json();
        if (!tokenRes.ok || tokenData.error) {
            throw new Error(tokenData.error_description || tokenData.error || "SSO token exchange failed.");
        }

        const idClaims = validateOidcIdToken(tokenData.id_token, cfg.clientId);
        if (idClaims?.nonce && nonce && idClaims.nonce !== nonce) {
            throw new Error("OIDC nonce validation failed.");
        }

        let email = idClaims?.email || "";
        let fullName = idClaims?.name || "";
        let profileImage = idClaims?.picture || null;
        let providerAccountId = idClaims?.sub || "";

        if (tokenData.access_token && discovery.userinfo_endpoint && (!email || !fullName)) {
            const uRes = await fetch(discovery.userinfo_endpoint, {
                headers: { Authorization: `Bearer ${tokenData.access_token}` }
            });
            if (uRes.ok) {
                const u = await uRes.json();
                email = email || u.email || u.upn || "";
                fullName = fullName || u.name || `${u.given_name || ""} ${u.family_name || ""}`.trim();
                profileImage = profileImage || u.picture || null;
                providerAccountId = providerAccountId || u.sub || "";
            }
        }

        if (!email) {
            throw new Error("SSO Identity Provider did not return a verified email.");
        }

        const user = await findOrCreateOAuthUser({
            provider: `sso:${cfg.domain}`,
            providerAccountId: providerAccountId || email,
            email,
            fullName,
            profileImage
        });

        await issueSessionAndCookies(req, res, user, true);
        return res.redirect(`${FRONTEND_URL()}/dashboard`);
    } catch (err) {
        console.error("SSO callback error:", err);
        return res.redirect(
            `${FRONTEND_URL()}/login?oauthError=${encodeURIComponent(err.message || "Enterprise SSO callback failed.")}`
        );
    }
}

router.get("/sso/callback", (req, res) => handleSsoCallback(req, res, req.query));
router.post("/sso/callback", (req, res) => handleSsoCallback(req, res, { ...req.query, ...req.body }));

// Authenticated SSO Configuration Management (Stored in PostgreSQL SsoConnection)
router.get("/sso/connections", authMiddleware, async (req, res) => {
    try {
        const connections = await prisma.ssoConnection.findMany({
            where: { createdByUserId: req.user.userId },
            orderBy: { updatedAt: "desc" },
            select: {
                id: true,
                organizationName: true,
                domain: true,
                protocol: true,
                issuerUrl: true,
                clientId: true,
                enabled: true,
                createdAt: true,
                updatedAt: true
            }
        });

        res.json({
            success: true,
            callbackUrl: `${BACKEND_URL()}/api/auth/sso/callback`,
            envConfigured: Boolean(process.env.SSO_ISSUER_URL && process.env.SSO_CLIENT_ID && process.env.SSO_CLIENT_SECRET),
            connections
        });
    } catch (error) {
        console.error("Fetch SSO connections error:", error);
        res.status(500).json({ success: false, message: "Unable to load SSO connections." });
    }
});

router.post("/sso/connections", authMiddleware, verifyCsrfIfCookieAuth, async (req, res) => {
    try {
        const { organizationName, domain, issuerUrl, clientId, clientSecret, enabled = true } = req.body;
        const cleanDomain = extractDomain(domain);

        if (!organizationName || !cleanDomain || !issuerUrl || !clientId || !clientSecret) {
            return res.status(400).json({
                success: false,
                message: "Organization name, domain, OIDC Issuer URL, Client ID, and Client Secret are all required."
            });
        }

        const saved = await prisma.ssoConnection.upsert({
            where: { domain: cleanDomain },
            update: {
                organizationName: String(organizationName).trim(),
                issuerUrl: String(issuerUrl).trim(),
                clientId: String(clientId).trim(),
                clientSecret: String(clientSecret).trim(),
                enabled: Boolean(enabled),
                createdByUserId: req.user.userId
            },
            create: {
                organizationName: String(organizationName).trim(),
                domain: cleanDomain,
                protocol: "oidc",
                issuerUrl: String(issuerUrl).trim(),
                clientId: String(clientId).trim(),
                clientSecret: String(clientSecret).trim(),
                enabled: Boolean(enabled),
                createdByUserId: req.user.userId
            },
            select: {
                id: true,
                organizationName: true,
                domain: true,
                protocol: true,
                issuerUrl: true,
                clientId: true,
                enabled: true,
                updatedAt: true
            }
        });

        res.status(201).json({
            success: true,
            message: `Enterprise SSO saved for ${cleanDomain}!`,
            connection: saved
        });
    } catch (error) {
        console.error("Save SSO connection error:", error);
        res.status(500).json({ success: false, message: "Unable to save SSO connection." });
    }
});

router.delete("/sso/connections/:id", authMiddleware, verifyCsrfIfCookieAuth, async (req, res) => {
    try {
        const id = Number(req.params.id);
        const existing = await prisma.ssoConnection.findUnique({ where: { id } });
        if (!existing || existing.createdByUserId !== req.user.userId) {
            return res.status(404).json({ success: false, message: "SSO connection not found." });
        }
        await prisma.ssoConnection.delete({ where: { id } });
        res.json({ success: true, message: "SSO connection removed." });
    } catch (error) {
        console.error("Delete SSO connection error:", error);
        res.status(500).json({ success: false, message: "Unable to delete SSO connection." });
    }
});

module.exports = router;
