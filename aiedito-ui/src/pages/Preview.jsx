import { Link, useLocation } from "react-router-dom";
import "./Preview.css";

function Preview() {
  const location = useLocation();

  const fileName = location.state?.fileName || "Project Report";
  const fileContent =
    location.state?.fileContent ||
    "No document content available for preview.";

  return (
    <div className="preview-page">

      {/* Top Bar */}
      <header className="preview-header">

        <div className="preview-logo">
          AI<span>Edito</span>
        </div>

        <div className="preview-title">
          <h1>Document Preview</h1>
          <p>{fileName}</p>
        </div>

        <div className="preview-actions">

          <Link
            to="/editor"
            state={{
              fileName: fileName,
              fileContent: fileContent,
            }}
            className="back-editor-btn"
          >
            ← Back to Editor
          </Link>

          <button className="preview-export-btn">
            Export
          </button>

        </div>

      </header>


      {/* Preview Area */}
      <main className="preview-main">

        <div className="preview-paper">

          <div className="preview-paper-header">
            <span>📄</span>
            <strong>{fileName}</strong>
          </div>

          <div className="preview-content">

            {fileContent.split(/\n+/).map((paragraph, index) => (
              paragraph.trim() && (
                <p key={index}>
                  {paragraph}
                </p>
              )
            ))}

          </div>

        </div>

      </main>

    </div>
  );
}

export default Preview;