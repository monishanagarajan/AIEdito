import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import "./MyDocuments.css";
import { API_BASE_URL } from "../config/api";

function MyDocuments() {
  const navigate = useNavigate();

  const [documents, setDocuments] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [filter, setFilter] = useState("All Documents");
  const [isLoading, setIsLoading] = useState(true);

  // Get currently logged-in user
  const currentUser = JSON.parse(
    localStorage.getItem("aieditoCurrentUser")
  );

  // Load documents from backend
  useEffect(() => {
    const loadDocuments = async () => {
      if (!currentUser?.id) {
        setDocuments([]);
        setIsLoading(false);
        return;
      }

      try {
        const token = localStorage.getItem("aieditoToken");

const response = await fetch(
    `${API_BASE_URL}/api/documents/user/${currentUser.id}`,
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
        console.error("Load documents error:", error);
        alert("Unable to connect to the AIEdito backend.");
      } finally {
        setIsLoading(false);
      }
    };

    loadDocuments();
  }, [currentUser?.id]);

  // Open document in editor
  const handleOpen = (document) => {
    const isImage = document.fileType?.startsWith("image/") || document.fileType === "application/aiedito-design";
    if (isImage) {
      let ocrData = null;
      if (document.extractedText) {
        try { ocrData = JSON.parse(document.extractedText); } catch (e) {}
      }
      navigate("/image-editor", {
        state: {
          fileName: document.fileName,
          imageUrl: document.originalFile ? `${API_BASE_URL}/uploads/${document.originalFile}` : "",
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
  };

  // Delete document
  const handleDelete = async (documentId) => {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this document?"
    );

    if (!confirmDelete) {
      return;
    }

    try {
      const token = localStorage.getItem("aieditoToken");
      const response = await fetch(
        `${API_BASE_URL}/api/documents/${documentId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        alert(result.message || "Unable to delete document.");
        return;
      }

      // Remove deleted document from the screen
      setDocuments((previousDocuments) =>
        previousDocuments.filter(
          (document) => document.id !== documentId
        )
      );
    } catch (error) {
      console.error("Delete document error:", error);
      alert("Unable to connect to the AIEdito backend.");
    }
  };

  // Search + filter
  const filteredDocuments = documents.filter((document) => {
    const fileName = document.fileName || "";

    const matchesSearch = fileName
      .toLowerCase()
      .includes(searchTerm.toLowerCase());

    const extension = fileName
      .split(".")
      .pop()
      .toUpperCase();

    const isImageItem =
      (document.fileType || "").toLowerCase().startsWith("image/") ||
      document.fileType === "application/aiedito-design" ||
      /\.(png|jpe?g|webp|gif|bmp|svg|tiff?)$/i.test(fileName);

    const matchesFilter =
      filter === "All Documents" ||
      (filter === "Images Only" && isImageItem) ||
      (filter === "Documents Only" && !isImageItem) ||
      extension === filter;

    return matchesSearch && matchesFilter;
  });

  return (
    <div className="documents-page">

      {/* Sidebar */}
      <aside className="documents-sidebar">

        <div className="documents-logo">
          AI<span>Edito</span>
        </div>

        <nav className="documents-menu">

          <Link to="/dashboard">
            🏠 Dashboard
          </Link>

          <Link to="/documents" className="active">
            📄 My Documents
          </Link>

          <Link to="/recent">
            🕘 Recent Files
          </Link>

          <Link to="/settings">
            ⚙️ Settings
          </Link>

        </nav>

        <div className="documents-help">
          <Link to="/help">
            ❓ Help & Support
          </Link>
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

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <Link
              to="/image-editor"
              className="document-upload-btn"
              style={{ background: "linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)", color: "#ffffff" }}
            >
              🎨 + New Design
            </Link>
            <Link
              to="/upload"
              className="document-upload-btn"
            >
              + Upload Document
            </Link>
          </div>

        </div>

        {/* Search + Filter */}
        <div className="document-tools">

          <div className="document-search">

            🔍

            <input
              type="text"
              placeholder="Search documents..."
              value={searchTerm}
              onChange={(e) =>
                setSearchTerm(e.target.value)
              }
            />

          </div>

          <select
            className="document-filter"
            value={filter}
            onChange={(e) =>
              setFilter(e.target.value)
            }
          >

            <option>All Documents</option>
            <option>Images Only</option>
            <option>Documents Only</option>
            <option>PDF</option>
            <option>DOCX</option>
            <option>TXT</option>

          </select>

        </div>

        {/* Documents */}
        <section className="documents-list">

          {isLoading ? (

            <div className="empty-documents">

              <div className="empty-document-icon">
                📂
              </div>

              <h2>Loading documents...</h2>

              <p>
                Please wait while your documents are loaded.
              </p>

            </div>

          ) : filteredDocuments.length === 0 ? (

            <div className="empty-documents">

              <div className="empty-document-icon">
                📂
              </div>

              <h2>No documents found</h2>

              <p>
                Upload a document to start editing with AIEdito.
              </p>

              <Link
                to="/upload"
                className="empty-upload-btn"
              >
                + Upload Document
              </Link>

            </div>

          ) : (

            filteredDocuments.map((document, index) => {

              const fileName = document.fileName || "Untitled";

              const extension = fileName
                .split(".")
                .pop()
                .toUpperCase();

              const fileSize = document.fileSize
                ? `${(document.fileSize / 1024).toFixed(1)} KB`
                : "Unknown size";

              const fileDate = document.updatedAt
                ? new Date(document.updatedAt).toLocaleDateString()
                : "Unknown date";

              const isImageItem =
                (document.fileType || "").toLowerCase().startsWith("image/") ||
                document.fileType === "application/aiedito-design" ||
                /\.(png|jpe?g|webp|gif|bmp|svg|tiff?)$/i.test(fileName);

              return (

                <div
                  className="document-card"
                  key={document.id || fileName + index}
                >

                  <div className="document-icon">
                    {isImageItem
                      ? "🖼️"
                      : extension === "PDF"
                      ? "📕"
                      : extension === "DOCX"
                      ? "📘"
                      : "📄"}
                  </div>

                  <div className="document-info">

                    <div className="recent-title-row">
                      <h3>
                        {fileName}
                      </h3>
                      <span className={`recent-type-pill ${isImageItem ? "is-image" : "is-doc"}`}>
                        {isImageItem ? "Image" : "Document"}
                      </span>
                    </div>

                    <p>
                      {isImageItem ? "Edited Image" : "Edited Document"} • {extension} • {fileSize} •{" "}
                      {fileDate}
                    </p>

                  </div>

                  <button
                    className="open-document"
                    onClick={() =>
                      handleOpen(document)
                    }
                  >
                    Open
                  </button>

                  <button
                    className="more-button"
                    onClick={() =>
                      handleDelete(document.id)
                    }
                    title="Delete document"
                  >
                    🗑️
                  </button>

                </div>

              );
            })

          )}

        </section>

      </main>

    </div>
  );
}

export default MyDocuments;