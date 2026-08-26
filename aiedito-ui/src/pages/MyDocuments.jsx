import "./MyDocuments.css";

function MyDocuments() {
  return (
    <div className="documents-page">

      {/* Sidebar */}
      <aside className="documents-sidebar">

        <div className="documents-logo">
          AI<span>Edito</span>
        </div>

        <nav className="documents-menu">

          <a href="/dashboard">
            🏠 Dashboard
          </a>

          <a href="/documents" className="active">
            📄 My Documents
          </a>

          <a href="/recent">
            🕘 Recent Files
          </a>

          <a href="/settings">
            ⚙️ Settings
          </a>

        </nav>

        <div className="documents-help">
          <a href="/help">
            ❓ Help & Support
          </a>
        </div>

      </aside>

      {/* Main Content */}
      <main className="documents-main">

        {/* Header */}
        <div className="documents-header">

          <div>
            <h1>My Documents</h1>
            <p>
              Manage and organize all your documents.
            </p>
          </div>

          <button className="document-upload-btn">
            + Upload Document
          </button>

        </div>

        {/* Search */}
        <div className="document-tools">

          <div className="document-search">
            🔍
            <input
              type="text"
              placeholder="Search documents..."
            />
          </div>

          <select className="document-filter">
            <option>All Documents</option>
            <option>PDF</option>
            <option>DOCX</option>
            <option>TXT</option>
          </select>

        </div>

        {/* Documents */}
        <section className="documents-list">

          <div className="document-card">

            <div className="document-icon">
              📄
            </div>

            <div className="document-info">
              <h3>Project Report.pdf</h3>
              <p>PDF • 2.4 MB • Edited today</p>
            </div>

            <button className="open-document">
              Open
            </button>

            <button className="more-button">
              ⋮
            </button>

          </div>

          <div className="document-card">

            <div className="document-icon">
              📄
            </div>

            <div className="document-info">
              <h3>Assignment.docx</h3>
              <p>DOCX • 1.2 MB • Edited yesterday</p>
            </div>

            <button className="open-document">
              Open
            </button>

            <button className="more-button">
              ⋮
            </button>

          </div>

        </section>

      </main>

    </div>
  );
}

export default MyDocuments;