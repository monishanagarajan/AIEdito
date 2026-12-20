import React, { useRef, useState } from "react";
import { Palette, Check, Sparkles, RotateCcw, ImagePlus } from "lucide-react";
import { COLOR_PALETTES } from "../utils/canvasUtils";

export const GRADIENTS = [
  { id: "g1", name: "Sunset", c1: "#f97316", c2: "#ec4899", value: "linear-gradient(135deg, #f97316 0%, #ec4899 100%)" },
  { id: "g2", name: "Cosmic", c1: "#6366f1", c2: "#a855f7", value: "linear-gradient(135deg, #6366f1 0%, #a855f7 100%)" },
  { id: "g3", name: "Emerald", c1: "#10b981", c2: "#06b6d4", value: "linear-gradient(135deg, #10b981 0%, #06b6d4 100%)" },
  { id: "g4", name: "Midnight", c1: "#0f172a", c2: "#1e1b4b", value: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)" },
  { id: "g5", name: "Amber Glow", c1: "#f59e0b", c2: "#ef4444", value: "linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)" },
  { id: "g6", name: "Nordic Frost", c1: "#e0f2fe", c2: "#f1f5f9", value: "linear-gradient(135deg, #e0f2fe 0%, #f1f5f9 100%)" }
];

export const SOLID_SWATCHES = [
  "#ffffff", "#f8fafc", "#f1f5f9", "#e2e8f0", "#94a3b8", "#64748b", "#334155", "#0f172a", "#000000",
  "#ef4444", "#f97316", "#f59e0b", "#10b981", "#06b6d4", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899"
];

export default function BackgroundPanel({
  backgroundColor,
  onChangeBgColor,
  onChangeBgGradient,
  isTransparent,
  onToggleTransparent,
  hasCanvasImage = false,
  hasPhotoBackground,
  onSeparate,
  onRemoveImageBackground,
  onRestoreOriginalImage,
  onUploadBackgroundImage,
  isProcessingAI = false
}) {
  const [tolerance, setTolerance] = useState(36);
  const bgUploadInputRef = useRef(null);

  return (
    <div className="panel-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <Palette size={18} className="panel-icon" />
          <h3>Canvas &amp; Photo Background</h3>
        </div>
        <p className="panel-description">
          Cleanly strip white/solid or photo backgrounds, then add gradients, solid colors, or transparency.
        </p>
      </div>

      {onSeparate && !hasPhotoBackground && (
        <div className="ai-action-card">
          <small>Separate the original image first to keep text and objects above a new background.</small>
          <button type="button" className="ai-primary-btn" disabled={isProcessingAI} onClick={onSeparate}>
            Separate background and objects
          </button>
        </div>
      )}
      {hasPhotoBackground && (
        <button type="button" className="ai-secondary-btn" onClick={() => onToggleTransparent(true)}>
          Remove background ? Keep objects
        </button>
      )}
      {hasCanvasImage && onRemoveImageBackground && (
        <div className="ai-action-card">
          <div className="action-card-header">
            <Sparkles size={16} className="tool-icon" />
            <div className="action-card-meta">
              <h4>Background Remover</h4>
              <small>Choose white/solid edge matte or subject isolation</small>
            </div>
          </div>

          <div className="slider-control-group">
            <div className="slider-header">
              <span>Edge Tolerance</span>
              <span className="slider-val">{tolerance}</span>
            </div>
            <input
              type="range"
              min="12"
              max="72"
              value={tolerance}
              onChange={(e) => setTolerance(Number(e.target.value))}
            />
          </div>

          <button
            type="button"
            className="ai-primary-btn"
            disabled={isProcessingAI}
            onClick={() => onRemoveImageBackground("white", tolerance)}
          >
            {isProcessingAI ? "Removing Backdrop..." : "Remove White / Backdrop"}
          </button>

          <button
            type="button"
            className="ai-secondary-btn"
            disabled={isProcessingAI}
            onClick={() => onRemoveImageBackground("auto", tolerance)}
          >
            {isProcessingAI ? "Processing..." : "Auto Subject Cutout"}
          </button>

          {onRestoreOriginalImage && (
            <button
              type="button"
              className="clear-mask-btn"
              disabled={isProcessingAI}
              onClick={onRestoreOriginalImage}
            >
              <RotateCcw size={13} />
              <span>Restore Original Photo</span>
            </button>
          )}
        </div>
      )}

      {onUploadBackgroundImage && (
        <div className="ai-action-card">
          <div className="action-card-header">
            <ImagePlus size={16} className="tool-icon" />
            <div className="action-card-meta">
              <h4>Photo Background</h4>
              <small>Upload a new image behind existing objects (editable)</small>
            </div>
          </div>
          <input
            ref={bgUploadInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onUploadBackgroundImage(file);
                e.target.value = "";
              }
            }}
          />
          <button
            type="button"
            className="ai-secondary-btn"
            onClick={() => bgUploadInputRef.current?.click()}
          >
            Upload Image as Background
          </button>
        </div>
      )}

      <div className="transparent-toggle-card">
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={isTransparent}
            onChange={(e) => onToggleTransparent(e.target.checked)}
          />
          <div className="checkbox-text">
            <span className="checkbox-title">Transparent Background</span>
            <small>Export clean PNG with transparent background</small>
          </div>
        </label>
      </div>

      {!isTransparent && (
        <>
          <div className="custom-color-picker-box">
            <span className="section-label">Custom Color</span>
            <div className="custom-picker-row">
              <input
                type="color"
                className="large-color-input"
                value={backgroundColor || "#ffffff"}
                onChange={(e) => onChangeBgColor(e.target.value)}
              />
              <span className="color-hex-badge">{backgroundColor || "#ffffff"}</span>
            </div>
          </div>

          <div className="panel-section-divider">
            <span>Solid Swatches</span>
          </div>

          <div className="solid-swatches-grid">
            {SOLID_SWATCHES.map((color) => (
              <button
                key={color}
                type="button"
                className={`swatch-btn ${backgroundColor === color ? "active" : ""}`}
                style={{ backgroundColor: color }}
                onClick={() => onChangeBgColor(color)}
                title={color}
              >
                {backgroundColor === color && (
                  <Check
                    size={14}
                    color={color === "#ffffff" || color === "#f8fafc" ? "#000000" : "#ffffff"}
                  />
                )}
              </button>
            ))}
          </div>

          <div className="panel-section-divider">
            <span>Instagram Gradients</span>
          </div>

          <div className="gradients-grid">
            {GRADIENTS.map((g) => (
              <button
                key={g.id}
                type="button"
                className="gradient-swatch-btn"
                style={{ background: g.value }}
                onClick={() => onChangeBgGradient && onChangeBgGradient(g)}
                title={`${g.name} Gradient`}
              >
                <span>{g.name}</span>
              </button>
            ))}
          </div>

          <div className="panel-section-divider">
            <span>Color Palettes</span>
          </div>

          <div className="color-palettes-stack">
            {COLOR_PALETTES.map((pal, idx) => (
              <div key={idx} className="palette-row">
                <span className="palette-title">{pal.name}</span>
                <div className="palette-colors-row">
                  {pal.colors.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className="pal-color-dot"
                      style={{ backgroundColor: c }}
                      onClick={() => onChangeBgColor(c)}
                      title={c}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
