import ServiceStatus from "../components/ServiceStatus";
import { Link, useNavigate } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import LoginVictoryEffect from "../components/LoginVictoryEffect";
import "./Dashboard.css";
import WorkspaceLayout from "../components/WorkspaceLayout";
import { API_BASE_URL } from "../config/api";

function Dashboard() {
  const navigate = useNavigate();

  const [documents, setDocuments] = useState([]);
  const [showVictoryEffect, setShowVictoryEffect] = useState(() => {
    try {
      const prefRaw = localStorage.getItem("aieditoUserPreferences");
      const prefs = prefRaw ? JSON.parse(prefRaw) : {};
      if (prefs.victoryEffects === false) return false;
      const explicitTrigger = sessionStorage.getItem("aieditoVictoryTrigger") === "1";
      const alreadyPlayed = sessionStorage.getItem("aieditoVictoryPlayed") === "1";
      if (explicitTrigger || !alreadyPlayed) {
        sessionStorage.removeItem("aieditoVictoryTrigger");
        sessionStorage.setItem("aieditoVictoryPlayed", "1");
        return true;
      }
    } catch {
      // ignore storage issues
    }
    return false;
  });

  const finishCelebration = useCallback(() => setShowVictoryEffect(false), []);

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
        const response = await fetch(
          `${API_BASE_URL}/api/documents/user/${currentUser.id}?summary=1`,
          { credentials: "include" }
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

  const imageDocuments = documents.filter((document) => {
    const fileType = (document.fileType || "").toLowerCase();
    const fileName = (document.fileName || "").toLowerCase();
    return (
      fileType.startsWith("image/") ||
      fileType === "application/aiedito-design" ||
      /\.(png|jpe?g|webp|gif|bmp|svg|tiff?)$/i.test(fileName)
    );
  }).length;

  const pdfDocuments = documents.filter(
    (document) =>
      (document.fileName || "").toLowerCase().endsWith(".pdf") ||
      (document.fileType || "").toLowerCase() === "application/pdf"
  ).length;

  // Backend returns newest/updated documents first — show top 5 on Dashboard (View All shows all)
  const recentDocuments = documents.slice(0, 5);

  const recentCount = recentDocuments.length;

  return (
    <WorkspaceLayout
      pageClass="dashboard-page"
      userProfile={{ name: currentUser?.fullName || currentUser?.name || "User" }}
    >
      {showVictoryEffect && (
        <LoginVictoryEffect
          userName={currentUser?.fullName || currentUser?.name || "Creator"}
          onDone={finishCelebration}
        />
      )}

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

          <ServiceStatus />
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
            </div>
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
            <div className="stat-icon">🖼️</div>

            <div>
              <span>Images</span>
              <h2>{imageDocuments}</h2>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">📕</div>

            <div>
              <span>PDF Documents</span>
              <h2>{pdfDocuments}</h2>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">✏️</div>

            <div>
              <span>Recently Edited</span>
              <h2>{recentCount}</h2>
            </div>
          </div>

        </section>

        {/* Split Upload Section: Upload Image & Upload Document */}
        <div className="upload-split-grid">
          <section className="upload-section upload-section-image">
            <div className="upload-icon">
              🖼️
            </div>

            <h2>Upload Image</h2>

            <p>
              Upload your image and edit layers, filters &amp; AI backgrounds.
            </p>

            <Link
              to="/upload?type=image"
              className="upload-button"
            >
              + Upload Image
            </Link>

            <small>
              Supported formats: PNG, JPG, JPEG, WEBP, SVG (25 MB max)
            </small>
          </section>

          <section className="upload-section upload-section-doc">
            <div className="upload-icon">
              ↑
            </div>

            <h2>Upload Document</h2>

            <p>
              Upload your document and start editing with AI.
            </p>

            <Link
              to="/upload?type=document"
              className="upload-button"
            >
              + Upload Document
            </Link>

            <small>
              PDF, Word (.docx), TXT (25 MB each)
            </small>
          </section>
        </div>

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
              to="/image-editor"
              className="action-card"
            >
              <div className="action-icon">
                🎨
              </div>

              <h3>Design Studio</h3>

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

                  const isImageItem =
                    (document.fileType || "").toLowerCase().startsWith("image/") ||
                    document.fileType === "application/aiedito-design" ||
                    /\.(png|jpe?g|webp|gif|bmp|svg|tiff?)$/i.test(fileName);

                  return (

                    <div
                      className="recent-document-card"
                      key={
                        document.id ||
                        fileName + index
                      }
                    >

                      <div className="recent-document-icon">
                        {isImageItem ? "🖼️" : "📄"}
                      </div>

                      <div className="recent-document-info">

                        <div className="recent-title-row">
                          <h3>
                            {fileName}
                          </h3>
                          <span className={`recent-type-pill ${isImageItem ? "is-image" : "is-doc"}`}>
                            {isImageItem ? "Image" : "Document"}
                          </span>
                        </div>

                        <p>
                          {isImageItem ? "Edited Image" : "Edited Document"} • {fileSize} • Updated{" "}
                          {fileDate}
                        </p>

                      </div>

                      <button
                        className="open-document-btn"
                        onClick={async () => {
                          let full;
                          try {
                            const response = await fetch(API_BASE_URL + "/api/documents/" + document.id, {credentials:"include"});
                            if (!response.ok) throw new Error();
                            full = (await response.json()).document;
                          } catch {
                            alert("Unable to open this document.");
                            return;
                          }
                          const isDesign = document.fileType?.startsWith("image/") || document.fileType === "application/aiedito-design";
                          if (isDesign || full.editedContent?.startsWith('{"pdfPages":')) {
                            let ocrData = null;
                            if (full.extractedText) {
                              try { ocrData = JSON.parse(full.extractedText); } catch (e) {}
                            }
                            navigate("/image-editor", {
                              state: {
                                fileName: document.fileName,
                                imageUrl: full.originalFile ? `${API_BASE_URL}/uploads/${full.originalFile}` : "",
                                ocrData: ocrData,
                                savedDesignContent: full.editedContent || null,
                                documentId: document.id,
                              },
                            });
                          } else {
                            navigate("/editor", {
                              state: {
                                fileName: document.fileName,
                                fileContent: full.editedContent || full.extractedText || "",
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

    </WorkspaceLayout>
  );
}

export default Dashboard;
