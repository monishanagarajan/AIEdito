import { Link, useLocation } from "react-router-dom";
import html2pdf from "html2pdf.js";
import "./Preview.css";

function Preview() {
  const location = useLocation();

  const fileName = location.state?.fileName || "Project Report";

  const fileContent =
    location.state?.fileContent ||
    "<p>No document content available for preview.</p>";

  const handleExportPDF = () => {
    const element = document.querySelector(".preview-content");
    if (!element) return;

    const cleanName = fileName.replace(/\.[^/.]+$/, "") || "document";

    const opt = {
      margin: [15, 15, 15, 15],
      filename: `${cleanName}.pdf`,
      image: { type: "jpeg", quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
    };

    html2pdf().set(opt).from(element).save();
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="preview-page">

      {/* ================= TOP BAR ================= */}

      <header className="preview-header">

        {/* Logo */}

        <div className="preview-logo">
          AI<span>Edito</span>
        </div>


        {/* Document Information */}

        <div className="preview-title">

          <h1>
            Document Preview
          </h1>

          <p>
            {fileName}
          </p>

        </div>


        {/* Actions */}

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

          <button
            className="preview-print-btn"
            onClick={handlePrint}
            title="Print document"
            style={{
              padding: "8px 14px",
              background: "#f3f4f6",
              border: "1px solid #d1d5db",
              borderRadius: "8px",
              cursor: "pointer",
              fontWeight: "600",
              color: "#374151"
            }}
          >
            🖨️ Print
          </button>

          <button
            className="preview-export-btn"
            onClick={handleExportPDF}
            title="Download PDF"
          >
            ⬇ Export PDF
          </button>

        </div>

      </header>


      {/* ================= PREVIEW AREA ================= */}

      <main className="preview-main">

        <div className="preview-paper">

          {/* Paper Header */}

          <div className="preview-paper-header">

            <span>
              📄
            </span>

            <strong>
              {fileName}
            </strong>

          </div>


          {/* Document Content */}

          <div
            className="preview-content"
            dangerouslySetInnerHTML={{
              __html: fileContent,
            }}
          />

        </div>

      </main>

    </div>
  );
}

export default Preview;
