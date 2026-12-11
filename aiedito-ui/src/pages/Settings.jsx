import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { getEditorGuidePrefs, saveEditorGuidePrefs } from "../components/EditorGuideSystem";
import "./Settings.css";
import WorkspaceLayout from "../components/WorkspaceLayout";
import { API_BASE_URL } from "../config/api";

function Settings() {
  const navigate = useNavigate();
  const { user: authUser, logout, refreshSession } = useAuth();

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
    <WorkspaceLayout
      pageClass="settings-page"
      userProfile={{ name: displayName }}
    >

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
                    guidePreferences: { image: imageGuideLevel, document: docGuideLevel },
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

    </WorkspaceLayout>
  );
}

export default Settings;

