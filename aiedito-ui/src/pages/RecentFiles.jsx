import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import "./RecentFiles.css";
import WorkspaceLayout from "../components/WorkspaceLayout";
import { API_BASE_URL } from "../config/api";

function RecentFiles() {
  const navigate = useNavigate();

  const [documents, setDocuments] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  // Get currently logged-in user
  const currentUser = JSON.parse(
    localStorage.getItem("aieditoCurrentUser")
  );

  // Load recent documents from backend
  useEffect(() => {
    const loadRecentDocuments = async () => {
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
          alert(result.message || "Unable to load recent documents.");
          setDocuments([]);
          return;
        }

        // Backend already returns documents ordered by updatedAt
        setDocuments(result.documents || []);
      } catch (error) {
        console.error("Load recent documents error:", error);
        alert("Unable to connect to the AIEdito backend.");
      } finally {
        setIsLoading(false);
      }
    };

    loadRecentDocuments();
  }, [currentUser?.id]);

  // Open document in Editor
  const handleOpen = (document) => {
    const isImage =
      document.fileType?.startsWith("image/") ||
      document.fileType === "application/aiedito-design";
    if (isImage || document.editedContent?.startsWith('{"pdfPages":')) {
      let ocrData = null;
      if (document.extractedText) {
        try {
          ocrData = JSON.parse(document.extractedText);
        } catch (e) {}
      }
      navigate("/image-editor", {
        state: {
          fileName: document.fileName,
          imageUrl: document.originalFile ? `${API_BASE_URL}/uploads/${document.originalFile}` : "",
          ocrData: ocrData,
          savedDesignContent: document.editedContent || null,
          documentId: document.id,
        },
      });
      return;
    }

    navigate("/editor", {
      state: {
        fileName: document.fileName,
        fileContent:
          document.editedContent ||
          document.extractedText ||
          "",
        documentId: document.id,
      },
    });
  };

  // Search documents
  const filteredDocuments = documents.filter((document) => {
    const fileName = document.fileName || "";

    return fileName
      .toLowerCase()
      .includes(searchTerm.toLowerCase());
  });

  return (
    <WorkspaceLayout pageClass="recent-page">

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

          <Link
            to="/upload"
            className="recent-upload-btn"
          >
            + Upload Document
          </Link>

        </div>

        {/* Search */}
        <div className="recent-search">

          🔍

          <input
            type="text"
            placeholder="Search recent files..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />

        </div>

        {/* Recent Files */}
        <div className="recent-files">

          {isLoading ? (

            <div className="empty-recent">

              <div className="empty-recent-icon">
                📂
              </div>

              <h2>Loading recent files...</h2>

              <p>
                Please wait while your documents are loaded.
              </p>

            </div>

          ) : filteredDocuments.length === 0 ? (

            <div className="empty-recent">

              <div className="empty-recent-icon">
                📂
              </div>

              <h2>No recent files</h2>

              <p>
                Upload and edit a document to see it here.
              </p>

              <Link
                to="/upload"
                className="recent-empty-upload"
              >
                + Upload Document
              </Link>

            </div>

          ) : (

            filteredDocuments.map((document, index) => {

              const fileName =
                document.fileName || "Untitled";

              const extension = fileName
                .split(".")
                .pop()
                .toUpperCase();

              const fileSize = document.fileSize
                ? `${(document.fileSize / 1024).toFixed(1)} KB`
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
                  className="recent-file-card"
                  key={document.id || fileName + index}
                >

                  <div className="recent-file-icon">

                    {isImageItem
                      ? "🖼️"
                      : extension === "PDF"
                      ? "📕"
                      : extension === "DOCX"
                      ? "📘"
                      : "📄"}

                  </div>

                  <div className="recent-file-info">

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
                    className="recent-open-btn"
                    onClick={() =>
                      handleOpen(document)
                    }
                  >
                    Open →
                  </button>

                </div>

              );

            })

          )}

        </div>

      </main>

    </WorkspaceLayout>
  );
}

export default RecentFiles;
