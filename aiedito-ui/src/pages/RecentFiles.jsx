import { Link } from "react-router-dom";
import "./RecentFiles.css";

function RecentFiles() {
  return (
    <div className="recent-page">

      {/* Sidebar */}
      <aside className="recent-sidebar">

        <div className="recent-logo">
          AI<span>Edito</span>
        </div>

        <nav className="recent-menu">

  <Link to="/dashboard">
    🏠 Dashboard
  </Link>

  <Link to="/documents">
    📄 My Documents
  </Link>

  <Link to="/recent" className="active">
    🕘 Recent Files
  </Link>

  <Link to="/settings">
    ⚙️ Settings
  </Link>

</nav>

<div className="recent-help">
  <Link to="/help">
    ❓ Help & Support
  </Link>
</div>

      </aside>

      {/* Main Content */}
      <main className="recent-main">

        {/* Header */}
        <div className="recent-header">

          <div>
            <h1>Recent Files</h1>

            <p>
              View your recently opened and edited documents.
            </p>
          </div>

          <button className="recent-upload-btn">
            + Upload Document
          </button>

        </div>

        {/* Search */}
        <div className="recent-search">

          🔍

          <input
            type="text"
            placeholder="Search recent files..."
          />

        </div>

        {/* Recent Files */}
        <div className="recent-files">

          <div className="recent-file-card">

            <div className="recent-file-icon">
              📄
            </div>

            <div className="recent-file-info">

              <h3>
                Project Report.pdf
              </h3>

              <p>
                PDF • 2.4 MB • Edited today
              </p>

            </div>

            <button className="recent-open-btn">
              Open
            </button>

            <button className="recent-more-btn">
              ⋮
            </button>

          </div>


          <div className="recent-file-card">

            <div className="recent-file-icon">
              📄
            </div>

            <div className="recent-file-info">

              <h3>
                Assignment.docx
              </h3>

              <p>
                DOCX • 1.2 MB • Edited yesterday
              </p>

            </div>

            <button className="recent-open-btn">
              Open
            </button>

            <button className="recent-more-btn">
              ⋮
            </button>

          </div>


          <div className="recent-file-card">

            <div className="recent-file-icon">
              📄
            </div>

            <div className="recent-file-info">

              <h3>
                Research Notes.txt
              </h3>

              <p>
                TXT • 450 KB • Edited 3 days ago
              </p>

            </div>

            <button className="recent-open-btn">
              Open
            </button>

            <button className="recent-more-btn">
              ⋮
            </button>

          </div>

        </div>

      </main>

    </div>
  );
}

export default RecentFiles;