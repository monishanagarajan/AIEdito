const jwt = require("jsonwebtoken");
const prisma = require("../lib/prisma");
const { parseCookies } = require("../utils/authSecurity");

const getSigningSecret = () =>
    process.env.SESSION_SECRET || process.env.JWT_SECRET || "aiedito_super_secret_key_2026";

const authMiddleware = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        let token = "";

        if (authHeader && authHeader.startsWith("Bearer ")) {
            token = authHeader.split(" ")[1];
        } else {
            const cookies = parseCookies(req);
            if (cookies.aieditoSession) {
                token = cookies.aieditoSession;
            }
        }

        if (!token || token === "null" || token === "undefined") {
            return res.status(401).json({
                success: false,
                message: "Authentication token is required."
            });
        }

        const decoded = jwt.verify(token, getSigningSecret());

        // If issued with a stateful Session record ID (sid), verify it has not been revoked or expired
        if (decoded?.sid) {
            const session = await prisma.session.findUnique({
                where: { id: String(decoded.sid) }
            });
            if (!session || session.revokedAt || session.expiresAt < new Date()) {
                return res.status(401).json({
                    success: false,
                    message: "Session has expired or was logged out. Please log in again."
                });
            }
        }

        req.user = decoded;
        next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired authentication token."
        });
    }
};

module.exports = authMiddleware;
