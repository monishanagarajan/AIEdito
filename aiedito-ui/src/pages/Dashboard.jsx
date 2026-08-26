import { Link } from "react-router-dom";
import "./Dashboard.css";
function Dashboard() {
  return (
    <div className="dashboard-page">

      {/* Sidebar */}
      <aside className="dashboard-sidebar">

        <div className="dashboard-logo">
          AI<span>Edito</span>
        </div>

        <nav className="sidebar-menu">

  <Link to="/dashboard" className="active">
    🏠 Dashboard
  </Link>

  <Link to="/documents">
    📄 My Documents
  </Link>

  <Link to="/recent">
    🕘 Recent Files
  </Link>

  <Link to="/settings">
    ⚙️ Settings
  </Link>

</nav>

        <div className="sidebar-bottom">
          <Link to="/help">
  ❓ Help & Support
</Link>
        </div>

      </aside>

      {/* Main Content */}
      <main className="dashboard-main">

        {/* Top Bar */}
        <header className="dashboard-header">

          <div>
            <h1>Welcome to AIEdito 👋</h1>
            <p>
              Edit, improve and manage your documents with AI.
            </p>
          </div>

          <div className="user-profile">
            <div className="profile-avatar">
              M
            </div>

            <div>
              <strong>Monisha</strong>
              <span> User</span>
            </div>
          </div>

        </header>

        {/* Quick Action */}
        <section className="upload-section">

          <div className="upload-icon">
            ↑
          </div>

          <h2>Upload a Document</h2>

          <p>
            Upload your document and start editing with AI.
          </p>

          <Link to="/upload" className="upload-button">
  + Upload Document
</Link>

          <small>
            Supported formats: PDF, DOCX, TXT
          </small>

        </section>

        {/* Quick Actions */}
        <section className="dashboard-section">

          <h2>Quick Actions</h2>

          <div className="quick-actions">

            <div className="action-card">
              <div className="action-icon">📄</div>
              <h3>New Document</h3>
              <p>
                Create a new document from scratch.
              </p>
            </div>

            <div className="action-card">
              <div className="action-icon">✨</div>
              <h3>AI Editing</h3>
              <p>
                Improve your document using AI tools.
              </p>
            </div>

            <div className="action-card">
              <div className="action-icon">👁️</div>
              <h3>Preview</h3>
              <p>
                Preview your edited document.
              </p>
            </div>

          </div>

        </section>

        {/* Recent Documents */}
        <section className="dashboard-section">

          <div className="section-heading">
            <h2>Recent Documents</h2>
            <button>View All</button>
          </div>

          <div className="empty-documents">

            <div className="empty-icon">
              📂
            </div>

            <h3>No documents yet</h3>

            <p>
              Upload your first document to start editing.
            </p>

          </div>

        </section>

      </main>

    </div>
  );
}

export default Dashboard;