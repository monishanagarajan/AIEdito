import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Canvas, Textbox } from "fabric";
import "./ImageEditor.css";
import { API_BASE_URL } from "../config/api";

function groupWordsIntoLines(words = []) {
  const cleanedWords = words
    .map((word, index) => ({
      id: index,
      text: word.text || "",
      left: Number(word.left) || 0,
      top: Number(word.top) || 0,
      width: Number(word.width) || 0,
      height: Number(word.height) || 0,
      confidence: Number(word.confidence) || 0,
    }))
    .filter((word) => word.text.trim());

  cleanedWords.sort((a, b) => {
    if (Math.abs(a.top - b.top) < 10) {
      return a.left - b.left;
    }

    return a.top - b.top;
  });

  const lines = [];

  cleanedWords.forEach((word) => {
    const centerY = word.top + word.height / 2;

    let matchedLine = null;

    for (const line of lines) {
      const lineCenterY = line.top + line.height / 2;

      const tolerance =
        Math.max(word.height, line.height) * 0.8;

      if (Math.abs(centerY - lineCenterY) <= tolerance) {
        matchedLine = line;
        break;
      }
    }

    if (!matchedLine) {
      lines.push({
        words: [word],
        left: word.left,
        top: word.top,
        right: word.left + word.width,
        bottom: word.top + word.height,
      });

      return;
    }

    matchedLine.words.push(word);

    matchedLine.left = Math.min(
      matchedLine.left,
      word.left
    );

    matchedLine.top = Math.min(
      matchedLine.top,
      word.top
    );

    matchedLine.right = Math.max(
      matchedLine.right,
      word.left + word.width
    );

    matchedLine.bottom = Math.max(
      matchedLine.bottom,
      word.top + word.height
    );
  });

  return lines
    .sort((a, b) => a.top - b.top)
    .map((line, index) => {
      const sortedWords = [...line.words].sort(
        (a, b) => a.left - b.left
      );

      const text = sortedWords
        .map((word) => word.text)
        .join(" ");

      const avgHeight =
        sortedWords.reduce(
          (sum, word) => sum + word.height,
          0
        ) / sortedWords.length;

      return {
        id: index,
        text,
        left: line.left,
        top: line.top,
        width: Math.max(
          line.right - line.left,
          80
        ),
        height: Math.max(
          line.bottom - line.top,
          18
        ),
        fontSize: Math.max(
          14,
          Math.round(avgHeight * 1.5)
        ),
      };
    });
}

function ImageEditor() {
  const location = useLocation();
  const navigate = useNavigate();

  const fileName =
    location.state?.fileName || "Image Design";

  const imageUrl =
    location.state?.imageUrl || "";

  const ocrData =
    location.state?.ocrData || {};

  const canvasElementRef = useRef(null);
  const fabricCanvasRef = useRef(null);
  const textObjectsRef = useRef([]);
  const imageElementRef = useRef(null);

  const initialLines = useMemo(() => {
  // EasyOCR format
  if (Array.isArray(ocrData?.regions)) {
    return ocrData.regions
      .filter((region) => region.text?.trim())
      .sort((a, b) => {
        if (Math.abs(a.top - b.top) < 10) {
          return a.left - b.left;
        }

        return a.top - b.top;
      })
      .map((region, index) => ({
        id: index,
        text: region.text,
        left: Number(region.left) || 0,
        top: Number(region.top) || 0,
        width: Math.max(Number(region.width) || 0, 80),
        height: Math.max(Number(region.height) || 0, 18),

        fontSize: Math.max(
          14,
          Math.round((Number(region.height) || 18) * 1.5)
        ),

        confidence: Number(region.confidence) || 0,
      }));
  }

  // Old Tesseract format fallback
  return groupWordsIntoLines(ocrData?.words || []);
}, [ocrData]);

  const [lines, setLines] = useState(initialLines);
  const [imageSize, setImageSize] = useState({
    width: 1,
    height: 1,
  });

  const [selectedObject, setSelectedObject] =
    useState(null);

  const [fontFamily, setFontFamily] =
    useState("Arial");

  const [fontSize, setFontSize] =
    useState(24);

  const [textColor, setTextColor] =
    useState("#111827");

  const [activeTab, setActiveTab] =
    useState("design");

  useEffect(() => {
    setLines(initialLines);
  }, [initialLines]);

  const updateToolbarFromObject = (object) => {
    if (!object) {
      return;
    }

    setFontFamily(
      object.fontFamily || "Arial"
    );

    setFontSize(
      Math.round(object.fontSize || 24)
    );

    if (typeof object.fill === "string") {
      setTextColor(object.fill);
    }
  };

  const syncLinesFromCanvas = () => {
    const canvas = fabricCanvasRef.current;

    if (!canvas) {
      return;
    }

    const updatedLines = [...lines];

    textObjectsRef.current.forEach((object) => {
      if (
        typeof object.aieditoId !== "number"
      ) {
        return;
      }

      const index = object.aieditoId;

      if (updatedLines[index]) {
        updatedLines[index] = {
          ...updatedLines[index],
          text: object.text || "",
        };
      }
    });

    setLines(updatedLines);
  };

  useEffect(() => {
    if (
      !imageSize.width ||
      !imageSize.height ||
      !canvasElementRef.current
    ) {
      return;
    }

    if (fabricCanvasRef.current) {
      fabricCanvasRef.current.dispose();
      fabricCanvasRef.current = null;
    }

    const canvas = new Canvas(
      canvasElementRef.current,
      {
        width: imageSize.width,
        height: imageSize.height,
        selection: true,
        preserveObjectStacking: true,
      }
    );

    fabricCanvasRef.current = canvas;

    textObjectsRef.current = [];

    lines.forEach((line) => {
      const textObject = new Textbox(
        line.text,
        {
          left: line.left,
          top: line.top,
          width: Math.max(
            line.width + 20,
            120
          ),

          fontFamily: "Arial",
          fontSize: line.fontSize,
          fill: "#111827",

          fontWeight: "normal",
          fontStyle: "normal",
          underline: false,

          textAlign: "left",

          backgroundColor: "transparent",

          padding: 2,

          editable: true,

          transparentCorners: false,

          cornerColor: "#5b61f6",
          cornerStrokeColor: "#5b61f6",
          borderColor: "#5b61f6",
          cornerSize: 9,

          aieditoId: line.id,
        }
      );

      canvas.add(textObject);

      textObjectsRef.current.push(
        textObject
      );
    });

    canvas.on(
  "selection:created",
  (event) => {
    const object =
      event.selected?.[0] || null;

    setSelectedObject(object);

    updateToolbarFromObject(
      object
    );

    canvas.requestRenderAll();
  }
);

    canvas.on(
  "selection:updated",
  (event) => {
    const object =
      event.selected?.[0] || null;

    setSelectedObject(object);

    updateToolbarFromObject(
      object
    );

    canvas.requestRenderAll();
  }
);

    canvas.on(
      "selection:cleared",
      () => {
        setSelectedObject(null);
      }
    );

    canvas.on(
  "text:changed",
  (event) => {
    const object = event.target;

    if (object) {
      object.set(
        "visible",
        Boolean(
          object.text?.trim()
        )
      );
    }

    syncLinesFromCanvas();

    canvas.requestRenderAll();
  }
);

    canvas.on(
      "object:modified",
      () => {
        syncLinesFromCanvas();
      }
    );

    canvas.requestRenderAll();

    return () => {
      canvas.dispose();
      fabricCanvasRef.current = null;
    };
  }, [imageSize.width, imageSize.height]);

  const handleImageLoad = (event) => {
    const image = event.currentTarget;

    setImageSize({
      width: image.naturalWidth,
      height: image.naturalHeight,
    });
  };

  const getActiveTextObject = () => {
    return fabricCanvasRef.current?.getActiveObject();
  };

  const updateSelectedObject = (
    property,
    value
  ) => {
    const object = getActiveTextObject();

    if (!object) {
      return;
    }

    object.set(property, value);

    fabricCanvasRef.current?.requestRenderAll();

    updateToolbarFromObject(object);
    syncLinesFromCanvas();
  };

  const handleBold = () => {
    const object = getActiveTextObject();

    if (!object) {
      return;
    }

    updateSelectedObject(
      "fontWeight",
      object.fontWeight === "bold"
        ? "normal"
        : "bold"
    );
  };

  const handleItalic = () => {
    const object = getActiveTextObject();

    if (!object) {
      return;
    }

    updateSelectedObject(
      "fontStyle",
      object.fontStyle === "italic"
        ? "normal"
        : "italic"
    );
  };

  const handleUnderline = () => {
    const object = getActiveTextObject();

    if (!object) {
      return;
    }

    updateSelectedObject(
      "underline",
      !object.underline
    );
  };

  const handleAlignment = (alignment) => {
    updateSelectedObject(
      "textAlign",
      alignment
    );
  };

  const addText = () => {
    const canvas = fabricCanvasRef.current;

    if (!canvas) {
      return;
    }

    const uniqueId = "text-" + Date.now();
    const newText = "Double click to edit";

    // Place near center of canvas or default coordinates
    const left = canvas.width ? Math.max(40, canvas.width / 2 - 100) : 100;
    const top = canvas.height ? Math.max(40, canvas.height / 2 - 20) : 100;

    const textObject = new Textbox(newText, {
      left: left,
      top: top,
      width: 220,
      fontFamily: fontFamily || "Arial",
      fontSize: fontSize || 24,
      fill: textColor || "#111827",
      fontWeight: "normal",
      fontStyle: "normal",
      underline: false,
      textAlign: "left",
      editable: true,
      visible: true,
      transparentCorners: false,
      cornerColor: "#5b61f6",
      cornerStrokeColor: "#5b61f6",
      borderColor: "#5b61f6",
      cornerSize: 8,
      padding: 4,
      aieditoId: uniqueId,
    });

    canvas.add(textObject);
    canvas.setActiveObject(textObject);
    textObject.enterEditing();
    textObject.selectAll();
    setSelectedObject(textObject);

    setLines((prevLines) => [
      ...prevLines,
      {
        id: uniqueId,
        text: newText,
        left: left,
        top: top,
        width: 220,
        fontSize: fontSize || 24,
      },
    ]);

    canvas.requestRenderAll();
  };

  const handleExportImage = (format = "png") => {
    if (!imageElementRef.current || !fabricCanvasRef.current) {
      alert("Image canvas is not ready for export.");
      return;
    }

    try {
      const img = imageElementRef.current;
      const fabricCanvas = fabricCanvasRef.current;

      const exportCanvas = document.createElement("canvas");
      exportCanvas.width = imageSize.width || img.naturalWidth || 800;
      exportCanvas.height = imageSize.height || img.naturalHeight || 600;
      const ctx = exportCanvas.getContext("2d");

      // Draw background image
      ctx.drawImage(img, 0, 0, exportCanvas.width, exportCanvas.height);

      // Draw fabric canvas overlay
      const fabricDataUrl = fabricCanvas.toDataURL({ format: "png", multiplier: 1 });
      const overlayImg = new Image();
      overlayImg.crossOrigin = "anonymous";
      overlayImg.onload = () => {
        ctx.drawImage(overlayImg, 0, 0, exportCanvas.width, exportCanvas.height);
        const finalUrl = exportCanvas.toDataURL(format === "jpg" || format === "jpeg" ? "image/jpeg" : "image/png", 0.95);
        const link = document.createElement("a");
        const cleanName = fileName ? fileName.replace(/\.[^/.]+$/, "") : "edited-design";
        link.download = `${cleanName}.${format === "jpg" ? "jpg" : "png"}`;
        link.href = finalUrl;
        link.click();
      };
      overlayImg.src = fabricDataUrl;
    } catch (exportErr) {
      console.error("Export error:", exportErr);
      alert("Failed to export image: " + exportErr.message);
    }
  };

  const handleSaveDesign = async () => {
    const documentId = location.state?.documentId;
    const token = localStorage.getItem("aieditoToken");

    if (!documentId) {
      alert("This design is not attached to a saved document ID.");
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/documents/${documentId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token || ""}`,
        },
        body: JSON.stringify({
          editedContent: JSON.stringify({ lines, imageSize }),
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        alert(result.message || "Failed to save design.");
        return;
      }
      alert("Design saved successfully! ✅");
    } catch (err) {
      console.error("Save design error:", err);
      alert("Unable to save design to server.");
    }
  };

  const deleteSelected = () => {
    const canvas = fabricCanvasRef.current;

    if (!canvas) {
      return;
    }

    const object = canvas.getActiveObject();

    if (!object) {
      return;
    }

    canvas.remove(object);
    canvas.discardActiveObject();

    setSelectedObject(null);

    canvas.requestRenderAll();
  };

  const handleExtractedTextChange = (
  event
) => {
  const value = event.target.value;

  const newLines = value.split("\n");

  setLines((previousLines) => {
    return previousLines.map(
      (line, index) => ({
        ...line,
        text:
          newLines[index] || "",
      })
    );
  });

  textObjectsRef.current.forEach(
    (object) => {
      if (
        typeof object.aieditoId !== "number"
      ) {
        return;
      }

      if (object.aieditoId < 0) {
        return;
      }

      const newText =
        newLines[object.aieditoId] || "";

      object.set({
        text: newText,
        visible: Boolean(
          newText.trim()
        ),
      });
    }
  );

  fabricCanvasRef.current?.requestRenderAll();
};

  const extractedText = lines
    .map((line) => line.text)
    .join("\n");

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(
        extractedText
      );

      alert("Extracted text copied.");
    } catch (error) {
      console.error(
        "Copy failed:",
        error
      );
    }
  };

  if (!imageUrl) {
    return (
      <div className="image-editor-page">
        <div className="image-editor-empty">
          <div className="empty-icon">🖼️</div>

          <h2>No image selected</h2>

          <p>
            Please upload an image before
            opening the image editor.
          </p>

          <button
            className="primary-button"
            onClick={() =>
              navigate("/upload")
            }
          >
            Go Back to Upload
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="image-editor-page">

      <header className="image-editor-header">

        <div className="image-editor-logo">
          AI<span>Edito</span>
        </div>

        <div className="image-editor-title">
          <h2>{fileName}</h2>
          <span>
            Professional Image & OCR Editor
          </span>
        </div>

        <div className="image-editor-actions">

          <button
            type="button"
            className="secondary-button"
            onClick={() =>
              navigate("/upload")
            }
          >
            ← Back
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={() => handleExportImage("png")}
            title="Download merged image as PNG"
          >
            ⬇ Export PNG
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={() => handleExportImage("jpg")}
            title="Download merged image as JPG"
          >
            ⬇ Export JPG
          </button>

          <button
            type="button"
            className="primary-button"
            onClick={handleSaveDesign}
          >
            Save Design
          </button>

        </div>

      </header>

      <main className="image-editor-main">

        <section className="design-editor-card">

          <div className="design-editor-top">

            <div>
              <h3>
                Design Editor
              </h3>

              <p>
                Edit the text directly on
                your image like a poster,
                pamphlet or greeting card.
              </p>
            </div>

            <div className="design-editor-tabs">

              <button
                className={
                  activeTab === "design"
                    ? "tab active"
                    : "tab"
                }
                onClick={() =>
                  setActiveTab("design")
                }
              >
                Design
              </button>

              <button
                className={
                  activeTab === "text"
                    ? "tab active"
                    : "tab"
                }
                onClick={() =>
                  setActiveTab("text")
                }
              >
                Extracted Text
              </button>

            </div>

          </div>

          <div className="editor-toolbar">

            <button
              type="button"
              className="toolbar-main-button"
              onClick={addText}
            >
              + Add Text
            </button>

            <div className="toolbar-divider" />

            <select
              value={fontFamily}
              onChange={(event) => {
                setFontFamily(
                  event.target.value
                );

                updateSelectedObject(
                  "fontFamily",
                  event.target.value
                );
              }}
              className="toolbar-select"
            >
              <option value="Arial">
                Arial
              </option>

              <option value="Georgia">
                Georgia
              </option>

              <option value="Times New Roman">
                Times New Roman
              </option>

              <option value="Verdana">
                Verdana
              </option>

              <option value="Trebuchet MS">
                Trebuchet MS
              </option>

              <option value="Courier New">
                Courier New
              </option>

              <option value="Impact">
                Impact
              </option>
            </select>

            <input
              type="number"
              min="8"
              max="150"
              value={fontSize}
              onChange={(event) => {
                const newSize =
                  Number(event.target.value);

                setFontSize(newSize);

                updateSelectedObject(
                  "fontSize",
                  newSize
                );
              }}
              className="font-size-input"
            />

            <input
              type="color"
              value={textColor}
              onChange={(event) => {
                setTextColor(
                  event.target.value
                );

                updateSelectedObject(
                  "fill",
                  event.target.value
                );
              }}
              className="color-picker"
              title="Text color"
            />

            <button
              type="button"
              className="format-button"
              onClick={handleBold}
              title="Bold"
            >
              B
            </button>

            <button
              type="button"
              className="format-button italic"
              onClick={handleItalic}
              title="Italic"
            >
              I
            </button>

            <button
              type="button"
              className="format-button underline"
              onClick={handleUnderline}
              title="Underline"
            >
              U
            </button>

            <div className="toolbar-divider" />

            <button
              type="button"
              className="format-button"
              onClick={() =>
                handleAlignment("left")
              }
              title="Align left"
            >
              ⇤
            </button>

            <button
              type="button"
              className="format-button"
              onClick={() =>
                handleAlignment("center")
              }
              title="Align center"
            >
              ⇋
            </button>

            <button
              type="button"
              className="format-button"
              onClick={() =>
                handleAlignment("right")
              }
              title="Align right"
            >
              ⇥
            </button>

            <div className="toolbar-divider" />

            <button
              type="button"
              className="delete-button"
              onClick={deleteSelected}
            >
              Delete
            </button>

          </div>

          <div className="canvas-area">

            <div
              className="design-canvas"
              style={{
                aspectRatio: `${imageSize.width} / ${imageSize.height}`,
              }}
            >

              <img
                ref={imageElementRef}
                src={imageUrl}
                alt={fileName}
                className="design-background"
                onLoad={handleImageLoad}
                draggable="false"
              />

              <canvas
                ref={canvasElementRef}
                className="fabric-overlay"
              />

            </div>

          </div>

          <div className="canvas-help">

            <span>
              🖱️ Click text to edit
            </span>

            <span>
              ↔ Drag to move
            </span>

            <span>
              ⤢ Resize from corners
            </span>

            <span>
              + Add your own text
            </span>

          </div>

        </section>

        <section
          className={
            activeTab === "text"
              ? "extracted-text-card highlighted"
              : "extracted-text-card"
          }
        >

          <div className="extracted-text-header">

            <div>
              <h3>
                Extracted Text
              </h3>

              <p>
                Edit the OCR text here.
                Changes are reflected on
                the image text layers.
              </p>
            </div>

            <button
              type="button"
              className="secondary-button"
              onClick={handleCopyText}
            >
              Copy Text
            </button>

          </div>

          <textarea
            className="extracted-text-area"
            value={extractedText}
            onChange={
              handleExtractedTextChange
            }
            placeholder="Extracted text will appear here..."
          />

        </section>

      </main>

    </div>
  );
}

export default ImageEditor;