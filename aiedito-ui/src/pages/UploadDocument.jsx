import { Link, useNavigate } from "react-router-dom";
import { useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import mammoth from "mammoth";
import {
  ExperienceLevelPopup,
  getEditorGuidePrefs,
  saveEditorGuidePrefs
} from "../components/EditorGuideSystem";
import "./UploadDocument.css";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

function UploadDocument() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [fileContent, setFileContent] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [pendingNavTarget, setPendingNavTarget] = useState(null); // { editorType, route, state, fileName }

  const handleFileChange = async (event) => {
    const file = event.target.files[0];

    if (!file) {
      return;
    }

    setSelectedFile(file);
    setFileContent("");
    setIsProcessing(true);

    // =========================
    // TXT FILE
    // =========================
    if (file.type === "text/plain") {
      const reader = new FileReader();

      reader.onload = (e) => {
        setFileContent(e.target.result);
        setIsProcessing(false);
      };

      reader.readAsText(file);
    }

    // =========================
    // PDF FILE
    // =========================
    else if (file.type === "application/pdf") {
      try {
        const arrayBuffer = await file.arrayBuffer();

        const pdf = await pdfjsLib.getDocument({
          data: arrayBuffer,
        }).promise;

        let extractedText = "";

        // Read every page
        for (
          let pageNumber = 1;
          pageNumber <= pdf.numPages;
          pageNumber++
        ) {
          const page = await pdf.getPage(pageNumber);

          const textContent = await page.getTextContent();

          // Get text and position information
          const items = textContent.items
            .filter((item) => item.str && item.str.trim() !== "")
            .map((item) => ({
              text: item.str,
              x: item.transform[4],
              y: item.transform[5],
              width: item.width,
              height: item.height,
            }));

          // Sort text from top to bottom
          // and left to right
          items.sort((a, b) => {
            if (Math.abs(a.y - b.y) > 5) {
              return b.y - a.y;
            }

            return a.x - b.x;
          });

          const lines = [];

          // Group text items that belong to the same line
          items.forEach((item) => {
            const lastLine = lines[lines.length - 1];

            if (
              lastLine &&
              Math.abs(lastLine.y - item.y) < 5
            ) {
              lastLine.items.push(item);
            } else {
              lines.push({
                y: item.y,
                items: [item],
              });
            }
          });

          // Convert each line into HTML
          const pageHtml = lines
            .map((line) => {
              line.items.sort((a, b) => a.x - b.x);

              const lineText = line.items
                .map((item) => item.text)
                .join(" ");

              return `<p>${lineText}</p>`;
            })
            .join("");

          extractedText += pageHtml;

          // Add explicit page separation for Word-style page view
          if (pageNumber < pdf.numPages) {
            extractedText += '<div class="word-page-break" data-page-split="true"></div>';
          }
        }

        setFileContent(extractedText);
        setIsProcessing(false);
      } catch (error) {
        console.error("Error reading PDF:", error);

        setFileContent(
          "<p>Unable to read this PDF file.</p>"
        );

        setIsProcessing(false);
      }
    }

    // =========================
    // DOCX FILE
    // =========================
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

        setFileContent(
          "Unable to read this DOCX file."
        );

        setIsProcessing(false);
      }
    }

    // =========================
    // OTHER FILE TYPES
    // =========================
    else {
      setFileContent("");
      setIsProcessing(false);
    }
  };

  return (
    <div className="upload-page">

      {/* =========================
          SIDEBAR
      ========================= */}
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


      {/* =========================
          MAIN CONTENT
      ========================= */}
      <main className="upload-main">

        <div className="upload-header">

          <h1>
            Upload Document
          </h1>

          <p>
            Upload your document and start editing with AI.
          </p>

        </div>


        {/* =========================
            UPLOAD CARD
        ========================= */}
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


          {/* Choose File Button */}
          <button
            className="choose-file-btn"
            onClick={() =>
              fileInputRef.current.click()
            }
          >
            + Choose Document
          </button>


          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />


          {/* =========================
              SELECTED FILE
          ========================= */}
          {selectedFile && (
            <div className="selected-file">

              <span>
                📄
              </span>

              <div className="selected-file-info">

                <strong>
                  {selectedFile.name}
                </strong>

                <p>
                  {(selectedFile.size / 1024).toFixed(1)} KB
                </p>

              </div>


              {/* Remove File */}
              <button
                className="remove-file-btn"
                onClick={() => {
                  setSelectedFile(null);
                  setFileContent("");

                  if (fileInputRef.current) {
                    fileInputRef.current.value = "";
                  }
                }}
              >
                ✕
              </button>

            </div>
          )}


          {/* =========================
              PROCESSING MESSAGE
          ========================= */}
          {isProcessing && (
            <div className="processing-message">

              <div className="processing-spinner"></div>

              <div>

                <strong>
                  Reading your document...
                </strong>

                <p>
                  Please wait while AIEdito processes your file.
                </p>

              </div>

            </div>
          )}


          {/* =========================
              CONTINUE TO EDITOR
          ========================= */}
          {selectedFile && !isProcessing && (
  <button
    to="/editor"
    state={{
      fileName: selectedFile.name,
      fileContent: fileContent,
    }}
    className="continue-editor-btn"
    onClick={async (event) => {
  event.preventDefault();

  const currentUser = JSON.parse(
    localStorage.getItem("aieditoCurrentUser")
  );

  if (!currentUser?.id) {
    alert("Please login before uploading a document.");
    return;
  }

  try {
    const formData = new FormData();

    formData.append("userId", currentUser.id);
    formData.append("document", selectedFile);

    const token = localStorage.getItem("aieditoToken");
console.log("UPLOAD API CALLED:", selectedFile?.name, selectedFile?.type);
const response = await fetch(
    "http://localhost:5000/api/documents/upload",
    {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
        },
        body: formData,
    }
);

    let result;
    try {
      result = await response.json();
    } catch (parseErr) {
      alert("Server response was not valid JSON. Status: " + response.status);
      return;
    }

    if (!response.ok || !result.success) {
      alert(result?.message || "Unable to upload document.");
      return;
    }

    console.log("Document uploaded:", result);

    const isImage = selectedFile.type.startsWith("image/");
    let ocrData = null;

    if (isImage && result.document?.extractedText) {
      try {
        ocrData = JSON.parse(result.document.extractedText);
      } catch (error) {
        console.error("Unable to parse OCR data:", error);
      }
    }

    if (isImage) {
      const imageUrl = URL.createObjectURL(selectedFile);
      const navPayload = {
        editorType: "image",
        route: "/image-editor",
        fileName: selectedFile.name,
        state: {
          fileName: selectedFile.name,
          imageUrl: imageUrl,
          ocrData: ocrData,
          documentId: result.document.id,
        },
      };
      const prefs = getEditorGuidePrefs("image");
      if (prefs.rememberChoice && prefs.experienceLevel) {
        navigate(navPayload.route, {
          state: {
            ...navPayload.state,
            startGuideTour: prefs.experienceLevel === "beginner" && !prefs.completed && !prefs.skipped,
          },
        });
      } else {
        setPendingNavTarget(navPayload);
      }
    } else {
      const navPayload = {
        editorType: "document",
        route: "/editor",
        fileName: selectedFile.name,
        state: {
          fileName: selectedFile.name,
          fileContent: result.document?.extractedText || fileContent,
          documentId: result.document.id,
        },
      };
      const prefs = getEditorGuidePrefs("document");
      if (prefs.rememberChoice && prefs.experienceLevel) {
        navigate(navPayload.route, {
          state: {
            ...navPayload.state,
            startGuideTour: prefs.experienceLevel === "beginner" && !prefs.completed && !prefs.skipped,
          },
        });
      } else {
        setPendingNavTarget(navPayload);
      }
    }
  } catch (error) {
    console.error("Upload error:", error);
    alert("Connection error: " + (error?.message || "Unable to connect to AIEdito backend on http://localhost:5000."));
  }
}}
  >
    Continue to Editor →
  </button>
)}


          <small>
            Supported formats: PDF, DOCX, TXT
          </small>

        </div>


        {/* =========================
            UPLOAD INFORMATION
        ========================= */}
        <div className="upload-info">

          {/* PDF */}
          <div className="info-card">

            <div className="info-icon">
              📄
            </div>

            <div>

              <h3>
                PDF Documents
              </h3>

              <p>
                Upload PDF files and edit their content with AI.
              </p>

            </div>

          </div>


          {/* DOCX */}
          <div className="info-card">

            <div className="info-icon">
              📝
            </div>

            <div>

              <h3>
                DOCX Documents
              </h3>

              <p>
                Upload Word documents and improve your content.
              </p>

            </div>

          </div>


          {/* TXT */}
          <div className="info-card">

            <div className="info-icon">
              📃
            </div>

            <div>

              <h3>
                TXT Documents
              </h3>

              <p>
                Upload text files for quick AI editing.
              </p>

            </div>

          </div>

        </div>

      </main>

      <ExperienceLevelPopup
        isOpen={Boolean(pendingNavTarget)}
        editorType={pendingNavTarget?.editorType || "document"}
        fileName={pendingNavTarget?.fileName || ""}
        onCancel={() => setPendingNavTarget(null)}
        onChooseBeginner={(remember) => {
          const target = pendingNavTarget;
          if (!target) return;
          saveEditorGuidePrefs(target.editorType, {
            experienceLevel: "beginner",
            completed: false,
            skipped: false,
            rememberChoice: remember,
          });
          setPendingNavTarget(null);
          navigate(target.route, {
            state: { ...target.state, startGuideTour: true },
          });
        }}
        onChooseExperienced={(remember) => {
          const target = pendingNavTarget;
          if (!target) return;
          saveEditorGuidePrefs(target.editorType, {
            experienceLevel: "experienced",
            completed: false,
            skipped: true,
            rememberChoice: remember,
          });
          setPendingNavTarget(null);
          navigate(target.route, {
            state: { ...target.state, startGuideTour: false },
          });
        }}
      />

    </div>
  );
}

export default UploadDocument;
