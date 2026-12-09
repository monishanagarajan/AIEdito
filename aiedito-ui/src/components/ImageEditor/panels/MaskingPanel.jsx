import React, { useState } from "react";
import { Paintbrush, Eraser, Sparkles, Loader2, RotateCcw, Check } from "lucide-react";

export default function MaskingPanel({
  isMaskingMode,
  onToggleMaskingMode,
  brushSize,
  onChangeBrushSize,
  onClearMask,
  onApplyInpaint,
  isProcessingAI,
  selectedObject,
  hasCanvasImage = false,
  maskStrokeCount = 0
}) {
  const [inpaintPrompt, setInpaintPrompt] = useState("");
  const [mode, setMode] = useState("erase"); // "erase" or "replace"

  const hasTargetImage =
    hasCanvasImage ||
    (selectedObject && (selectedObject.type === "image" || selectedObject.type === "fabricImage"));

  const handleSubmit = (e) => {
    e.preventDefault();
    const finalPrompt = mode === "erase"
      ? (inpaintPrompt ? `remove and fill naturally: ${inpaintPrompt}` : "remove object and seamlessly fill background")
      : inpaintPrompt;

    if (!finalPrompt.trim() || isProcessingAI) return;
    onApplyInpaint(finalPrompt, mode);
  };

  return (
    <div className="panel-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <Paintbrush size={18} className="panel-icon" />
          <h3>Smart Erase & Replace</h3>
        </div>
        <p className="panel-description">
          Brush over unwanted objects to erase them cleanly while keeping the surrounding background untouched.
        </p>
      </div>

      {!hasTargetImage ? (
        <div className="panel-notice-box">
          <p>👉 Upload or insert an image onto the canvas first to enable Smart Erase.</p>
        </div>
      ) : (
        <>
          {/* Mode Switcher */}
          <div className="mask-mode-switch">
            <button
              type="button"
              className={`mode-btn ${mode === "erase" ? "active" : ""}`}
              onClick={() => setMode("erase")}
            >
              <Eraser size={15} />
              <span>Magic Eraser</span>
            </button>
            <button
              type="button"
              className={`mode-btn ${mode === "replace" ? "active" : ""}`}
              onClick={() => setMode("replace")}
            >
              <Sparkles size={15} />
              <span>Object Replace</span>
            </button>
          </div>

          {/* Mask Brush Controls */}
          <div className="brush-controls-card">
            <div className="brush-toggle-row">
              <span className="brush-status-label">
                {isMaskingMode
                  ? `🟢 Painting (${maskStrokeCount} stroke${maskStrokeCount === 1 ? "" : "s"})`
                  : maskStrokeCount > 0
                  ? `✓ ${maskStrokeCount} stroke${maskStrokeCount === 1 ? "" : "s"} painted`
                  : "⚪ Brush Inactive"}
              </span>
              <button
                type="button"
                className={`brush-toggle-btn ${isMaskingMode ? "active" : ""}`}
                onClick={onToggleMaskingMode}
              >
                {isMaskingMode ? "Stop Painting" : "Start Painting Mask"}
              </button>
            </div>

            {isMaskingMode && (
              <div className="brush-slider-row">
                <div className="slider-label-row">
                  <span>Brush Size</span>
                  <span>{brushSize}px</span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="120"
                  value={brushSize}
                  onChange={(e) => onChangeBrushSize(Number(e.target.value))}
                />
              </div>
            )}

            <button
              type="button"
              className="clear-mask-btn"
              onClick={onClearMask}
              title="Clear all painted mask strokes"
            >
              <RotateCcw size={14} />
              <span>Clear Painted Mask</span>
            </button>
          </div>

          {/* Prompt Form */}
          <form onSubmit={handleSubmit} className="inpaint-form">
            <label className="form-label">
              {mode === "erase" ? "Object Description (Optional):" : "Replacement Prompt:"}
              <textarea
                className="ai-prompt-input"
                rows="3"
                placeholder={
                  mode === "erase"
                    ? "e.g. The person in background, watermark, power lines..."
                    : "e.g. Modern ergonomic wooden chair with sunlight..."
                }
                value={inpaintPrompt}
                onChange={(e) => setInpaintPrompt(e.target.value)}
                disabled={isProcessingAI}
                required={mode === "replace"}
              />
            </label>

            <button
              type="submit"
              className="ai-primary-btn"
              disabled={isProcessingAI}
            >
              {isProcessingAI ? (
                <>
                  <Loader2 size={16} className="spinning-loader" />
                  <span>Synthesizing Inpaint...</span>
                </>
              ) : (
                <>
                  <Sparkles size={16} />
                  <span>{mode === "erase" ? "Erase Object & Fill" : "Generate Replacement"}</span>
                </>
              )}
            </button>
          </form>
        </>
      )}
    </div>
  );
}
