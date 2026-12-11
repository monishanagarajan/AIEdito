import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import mammoth from "mammoth";
import {
  ExperienceLevelPopup,
  OcrScanChoicePopup,
  getEditorGuidePrefs,
  saveEditorGuidePrefs
} from "../components/EditorGuideSystem";
import "./UploadDocument.css";
import WorkspaceLayout from "../components/WorkspaceLayout";
import { API_BASE_URL } from "../config/api";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

function UploadDocument() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const uploadMode = searchParams.get("type") === "image" ? "image" : searchParams.get("type") === "document" ? "document" : "all";
  const isImageUploadMode = uploadMode === "image";
  const fileInputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [fileContent, setFileContent] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isOpeningEditor, setIsOpeningEditor] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatusText, setUploadStatusText] = useState("");
  const [pendingNavTarget, setPendingNavTarget] = useState(null); // { editorType, route, state, fileName }
  const [pendingOcrPrompt, setPendingOcrPrompt] = useState(null); // { file, imageUrl, documentId, existingOcrData }
  const [isRunningOcrScan, setIsRunningOcrScan] = useState(false);
  const [ocrScanError, setOcrScanError] = useState("");

  const proceedToExperienceOrEditor = (navPayload) => {
    const prefs = getEditorGuidePrefs(navPayload.editorType);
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
  };

  const fileToDataUrl = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Could not read image file for OCR scanning."));
      reader.readAsDataURL(file);
    });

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
    <WorkspaceLayout pageClass="upload-page">


      {/* =========================
          MAIN CONTENT
      ========================= */}
      <main className="upload-main">

        <div className="upload-header">

          <h1>
            {isImageUploadMode ? "Upload Image" : "Upload Document"}
          </h1>

          <p>
            {isImageUploadMode
              ? "Upload your image and edit layers, filters & AI backgrounds in Image Studio."
              : "Upload your document and start editing with AI."}
          </p>

        </div>


        {/* =========================
            UPLOAD CARD
        ========================= */}
        <div className="upload-card">

          <div className="upload-icon">
            {isImageUploadMode ? "🖼️" : "↑"}
          </div>

          <h2>
            {isImageUploadMode ? "Drag & Drop your image here" : "Drag & Drop your document here"}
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
            {isImageUploadMode ? "+ Choose Image" : "+ Choose Document"}
          </button>


          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept={
              isImageUploadMode
                ? ".png,.jpg,.jpeg,.webp,.gif,.bmp,.svg,.tiff"
                : uploadMode === "document"
                ? ".pdf,.docx,.txt,.doc,.rtf,.odt,.html,.csv"
                : ".pdf,.docx,.txt,.png,.jpg,.jpeg"
            }
            style={{ display: "none" }}
            onChange={handleFileChange}
          />


          {/* =========================
              SELECTED FILE
          ========================= */}
          {selectedFile && (
            <div className="selected-file">

              <span>
                {selectedFile.type?.startsWith("image/") || isImageUploadMode ? "🖼️" : "📄"}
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
                type="button"
                className="remove-file-btn"
                disabled={isOpeningEditor}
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
  <>
  <button
    type="button"
    disabled={isOpeningEditor}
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

  setIsOpeningEditor(true);
  const isImageFileSelected =
    selectedFile.type?.startsWith("image/") || isImageUploadMode;
  setUploadProgress(12);
  setUploadStatusText(
    isImageFileSelected
      ? "Uploading image securely..."
      : "Uploading document securely..."
  );

  let stageTimer = null;
  const startStageProgression = () => {
    if (stageTimer) return;
    stageTimer = setInterval(() => {
      setUploadProgress((prev) => {
        const next =
          prev < 88 ? Math.min(88, prev + 6) : prev < 99 ? prev + 1 : prev;
        if (next < 55) {
          setUploadStatusText(
            isImageFileSelected
              ? "Uploading & preparing image layers..."
              : "Extracting document pages & structure..."
          );
        } else if (next < 78) {
          setUploadStatusText(
            isImageFileSelected
              ? "Preparing Design Studio tools..."
              : "Initializing AI editing assistant..."
          );
        } else {
          setUploadStatusText(
            isImageFileSelected
              ? "Just a moment — opening Design Studio..."
              : "Just a moment — opening Document Editor..."
          );
        }
        return next;
      });
    }, 450);
  };

  try {
    const formData = new FormData();

    formData.append("userId", currentUser.id);
    if (isImageFileSelected) {
      formData.append("skipOcr", "true");
    }
    formData.append("document", selectedFile);

    const token = localStorage.getItem("aieditoToken");
    console.log("UPLOAD API CALLED:", selectedFile?.name, selectedFile?.type);

    const { ok, status, result } = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_BASE_URL}/api/documents/upload`, true);
      xhr.withCredentials = true;

      if (token && token !== "null" && token !== "undefined") {
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      }
      const csrfMatch = document.cookie.match(/(?:^|;\s*)aieditoCsrf=([^;]+)/);
      if (csrfMatch) {
        xhr.setRequestHeader("X-CSRF-Token", decodeURIComponent(csrfMatch[1]));
      }

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          const uploadPct = Math.min(45, Math.max(12, Math.round((ev.loaded / ev.total) * 45)));
          setUploadProgress(uploadPct);
          if (uploadPct >= 42) {
            startStageProgression();
          }
        }
      };

      xhr.upload.onload = () => {
        setUploadProgress((p) => Math.max(p, 48));
        startStageProgression();
      };

      xhr.onload = () => {
        if (stageTimer) clearInterval(stageTimer);
        let parsed = null;
        try {
          parsed = JSON.parse(xhr.responseText);
        } catch {
          resolve({ ok: false, status: xhr.status, result: null });
          return;
        }
        resolve({
          ok: xhr.status >= 200 && xhr.status < 300,
          status: xhr.status,
          result: parsed,
        });
      };

      xhr.onerror = () => {
        if (stageTimer) clearInterval(stageTimer);
        reject(new Error(`Unable to connect to AIEdito backend on ${API_BASE_URL}.`));
      };

      xhr.send(formData);
    });

    if (!result) {
      alert("Server response was not valid JSON. Status: " + status);
      return;
    }

    if (!ok || !result.success) {
      alert(result?.message || "Unable to upload document.");
      return;
    }

    setUploadProgress(100);
    setUploadStatusText(
      isImageFileSelected
        ? "Completed! Choose OCR scan option..."
        : "Completed! Launching Document Editor..."
    );
    await new Promise((resolve) => setTimeout(resolve, 450));

    console.log("Document uploaded:", result);

    const isImage = selectedFile.type.startsWith("image/");
    let existingOcrData = null;

    if (isImage && result.document?.extractedText) {
      try {
        existingOcrData = JSON.parse(result.document.extractedText);
      } catch (error) {
        console.error("Unable to parse OCR data:", error);
      }
    }

    if (isImage) {
      const imageUrl = URL.createObjectURL(selectedFile);
      setOcrScanError("");
      setPendingOcrPrompt({
        file: selectedFile,
        fileName: selectedFile.name,
        imageUrl,
        documentId: result.document.id,
        existingOcrData,
      });
    } else {
      proceedToExperienceOrEditor({
        editorType: "document",
        route: "/editor",
        fileName: selectedFile.name,
        state: {
          fileName: selectedFile.name,
          fileContent: result.document?.extractedText || fileContent,
          documentId: result.document.id,
        },
      });
    }
  } catch (error) {
    if (stageTimer) clearInterval(stageTimer);
    console.error("Upload error:", error);
    alert("Connection error: " + (error?.message || `Unable to connect to AIEdito backend on ${API_BASE_URL}.`));
  } finally {
    if (stageTimer) clearInterval(stageTimer);
    setIsOpeningEditor(false);
    setUploadProgress(0);
    setUploadStatusText("");
  }
}}
  >
    {isOpeningEditor ? (
      <span className="continue-btn-loading">
        {uploadProgress < 100 && <span className="processing-spinner mini" />}
        {uploadProgress >= 100 ? `Ready! ${uploadProgress}%` : `Loading... ${uploadProgress}%`}
      </span>
    ) : (
      "Continue to Editor →"
    )}
  </button>
  {isOpeningEditor && (
    <div className="upload-progress-wrap" role="status" aria-live="polite">
      <div className="upload-progress-meta">
        <span>{uploadStatusText || "Preparing workspace..."}</span>
        <strong>{uploadProgress}%</strong>
      </div>
      <div className="upload-progress-track">
        <div
          className="upload-progress-bar determinate"
          style={{ width: `${uploadProgress}%` }}
        />
      </div>
    </div>
  )}
  </>
)}


          <small>
            {isImageUploadMode
              ? "Supported formats: PNG, JPG, JPEG, WEBP, GIF, BMP, SVG"
              : "Supported formats: PDF, DOCX, TXT"}
          </small>

        </div>


        {/* =========================
            UPLOAD INFORMATION
        ========================= */}
        <div className="upload-info">
          {isImageUploadMode ? (
            <>
              <div className="info-card">
                <div className="info-icon">🖼️</div>
                <div>
                  <h3>PNG, JPG &amp; JPEG</h3>
                  <p>
                    Upload photos, posters, and lossless graphics for layered editing.
                  </p>
                </div>
              </div>

              <div className="info-card">
                <div className="info-icon">✨</div>
                <div>
                  <h3>WEBP, GIF &amp; SVG</h3>
                  <p>
                    Bring web visuals, icons, and transparent graphics into Design Studio.
                  </p>
                </div>
              </div>

              <div className="info-card">
                <div className="info-icon">🎨</div>
                <div>
                  <h3>AI Image Studio</h3>
                  <p>
                    Adjust colors, edit in-image text with OCR, and remove backgrounds with AI.
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* PDF */}
              <div className="info-card">
                <div className="info-icon">📄</div>
                <div>
                  <h3>PDF Documents</h3>
                  <p>
                    Upload PDF files and edit their content with AI.
                  </p>
                </div>
              </div>

              {/* DOCX */}
              <div className="info-card">
                <div className="info-icon">📝</div>
                <div>
                  <h3>DOCX Documents</h3>
                  <p>
                    Upload Word documents and improve your content.
                  </p>
                </div>
              </div>

              {/* TXT */}
              <div className="info-card">
                <div className="info-icon">📃</div>
                <div>
                  <h3>TXT Documents</h3>
                  <p>
                    Upload text files for quick AI editing.
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

      </main>

      <OcrScanChoicePopup
        isOpen={Boolean(pendingOcrPrompt)}
        fileName={pendingOcrPrompt?.fileName || ""}
        isScanning={isRunningOcrScan}
        errorMessage={ocrScanError}
        onCancel={() => {
          setOcrScanError("");
          setPendingOcrPrompt(null);
        }}
        onSkipOcr={() => {
          const ocrCtx = pendingOcrPrompt;
          if (!ocrCtx) return;
          setOcrScanError("");
          setPendingOcrPrompt(null);
          proceedToExperienceOrEditor({
            editorType: "image",
            route: "/image-editor",
            fileName: ocrCtx.fileName,
            state: {
              fileName: ocrCtx.fileName,
              imageUrl: ocrCtx.imageUrl,
              ocrData: null,
              documentId: ocrCtx.documentId,
            },
          });
        }}
        onChooseOcr={async () => {
          const ocrCtx = pendingOcrPrompt;
          if (!ocrCtx || isRunningOcrScan) return;
          setOcrScanError("");
          setIsRunningOcrScan(true);
          try {
            let finalOcrData = ocrCtx.existingOcrData;
            if (!finalOcrData) {
              const imageBase64 = await fileToDataUrl(ocrCtx.file);
              const token = localStorage.getItem("aieditoToken");
              const res = await fetch(`${API_BASE_URL}/api/image-ai/extract-text`, {
                method: "POST",
                credentials: "include",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token || ""}`,
                },
                body: JSON.stringify({ imageBase64 }),
              });
              const ocrJson = await res.json();
              if (!res.ok || !ocrJson.success) {
                throw new Error(ocrJson.message || "OCR scanning failed.");
              }
              finalOcrData = {
                text: ocrJson.text || "",
                regions: ocrJson.regions || [],
                objects: ocrJson.objects || [],
                ocrEngineV2: Boolean(ocrJson.ocrEngineV2),
              };
              await fetch(`${API_BASE_URL}/api/documents/${ocrCtx.documentId}`, {
                method: "PUT",
                credentials: "include",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token || ""}`,
                },
                body: JSON.stringify({
                  extractedText: JSON.stringify(finalOcrData),
                }),
              }).catch(() => {});
            }

            setPendingOcrPrompt(null);
            proceedToExperienceOrEditor({
              editorType: "image",
              route: "/image-editor",
              fileName: ocrCtx.fileName,
              state: {
                fileName: ocrCtx.fileName,
                imageUrl: ocrCtx.imageUrl,
                ocrData: finalOcrData,
                documentId: ocrCtx.documentId,
              },
            });
          } catch (err) {
            console.error("Optional OCR scan error:", err);
            setOcrScanError(err.message || "Unable to complete OCR scan. You can retry or skip OCR.");
          } finally {
            setIsRunningOcrScan(false);
          }
        }}
      />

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

    </WorkspaceLayout>
  );
}

export default UploadDocument;
