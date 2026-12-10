import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { getEditorGuidePrefs, saveEditorGuidePrefs } from "../components/EditorGuideSystem";
import "./Settings.css";
import { API_BASE_URL } from "../config/api";

const DEFAULT_PREFS = {
  emailNotifications: true,
  autoSaveInterval: "30s",
  defaultPageSize: "A4",
  defaultDocExport: "PDF",
  defaultImgExport: "PNG",
  imageQualityScale: "2x",
  ocrPrecisionMode: "precision",
  victoryEffects: true
};

function loadSavedPreferences() {
  try {
    const raw = localStorage.getItem("aieditoUserPreferences");
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

function Settings() {
  const navigate = useNavigate();
  const { user: authUser, logout, refreshSession } = useAuth();

  // Persisted Workspace & Editor Preferences
  const [prefs, setPrefs] = useState(loadSavedPreferences);
  const [prefSavedMsg, setPrefSavedMsg] = useState("");
  const [imageGuideLevel, setImageGuideLevel] = useState(
    () => getEditorGuidePrefs("image").experienceLevel || "beginner"
  );
  const [docGuideLevel, setDocGuideLevel] = useState(
    () => getEditorGuidePrefs("document").experienceLevel || "beginner"
  );
  const [workspaceStats, setWorkspaceStats] = useState({
    totalFiles: 0,
    images: 0,
    documents: 0,
    totalBytes: 0,
    rawDocs: []
  });

  const updatePref = (key, value) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      try {
        localStorage.setItem("aieditoUserPreferences", JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    setPrefSavedMsg("✓ Preferences saved");
    setTimeout(() => setPrefSavedMsg(""), 2200);
  };

  const resetAllPrefs = () => {
    setPrefs(DEFAULT_PREFS);
    try {
      localStorage.setItem("aieditoUserPreferences", JSON.stringify(DEFAULT_PREFS));
    } catch {
      // ignore storage errors
    }
    setPrefSavedMsg("✓ Reset to default preferences");
    setTimeout(() => setPrefSavedMsg(""), 2200);
  };

  // Enterprise OIDC SSO configuration state
  const [ssoConnections, setSsoConnections] = useState([]);
  const [ssoCallbackUrl, setSsoCallbackUrl] = useState(`${API_BASE_URL}/api/auth/sso/callback`);
  const [ssoOrgName, setSsoOrgName] = useState("");
  const [ssoDomain, setSsoDomain] = useState("");
  const [ssoIssuerUrl, setSsoIssuerUrl] = useState("");
  const [ssoClientId, setSsoClientId] = useState("");
  const [ssoClientSecret, setSsoClientSecret] = useState("");
  const [ssoStatusMsg, setSsoStatusMsg] = useState("");

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/auth/sso/connections`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success) {
          setSsoConnections(data.connections || []);
          if (data.callbackUrl) setSsoCallbackUrl(data.callbackUrl);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const uid = authUser?.id || JSON.parse(localStorage.getItem("aieditoCurrentUser") || "{}")?.id;
    if (!uid) return;
    fetch(`${API_BASE_URL}/api/documents/user/${uid}`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const list = data?.documents || [];
        let imgCount = 0;
        let bytes = 0;
        list.forEach((doc) => {
          const ft = (doc.fileType || "").toLowerCase();
          const fn = (doc.fileName || "").toLowerCase();
          if (
            ft.startsWith("image/") ||
            ft === "application/aiedito-design" ||
            /\.(png|jpe?g|webp|gif|bmp|svg|tiff?)$/i.test(fn)
          ) {
            imgCount += 1;
          }
          bytes += Number(doc.fileSize || 0);
        });
        setWorkspaceStats({
          totalFiles: list.length,
          images: imgCount,
          documents: list.length - imgCount,
          totalBytes: bytes,
          rawDocs: list
        });
      })
      .catch(() => {});
  }, [authUser]);

  const handleSaveSsoConnection = async (e) => {
    e.preventDefault();
    setSsoStatusMsg("");
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/sso/connections`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName: ssoOrgName,
          domain: ssoDomain,
          issuerUrl: ssoIssuerUrl,
          clientId: ssoClientId,
          clientSecret: ssoClientSecret
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setSsoStatusMsg(data.message || "Could not save SSO connection.");
        return;
      }
      setSsoConnections((prev) => {
        const rest = prev.filter((c) => c.domain !== data.connection.domain);
        return [data.connection, ...rest];
      });
      setSsoClientSecret("");
      setSsoStatusMsg(`✓ ${data.message}`);
    } catch {
      setSsoStatusMsg("Unable to save SSO connection to server.");
    }
  };

  const handleDeleteSsoConnection = async (id) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/sso/connections/${id}`, {
        method: "DELETE",
        credentials: "include"
      });
      if (res.ok) {
        setSsoConnections((prev) => prev.filter((c) => c.id !== id));
      }
    } catch {
      // ignore
    }
  };

  const [currentUser, setCurrentUser] = useState(() => {
    return JSON.parse(
      localStorage.getItem("aieditoCurrentUser")
    );
  });

  const displayName = currentUser?.fullName || currentUser?.name || "User";

  const [isEditing, setIsEditing] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [fullName, setFullName] = useState(
    currentUser?.fullName || currentUser?.name || ""
  );

  const [email, setEmail] = useState(
    currentUser?.email || ""
  );

  const [password, setPassword] = useState("");

  const handleSaveProfile = async () => {
    if (!fullName.trim() || !email.trim()) {
      alert("Name and email cannot be empty.");
      return;
    }

    try {
      const token = localStorage.getItem("aieditoToken");
      const body = {
        fullName: fullName.trim(),
        email: email.trim(),
      };
      if (password && password.trim().length >= 6) {
        body.password = password.trim();
      }

      const response = await fetch(`${API_BASE_URL}/api/auth/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      const data = await response.json();
      if (!response.ok) {
        alert(data.message || "Unable to update profile.");
        return;
      }

      const updatedUser = {
        ...currentUser,
        fullName: data.user.name,
        name: data.user.name,
        email: data.user.email,
      };

      localStorage.setItem(
        "aieditoCurrentUser",
        JSON.stringify(updatedUser)
      );
      await refreshSession();

      setCurrentUser(updatedUser);
      setIsEditing(false);
      setPassword("");
      setShowPassword(false);

      alert("Profile updated successfully in database! ✅");
    } catch (err) {
      console.error("Save profile error:", err);
      alert("Unable to save profile to server.");
    }
  };

  const handleCancelEdit = () => {
    setFullName(currentUser?.fullName || currentUser?.name || "");
    setEmail(currentUser?.email || "");
    setPassword("");

    setShowPassword(false);
    setIsEditing(false);
  };

  return (
    <div className="settings-page">

      {/* Sidebar */}
      <aside className="settings-sidebar">

        <div className="settings-logo">
          AI<span>Edito</span>
        </div>

        <nav className="settings-menu">

          <Link to="/dashboard">
            🏠 Dashboard
          </Link>

          <Link to="/documents">
            📄 My Documents
          </Link>

          <Link to="/recent">
            🕘 Recent Files
          </Link>

          <Link
            to="/settings"
            className="active"
          >
            ⚙️ Settings
          </Link>

        </nav>

        <div className="settings-help">
          <Link to="/help">
            ❓ Help & Support
          </Link>
        </div>

      </aside>

      {/* Main Content */}
      <main className="settings-main">

        <div className="settings-heading">
          <div>
            <h1>Settings</h1>

            <p className="settings-subtitle">
              Manage your account and application preferences.
            </p>
          </div>
        </div>

        {/* Profile */}
        <section className="settings-card profile-card">

          {!isEditing ? (

            <>
              <div className="card-title-row">

                <div>
                  <h2>Profile</h2>

                  <p>
                    Your personal account information
                  </p>
                </div>

              </div>

              <div className="profile-preview">

                <div className="profile-avatar large-avatar">
                  {displayName.charAt(0).toUpperCase()}
                </div>

                <div className="profile-details">

                  <h3>
                    {displayName}
                  </h3>

                  <p>
                    <span>✉</span>
                    {currentUser?.email ||
                      "No email available"}
                  </p>

                  <span className="account-badge">
                    ✨ AIEdito User
                  </span>

                </div>

              </div>

              <button
                className="edit-profile-btn"
                onClick={() => setIsEditing(true)}
              >
                ✏️ Edit Profile
              </button>
            </>

          ) : (

            <div className="profile-edit-container">

              {/* Edit Header */}
              <div className="edit-profile-header">

                <div>
                  <h2>Edit Profile</h2>

                  <p>
                    Update your personal information below.
                  </p>
                </div>

                <button
                  className="close-edit-btn"
                  onClick={handleCancelEdit}
                  aria-label="Cancel editing"
                >
                  ×
                </button>

              </div>

              {/* Avatar */}
              <div className="edit-avatar-section">

                <div className="profile-avatar edit-avatar">
                  {fullName
                    ? fullName
                        .charAt(0)
                        .toUpperCase()
                    : "U"}
                </div>

                <div>
                  <h3>
                    Profile Information
                  </h3>

                  <p>
                    Your profile details are used
                    throughout AIEdito.
                  </p>
                </div>

              </div>

              {/* Form */}
              <div className="profile-form">

                {/* Full Name */}
                <div className="form-group">

                  <label htmlFor="fullName">
                    Full Name
                  </label>

                  <div className="input-wrapper">

                    <span className="input-icon">
                      👤
                    </span>

                    <input
                      id="fullName"
                      type="text"
                      value={fullName}
                      onChange={(e) =>
                        setFullName(e.target.value)
                      }
                      placeholder="Enter your full name"
                    />

                  </div>

                </div>

                {/* Email */}
                <div className="form-group">

                  <label htmlFor="email">
                    Email Address
                  </label>

                  <div className="input-wrapper">

                    <span className="input-icon">
                      ✉️
                    </span>

                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) =>
                        setEmail(e.target.value)
                      }
                      placeholder="Enter your email address"
                    />

                  </div>

                </div>

                {/* Password */}
                <div className="form-group">

                  <label htmlFor="password">
                    Password
                  </label>

                  <div className="input-wrapper">

                    <span className="input-icon">
                      🔒
                    </span>

                    <input
                      id="password"
                      type={
                        showPassword
                          ? "text"
                          : "password"
                      }
                      value={password}
                      onChange={(e) =>
                        setPassword(e.target.value)
                      }
                      placeholder="Enter your password"
                    />

                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() =>
                        setShowPassword(!showPassword)
                      }
                    >
                      {showPassword ? "🙈" : "👁️"}
                    </button>

                  </div>

                </div>

              </div>

              {/* Security Info */}
              <div className="profile-security">

                <div className="security-icon">
                  🔐
                </div>

                <div>
                  <strong>
                    Keep your account secure
                  </strong>

                  <p>
                    Use a strong password that you
                    don't use on other websites.
                  </p>
                </div>

              </div>

              {/* Actions */}
              <div className="profile-actions">

                <button
                  className="cancel-profile-btn"
                  onClick={handleCancelEdit}
                >
                  Cancel
                </button>

                <button
                  className="save-profile-btn"
                  onClick={handleSaveProfile}
                >
                  ✓ Save Changes
                </button>

              </div>

            </div>

          )}

        </section>

        {/* Preferences & Editor Defaults */}
        <section className="settings-card">

          <div className="card-title-row settings-row-between">

            <div>
              <h2>Preferences &amp; Editor Defaults</h2>

              <p>
                Customize saving, OCR quality, default exports, and workspace effects
              </p>
            </div>

            <div className="settings-pref-actions">
              {prefSavedMsg && <span className="pref-saved-pill">{prefSavedMsg}</span>}
              <button
                type="button"
                className="exp-level-pill"
                onClick={resetAllPrefs}
              >
                Reset Defaults
              </button>
            </div>

          </div>

          <div className="setting-option">
            <div className="setting-info">
              <div className="setting-icon">🔔</div>
              <div>
                <h3>Email Notifications</h3>
                <p>Receive updates about your documents and exports.</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.emailNotifications}
              onChange={(e) => updatePref("emailNotifications", e.target.checked)}
            />
          </div>

          <div className="setting-option">
            <div className="setting-info">
              <div className="setting-icon">💾</div>
              <div>
                <h3>Auto-Save Interval</h3>
                <p>Control how frequently changes are automatically saved.</p>
              </div>
            </div>
            <select
              className="settings-select"
              value={prefs.autoSaveInterval}
              onChange={(e) => updatePref("autoSaveInterval", e.target.value)}
            >
              <option value="off">Off (Manual)</option>
              <option value="15s">Every 15 seconds</option>
              <option value="30s">Every 30 seconds</option>
              <option value="1m">Every 1 minute</option>
            </select>
          </div>

          <div className="setting-option">
            <div className="setting-info">
              <div className="setting-icon">📄</div>
              <div>
                <h3>Default Document Page Size</h3>
                <p>Initial paper layout used when opening a new document.</p>
              </div>
            </div>
            <select
              className="settings-select"
              value={prefs.defaultPageSize}
              onChange={(e) => updatePref("defaultPageSize", e.target.value)}
            >
              <option value="A4">A4 (210 × 297 mm)</option>
              <option value="Letter">US Letter (8.5 × 11 in)</option>
              <option value="Legal">US Legal (8.5 × 14 in)</option>
            </select>
          </div>

          <div className="setting-option">
            <div className="setting-info">
              <div className="setting-icon">📤</div>
              <div>
                <h3>Default Document Export Format</h3>
                <p>Preferred format when exporting from Document Editor.</p>
              </div>
            </div>
            <select
              className="settings-select"
              value={prefs.defaultDocExport}
              onChange={(e) => updatePref("defaultDocExport", e.target.value)}
            >
              <option value="PDF">PDF Document (.pdf)</option>
              <option value="DOCX">Word Document (.docx)</option>
              <option value="HTML">Web Page (.html)</option>
              <option value="TXT">Plain Text (.txt)</option>
            </select>
          </div>

          <div className="setting-option">
            <div className="setting-info">
              <div className="setting-icon">🖼️</div>
              <div>
                <h3>Default Image Export Format &amp; Resolution</h3>
                <p>Output format and pixel scale for Design Studio exports.</p>
              </div>
            </div>
            <div className="settings-inline-selects">
              <select
                className="settings-select"
                value={prefs.defaultImgExport}
                onChange={(e) => updatePref("defaultImgExport", e.target.value)}
              >
                <option value="PNG">PNG (Lossless)</option>
                <option value="JPG">JPG (Compact)</option>
                <option value="WEBP">WEBP (Web)</option>
                <option value="PDF">PDF (Print)</option>
              </select>
              <select
                className="settings-select"
                value={prefs.imageQualityScale}
                onChange={(e) => updatePref("imageQualityScale", e.target.value)}
              >
                <option value="1x">1× Standard</option>
                <option value="2x">2× High Res</option>
                <option value="3x">3× Ultra Print</option>
              </select>
            </div>
          </div>

          <div className="setting-option">
            <div className="setting-info">
              <div className="setting-icon">✨</div>
              <div>
                <h3>OCR &amp; Layer Detection Mode</h3>
                <p>Choose between multi-layer separation accuracy or fast scanning.</p>
              </div>
            </div>
            <select
              className="settings-select"
              value={prefs.ocrPrecisionMode}
              onChange={(e) => updatePref("ocrPrecisionMode", e.target.value)}
            >
              <option value="precision">Precision AI Layers</option>
              <option value="fast">Fast Text Scan</option>
            </select>
          </div>

          <div className="setting-option">
            <div className="setting-info">
              <div className="setting-icon">🏆</div>
              <div>
                <h3>Post-Login Victory Effects</h3>
                <p>Show celebration fireworks &amp; level-up banner when signing in.</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.victoryEffects}
              onChange={(e) => updatePref("victoryEffects", e.target.checked)}
            />
          </div>

        </section>

        {/* Interactive Editor Guide & Assist */}
        <section className="settings-card tour-settings-card">
          <div className="card-title-row settings-row-between">
            <div>
              <h2>Editor Guide &amp; Assist</h2>
              <p>
                Manage your interactive step-by-step tutorials inside Design Studio &amp; Document Editor
              </p>
            </div>
          </div>

          <div className="tour-pref-row">
            <div>
              <strong>🖼️ Image Editor (Design Studio) Tutorial</strong>
              <p className="settings-mini-desc">Choose your level or launch the interactive guide right now.</p>
            </div>
            <div className="tour-pref-pills">
              <button
                type="button"
                className={`exp-level-pill ${imageGuideLevel === "beginner" ? "active" : ""}`}
                onClick={() => {
                  setImageGuideLevel("beginner");
                  saveEditorGuidePrefs("image", {
                    experienceLevel: "beginner",
                    completed: false,
                    skipped: false,
                    rememberChoice: true
                  });
                }}
              >
                Beginner
              </button>
              <button
                type="button"
                className={`exp-level-pill ${imageGuideLevel === "experienced" ? "active" : ""}`}
                onClick={() => {
                  setImageGuideLevel("experienced");
                  saveEditorGuidePrefs("image", {
                    experienceLevel: "experienced",
                    completed: false,
                    skipped: true,
                    rememberChoice: true
                  });
                }}
              >
                Experienced
              </button>
              <button
                type="button"
                className="restart-tour-btn"
                onClick={() => navigate("/image-editor", { state: { startGuideTour: true } })}
              >
                ▶ Start Image Guide
              </button>
            </div>
          </div>

          <div className="tour-pref-row" style={{ marginTop: 18 }}>
            <div>
              <strong>📄 Document Editor Tutorial</strong>
              <p className="settings-mini-desc">Choose your level or launch the interactive guide right now.</p>
            </div>
            <div className="tour-pref-pills">
              <button
                type="button"
                className={`exp-level-pill ${docGuideLevel === "beginner" ? "active" : ""}`}
                onClick={() => {
                  setDocGuideLevel("beginner");
                  saveEditorGuidePrefs("document", {
                    experienceLevel: "beginner",
                    completed: false,
                    skipped: false,
                    rememberChoice: true
                  });
                }}
              >
                Beginner
              </button>
              <button
                type="button"
                className={`exp-level-pill ${docGuideLevel === "experienced" ? "active" : ""}`}
                onClick={() => {
                  setDocGuideLevel("experienced");
                  saveEditorGuidePrefs("document", {
                    experienceLevel: "experienced",
                    completed: false,
                    skipped: true,
                    rememberChoice: true
                  });
                }}
              >
                Experienced
              </button>
              <button
                type="button"
                className="restart-tour-btn"
                onClick={() => navigate("/editor", { state: { startGuideTour: true } })}
              >
                ▶ Start Document Guide
              </button>
            </div>
          </div>
        </section>

        {/* Connected Accounts & Security */}
        <section className="settings-card">
          <div className="card-title-row">
            <div>
              <h2>Connected Accounts &amp; Security</h2>
              <p>Sign-in methods linked to your AIEdito profile</p>
            </div>
          </div>

          <div className="settings-security-grid">
            <div className="settings-sec-pill">
              <span className="settings-sec-label">Email Status</span>
              <strong>{authUser?.emailVerified ? "✓ Verified" : "Pending Verification"}</strong>
            </div>
            <div className="settings-sec-pill">
              <span className="settings-sec-label">Primary Provider</span>
              <strong>{(authUser?.authProvider || currentUser?.authProvider || "email").toUpperCase()}</strong>
            </div>
            <div className="settings-sec-pill">
              <span className="settings-sec-label">Linked Providers</span>
              <strong>
                {Array.isArray(authUser?.linkedProviders) && authUser.linkedProviders.length > 0
                  ? authUser.linkedProviders.map((p) => p.provider).join(", ")
                  : authUser?.authProvider || "email"}
              </strong>
            </div>
          </div>
        </section>

        {/* Storage & Workspace Data */}
        <section className="settings-card">
          <div className="card-title-row settings-row-between">
            <div>
              <h2>Storage &amp; Workspace Data</h2>
              <p>Overview of your saved edited images and documents</p>
            </div>
            <button
              type="button"
              className="edit-profile-btn"
              style={{ marginTop: 0 }}
              onClick={() => {
                const payload = JSON.stringify(
                  {
                    exportedAt: new Date().toISOString(),
                    user: { name: displayName, email: currentUser?.email || "" },
                    preferences: prefs,
                    files: workspaceStats.rawDocs.map((d) => ({
                      id: d.id,
                      fileName: d.fileName,
                      fileType: d.fileType,
                      fileSize: d.fileSize,
                      updatedAt: d.updatedAt
                    }))
                  },
                  null,
                  2
                );
                const blob = new Blob([payload], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = "aiedito-workspace-summary.json";
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              ⬇ Export Workspace JSON
            </button>
          </div>

          <div className="settings-storage-grid">
            <div className="settings-sec-pill">
              <span className="settings-sec-label">Total Files</span>
              <strong>{workspaceStats.totalFiles}</strong>
            </div>
            <div className="settings-sec-pill">
              <span className="settings-sec-label">Images</span>
              <strong>{workspaceStats.images}</strong>
            </div>
            <div className="settings-sec-pill">
              <span className="settings-sec-label">Documents</span>
              <strong>{workspaceStats.documents}</strong>
            </div>
            <div className="settings-sec-pill">
              <span className="settings-sec-label">Total Size</span>
              <strong>
                {workspaceStats.totalBytes >= 1024 * 1024
                  ? `${(workspaceStats.totalBytes / (1024 * 1024)).toFixed(2)} MB`
                  : `${(workspaceStats.totalBytes / 1024).toFixed(1)} KB`}
              </strong>
            </div>
          </div>
        </section>

        {/* Enterprise Single Sign-On (OIDC) */}
        <section className="settings-card sso-settings-card">
          <div className="card-title-row">
            <div>
              <h2>Enterprise Single Sign-On (OIDC SSO)</h2>
              <p>
                Connect Okta, Microsoft Entra ID, Auth0, or Keycloak for domain-based workspace sign-in
              </p>
            </div>
          </div>

          <p className="sso-callback-note">
            OIDC Callback URI: <code>{ssoCallbackUrl}</code>
          </p>

          <form onSubmit={handleSaveSsoConnection} className="sso-form-grid">
            <input
              type="text"
              placeholder="Organization Name (e.g. Acme Corp)"
              value={ssoOrgName}
              onChange={(e) => setSsoOrgName(e.target.value)}
              required
            />
            <input
              type="text"
              placeholder="Email Domain (e.g. acme.com)"
              value={ssoDomain}
              onChange={(e) => setSsoDomain(e.target.value)}
              required
            />
            <input
              type="url"
              placeholder="OIDC Issuer URL (e.g. https://dev-123.okta.com/oauth2/default)"
              value={ssoIssuerUrl}
              onChange={(e) => setSsoIssuerUrl(e.target.value)}
              required
            />
            <input
              type="text"
              placeholder="OIDC Client ID"
              value={ssoClientId}
              onChange={(e) => setSsoClientId(e.target.value)}
              required
            />
            <input
              type="password"
              placeholder="OIDC Client Secret"
              value={ssoClientSecret}
              onChange={(e) => setSsoClientSecret(e.target.value)}
              required
            />
            <button type="submit" className="edit-profile-btn">
              Save OIDC SSO Provider
            </button>
          </form>

          {ssoStatusMsg && <p className="sso-status-line">{ssoStatusMsg}</p>}

          {ssoConnections.length > 0 && (
            <div className="sso-conn-list">
              {ssoConnections.map((conn) => (
                <div key={conn.id} className="sso-conn-item">
                  <div>
                    <strong>{conn.organizationName}</strong> (<code>@{conn.domain}</code>)
                    <div className="sso-conn-issuer">{conn.issuerUrl}</div>
                  </div>
                  <button
                    type="button"
                    className="logout-btn"
                    onClick={() => handleDeleteSsoConnection(conn.id)}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Account */}
        <section className="settings-card account-card">

          <div className="card-title-row">

            <div>
              <h2>Account</h2>

              <p>
                Manage your AIEdito account
              </p>
            </div>

          </div>

          <button
            className="logout-btn"
            onClick={async () => {
              await logout();
              navigate("/login");
            }}
          >
            🚪 Logout
          </button>

        </section>

      </main>

    </div>
  );
}

export default Settings;

