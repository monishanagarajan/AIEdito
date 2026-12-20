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
import { prepareTextScan } from "../components/ImageEditor/utils/scanClarity";
import { prepareGraphics } from "../components/ImageEditor/utils/scanPreview";
import WorkspaceLayout from "../components/WorkspaceLayout";
import { API_BASE_URL } from "../config/api";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

function UploadDocument() {
  const [readingPage,setReadingPage] = useState("");
  const [visualPdf, setVisualPdf] = useState(true);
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

  const escapeLine = line => line.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const handleFileChange = async (event) => {
    const file = event.target.files[0];

    if (!file) {
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      event.target.value = "";
      setSelectedFile(null);
      alert("Maximum file size is 25 MB.");
      return;
    }
    setReadingPage("");
    setSelectedFile(file);
    setFileContent("");
    setIsProcessing(true);

    // =========================
    // TXT FILE
    // =========================
    if (file.type === "text/plain") {
      const reader = new FileReader();

      reader.onload = (e) => {
        setFileContent(e.target.result.split(/\r?\n/).map(line => "<p>" + (escapeLine(line) || "<br>") + "</p>").join(""));
        setIsProcessing(false);
      };

      reader.readAsText(file);
    }

    // =========================
    // PDF FILE
    // =========================
    else if (file.type === "application/pdf") {
      let currentPage=0;
      let loading;
      try {
        const arrayBuffer = await file.arrayBuffer();

        loading=pdfjsLib.getDocument({data:arrayBuffer});
        const pdf=await loading.promise;

        let extractedText = "";

        // Read every page
        for (
          let pageNumber = 1;
          pageNumber <= pdf.numPages;
          pageNumber++
        ) {
          currentPage=pageNumber;
          setReadingPage(`Reading page ${pageNumber}/${pdf.numPages} · ${pageNumber-1} completed`);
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

              return `<p>${escapeLine(lineText)}</p>`;
            })
            .join("");

          extractedText += pageHtml;

          // Add explicit page separation for Word-style page view
          if (pageNumber < pdf.numPages) {
            extractedText += '<div class="word-page-break" data-page-split="true"></div>';
          }
        }

        setFileContent(extractedText);
        setReadingPage(`Read ${pdf.numPages}/${pdf.numPages} pages`);
        setIsProcessing(false);
      } catch (error) {
        console.error("Error reading PDF:", error);
        setSelectedFile(null);
        alert(currentPage ? `Could not read page ${currentPage}. Check the PDF and retry.` : "Cannot read this PDF. Check the file and remove password protection.");

        setFileContent(
          ""
        );

        setIsProcessing(false);
      } finally { await loading?.destroy(); }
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

        const result = await mammoth.convertToHtml({
          arrayBuffer: arrayBuffer,
        });

        setFileContent(result.value);
        setIsProcessing(false);
      } catch (error) {
        console.error("Error reading DOCX:", error);

        setFileContent("");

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
                  <strong style={{fontSize:18,color:"#4338ca"}}>{selectedFile.size>=1048576 ? (selectedFile.size/1048576).toFixed(2)+" MB" : (selectedFile.size/1024).toFixed(1)+" KB"}</strong>
                  {isProcessing && readingPage && <span role="status"> {readingPage}</span>}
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
  {selectedFile.type==="application/pdf" && <label>
    <input type="checkbox" checked={visualPdf} disabled={isOpeningEditor}
      onChange={e=>setVisualPdf(e.target.checked)}/> Visual PDF editor (clear for text only)
  </label>}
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
  const isPdf = selectedFile.type==="application/pdf";
  const visual = isPdf && visualPdf;
  setUploadProgress(isPdf ? 0 : 12);
  setUploadStatusText(
    isImageFileSelected
      ? "Uploading image securely..."
      : "Uploading document securely..."
  );

  let stageTimer = null;
  const startStageProgression = () => {
    if (isPdf || stageTimer) return;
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
    const project = selectedFile.type==="application/pdf" && visualPdf
      ? await (await import("../components/ImageEditor/utils/pdfProject")).importPdf(selectedFile,(status,done,total)=>{
          setUploadStatusText(status);
          setUploadProgress(Math.min(99,Math.floor(done*100/total)));
        })
      : null;
    if(project){
      const warnings=project.pdfPages.filter(p=>p.warning);
      if(warnings.length) alert("Pages preserved as background because extraction was incomplete: "+warnings.map(p=>p.pageNumber).join(", "));
      setUploadStatusText(project.pdfPages.length+" pages completed · Saving project…");
    }
    const formData = new FormData();

    formData.append("userId", currentUser.id);
    if (isImageFileSelected || project) {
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
        if (!visual && ev.lengthComputable) {
          const uploadPct = isPdf ? Math.floor(ev.loaded/ev.total*99) : Math.min(45, Math.max(12, Math.round((ev.loaded / ev.total) * 45)));
          setUploadProgress(uploadPct);
          if (uploadPct >= 42) {
            startStageProgression();
          }
        }
      };

      xhr.upload.onload = () => {
        if(visual) return;
        if(isPdf) {setUploadStatusText(readingPage+" · Saving document…");return;}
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

    if (!project) {
    setUploadProgress(100);
    setUploadStatusText(
      isImageFileSelected
        ? "Completed! Choose OCR scan option..."
        : "Completed! Launching Document Editor..."
    );
    await new Promise((resolve) => setTimeout(resolve, 450));

    }
    if (project) {
      const content = JSON.stringify(project);
      const id = result.document.id;
      const saved = await fetch(API_BASE_URL+"/api/documents/"+id,{
        method:"PUT",credentials:"include",headers:{"Content-Type":"application/json",
          ...(token && {Authorization:"Bearer "+token})},body:JSON.stringify({content})
      });
      if (!saved.ok) alert("Original uploaded. Save the editable project in the editor before leaving.");
      setUploadStatusText(project.pdfPages.length+"/"+project.pdfPages.length+" pages completed");
      setUploadProgress(100);
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      navigate("/image-editor",{state:{fileName:selectedFile.name,documentId:id,savedDesignContent:content}});
      return;
    }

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
      const readable = html => html && (/<img\b/i.test(html) ||
        html.replace(/<[^>]*>|--\s*\d+\s+of\s+\d+\s*--|&nbsp;/gi, "").trim());
      const documentHtml = readable(fileContent) ? fileContent : result.document?.extractedText;
      if (!readable(documentHtml)) {
        alert("No editable content found. For a scanned page, upload it as an image and choose OCR.");
        return;
      }
      proceedToExperienceOrEditor({
        editorType: "document",
        route: "/editor",
        fileName: selectedFile.name,
        state: {
          fileName: selectedFile.name,
          fileContent: documentHtml,
          documentId: result.document.id,
        },
      });
    }
  } catch (error) {
    if (stageTimer) clearInterval(stageTimer);
    console.error("Upload error:", error);
    alert((visual ? "PDF processing: " : "Connection error: ") + (error?.message || `Unable to connect to AIEdito backend on ${API_BASE_URL}.`));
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
              ? "Supported formats: PNG, JPG, JPEG, WEBP, GIF, BMP, SVG (25 MB max)"
              : "PDF up to 25 MB | Word (.docx) up to 25 MB | TXT up to 25 MB"}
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
              skipImageScan: true,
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
            const imageBase64 = await fileToDataUrl(ocrCtx.file);
            const token = localStorage.getItem("aieditoToken");
            if (!finalOcrData) {
              const res = await fetch(`${API_BASE_URL}/api/image-ai/extract-text`, {
                method: "POST",
                credentials: "include",
                headers: {
                  "Content-Type": "application/json",
                  ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({ imageBase64: await prepareTextScan(imageBase64) }),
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
                  ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                  extractedText: JSON.stringify(finalOcrData),
                }),
              }).catch(() => {});
            }

            prepareGraphics(ocrCtx.imageUrl,imageBase64,finalOcrData.regions,token);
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
