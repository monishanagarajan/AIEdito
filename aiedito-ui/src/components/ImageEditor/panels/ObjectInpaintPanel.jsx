import React, { useState } from "react";
import { Paintbrush, Lasso, Sparkles, RotateCcw, Loader2, Wand2, Scissors, Palette } from "lucide-react";

const RECOLOR_PRESETS = {
  shirt: {
    label: "Shirt / Clothes",
    swatches: ["#dc2626", "#2563eb", "#059669", "#eab308", "#7c3aed", "#ec4899", "#0f172a", "#f8fafc"]
  },
  skin: {
    label: "Skin Tone",
    swatches: ["#fde2d2", "#f6cbb1", "#e5b28a", "#c68b59", "#9b643b", "#6e4226"]
  },
  lips: {
    label: "Lip Color",
    swatches: ["#dc2626", "#e11d48", "#db2777", "#9d174d", "#fb7185", "#c27d70"]
  },
  object: {
    label: "Hair / Logo / Object",
    swatches: ["#6366f1", "#06b6d4", "#10b981", "#f59e0b", "#ef4444", "#a855f7", "#111827", "#ffffff"]
  }
};

export default function ObjectInpaintPanel({
  hasCanvasImage = false,
  isMaskingMode = false,
  selectorTool = "brush", // "brush" | "lasso"
  brushSize = 30,
  maskStrokeCount = 0,
  isProcessingAI = false,
  onSelectToolAndPaint,
  onStopPainting,
  onChangeBrushSize,
  onClearMask,
  onApplyInpaint,
  onApplyRecolor,
  onExtractLayer
}) {
  const [actionMode, setActionMode] = useState("recolor"); // "recolor" | "extract" | "remove"
  const [recolorPart, setRecolorPart] = useState("shirt"); // "shirt" | "skin" | "lips" | "object"
  const [targetColor, setTargetColor] = useState("#2563eb");
  const [intensity, setIntensity] = useState(0.75);
  const [brightnessShift, setBrightnessShift] = useState(0);
  const [prompt, setPrompt] = useState("");

  const handleSelectPart = (part) => {
    setRecolorPart(part);
    const firstSwatch = RECOLOR_PRESETS[part]?.swatches?.[0];
    if (firstSwatch) setTargetColor(firstSwatch);
  };

  const handleSubmitRemove = (e) => {
    e.preventDefault();
    if (isProcessingAI) return;
    const trimmed = prompt.trim();
    const isRemoval = !trimmed || /^\s*(remove|erase|delete|clean)/i.test(trimmed);
    onApplyInpaint(trimmed || "remove object cleanly", isRemoval ? "erase" : "replace");
  };

  return (
    <div className="panel-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <Wand2 size={18} className="panel-icon" />
          <h3>Object &amp; Portrait Retouch</h3>
        </div>
        <p className="panel-description">
          Brush or Lasso any shirt, skin, lips, logo, or object to recolor, extract as a layer, or remove cleanly.
        </p>
      </div>

      {!hasCanvasImage ? (
        <div className="panel-notice-box">
          <p>👉 Upload or add a photo onto the canvas first to select &amp; edit parts.</p>
        </div>
      ) : (
        <>
          {/* 1. BRUSH / LASSO SELECTOR */}
          <div className="ai-tool-card">
            <span className="section-label">1. Select Region (Brush or Lasso)</span>
            <div className="mask-mode-switch">
              <button
                type="button"
                className={`mode-btn ${isMaskingMode && selectorTool === "brush" ? "active" : ""}`}
                onClick={() => onSelectToolAndPaint("brush")}
              >
                <Paintbrush size={14} />
                <span>Brush</span>
              </button>
              <button
                type="button"
                className={`mode-btn ${isMaskingMode && selectorTool === "lasso" ? "active" : ""}`}
                onClick={() => onSelectToolAndPaint("lasso")}
              >
                <Lasso size={14} />
                <span>Lasso Loop</span>
              </button>
            </div>

            <div className="brush-toggle-row">
              <span className="brush-status-label">
                {isMaskingMode
                  ? selectorTool === "lasso"
                    ? "🟢 Drag loop around area"
                    : `🟢 Brush Active (${maskStrokeCount})`
                  : maskStrokeCount > 0
                  ? `✓ ${maskStrokeCount} area${maskStrokeCount === 1 ? "" : "s"} selected`
                  : "Click Brush or Lasso to mark"}
              </span>
              {isMaskingMode && (
                <button
                  type="button"
                  className="brush-toggle-btn active"
                  onClick={onStopPainting}
                >
                  Done
                </button>
              )}
            </div>

            {selectorTool === "brush" && (
              <div className="slider-control-group">
                <div className="slider-header">
                  <span>Brush Size</span>
                  <span className="slider-val">{brushSize}px</span>
                </div>
                <input
                  type="range"
                  min="6"
                  max="110"
                  value={brushSize}
                  onChange={(e) => onChangeBrushSize(Number(e.target.value))}
                />
              </div>
            )}

            <button
              type="button"
              className="clear-mask-btn"
              onClick={onClearMask}
              disabled={maskStrokeCount === 0}
            >
              <RotateCcw size={13} />
              <span>Clear Selection ({maskStrokeCount})</span>
            </button>
          </div>

          {/* 2. ACTION SWITCHER: RECOLOR | EXTRACT LAYER | REMOVE */}
          <div className="mask-mode-switch">
            <button
              type="button"
              className={`mode-btn ${actionMode === "recolor" ? "active" : ""}`}
              onClick={() => setActionMode("recolor")}
            >
              <Palette size={13} />
              <span>Recolor</span>
            </button>
            <button
              type="button"
              className={`mode-btn ${actionMode === "extract" ? "active" : ""}`}
              onClick={() => setActionMode("extract")}
            >
              <Scissors size={13} />
              <span>Extract Layer</span>
            </button>
            <button
              type="button"
              className={`mode-btn ${actionMode === "remove" ? "active" : ""}`}
              onClick={() => setActionMode("remove")}
            >
              <Sparkles size={13} />
              <span>Remove</span>
            </button>
          </div>

          {/* ACTION A: SELECTIVE RECOLOR (SKIN, SHIRT, LIPS, HAIR/OBJECT) */}
          {actionMode === "recolor" && (
            <div className="ai-tool-card">
              <span className="section-label">Target Part</span>
              <div className="category-pills">
                {Object.entries(RECOLOR_PRESETS).map(([key, cfg]) => (
                  <button
                    key={key}
                    type="button"
                    className={`pill-btn ${recolorPart === key ? "active" : ""}`}
                    onClick={() => handleSelectPart(key)}
                  >
                    {cfg.label}
                  </button>
                ))}
              </div>

              <div className="inspector-row-between">
                <span className="section-label">Target Color</span>
                <div className="inspector-inline-controls">
                  <input
                    type="color"
                    className="color-swatch-input"
                    value={targetColor}
                    onChange={(e) => setTargetColor(e.target.value)}
                  />
                  <span className="color-hex-badge">{targetColor}</span>
                </div>
              </div>

              <div className="recolor-swatch-row">
                {(RECOLOR_PRESETS[recolorPart]?.swatches || []).map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`sig-dot ${targetColor.toLowerCase() === c.toLowerCase() ? "selected" : ""}`}
                    style={{ backgroundColor: c }}
                    onClick={() => setTargetColor(c)}
                    title={c}
                  />
                ))}
              </div>

              <div className="slider-control-group">
                <div className="slider-header">
                  <span>Color Intensity</span>
                  <span className="slider-val">{Math.round(intensity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="1"
                  step="0.05"
                  value={intensity}
                  onChange={(e) => setIntensity(parseFloat(e.target.value))}
                />
              </div>

              <div className="slider-control-group">
                <div className="slider-header">
                  <span>Brightness Adjust</span>
                  <span className="slider-val">
                    {brightnessShift > 0 ? `+${Math.round(brightnessShift * 100)}%` : `${Math.round(brightnessShift * 100)}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min="-0.4"
                  max="0.4"
                  step="0.02"
                  value={brightnessShift}
                  onChange={(e) => setBrightnessShift(parseFloat(e.target.value))}
                />
              </div>

              <button
                type="button"
                className="ai-primary-btn"
                disabled={isProcessingAI || maskStrokeCount === 0}
                onClick={() =>
                  onApplyRecolor &&
                  onApplyRecolor(recolorPart, targetColor, intensity, brightnessShift)
                }
              >
                {isProcessingAI ? (
                  <>
                    <Loader2 size={15} className="spinning-loader" />
                    <span>Applying Color...</span>
                  </>
                ) : (
                  <>
                    <Palette size={15} />
                    <span>Apply to {RECOLOR_PRESETS[recolorPart]?.label}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* ACTION B: EXTRACT REGION AS MOVABLE, EDITABLE LAYER */}
          {actionMode === "extract" && (
            <div className="ai-tool-card">
              <p className="tool-help">
                Turn the brushed or lassoed logo, symbol, signature, or object into its own draggable layer while cleanly healing the background underneath.
              </p>
              <button
                type="button"
                className="ai-primary-btn"
                disabled={isProcessingAI || maskStrokeCount === 0}
                onClick={() => onExtractLayer && onExtractLayer()}
              >
                {isProcessingAI ? (
                  <>
                    <Loader2 size={15} className="spinning-loader" />
                    <span>Extracting Layer...</span>
                  </>
                ) : (
                  <>
                    <Scissors size={15} />
                    <span>Extract as Editable Layer</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* ACTION C: REMOVE / REPLACE OBJECT */}
          {actionMode === "remove" && (
            <form onSubmit={handleSubmitRemove} className="inpaint-form">
              <label className="inspector-field">
                <span className="section-label">Prompt (optional for clean removal)</span>
                <input
                  type="text"
                  className="inspector-input"
                  placeholder="e.g. Remove person, remove coffee mug..."
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  disabled={isProcessingAI}
                />
              </label>

              <button
                type="submit"
                className="ai-primary-btn"
                disabled={isProcessingAI || maskStrokeCount === 0}
              >
                {isProcessingAI ? (
                  <>
                    <Loader2 size={15} className="spinning-loader" />
                    <span>Removing Object...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={15} />
                    <span>Remove / Apply Inpaint</span>
                  </>
                )}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
