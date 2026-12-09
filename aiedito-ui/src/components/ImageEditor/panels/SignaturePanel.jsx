import React, { useRef, useState, useEffect } from "react";
import { PenTool, Type, UploadCloud, Trash2, Check } from "lucide-react";

const SIGNATURE_FONTS = [
  { name: "Dancing Script", label: "Elegant Flow" },
  { name: "Great Vibes", label: "Formal Executive" },
  { name: "Pacifico", label: "Bold Brush" },
  { name: "Caveat", label: "Natural Pen" }
];

const INK_COLORS = ["#0f172a", "#1d4ed8", "#4f46e5", "#dc2626"];

export default function SignaturePanel({ onInsertDrawnSignature, onInsertTypedSignature }) {
  const [mode, setMode] = useState("draw"); // "draw" | "type" | "upload"
  const [inkColor, setInkColor] = useState("#0f172a");
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [hasDrawing, setHasDrawing] = useState(false);

  const [typedName, setTypedName] = useState("Your Signature");
  const [selectedFont, setSelectedFont] = useState("Dancing Script");

  const padRef = useRef(null);
  const fileInputRef = useRef(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef(null);

  useEffect(() => {
    const canvas = padRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }, [mode]);

  const getCoords = (e) => {
    const canvas = padRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height
    };
  };

  const startDraw = (e) => {
    if (!padRef.current) return;
    isDrawingRef.current = true;
    lastPointRef.current = getCoords(e);
  };

  const drawMove = (e) => {
    if (!isDrawingRef.current || !padRef.current) return;
    const canvas = padRef.current;
    const ctx = canvas.getContext("2d");
    const pt = getCoords(e);
    const prev = lastPointRef.current || pt;

    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
    setHasDrawing(true);
  };

  const endDraw = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const clearPad = () => {
    const canvas = padRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawing(false);
  };

  const handleApplyDrawn = () => {
    const canvas = padRef.current;
    if (!canvas || !hasDrawing) return;

    // Auto-trim transparent margin around drawn signature
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;

    let minX = width, minY = height, maxX = 0, maxY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 10) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX <= minX || maxY <= minY) return;
    const pad = 8;
    const sx = Math.max(0, minX - pad);
    const sy = Math.max(0, minY - pad);
    const sw = Math.min(width - sx, maxX - minX + pad * 2);
    const sh = Math.min(height - sy, maxY - minY + pad * 2);

    const out = document.createElement("canvas");
    out.width = sw;
    out.height = sh;
    out.getContext("2d").drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);

    onInsertDrawnSignature(out.toDataURL("image/png"));
  };

  // Convert uploaded paper signature photo to clean transparent ink PNG
  const handleUploadSignature = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, c.width, c.height);
        const d = imgData.data;

        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (lum > 185) {
            d[i + 3] = 0; // Remove bright white/gray paper background
          } else if (lum > 145) {
            d[i + 3] = Math.round(((185 - lum) / 40) * 255);
          }
        }
        ctx.putImageData(imgData, 0, 0);
        onInsertDrawnSignature(c.toDataURL("image/png"));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div className="panel-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <PenTool size={18} className="panel-icon" />
          <h3>Signature Studio</h3>
        </div>
        <p className="panel-description">
          Draw, type, or upload a paper signature with automatic transparent background.
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="mask-mode-switch">
        <button
          type="button"
          className={`mode-btn ${mode === "draw" ? "active" : ""}`}
          onClick={() => setMode("draw")}
        >
          <PenTool size={13} />
          <span>Draw</span>
        </button>
        <button
          type="button"
          className={`mode-btn ${mode === "type" ? "active" : ""}`}
          onClick={() => setMode("type")}
        >
          <Type size={13} />
          <span>Type</span>
        </button>
        <button
          type="button"
          className={`mode-btn ${mode === "upload" ? "active" : ""}`}
          onClick={() => setMode("upload")}
        >
          <UploadCloud size={13} />
          <span>Upload</span>
        </button>
      </div>

      {/* Ink Color Selector */}
      <div className="sig-color-bar">
        <span className="section-label">Ink Color</span>
        <div className="sig-color-dots">
          {INK_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`sig-dot ${inkColor === c ? "selected" : ""}`}
              style={{ backgroundColor: c }}
              onClick={() => setInkColor(c)}
              title={`Ink ${c}`}
            />
          ))}
          <input
            type="color"
            className="color-swatch-input"
            value={inkColor}
            onChange={(e) => setInkColor(e.target.value)}
            title="Custom ink color"
          />
        </div>
      </div>

      {/* DRAW MODE */}
      {mode === "draw" && (
        <div className="sig-draw-box">
          <canvas
            ref={padRef}
            width={280}
            height={140}
            className="signature-pad-canvas"
            onMouseDown={startDraw}
            onMouseMove={drawMove}
            onMouseUp={endDraw}
            onMouseLeave={endDraw}
            onTouchStart={(e) => { e.preventDefault(); startDraw(e); }}
            onTouchMove={(e) => { e.preventDefault(); drawMove(e); }}
            onTouchEnd={endDraw}
          />
          <div className="slider-control-group">
            <div className="slider-header">
              <span>Pen Thickness</span>
              <span className="slider-val">{strokeWidth}px</span>
            </div>
            <input
              type="range"
              min="1"
              max="8"
              value={strokeWidth}
              onChange={(e) => setStrokeWidth(Number(e.target.value))}
            />
          </div>
          <div className="sig-action-row">
            <button type="button" className="clear-mask-btn" onClick={clearPad}>
              <Trash2 size={13} />
              <span>Clear</span>
            </button>
            <button
              type="button"
              className="ai-primary-btn"
              disabled={!hasDrawing}
              onClick={handleApplyDrawn}
            >
              <Check size={14} />
              <span>Insert Signature</span>
            </button>
          </div>
        </div>
      )}

      {/* TYPE MODE */}
      {mode === "type" && (
        <div className="sig-type-box">
          <input
            type="text"
            className="brand-input"
            value={typedName}
            onChange={(e) => setTypedName(e.target.value)}
            placeholder="Type your signature..."
          />
          <div className="sig-styles-list">
            {SIGNATURE_FONTS.map((f) => (
              <button
                key={f.name}
                type="button"
                className={`sig-style-card ${selectedFont === f.name ? "active" : ""}`}
                onClick={() => setSelectedFont(f.name)}
              >
                <span className="sig-preview-text" style={{ fontFamily: f.name, color: inkColor }}>
                  {typedName || "Your Signature"}
                </span>
                <small>{f.label}</small>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="ai-primary-btn"
            disabled={!typedName.trim()}
            onClick={() => onInsertTypedSignature(typedName.trim(), selectedFont, inkColor)}
          >
            <Check size={14} />
            <span>Insert Typed Signature</span>
          </button>
        </div>
      )}

      {/* UPLOAD MODE */}
      {mode === "upload" && (
        <div className="sig-upload-box">
          <div
            className="upload-dropzone"
            onClick={() => fileInputRef.current?.click()}
          >
            <UploadCloud size={26} className="dropzone-icon" />
            <span className="dropzone-text">Upload Signature Image</span>
            <span className="dropzone-subtext">
              White paper background is automatically removed
            </span>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleUploadSignature}
          />
        </div>
      )}
    </div>
  );
}
