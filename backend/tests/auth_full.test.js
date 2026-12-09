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
let createdUserId = null;

const ts = Date.now();
const testEmail = `auth_full_${ts}@aiedito.test`;
const initPassword = "StrongPass#2026";
const resetPasswordVal = "NewPass#9988";

test.before(async () => {
    await new Promise((resolve) => {
        server = http.createServer(app);
        server.listen(0, () => {
            baseUrl = `http://localhost:${server.address().port}`;
            resolve();
        });
    });
});

test.after(async () => {
    if (createdUserId) {
        try {
            await prisma.user.delete({ where: { id: createdUserId } });
        } catch (_) {}
    }
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    await prisma.$disconnect();
});

test.describe("Complete Backend Auth, Stateful Sessions, CSRF, Verification & OAuth PKCE", () => {
    let verificationToken = "";
    let sessionCookie = "";
    let csrfToken = "";
    let resetToken = "";

    test("1. Register rejects invalid email, short password, and duplicate email", async () => {
        const badEmailRes = await fetch(`${baseUrl}/api/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fullName: "Tester", email: "not-an-email", password: initPassword })
        });
        assert.strictEqual(badEmailRes.status, 400);

        const weakPassRes = await fetch(`${baseUrl}/api/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fullName: "Tester", email: `weak_${ts}@aiedito.test`, password: "123" })
        });
        assert.strictEqual(weakPassRes.status, 400);
    });

    test("2. POST /api/auth/register creates User, AuthToken & Session in PostgreSQL", async () => {
        const res = await fetch(`${baseUrl}/api/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                fullName: "Full Auth User",
                email: testEmail,
                password: initPassword
            })
        });
        const data = await res.json();
        assert.strictEqual(res.status, 201);
        assert.strictEqual(data.success, true);
        assert.strictEqual(data.user.fullName, "Full Auth User");
        assert.strictEqual(data.user.emailVerified, false);
        assert.ok(data.devVerificationToken);

        const setCookie = res.headers.get("set-cookie") || "";
        assert.ok(setCookie.includes("aieditoSession="));
        assert.ok(setCookie.includes("HttpOnly"));

        createdUserId = data.user.id;
        verificationToken = data.devVerificationToken;

        // Verify PostgreSQL record directly (hash is stored, never plain-text)
        const dbUser = await prisma.user.findUnique({ where: { id: createdUserId } });
        assert.ok(dbUser.passwordHash.startsWith("$2"));
        assert.notStrictEqual(dbUser.passwordHash, initPassword);

        // Duplicate registration rejected with 409
        const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fullName: "Dup", email: testEmail, password: initPassword })
        });
        assert.strictEqual(dupRes.status, 409);
    });

    test("3. Email verification consumes AuthToken and updates emailVerified in PostgreSQL", async () => {
        const res = await fetch(`${baseUrl}/api/auth/verify-email`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: verificationToken })
        });
        const data = await res.json();
        assert.strictEqual(res.status, 200);
        assert.strictEqual(data.user.emailVerified, true);
    });

    test("4. Login rejects wrong password / unregistered email with generic 401 and succeeds with valid credentials", async () => {
        const unregRes = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: `nobody_${ts}@aiedito.test`, password: initPassword })
        });
        assert.strictEqual(unregRes.status, 401);

        const badPassRes = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: testEmail, password: "WrongPassword#1" })
        });
        assert.strictEqual(badPassRes.status, 401);

        const okRes = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: testEmail, password: initPassword, rememberMe: true })
        });
        const okData = await okRes.json();
        assert.strictEqual(okRes.status, 200);
        assert.ok(okData.user.lastLoginAt);
        assert.ok(okData.csrfToken);

        const rawCookies = okRes.headers.getSetCookie
            ? okRes.headers.getSetCookie()
            : [okRes.headers.get("set-cookie") || ""];
        const sessionPair = rawCookies.find((c) => c.startsWith("aieditoSession="))?.split(";")[0];
        const csrfPair = rawCookies.find((c) => c.startsWith("aieditoCsrf="))?.split(";")[0];
        assert.ok(sessionPair && csrfPair);
        sessionCookie = `${sessionPair}; ${csrfPair}`;
        csrfToken = okData.csrfToken;
    });

    test("5. Protected route /api/auth/me works with HTTP-only cookie and rejects unauthorized requests", async () => {
        const unauthRes = await fetch(`${baseUrl}/api/auth/me`);
        assert.strictEqual(unauthRes.status, 401);

        const authRes = await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Cookie: sessionCookie }
        });
        const data = await authRes.json();
        assert.strictEqual(authRes.status, 200);
        assert.strictEqual(data.user.email, testEmail);
    });

    test("6. CSRF validation blocks cookie-only PUT without X-CSRF-Token and allows valid header", async () => {
        const failRes = await fetch(`${baseUrl}/api/auth/profile`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Cookie: sessionCookie },
            body: JSON.stringify({ fullName: "Blocked Name" })
        });
        assert.strictEqual(failRes.status, 403);

        const okRes = await fetch(`${baseUrl}/api/auth/profile`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                Cookie: sessionCookie,
                "X-CSRF-Token": csrfToken
            },
            body: JSON.stringify({ fullName: "Verified Profile Name" })
        });
        const okData = await okRes.json();
        assert.strictEqual(okRes.status, 200);
        assert.strictEqual(okData.user.fullName, "Verified Profile Name");
    });

    test("7. Forgot password hides user existence and Reset Password revokes prior sessions", async () => {
        // Non-existent email still returns 200 generic response
        const fakeForgot = await fetch(`${baseUrl}/api/auth/forgot-password`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: `ghost_${ts}@aiedito.test` })
        });
        assert.strictEqual(fakeForgot.status, 200);

        const realForgot = await fetch(`${baseUrl}/api/auth/forgot-password`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: testEmail })
        });
        const forgotData = await realForgot.json();
        assert.strictEqual(realForgot.status, 200);
        assert.ok(forgotData.devResetToken);
        resetToken = forgotData.devResetToken;

        const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: resetToken, newPassword: resetPasswordVal })
        });
        assert.strictEqual(resetRes.status, 200);

        // Old cookie session must now be rejected (revoked in DB)
        const revokedCheck = await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Cookie: sessionCookie }
        });
        assert.strictEqual(revokedCheck.status, 401);

        // Re-login with new password succeeds
        const relogin = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: testEmail, password: resetPasswordVal })
        });
        assert.strictEqual(relogin.status, 200);
        const reloginCookies = relogin.headers.getSetCookie
            ? relogin.headers.getSetCookie()
            : [relogin.headers.get("set-cookie") || ""];
        sessionCookie = reloginCookies.find((c) => c.startsWith("aieditoSession="))?.split(";")[0] || "";
    });

    test("8. Logout revokes session in PostgreSQL so subsequent /me returns 401", async () => {
        const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
            method: "POST",
            headers: { Cookie: sessionCookie }
        });
        assert.strictEqual(logoutRes.status, 200);

        const postLogoutMe = await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Cookie: sessionCookie }
        });
        assert.strictEqual(postLogoutMe.status, 401);
    });

    test("9. OAuth providers discovery & /oauth/:provider redirect behavior (Google, GitHub, LinkedIn, Microsoft, Apple)", async () => {
        const res = await fetch(`${baseUrl}/api/auth/providers`);
        const data = await res.json();
        assert.strictEqual(res.status, 200);
        ["google", "github", "linkedin", "microsoft", "apple"].forEach((p) => {
            assert.ok(p in data.oauthConfigured);
            assert.ok(data.setupDetails[p].callbackUrl.endsWith(`/api/auth/oauth/${p}/callback`));
        });
        assert.strictEqual("facebook" in data.oauthConfigured, false);

        // Without credentials in .env, GET /api/auth/oauth/google redirects cleanly to setup warning
        const oauthRes = await fetch(`${baseUrl}/api/auth/oauth/google`, { redirect: "manual" });
        assert.strictEqual(oauthRes.status, 302);
        const loc = oauthRes.headers.get("location") || "";
        assert.ok(loc.includes("oauthMissing=google") || loc.includes("accounts.google.com"));
    });

    test("10. When GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET are set, /providers reports configured=true and /oauth/google redirects to accounts.google.com with PKCE S256", async () => {
        const prevId = process.env.GOOGLE_CLIENT_ID;
        const prevSec = process.env.GOOGLE_CLIENT_SECRET;
        process.env.GOOGLE_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com";
        process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";

        try {
            const provRes = await fetch(`${baseUrl}/api/auth/providers`);
            const provData = await provRes.json();
            assert.strictEqual(provData.oauthConfigured.google, true);
            assert.strictEqual(provData.setupDetails.google.configured, true);

            const authRes = await fetch(`${baseUrl}/api/auth/oauth/google`, { redirect: "manual" });
            assert.strictEqual(authRes.status, 302);
            const loc = authRes.headers.get("location") || "";
            assert.ok(loc.startsWith("https://accounts.google.com/o/oauth2/v2/auth?"));
            assert.ok(loc.includes("code_challenge_method=S256"));
            assert.ok(loc.includes("redirect_uri=http%3A%2F%2Flocalhost%3A5000%2Fapi%2Fauth%2Foauth%2Fgoogle%2Fcallback"));
        } finally {
            if (prevId === undefined) delete process.env.GOOGLE_CLIENT_ID;
            else process.env.GOOGLE_CLIENT_ID = prevId;
            if (prevSec === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
            else process.env.GOOGLE_CLIENT_SECRET = prevSec;
        }
    });

    test("11. Enterprise OIDC SSO end-to-end (Discovery + PKCE + Nonce + IdToken + PostgreSQL Session)", async () => {
        const jwtLib = require("jsonwebtoken");
        const crypto = require("crypto");
        const ssoDomain = `sso_${ts}.example`;
        const ssoEmail = `arun@${ssoDomain}`;
        const ssoClientId = "sso-client-123";
        const ssoClientSecret = "sso-secret-xyz";

        let capturedChallenge = "";
        let capturedNonce = "";
        let idpServer = null;
        let idpBaseUrl = "";
        let ssoUserId = null;

        // Start ephemeral mock OIDC Identity Provider server
        await new Promise((resolve) => {
            idpServer = http.createServer((req, res) => {
                if (req.url === "/.well-known/openid-configuration") {
                    res.writeHead(200, { "Content-Type": "application/json" });
                    res.end(
                        JSON.stringify({
                            issuer: idpBaseUrl,
                            authorization_endpoint: `${idpBaseUrl}/authorize`,
                            token_endpoint: `${idpBaseUrl}/token`,
                            userinfo_endpoint: `${idpBaseUrl}/userinfo`
                        })
                    );
                    return;
                }
                if (req.url?.startsWith("/token")) {
                    let body = "";
                    req.on("data", (chunk) => (body += chunk));
                    req.on("end", () => {
                        const params = new URLSearchParams(body);
                        const verifier = params.get("code_verifier") || "";
                        const expectedChallenge = crypto
                            .createHash("sha256")
                            .update(verifier)
                            .digest("base64url");
                        assert.strictEqual(expectedChallenge, capturedChallenge, "PKCE verifier must match S256 challenge");

                        const idToken = jwtLib.sign(
                            {
                                sub: "okta-uid-777",
                                aud: ssoClientId,
                                nonce: capturedNonce,
                                email: ssoEmail,
                                name: "Arun SSO User"
                            },
                            "idp-signing-key",
                            { expiresIn: "5m" }
                        );

                        res.writeHead(200, { "Content-Type": "application/json" });
                        res.end(
                            JSON.stringify({
                                access_token: "idp-access-token",
                                id_token: idToken,
                                token_type: "Bearer"
                            })
                        );
                    });
                    return;
                }
                res.writeHead(404);
                res.end();
            });
            idpServer.listen(0, () => {
                idpBaseUrl = `http://localhost:${idpServer.address().port}`;
                resolve();
            });
        });

        try {
            // Re-login as createdUserId to configure SSO connection via protected POST /api/auth/sso/connections
            const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: testEmail, password: resetPasswordVal })
            });
            const loginData = await loginRes.json();
            assert.strictEqual(loginRes.status, 200);

            const createConnRes = await fetch(`${baseUrl}/api/auth/sso/connections`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${loginData.token}`
                },
                body: JSON.stringify({
                    organizationName: "Acme SSO",
                    domain: ssoDomain,
                    issuerUrl: idpBaseUrl,
                    clientId: ssoClientId,
                    clientSecret: ssoClientSecret
                })
            });
            const connData = await createConnRes.json();
            assert.strictEqual(createConnRes.status, 201);
            assert.strictEqual("clientSecret" in connData.connection, false);

            // Discover SSO by work email
            const discRes = await fetch(`${baseUrl}/api/auth/sso/discover`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ emailOrDomain: ssoEmail })
            });
            const discData = await discRes.json();
            assert.strictEqual(discData.configured, true);
            assert.strictEqual(discData.domain, ssoDomain);

            // Initiate SSO login -> captures PKCE code_challenge, state, nonce
            const initRes = await fetch(`${baseUrl}/api/auth/sso/login?email=${encodeURIComponent(ssoEmail)}`, {
                redirect: "manual"
            });
            assert.strictEqual(initRes.status, 302);
            const authUrl = new URL(initRes.headers.get("location"));
            capturedChallenge = authUrl.searchParams.get("code_challenge");
            capturedNonce = authUrl.searchParams.get("nonce");
            const state = authUrl.searchParams.get("state");
            assert.strictEqual(authUrl.searchParams.get("code_challenge_method"), "S256");

            // Simulate IdP callback back to /api/auth/sso/callback
            const cbRes = await fetch(
                `${baseUrl}/api/auth/sso/callback?code=authcode999&state=${encodeURIComponent(state)}`,
                { redirect: "manual" }
            );
            assert.strictEqual(cbRes.status, 302);
            assert.ok((cbRes.headers.get("location") || "").endsWith("/dashboard"));

            const cbCookies = cbRes.headers.getSetCookie
                ? cbRes.headers.getSetCookie()
                : [cbRes.headers.get("set-cookie") || ""];
            const ssoSessionPair = cbCookies.find((c) => c.startsWith("aieditoSession="))?.split(";")[0];
            assert.ok(ssoSessionPair);

            // Verify HTTP-only SSO cookie authenticates /api/auth/me and created nullable-password SSO user
            const meRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: ssoSessionPair } });
            const meData = await meRes.json();
            assert.strictEqual(meRes.status, 200);
            assert.strictEqual(meData.user.email, ssoEmail);
            assert.strictEqual(meData.user.emailVerified, true);
            assert.strictEqual(meData.user.authProvider, `sso:${ssoDomain}`);
            ssoUserId = meData.user.id;

            // Cleanup SSO connection via API
            const delRes = await fetch(`${baseUrl}/api/auth/sso/connections/${connData.connection.id}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${loginData.token}` }
            });
            assert.strictEqual(delRes.status, 200);
        } finally {
            if (ssoUserId) {
                try {
                    await prisma.user.delete({ where: { id: ssoUserId } });
                } catch (_) {}
            }
            try {
                await prisma.ssoConnection.deleteMany({ where: { domain: ssoDomain } });
            } catch (_) {}
            if (idpServer) {
                await new Promise((resolve) => idpServer.close(resolve));
            }
        }
    });
});
