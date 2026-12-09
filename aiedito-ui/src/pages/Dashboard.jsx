import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import "./Dashboard.css";

function Dashboard() {
  const navigate = useNavigate();

  const [documents, setDocuments] = useState([]);

  // Get currently logged-in user
  const [currentUser] = useState(() => {
    return JSON.parse(
      localStorage.getItem("aieditoCurrentUser")
    );
  });

  // Load documents from backend
  useEffect(() => {
    if (!currentUser?.id) {
      navigate("/login");
      return;
    }

    const loadDocuments = async () => {
      try {
        const token = localStorage.getItem("aieditoToken");

const response = await fetch(
    `http://localhost:5000/api/documents/user/${currentUser.id}`,
    {
        headers: {
            Authorization: `Bearer ${token}`,
        },
    }
);

        const result = await response.json();

        if (!response.ok) {
          alert(result.message || "Unable to load documents.");
          setDocuments([]);
          return;
        }

        setDocuments(result.documents || []);
      } catch (error) {
        console.error("Load dashboard documents error:", error);
        alert("Unable to connect to the AIEdito backend.");
      }
    };

    loadDocuments();
  }, [currentUser, navigate]);

  const totalDocuments = documents.length;

  const pdfDocuments = documents.filter((document) =>
    (document.fileName || "")
      .toLowerCase()
      .endsWith(".pdf")
  ).length;

  // Backend returns newest/updated documents first
  const recentDocuments = documents.slice(0, 3);

  const recentCount = recentDocuments.length;

  return (
    <div className="dashboard-page">

      {/* Sidebar */}
      <aside className="dashboard-sidebar">

        <Link to="/" className="dashboard-logo">
          AI<span>Edito</span>
        </Link>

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

        {/* Mobile Quick Navigation Strip */}
        <nav className="mobile-top-nav" aria-label="Mobile Navigation">
          <Link to="/dashboard" className="active">🏠 Dashboard</Link>
          <Link to="/documents">📄 Docs</Link>
          <Link to="/recent">🕘 Recent</Link>
          <Link to="/settings">⚙️ Profile</Link>
          <Link to="/help">❓ Help</Link>
        </nav>

        {/* Top Bar */}
        <header className="dashboard-header">

          <div>
            <h1>
              Welcome, {currentUser?.fullName || currentUser?.name || "User"} 👋
            </h1>

            <p>
              Edit, improve and manage your documents with AI.
            </p>
          </div>

          <Link
            to="/settings"
            className="user-profile user-profile-clickable"
            title="Open Profile & Settings"
          >
            <div className="profile-avatar">
              {(currentUser?.fullName || currentUser?.name || "U").charAt(0).toUpperCase()}
            </div>

            <div className="profile-meta-col">
              <strong>
                {currentUser?.fullName || currentUser?.name || "User"}
              </strong>
              <span>
                Profile &amp; Settings →
              </span>
            </div>

            <span className="profile-rank-badge">
              ✨ Studio
            </span>
          </Link>

        </header>

        {/* Document Statistics */}
        <section className="document-stats">

          <div className="stat-card">
            <div className="stat-icon">📄</div>

            <div>
              <span>Total Documents</span>
              <h2>{totalDocuments}</h2>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">✏️</div>

            <div>
              <span>Recently Edited</span>
              <h2>{recentCount}</h2>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">📕</div>

            <div>
              <span>PDF Documents</span>
              <h2>{pdfDocuments}</h2>
            </div>
          </div>

        </section>

        {/* Upload Document */}
        <section className="upload-section">

          <div className="upload-icon">
            ↑
          </div>

          <h2>Upload a Document</h2>

          <p>
            Upload your document and start editing with AI.
          </p>

          <Link
            to="/upload"
            className="upload-button"
          >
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

            <Link
              to="/editor"
              className="action-card"
            >
              <div className="action-icon">
                📄
              </div>

              <h3>New Document</h3>

              <p>
                Create a new document from scratch.
              </p>
            </Link>

            <Link
              to="/upload"
              className="action-card"
            >
              <div className="action-icon">
                ✨
              </div>

              <h3>AI Editing</h3>

              <p>
                Improve your document using AI tools.
              </p>
            </Link>

            <Link
              to="/preview"
              className="action-card"
            >
              <div className="action-icon">
                👁️
              </div>

              <h3>Preview</h3>

              <p>
                Preview your edited document.
              </p>
            </Link>

            <Link
              to="/image-editor"
              className="action-card"
            >
              <div className="action-icon">
                🎨
              </div>

              <h3>Canva Design Studio</h3>

              <p>
                Create visual graphics, banners, and AI designs.
              </p>
            </Link>

          </div>

        </section>

        {/* Recent Documents */}
        <section className="dashboard-section">

          <div className="section-heading">

            <h2>
              Recent Documents
            </h2>

            <Link
              to="/documents"
              className="view-all-btn"
            >
              View All
            </Link>

          </div>

          {recentDocuments.length === 0 ? (

            <div className="empty-documents">

              <div className="empty-icon">
                📂
              </div>

              <h3>
                No documents yet
              </h3>

              <p>
                Upload your first document to start editing.
              </p>

            </div>

          ) : (

            <div className="recent-document-list">

              {recentDocuments.map(
                (document, index) => {

                  const fileName =
                    document.fileName || "Untitled";

                  const fileSize = document.fileSize
                    ? `${(
                        document.fileSize / 1024
                      ).toFixed(1)} KB`
                    : "Unknown size";

                  const fileDate = document.updatedAt
                    ? new Date(
                        document.updatedAt
                      ).toLocaleDateString()
                    : "Unknown date";

                  return (

                    <div
                      className="recent-document-card"
                      key={
                        document.id ||
                        fileName + index
                      }
                    >

                      <div className="recent-document-icon">
                        📄
                      </div>

                      <div className="recent-document-info">

                        <h3>
                          {fileName}
                        </h3>

                        <p>
                          {fileSize} • Updated{" "}
                          {fileDate}
                        </p>

                      </div>

                      <button
                        className="open-document-btn"
                        onClick={() => {
                          const isDesign = document.fileType?.startsWith("image/") || document.fileType === "application/aiedito-design";
                          if (isDesign) {
                            let ocrData = null;
                            if (document.extractedText) {
                              try { ocrData = JSON.parse(document.extractedText); } catch (e) {}
                            }
                            navigate("/image-editor", {
                              state: {
                                fileName: document.fileName,
                                imageUrl: document.originalFile ? `http://localhost:5000/uploads/${document.originalFile}` : "",
                                ocrData: ocrData,
                                documentId: document.id,
                              },
                            });
                          } else {
                            navigate("/editor", {
                              state: {
                                fileName: document.fileName,
                                fileContent: document.editedContent || document.extractedText || "",
                                documentId: document.id,
                              },
                            });
                          }
                        }}
                      >
                        Open →
                      </button>

                    </div>

                  );
                }
              )}

            </div>

          )}

        </section>

      </main>

    </div>
  );
}

export default Dashboard;