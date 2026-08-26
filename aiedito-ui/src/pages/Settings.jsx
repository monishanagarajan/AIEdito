import { Link } from "react-router-dom";
import "./Settings.css";

function Settings() {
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

  <Link to="/settings" className="active">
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

        <h1>Settings</h1>

        <p className="settings-subtitle">
          Manage your account and application preferences.
        </p>

        {/* Profile */}
        <section className="settings-card">

          <h2>Profile</h2>

          <div className="profile-row">

            <div className="profile-avatar">
              M
            </div>

            <div>
              <h3>Monisha</h3>
              <p>monishan.24it@kongu.edu</p>
            </div>

          </div>

          <button className="edit-profile-btn">
            Edit Profile
          </button>

        </section>

        {/* Preferences */}
        <section className="settings-card">

          <h2>Preferences</h2>

          <div className="setting-option">

            <div>
              <h3>Email Notifications</h3>
              <p>Receive updates about your documents.</p>
            </div>

            <input type="checkbox" defaultChecked />

          </div>

          <div className="setting-option">

            <div>
              <h3>Auto Save</h3>
              <p>Automatically save your document changes.</p>
            </div>

            <input type="checkbox" defaultChecked />

          </div>

        </section>

        {/* Account */}
        <section className="settings-card">

          <h2>Account</h2>

          <button className="logout-btn">
            Logout
          </button>

        </section>

      </main>

    </div>
  );
}

export default Settings;