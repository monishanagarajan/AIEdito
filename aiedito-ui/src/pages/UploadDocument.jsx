import { Link } from "react-router-dom";
import { useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import mammoth from "mammoth";
import "./UploadDocument.css";
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();


function UploadDocument() {
    const fileInputRef = useRef(null);
const [selectedFile, setSelectedFile] = useState(null);
const [fileContent, setFileContent] = useState("");
const [isProcessing, setIsProcessing] = useState(false);

const handleFileChange = async (event) => {
  const file = event.target.files[0];

  if (!file) {
  return;
}

setSelectedFile(file);
setFileContent("");
setIsProcessing(true);

  // TXT file
  if (file.type === "text/plain") {
    const reader = new FileReader();

    reader.onload = (e) => {
  setFileContent(e.target.result);
  setIsProcessing(false);
};

    reader.readAsText(file);
  }

  // PDF file
  else if (file.type === "application/pdf") {
    try {
      const arrayBuffer = await file.arrayBuffer();

      const pdf = await pdfjsLib.getDocument({
        data: arrayBuffer,
      }).promise;

      let extractedText = "";

      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);

        const textContent = await page.getTextContent();

        const pageText = textContent.items
          .map((item) => item.str)
          .join(" ");

        extractedText += pageText + "\n\n";
      }

      setFileContent(extractedText);
setIsProcessing(false);
    } catch (error) {
      console.error("Error reading PDF:", error);
      setFileContent("Unable to read this PDF file.");
setIsProcessing(false);
    }
  }

  // DOCX for now
    // DOCX file
  else if (
    file.type ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    try {
      const arrayBuffer = await file.arrayBuffer();

      const result = await mammoth.extractRawText({
        arrayBuffer: arrayBuffer,
      });

      setFileContent(result.value);
setIsProcessing(false);
    } catch (error) {
      console.error("Error reading DOCX:", error);
      setFileContent("Unable to read this DOCX file.");
setIsProcessing(false);
    }
  }

  // Other file types
  else {
    setFileContent("");
  }
};

  return (
    <div className="upload-page">

      {/* Sidebar */}
      <aside className="upload-sidebar">

        <div className="upload-logo">
          AI<span>Edito</span>
        </div>

        <nav className="upload-menu">

          <Link to="/dashboard">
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

        <div className="upload-help">
          <Link to="/help">
            ❓ Help & Support
          </Link>
        </div>

      </aside>


      {/* Main Content */}
      <main className="upload-main">

        <div className="upload-header">

          <h1>Upload Document</h1>

          <p>
            Upload your document and start editing with AI.
          </p>

        </div>


        {/* Upload Box */}
        <div className="upload-card">

          <div className="upload-icon">
            ↑
          </div>

          <h2>
            Drag & Drop your document here
          </h2>

          <p>
            or click below to browse your files
          </p>

          <button
  className="choose-file-btn"
  onClick={() => fileInputRef.current.click()}
>
  + Choose Document
</button>

<input
  ref={fileInputRef}
  type="file"
  accept=".pdf,.docx,.txt"
  style={{ display: "none" }}
  onChange={handleFileChange}
/>

{selectedFile && (
  <div className="selected-file">

    <span>📄</span>

    <div className="selected-file-info">
      <strong>{selectedFile.name}</strong>

      <p>
        {(selectedFile.size / 1024).toFixed(1)} KB
      </p>
    </div>

    <button
      className="remove-file-btn"
      onClick={() => {
        setSelectedFile(null);
        fileInputRef.current.value = "";
      }}
    >
      ✕
    </button>

  </div>
)}
{isProcessing && (
  <div className="processing-message">
    <div className="processing-spinner"></div>

    <div>
      <strong>Reading your document...</strong>
      <p>Please wait while AIEdito processes your file.</p>
    </div>
  </div>
)}

{selectedFile && !isProcessing && (
  <Link
    to="/editor"
    state={{
      fileName: selectedFile.name,
      fileContent: fileContent,
    }}
    className="continue-editor-btn"
  >
    Continue to Editor →
  </Link>
)}

<small>
  Supported formats: PDF, DOCX, TXT
</small>

        </div>


        {/* Upload Information */}
        <div className="upload-info">

          <div className="info-card">
            <div className="info-icon">📄</div>

            <div>
              <h3>PDF Documents</h3>
              <p>
                Upload PDF files and edit their content with AI.
              </p>
            </div>
          </div>


          <div className="info-card">
            <div className="info-icon">📝</div>

            <div>
              <h3>DOCX Documents</h3>
              <p>
                Upload Word documents and improve your content.
              </p>
            </div>
          </div>


          <div className="info-card">
            <div className="info-icon">📃</div>

            <div>
              <h3>TXT Documents</h3>
              <p>
                Upload text files for quick AI editing.
              </p>
            </div>
          </div>

        </div>

      </main>

    </div>
  );
}

export default UploadDocument;