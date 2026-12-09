import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  Sun,
  Moon,
  CheckCircle2,
  ArrowRight,
  KeyRound,
  Building2,
  ShieldCheck
} from "lucide-react";
import "./AuthPortal.css";

function LeftHeroIllustration({ mode }) {
  return (
    <svg viewBox="0 0 360 220" className="pa-hero-svg" aria-hidden="true">
      <defs>
        <linearGradient id="paGlass1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4CC9F0" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#4361EE" stopOpacity="0.88" />
        </linearGradient>
        <linearGradient id="paGlass2" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F72585" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#7209B7" stopOpacity="0.92" />
        </linearGradient>
      </defs>

      {/* Back Glowing Platform */}
      <ellipse cx="180" cy="192" rx="135" ry="18" fill="#10172A" opacity="0.45" />

      {/* Main 3D Studio Window Card */}
      <rect
        x="48"
        y="30"
        width="230"
        height="146"
        rx="20"
        fill="rgba(255,255,255,0.14)"
        stroke="rgba(255,255,255,0.35)"
        strokeWidth="1.5"
      />
      <rect x="64" y="48" width="104" height="14" rx="7" fill="#FFFFFF" opacity="0.9" />
      <rect x="64" y="72" width="160" height="10" rx="5" fill="#4CC9F0" opacity="0.7" />
      <rect x="64" y="90" width="132" height="10" rx="5" fill="#FFFFFF" opacity="0.45" />

      {/* Accent Pill Chips */}
      <rect x="64" y="116" width="66" height="42" rx="12" fill="url(#paGlass1)" />
      <rect x="140" y="116" width="66" height="42" rx="12" fill="url(#paGlass2)" />
      <circle cx="97" cy="137" r="10" fill="#FFFFFF" opacity="0.92" />
      <path d="M164 137l7 7 13-14" stroke="#FFFFFF" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />

      {/* Floating Side Isometric Cube / Badge */}
      <g transform="translate(244, 58)">
        <rect
          x="0"
          y="0"
          width="82"
          height="82"
          rx="20"
          fill="url(#paGlass2)"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1.5"
        />
        {mode === "signup" ? (
          <>
            <circle cx="41" cy="31" r="11" fill="#FFFFFF" />
            <path d="M23 59c4-11 32-11 36 0" fill="#FFFFFF" opacity="0.95" />
          </>
        ) : (
          <>
            <rect x="27" y="34" width="28" height="24" rx="6" fill="#FFFFFF" />
            <path d="M33 34v-6a8 8 0 0 1 16 0v6" stroke="#4CC9F0" strokeWidth="3.5" fill="none" />
          </>
        )}
      </g>

      {/* Decorative Floating Spheres */}
      <circle cx="34" cy="64" r="9" fill="#4CC9F0" opacity="0.9" />
      <circle cx="322" cy="34" r="6" fill="#F72585" />
      <circle cx="312" cy="166" r="7" fill="#FFFFFF" opacity="0.85" />
    </svg>
  );
}

function OfficialProviderLogo({ provider }) {
  switch (provider) {
    case "google":
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
          <path fill="#EA4335" d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.31 0 3.26 2.69 1.29 6.61l3.67 2.84C5.83 6.89 8.67 5 12 5z" />
          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.7 2.87c2.16-2 3.72-4.94 3.72-8.69z" />
          <path fill="#FBBC05" d="M4.96 14.55c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09L1.29 7.53C.47 9.17 0 11.03 0 12.99s.47 3.82 1.29 5.46l3.67-2.9z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.7-2.87c-1.08.72-2.45 1.16-4.23 1.16-3.33 0-6.17-1.89-7.04-4.45l-3.67 2.9C3.26 21.31 7.31 24 12 24z" />
        </svg>
      );
    case "github":
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
          <path fill="currentColor" d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.55v-2.15c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.23-1.27-5.23-5.68 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.24 2.76.12 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.15v3.18c0 .31.21.66.8.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
        </svg>
      );
    case "linkedin":
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
          <path fill="#0A66C2" d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
      );
    case "microsoft":
      return (
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path fill="#F25022" d="M1 1h10v10H1z" />
          <path fill="#7FBA00" d="M13 1h10v10H13z" />
          <path fill="#00A4EF" d="M1 13h10v10H1z" />
          <path fill="#FFB900" d="M13 13h10v10H13z" />
        </svg>
      );
    case "apple":
    default:
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
          <path fill="currentColor" d="M16.37 1.63c0 1.14-.42 2.2-1.24 3.04-.84.85-1.97 1.38-3.09 1.29-.12-1.08.39-2.24 1.19-3.04.84-.84 2.09-1.36 3.14-1.29zM20.23 17.3c-.43.98-.94 1.88-1.54 2.7-.78 1.08-1.63 2.14-2.88 2.17-1.14.03-1.58-.69-2.98-.69-1.4 0-1.9.67-2.96.71-1.19.04-2.12-1.18-2.9-2.25-1.97-2.72-3.47-7.68-1.45-11.03 1-1.67 2.8-2.73 4.74-2.76 1.17-.02 2.27.79 2.98.79.71 0 2.04-.97 3.45-.83.59.02 2.24.24 3.3 1.79-.09.05-1.97 1.15-1.95 3.43.02 2.72 2.38 3.63 2.41 3.64-.02.07-.37 1.3-1.22 2.33z" />
        </svg>
      );
  }
}

export default function AuthPortal({ initialMode = "login" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { setVerifiedUser, refreshSession, isAuthenticated, isLoading: authLoading } = useAuth();

  // "login" | "signup" | "forgot" | "verify"
  const [viewMode, setViewMode] = useState(initialMode === "signup" ? "signup" : "login");
  const [cardTheme, setCardTheme] = useState("light"); // "light" | "dark"

  // Login Form
  const [loginEmail, setLoginEmail] = useState(
    location.state?.prefillEmail || localStorage.getItem("aieditoRememberEmail") || ""
  );
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Sign Up Form
  const [fullName, setFullName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showSignupPass, setShowSignupPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(true);

  // Verification & Reset Password State
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState("");
  const [pendingVerifyToken, setPendingVerifyToken] = useState("");
  const [resetEmail, setResetEmail] = useState("");
  const [resetTokenInput, setResetTokenInput] = useState("");
  const [resetNewPass, setResetNewPass] = useState("");
  const [resetStep, setResetStep] = useState("request"); // "request" | "confirm"

  // OAuth Config & Modals
  const [oauthSetupDetails, setOauthSetupDetails] = useState({});
  const [oauthConfigModal, setOauthConfigModal] = useState(null);
  const [termsModal, setTermsModal] = useState(null); // "terms" | "privacy" | null
  const [ssoInput, setSsoInput] = useState("");
  const [ssoSetupInfo, setSsoSetupInfo] = useState(null);

  // Feedback & Loading
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [infoMsg, setInfoMsg] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // Sync URL query params (OAuth errors / Email Verification links / OAuth setup / active session)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthError = params.get("oauthError");
    const oauthMissing = params.get("oauthMissing");
    const verified = params.get("verified");
    const verifyError = params.get("verifyError");
    const resetParam = params.get("resetToken");
    const ssoMissing = params.get("ssoMissing");

    if (oauthError) {
      setErrorMsg(oauthError);
      window.history.replaceState({}, "", window.location.pathname);
    } else if (oauthMissing) {
      setOauthConfigModal(oauthMissing);
      window.history.replaceState({}, "", window.location.pathname);
    } else if (ssoMissing) {
      setSsoInput(ssoMissing === "workspace" ? "" : ssoMissing);
      setSsoSetupInfo({
        domain: ssoMissing,
        callbackUrl: "http://localhost:5000/api/auth/sso/callback"
      });
      setViewMode("sso");
      window.history.replaceState({}, "", window.location.pathname);
    } else if (verified === "1") {
      setSuccessMsg("✓ Email verified successfully! You can sign in now.");
      setViewMode("login");
      window.history.replaceState({}, "", window.location.pathname);
    } else if (verifyError) {
      setErrorMsg("Verification link is invalid or expired. Please request a new one.");
      window.history.replaceState({}, "", window.location.pathname);
    } else if (resetParam) {
      setResetTokenInput(resetParam);
      setResetStep("confirm");
      setViewMode("forgot");
      window.history.replaceState({}, "", window.location.pathname);
    }

    fetch("http://localhost:5000/api/auth/providers", { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.setupDetails) {
          setOauthSetupDetails(data.setupDetails);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!authLoading && isAuthenticated && viewMode !== "verify") {
      navigate("/dashboard", { replace: true });
    }
  }, [authLoading, isAuthenticated, viewMode, navigate]);

  useEffect(() => {
    setViewMode(initialMode === "signup" ? "signup" : "login");
  }, [initialMode]);

  const computePasswordStrength = (pw) => {
    if (!pw) return { label: "", pct: 0, color: "#94a3b8" };
    let score = 0;
    if (pw.length >= 6) score++;
    if (pw.length >= 10) score++;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
    if (/[0-9]/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    if (score <= 1) return { label: "Weak", pct: 25, color: "#F72585" };
    if (score <= 2) return { label: "Fair", pct: 50, color: "#f59e0b" };
    if (score <= 3) return { label: "Good", pct: 78, color: "#4CC9F0" };
    return { label: "Strong", pct: 100, color: "#10b981" };
  };

  const strength = computePasswordStrength(signupPassword);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");
    setInfoMsg("");
    setIsLoading(true);

    try {
      const response = await fetch("http://localhost:5000/api/auth/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword,
          rememberMe
        })
      });
      const data = await response.json();

      if (!response.ok) {
        setErrorMsg(data.message || "Invalid email or password.");
        return;
      }

      setVerifiedUser(data.user);
      if (rememberMe) {
        localStorage.setItem("aieditoRememberEmail", loginEmail.trim());
      } else {
        localStorage.removeItem("aieditoRememberEmail");
      }

      setSuccessMsg("✓ Login verified! Redirecting to Dashboard...");
      setTimeout(() => navigate("/dashboard"), 320);
    } catch (err) {
      console.error("Login fetch error:", err);
      setErrorMsg("Unable to reach authentication server on http://localhost:5000.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");
    setInfoMsg("");

    if (!fullName.trim()) {
      setErrorMsg("Please enter your full name.");
      return;
    }
    if (signupPassword.length < 6) {
      setErrorMsg("Password must be at least 6 characters.");
      return;
    }
    if (signupPassword !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }
    if (!agreedTerms) {
      setErrorMsg("Please accept the Terms and Conditions to create your account.");
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch("http://localhost:5000/api/auth/register", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: signupEmail.trim(),
          password: signupPassword
        })
      });
      const data = await response.json();

      if (!response.ok) {
        setErrorMsg(data.message || "Registration failed.");
        return;
      }

      setVerifiedUser(data.user);
      setPendingVerifyEmail(signupEmail.trim());
      setPendingVerifyToken(data.devVerificationToken || "");
      setSuccessMsg("✓ Account created in PostgreSQL! Complete email verification below.");
      setViewMode("verify");
    } catch (err) {
      console.error("Signup error:", err);
      setErrorMsg("Unable to reach authentication server.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyEmailNow = async () => {
    if (!pendingVerifyToken) return;
    setErrorMsg("");
    setIsLoading(true);
    try {
      const response = await fetch("http://localhost:5000/api/auth/verify-email", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: pendingVerifyToken })
      });
      const data = await response.json();
      if (!response.ok) {
        setErrorMsg(data.message || "Verification failed.");
        return;
      }
      if (data.user) {
        setVerifiedUser(data.user);
      } else {
        await refreshSession();
      }
      setSuccessMsg("✓ Email verified successfully! Entering your verified workspace...");
      setLoginEmail(pendingVerifyEmail);
      setPendingVerifyToken("");
    } catch {
      setErrorMsg("Unable to verify email with server.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPasswordSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");
    setIsLoading(true);

    try {
      if (resetStep === "request") {
        const res = await fetch("http://localhost:5000/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: resetEmail.trim() })
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.message || "Could not start password reset.");
          return;
        }
        if (data.devResetToken) setResetTokenInput(data.devResetToken);
        setSuccessMsg("✓ Reset token ready! Enter your new password below.");
        setResetStep("confirm");
      } else {
        const res = await fetch("http://localhost:5000/api/auth/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: resetTokenInput.trim() || undefined,
            email: resetEmail.trim(),
            newPassword: resetNewPass
          })
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.message || "Unable to reset password.");
          return;
        }
        setSuccessMsg("✓ Password updated! Sign in with your new password.");
        setLoginEmail(resetEmail.trim());
        setResetNewPass("");
        setResetStep("request");
        setViewMode("login");
      }
    } catch {
      setErrorMsg("Unable to connect to authentication server.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSocialOAuthClick = async (provider) => {
    setErrorMsg("");
    setSuccessMsg("");
    let details = oauthSetupDetails[provider];

    if (!details?.configured) {
      try {
        const res = await fetch("http://localhost:5000/api/auth/providers", { credentials: "include" });
        const data = await res.json();
        if (data?.success && data.setupDetails) {
          setOauthSetupDetails(data.setupDetails);
          details = data.setupDetails[provider];
        }
      } catch {
        // fallback cleanly to setup guidance if backend is offline
      }
    }

    if (details?.configured) {
      window.location.href = `http://localhost:5000/api/auth/oauth/${provider}`;
    } else {
      setOauthConfigModal(provider);
    }
  };

  const isSignupLeft = viewMode === "signup" || viewMode === "verify";

  return (
    <div className={`pa-shell theme-${cardTheme}`}>
      <div className="pa-bg-orb one" />
      <div className="pa-bg-orb two" />
      <div className="pa-bg-orb three" />

      <div className="pa-container">
        {/* ================= LEFT COLUMN: VIBRANT BRAND SHOWCASE ================= */}
        <section className="pa-left-hero">
          <div className="pa-left-decor-ring r1" />
          <div className="pa-left-decor-ring r2" />

          <div className="pa-brand-bar">
            <Link to="/" className="pa-logo-link">
              <span className="pa-logo-mark">✨</span>
              <span>
                AI<em>Edito</em>
              </span>
            </Link>
            <Link to="/" className="pa-back-home-chip">
              ← Home
            </Link>
          </div>

          <div className="pa-illustration-stage">
            <LeftHeroIllustration mode={isSignupLeft ? "signup" : "login"} />
          </div>

          <div className="pa-hero-copy">
            <span className="pa-hero-badge">
              {isSignupLeft ? "🚀 Join AIEdito Studio" : "⚡ Secure Cloud Workspace"}
            </span>
            <h1>{isSignupLeft ? "Create Your Account" : "Welcome Back!"}</h1>
            <p>
              {isSignupLeft
                ? "Join us and get started with your journey. Edit documents, separate image layers, and export with AI precision."
                : "Sign in to access your documents, Canva-style Image Studio, saved designs, and intelligent AI tools."}
            </p>
            <div className="pa-feature-pills">
              <span>🔐 Bcrypt &amp; OAuth 2.0</span>
              <span>🎨 Layer Image Studio</span>
              <span>📄 Smart PDF / DOCX</span>
            </div>
          </div>
        </section>

        {/* ================= RIGHT COLUMN: INTERACTIVE AUTH CARD ================= */}
        <section className="pa-right-panel">
          <div className="pa-panel-top">
            <div className="pa-mode-switcher">
              <button
                type="button"
                className={viewMode === "login" || viewMode === "forgot" ? "active" : ""}
                onClick={() => {
                  setErrorMsg("");
                  setSuccessMsg("");
                  setViewMode("login");
                  navigate("/login", { replace: true });
                }}
              >
                Login
              </button>
              <button
                type="button"
                className={viewMode === "signup" || viewMode === "verify" ? "active" : ""}
                onClick={() => {
                  setErrorMsg("");
                  setSuccessMsg("");
                  setViewMode("signup");
                  navigate("/signup", { replace: true });
                }}
              >
                Sign Up
              </button>
            </div>

            <button
              type="button"
              className="pa-theme-btn"
              onClick={() => setCardTheme((t) => (t === "light" ? "dark" : "light"))}
              title="Toggle Light/Dark card surface"
            >
              {cardTheme === "light" ? <Moon size={14} /> : <Sun size={14} />}
              <span>{cardTheme === "light" ? "Dark" : "Light"}</span>
            </button>
          </div>

          {errorMsg && <div className="pa-alert error">{errorMsg}</div>}
          {successMsg && <div className="pa-alert success">{successMsg}</div>}
          {infoMsg && <div className="pa-alert info">{infoMsg}</div>}

          {/* ================= 1. LOGIN VIEW ================= */}
          {viewMode === "login" && (
            <>
              <h2 className="pa-heading">Log in to AIEdito</h2>
              <p className="pa-subheading">Welcome back! Enter your email and password below.</p>

              <form onSubmit={handleLoginSubmit} className="pa-form">
                <div className="pa-field">
                  <label htmlFor="pa-login-email">Email Address</label>
                  <div className="pa-input-box">
                    <Mail size={16} className="pa-input-icon" />
                    <input
                      id="pa-login-email"
                      type="email"
                      placeholder="you@example.com"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="pa-field">
                  <label htmlFor="pa-login-pass">Password</label>
                  <div className="pa-input-box">
                    <Lock size={16} className="pa-input-icon" />
                    <input
                      id="pa-login-pass"
                      type={showLoginPass ? "text" : "password"}
                      placeholder="Enter your password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="pa-eye-toggle"
                      onClick={() => setShowLoginPass((v) => !v)}
                      aria-label={showLoginPass ? "Hide password" : "Show password"}
                    >
                      {showLoginPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="pa-form-meta">
                  <label className="pa-check-label">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                    />
                    <span>Remember Me</span>
                  </label>
                  <button
                    type="button"
                    className="pa-inline-link"
                    onClick={() => {
                      setErrorMsg("");
                      setSuccessMsg("");
                      setResetEmail(loginEmail);
                      setResetStep("request");
                      setViewMode("forgot");
                    }}
                  >
                    Forgot Password?
                  </button>
                </div>

                <button type="submit" className="pa-submit-btn" disabled={isLoading}>
                  {isLoading ? <span className="pa-spinner" /> : null}
                  <span>{isLoading ? "Signing In..." : "Login to Workspace"}</span>
                  {!isLoading && <ArrowRight size={16} />}
                </button>
              </form>

              <div className="pa-divider">or continue with</div>

              <div className="pa-social-grid">
                <button
                  type="button"
                  className="pa-social-btn google"
                  onClick={() => handleSocialOAuthClick("google")}
                >
                  <OfficialProviderLogo provider="google" />
                  <span>Continue with Google</span>
                </button>
                <button
                  type="button"
                  className="pa-social-btn github"
                  onClick={() => handleSocialOAuthClick("github")}
                >
                  <OfficialProviderLogo provider="github" />
                  <span>Continue with GitHub</span>
                </button>
                <button
                  type="button"
                  className="pa-social-btn linkedin"
                  onClick={() => handleSocialOAuthClick("linkedin")}
                >
                  <OfficialProviderLogo provider="linkedin" />
                  <span>Continue with LinkedIn</span>
                </button>
                <button
                  type="button"
                  className="pa-social-btn microsoft"
                  onClick={() => handleSocialOAuthClick("microsoft")}
                >
                  <OfficialProviderLogo provider="microsoft" />
                  <span>Continue with Microsoft</span>
                </button>
                <button
                  type="button"
                  className="pa-social-btn apple"
                  onClick={() => handleSocialOAuthClick("apple")}
                >
                  <OfficialProviderLogo provider="apple" />
                  <span>Continue with Apple</span>
                </button>
                <button
                  type="button"
                  className="pa-social-btn sso"
                  onClick={() => {
                    setErrorMsg("");
                    setSuccessMsg("");
                    setSsoSetupInfo(null);
                    setViewMode("sso");
                  }}
                >
                  <ShieldCheck size={17} color="#4361EE" />
                  <span>Enterprise SSO</span>
                </button>
              </div>

              <p className="pa-bottom-switch">
                New to AIEdito?{" "}
                <button
                  type="button"
                  className="pa-inline-link"
                  onClick={() => {
                    setErrorMsg("");
                    setViewMode("signup");
                    navigate("/signup", { replace: true });
                  }}
                >
                  Sign Up Free
                </button>
              </p>
            </>
          )}

          {/* ================= 2. SIGN UP VIEW ================= */}
          {viewMode === "signup" && (
            <>
              <h2 className="pa-heading">Create Your Account</h2>
              <p className="pa-subheading">Join us and start creating with AI in seconds.</p>

              <form onSubmit={handleSignupSubmit} className="pa-form">
                <div className="pa-field">
                  <label htmlFor="pa-signup-name">Full Name</label>
                  <div className="pa-input-box">
                    <User size={16} className="pa-input-icon" />
                    <input
                      id="pa-signup-name"
                      type="text"
                      placeholder="Arun Kumar"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="pa-field">
                  <label htmlFor="pa-signup-email">Email Address</label>
                  <div className="pa-input-box">
                    <Mail size={16} className="pa-input-icon" />
                    <input
                      id="pa-signup-email"
                      type="email"
                      placeholder="you@example.com"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="pa-field">
                  <label htmlFor="pa-signup-pass">Password</label>
                  <div className="pa-input-box">
                    <Lock size={16} className="pa-input-icon" />
                    <input
                      id="pa-signup-pass"
                      type={showSignupPass ? "text" : "password"}
                      placeholder="Create password (min 6 characters)"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="pa-eye-toggle"
                      onClick={() => setShowSignupPass((v) => !v)}
                      aria-label={showSignupPass ? "Hide password" : "Show password"}
                    >
                      {showSignupPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {signupPassword && (
                    <div className="pa-strength-bar-wrap">
                      <div className="pa-strength-track">
                        <div
                          className="pa-strength-fill"
                          style={{ width: `${strength.pct}%`, background: strength.color }}
                        />
                      </div>
                      <span style={{ color: strength.color }}>{strength.label}</span>
                    </div>
                  )}
                </div>

                <div className="pa-field">
                  <label htmlFor="pa-signup-confirm">Confirm Password</label>
                  <div className="pa-input-box">
                    <Lock size={16} className="pa-input-icon" />
                    <input
                      id="pa-signup-confirm"
                      type={showConfirmPass ? "text" : "password"}
                      placeholder="Re-enter your password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="pa-eye-toggle"
                      onClick={() => setShowConfirmPass((v) => !v)}
                      aria-label={showConfirmPass ? "Hide confirm password" : "Show confirm password"}
                    >
                      {showConfirmPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <label className="pa-check-label">
                  <input
                    type="checkbox"
                    checked={agreedTerms}
                    onChange={(e) => setAgreedTerms(e.target.checked)}
                  />
                  <span>
                    I agree to the{" "}
                    <button
                      type="button"
                      className="pa-inline-link"
                      onClick={() => setTermsModal("terms")}
                    >
                      Terms &amp; Conditions
                    </button>{" "}
                    and{" "}
                    <button
                      type="button"
                      className="pa-inline-link"
                      onClick={() => setTermsModal("privacy")}
                    >
                      Privacy Policy
                    </button>
                  </span>
                </label>

                <button type="submit" className="pa-submit-btn" disabled={isLoading}>
                  {isLoading ? <span className="pa-spinner" /> : null}
                  <span>{isLoading ? "Creating Account..." : "Create Account"}</span>
                  {!isLoading && <ArrowRight size={16} />}
                </button>
              </form>

              <div className="pa-divider">or register with</div>

              <div className="pa-social-grid">
                <button
                  type="button"
                  className="pa-social-btn google"
                  onClick={() => handleSocialOAuthClick("google")}
                >
                  <OfficialProviderLogo provider="google" />
                  <span>Continue with Google</span>
                </button>
                <button
                  type="button"
                  className="pa-social-btn github"
                  onClick={() => handleSocialOAuthClick("github")}
                >
                  <OfficialProviderLogo provider="github" />
                  <span>Continue with GitHub</span>
                </button>
                <button
                  type="button"
                  className="pa-social-btn linkedin"
                  onClick={() => handleSocialOAuthClick("linkedin")}
                >
                  <OfficialProviderLogo provider="linkedin" />
                  <span>Continue with LinkedIn</span>
                </button>
                <button
                  type="button"
                  className="pa-social-btn microsoft"
                  onClick={() => handleSocialOAuthClick("microsoft")}
                >
                  <OfficialProviderLogo provider="microsoft" />
                  <span>Continue with Microsoft</span>
                </button>
                <button
                  type="button"
                  className="pa-social-btn apple"
                  onClick={() => handleSocialOAuthClick("apple")}
                >
                  <OfficialProviderLogo provider="apple" />
                  <span>Continue with Apple</span>
                </button>
                <button
                  type="button"
                  className="pa-social-btn sso"
                  onClick={() => {
                    setErrorMsg("");
                    setSuccessMsg("");
                    setSsoSetupInfo(null);
                    setViewMode("sso");
                  }}
                >
                  <ShieldCheck size={17} color="#4361EE" />
                  <span>Enterprise SSO</span>
                </button>
              </div>

              <p className="pa-bottom-switch">
                Already have an account?{" "}
                <button
                  type="button"
                  className="pa-inline-link"
                  onClick={() => {
                    setErrorMsg("");
                    setViewMode("login");
                    navigate("/login", { replace: true });
                  }}
                >
                  Login here
                </button>
              </p>
            </>
          )}

          {/* ================= 3. EMAIL VERIFICATION STEP ================= */}
          {viewMode === "verify" && (
            <div className="pa-verify-card">
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#4CC9F0" }}>
                <CheckCircle2 size={22} />
                <h3>Verify Your Email</h3>
              </div>
              <p>
                We registered <strong>{pendingVerifyEmail}</strong> in PostgreSQL and generated a
                verification token for your account.
              </p>
              {pendingVerifyToken ? (
                <button
                  type="button"
                  className="pa-submit-btn"
                  disabled={isLoading}
                  onClick={handleVerifyEmailNow}
                >
                  {isLoading ? <span className="pa-spinner" /> : null}
                  <span>✓ Verify Email Now</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="pa-social-btn"
                  disabled={isLoading}
                  onClick={async () => {
                    setErrorMsg("");
                    setIsLoading(true);
                    try {
                      const res = await fetch("http://localhost:5000/api/auth/resend-verification", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ email: pendingVerifyEmail })
                      });
                      const d = await res.json();
                      if (d.devVerificationToken) setPendingVerifyToken(d.devVerificationToken);
                      setInfoMsg(d.message || "Verification email sent.");
                    } catch {
                      setErrorMsg("Unable to resend verification email.");
                    } finally {
                      setIsLoading(false);
                    }
                  }}
                >
                  <span>Resend Verification Email</span>
                </button>
              )}
              <button
                type="button"
                className="pa-social-btn"
                onClick={() => navigate("/dashboard")}
              >
                <span>Continue to Dashboard →</span>
              </button>
            </div>
          )}

          {/* ================= 4. FORGOT / RESET PASSWORD STEP ================= */}
          {viewMode === "forgot" && (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <KeyRound size={20} color="#4361EE" />
                <h2 className="pa-heading" style={{ margin: 0 }}>
                  Reset Password
                </h2>
              </div>
              <p className="pa-subheading">
                {resetStep === "request"
                  ? "Enter your registered email to generate a secure reset token."
                  : "Enter your new password below to update your credentials."}
              </p>

              <form onSubmit={handleForgotPasswordSubmit} className="pa-form">
                <div className="pa-field">
                  <label htmlFor="pa-reset-email">Email Address</label>
                  <div className="pa-input-box">
                    <Mail size={16} className="pa-input-icon" />
                    <input
                      id="pa-reset-email"
                      type="email"
                      placeholder="you@example.com"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {resetStep === "confirm" && (
                  <>
                    <div className="pa-field">
                      <label htmlFor="pa-reset-token">Reset Token</label>
                      <div className="pa-input-box">
                        <KeyRound size={16} className="pa-input-icon" />
                        <input
                          id="pa-reset-token"
                          type="text"
                          value={resetTokenInput}
                          onChange={(e) => setResetTokenInput(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                    <div className="pa-field">
                      <label htmlFor="pa-reset-newpass">New Password</label>
                      <div className="pa-input-box">
                        <Lock size={16} className="pa-input-icon" />
                        <input
                          id="pa-reset-newpass"
                          type="password"
                          placeholder="Minimum 6 characters"
                          value={resetNewPass}
                          onChange={(e) => setResetNewPass(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                  </>
                )}

                <button type="submit" className="pa-submit-btn" disabled={isLoading}>
                  {isLoading ? <span className="pa-spinner" /> : null}
                  <span>
                    {resetStep === "request" ? "Send Reset Token" : "Update Password ✓"}
                  </span>
                </button>
              </form>

              <p className="pa-bottom-switch">
                Remembered your password?{" "}
                <button
                  type="button"
                  className="pa-inline-link"
                  onClick={() => {
                    setErrorMsg("");
                    setResetStep("request");
                    setViewMode("login");
                  }}
                >
                  Back to Login
                </button>
              </p>
            </>
          )}

          {/* ================= 5. ENTERPRISE OIDC SSO STEP ================= */}
          {viewMode === "sso" && (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <Building2 size={20} color="#4361EE" />
                <h2 className="pa-heading" style={{ margin: 0 }}>
                  Enterprise Single Sign-On
                </h2>
              </div>
              <p className="pa-subheading">
                Enter your work email or company domain to sign in via Okta, Entra ID, Auth0, or Keycloak (OIDC).
              </p>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setErrorMsg("");
                  setSuccessMsg("");
                  setSsoSetupInfo(null);
                  setIsLoading(true);
                  try {
                    const res = await fetch("http://localhost:5000/api/auth/sso/discover", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ emailOrDomain: ssoInput.trim() })
                    });
                    const data = await res.json();
                    if (!res.ok) {
                      setErrorMsg(data.message || "SSO lookup failed.");
                      return;
                    }
                    if (data.configured && data.loginUrl) {
                      window.location.href = data.loginUrl;
                      return;
                    }
                    setSsoSetupInfo({
                      domain: data.domain || ssoInput.trim(),
                      callbackUrl: data.callbackUrl || "http://localhost:5000/api/auth/sso/callback"
                    });
                  } catch {
                    setErrorMsg("Unable to reach SSO discovery server.");
                  } finally {
                    setIsLoading(false);
                  }
                }}
                className="pa-form"
              >
                <div className="pa-field">
                  <label htmlFor="pa-sso-domain">Work Email or Company Domain</label>
                  <div className="pa-input-box">
                    <Building2 size={16} className="pa-input-icon" />
                    <input
                      id="pa-sso-domain"
                      type="text"
                      placeholder="you@company.com or company.com"
                      value={ssoInput}
                      onChange={(e) => setSsoInput(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <button type="submit" className="pa-submit-btn" disabled={isLoading}>
                  {isLoading ? <span className="pa-spinner" /> : null}
                  <span>{isLoading ? "Checking SSO..." : "Continue with Enterprise SSO"}</span>
                  {!isLoading && <ArrowRight size={16} />}
                </button>
              </form>

              {ssoSetupInfo && (
                <div className="pa-verify-card" style={{ marginTop: 14 }}>
                  <h3>No OIDC SSO Found for &ldquo;{ssoSetupInfo.domain}&rdquo;</h3>
                  <p>
                    Configure this domain inside <strong>Settings → Enterprise SSO</strong> (or set{" "}
                    <code>SSO_DOMAIN</code>, <code>SSO_ISSUER_URL</code>, <code>SSO_CLIENT_ID</code>,{" "}
                    <code>SSO_CLIENT_SECRET</code> in <code>backend/.env</code>):
                  </p>
                  <div className="pa-code-block">
                    Redirect / Callback URI:{"\n"}
                    {ssoSetupInfo.callbackUrl}
                  </div>
                </div>
              )}

              <p className="pa-bottom-switch">
                Prefer password login?{" "}
                <button
                  type="button"
                  className="pa-inline-link"
                  onClick={() => {
                    setErrorMsg("");
                    setSsoSetupInfo(null);
                    setViewMode("login");
                  }}
                >
                  Back to Login
                </button>
              </p>
            </>
          )}
        </section>
      </div>

      {/* OAuth Setup Info Modal (when Client ID / Secret are not yet in backend/.env) */}
      {oauthConfigModal && (
        <div className="auth-modal-backdrop" onClick={() => setOauthConfigModal(null)}>
          <div className="auth-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>
              {oauthConfigModal.charAt(0).toUpperCase() + oauthConfigModal.slice(1)} OAuth 2.0 Setup
            </h3>
            <p>
              The backend OAuth 2.0 routes (<code>/api/auth/oauth/{oauthConfigModal}</code> and
              callback verification) are ready. Add your developer credentials in{" "}
              <code>backend/.env</code> to enable live external redirects:
            </p>
            <div className="pa-code-block">
              {(oauthSetupDetails[oauthConfigModal]?.envKeys || [
                `${oauthConfigModal.toUpperCase()}_CLIENT_ID`,
                `${oauthConfigModal.toUpperCase()}_CLIENT_SECRET`
              ]).map((k) => `${k}=your_value_here`).join("\n")}
              {"\n"}
              Callback URI:{" "}
              {oauthSetupDetails[oauthConfigModal]?.callbackUrl ||
                `http://localhost:5000/api/auth/oauth/${oauthConfigModal}/callback`}
            </div>
            <div className="social-modal-actions" style={{ marginTop: 14 }}>
              <button
                type="button"
                className="cyber-action-btn"
                onClick={() => setOauthConfigModal(null)}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Terms / Privacy Modal */}
      {termsModal && (
        <div className="auth-modal-backdrop" onClick={() => setTermsModal(null)}>
          <div className="auth-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>{termsModal === "terms" ? "Terms & Conditions" : "Privacy Policy"}</h3>
            <p>
              {termsModal === "terms"
                ? "You retain full rights and ownership over all uploaded documents, images, and exports created inside AIEdito."
                : "Passwords are hashed with bcrypt, sessions use signed JWT and HTTP-only cookies, and linked OAuth accounts are stored securely in PostgreSQL."}
            </p>
            <button
              type="button"
              className="cyber-action-btn"
              onClick={() => setTermsModal(null)}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
