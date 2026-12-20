import React, { useState } from "react";
import {
  RefreshCw,
  Undo2,
  Redo2,
  Download,
  Save,
  ChevronDown,
  Maximize2,
  ZoomIn,
  ZoomOut,
  Sliders,
  Check,
  ArrowLeft,
  Sparkles,
  Layers,
  HelpCircle
} from "lucide-react";
import { CANVAS_PRESETS } from "./utils/canvasUtils";

export default function TopNavigation({
  title,
  setTitle,
  dimensions,
  setDimensions,
  activePreset,
  setActivePreset,
  zoom,
  setZoom,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSave,
  onRefresh,
  saveStatus,
  onOpenExport,
  onBack,
  onFitToScreen,
  onOpenGuide
}) {
  const [showPresetsDropdown, setShowPresetsDropdown] = useState(false);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customW, setCustomW] = useState(dimensions.width);
  const [customH, setCustomH] = useState(dimensions.height);

  const handleSelectPreset = (preset) => {
    setActivePreset(preset.id);
    setShowPresetsDropdown(false);
    if (preset.id === "custom") {
      setShowCustomModal(true);
    } else {
      setDimensions({ width: preset.width, height: preset.height });
    }
  };

  const handleApplyCustomDimensions = (e) => {
    e.preventDefault();
    const w = Math.max(100, Math.min(8000, Number(customW) || 1080));
    const h = Math.max(100, Math.min(8000, Number(customH) || 1080));
    setDimensions({ width: w, height: h });
    setShowCustomModal(false);
  };

  return (
    <header className="canva-top-nav">
      <div className="nav-left">
        <button
          type="button"
          className="nav-icon-btn back-btn"
          onClick={onBack}
          title="Back to Documents"
        >
          <ArrowLeft size={18} />
          <span>Exit</span>
        </button>

        <button type="button" className="nav-icon-btn" title="Refresh to opened version"
          aria-label="Refresh to opened version"
          onClick={onRefresh}>
          <RefreshCw size={18} />
        </button>
        <div className="brand-badge">
          <span className="aiedito-wordmark">
            AI<span>Edito</span>
          </span>
          <span className="studio-mode-pill">Image Editor</span>
        </div>

        <div className="title-wrapper">
          <input
            type="text"
            className="title-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Untitled Design"
            title="Click to rename design"
          />
        </div>

        {/* Preset Selector */}
        <div className="preset-selector-relative">
          <button
            type="button"
            className="preset-pill-btn"
            onClick={() => setShowPresetsDropdown(!showPresetsDropdown)}
          >
            <span>
              {dimensions.width} × {dimensions.height}px
            </span>
            <ChevronDown size={14} />
          </button>

          {showPresetsDropdown && (
            <div className="preset-dropdown-menu">
              <div className="preset-menu-header">Canvas Presets</div>
              <div className="preset-list">
                {CANVAS_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`preset-item ${activePreset === preset.id ? "active" : ""}`}
                    onClick={() => handleSelectPreset(preset)}
                  >
                    <div className="preset-item-info">
                      <span className="preset-name">{preset.name}</span>
                      <span className="preset-dims">
                        {preset.width} × {preset.height} px
                      </span>
                    </div>
                    {activePreset === preset.id && <Check size={14} className="check-icon" />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="nav-center">
        {/* Undo / Redo */}
        <div className="nav-btn-group" data-img-guide="undo-redo">
          <button
            type="button"
            className="nav-icon-btn"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
          >
            <Undo2 size={18} />
          </button>
          <button
            type="button"
            className="nav-icon-btn"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
          >
            <Redo2 size={18} />
          </button>
        </div>

        <div className="nav-divider" />

        {/* Zoom Controls */}
        <div className="zoom-controls">
          <button
            type="button"
            className="nav-icon-btn zoom-btn"
            onClick={() => setZoom(Math.max(0.1, zoom - 0.1))}
            title="Zoom Out"
          >
            <ZoomOut size={16} />
          </button>
          <span className="zoom-percentage">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="nav-icon-btn zoom-btn"
            onClick={() => setZoom(Math.min(3.0, zoom + 0.1))}
            title="Zoom In"
          >
            <ZoomIn size={16} />
          </button>
          <button
            type="button"
            className="nav-icon-btn fit-btn"
            onClick={onFitToScreen}
            title="Fit to Screen"
          >
            <Maximize2 size={15} />
          </button>
        </div>
      </div>

      <div className="nav-right">
        {onOpenGuide && (
          <button
            type="button"
            className="editor-guide-launch-btn"
            onClick={onOpenGuide}
            title="Open Image Editor Guide & Assist"
          >
            <HelpCircle size={15} />
            <span>Guide &amp; Assist</span>
          </button>
        )}

        {/* Save Status */}
        <div className="save-status-indicator">
          {saveStatus === "saving" && <span className="status-dot saving" title="Saving changes..." />}
          {saveStatus === "saved" && <span className="status-dot saved" title="All changes saved" />}
          <span className="status-label">
            {saveStatus === "saving" ? "Saving..." : saveStatus === "unsaved" ? "Unsaved" : "Saved"}
          </span>
        </div>

        <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }} data-img-guide="save-export">
          <button
            type="button"
            className="save-action-btn"
            onClick={onSave}
            title="Save Design"
          >
            <Save size={16} />
            <span>Save</span>
          </button>

          <button
            type="button"
            className="export-action-btn"
            onClick={onOpenExport}
            title="Export Design"
          >
            <Download size={16} />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Custom Dimensions Modal */}
      {showCustomModal && (
        <div className="modal-backdrop" onClick={() => setShowCustomModal(false)}>
          <div className="custom-dim-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Custom Canvas Dimensions</h3>
            <p>Enter custom pixel width and height for your canvas.</p>
            <form onSubmit={handleApplyCustomDimensions}>
              <div className="input-row">
                <label>
                  Width (px)
                  <input
                    type="number"
                    min="100"
                    max="8000"
                    value={customW}
                    onChange={(e) => setCustomW(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Height (px)
                  <input
                    type="number"
                    min="100"
                    max="8000"
                    value={customH}
                    onChange={(e) => setCustomH(e.target.value)}
                    required
                  />
                </label>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="cancel-btn"
                  onClick={() => setShowCustomModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="confirm-btn">
                  Resize Canvas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}
