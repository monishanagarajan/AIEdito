import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import "./Settings.css";

function Settings() {
  const navigate = useNavigate();
  const { logout, refreshSession } = useAuth();

  // Enterprise OIDC SSO configuration state
  const [ssoConnections, setSsoConnections] = useState([]);
  const [ssoCallbackUrl, setSsoCallbackUrl] = useState("http://localhost:5000/api/auth/sso/callback");
  const [ssoOrgName, setSsoOrgName] = useState("");
  const [ssoDomain, setSsoDomain] = useState("");
  const [ssoIssuerUrl, setSsoIssuerUrl] = useState("");
  const [ssoClientId, setSsoClientId] = useState("");
  const [ssoClientSecret, setSsoClientSecret] = useState("");
  const [ssoStatusMsg, setSsoStatusMsg] = useState("");

  useEffect(() => {
    fetch("http://localhost:5000/api/auth/sso/connections", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success) {
          setSsoConnections(data.connections || []);
          if (data.callbackUrl) setSsoCallbackUrl(data.callbackUrl);
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveSsoConnection = async (e) => {
    e.preventDefault();
    setSsoStatusMsg("");
    try {
      const res = await fetch("http://localhost:5000/api/auth/sso/connections", {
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
      const res = await fetch(`http://localhost:5000/api/auth/sso/connections/${id}`, {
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

      const response = await fetch("http://localhost:5000/api/auth/profile", {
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

        {/* Preferences */}
        <section className="settings-card">

          <div className="card-title-row">

            <div>
              <h2>Preferences</h2>

              <p>
                Customize your AIEdito experience
              </p>
            </div>

          </div>

          <div className="setting-option">

            <div className="setting-info">

              <div className="setting-icon">
                🔔
              </div>

              <div>
                <h3>Email Notifications</h3>

                <p>
                  Receive updates about your documents.
                </p>
              </div>

            </div>

            <input
              type="checkbox"
              defaultChecked
            />

          </div>

          <div className="setting-option">

            <div className="setting-info">

              <div className="setting-icon">
                💾
              </div>

              <div>
                <h3>Auto Save</h3>

                <p>
                  Automatically save your document changes.
                </p>
              </div>

            </div>

            <input
              type="checkbox"
              defaultChecked
            />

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

