import React from "react";
import {
  Layers,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  Copy,
  ChevronUp,
  ChevronDown,
  Type,
  Square,
  Image as ImageIcon,
  FlipHorizontal,
  FlipVertical,
  ChevronsUp,
  ChevronsDown
} from "lucide-react";

export default function LayersPanel({
  layers,
  selectedObject,
  onSelectLayer,
  onToggleVisibility,
  onToggleLock,
  onDuplicateLayer,
  onDeleteLayer,
  onMoveLayerUp,
  onMoveLayerDown,
  onBringToFront,
  onSendToBack,
  onAlignObject,
  onUpdateProperty,
  onFlipX,
  onFlipY
}) {
  const getLayerIcon = (type) => {
    switch (type) {
      case "textbox":
      case "text":
        return <Type size={15} className="layer-type-icon text" />;
      case "image":
      case "fabricImage":
        return <ImageIcon size={15} className="layer-type-icon image" />;
      default:
        return <Square size={15} className="layer-type-icon shape" />;
    }
  };

  const getLayerLabel = (obj, index) => {
    if (obj.aieditoName) return obj.aieditoName;
    if (obj.name) return obj.name;
    if (obj.type === "textbox" || obj.type === "text") {
      const txt = obj.text?.trim() || "";
      return txt ? (txt.length > 20 ? txt.slice(0, 20) + "..." : txt) : `Text Layer ${index + 1}`;
    }
    if (obj.type === "image" || obj.type === "fabricImage") {
      return `Image Layer ${index + 1}`;
    }
    return `${obj.type ? obj.type.charAt(0).toUpperCase() + obj.type.slice(1) : "Shape"} ${index + 1}`;
  };

  return (
    <div className="panel-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <Layers size={18} className="panel-icon" />
          <h3>Layers Management</h3>
        </div>
        <p className="panel-description">
          Organize, reorder z-index, hide, or lock elements on your design canvas.
        </p>
      </div>

      <div className="layers-count-badge">
        <span>{layers.length} Total Layers</span>
      </div>

      {layers.length === 0 ? (
        <div className="empty-layers-state">
          <Layers size={32} className="empty-icon" />
          <p>Canvas is currently empty.</p>
          <small>Add text, shapes, or images to see layers here.</small>
        </div>
      ) : (
        <div className="layers-stack-list">
          {/* Note: reversed so topmost z-index object appears at top of list */}
          {[...layers].reverse().map((obj, revIdx) => {
            const actualIdx = layers.length - 1 - revIdx;
            const isSelected = selectedObject === obj;
            const isVisible = obj.visible !== false;
            const isLocked = !obj.selectable && !obj.evented;

            return (
              <div
                key={obj.aieditoId ?? actualIdx}
                className={`layer-item-row ${isSelected ? "selected" : ""} ${!isVisible ? "hidden-layer" : ""}`}
                onClick={() => onSelectLayer(obj)}
              >
                <div className="layer-info-side">
                  {getLayerIcon(obj.type)}
                  <span className="layer-name-text">{getLayerLabel(obj, actualIdx)}</span>
                </div>

                <div className="layer-actions-side" onClick={(e) => e.stopPropagation()}>
                  {/* Reorder Buttons */}
                  <button
                    type="button"
                    className="layer-mini-btn"
                    onClick={() => onMoveLayerUp(obj)}
                    disabled={actualIdx === layers.length - 1}
                    title="Bring Forward"
                  >
                    <ChevronUp size={14} />
                  </button>
                  <button
                    type="button"
                    className="layer-mini-btn"
                    onClick={() => onMoveLayerDown(obj)}
                    disabled={actualIdx === 0}
                    title="Send Backward"
                  >
                    <ChevronDown size={14} />
                  </button>

                  {/* Visibility Toggle */}
                  <button
                    type="button"
                    className="layer-mini-btn"
                    onClick={() => onToggleVisibility(obj)}
                    title={isVisible ? "Hide Layer" : "Show Layer"}
                  >
                    {isVisible ? <Eye size={14} /> : <EyeOff size={14} className="muted" />}
                  </button>

                  {/* Lock Toggle */}
                  <button
                    type="button"
                    className="layer-mini-btn"
                    onClick={() => onToggleLock(obj)}
                    title={isLocked ? "Unlock Layer" : "Lock Layer"}
                  >
                    {isLocked ? <Lock size={14} className="locked-icon" /> : <Unlock size={14} />}
                  </button>

                  {/* Duplicate */}
                  <button
                    type="button"
                    className="layer-mini-btn"
                    onClick={() => onDuplicateLayer(obj)}
                    title="Duplicate Layer"
                  >
                    <Copy size={14} />
                  </button>

                  {/* Delete */}
                  <button
                    type="button"
                    className="layer-mini-btn delete"
                    onClick={() => onDeleteLayer(obj)}
                    title="Delete Layer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Arrange & Exact Transform Inspector (Studio Panel for Selected Layer) */}
      {selectedObject && (
        <div className="arrange-studio-card">
          <div className="panel-section-divider">
            <span>Arrange &amp; Transform</span>
          </div>

          <div className="slider-control-group">
            <div className="slider-header">
              <span>Opacity</span>
              <span className="slider-val">
                {Math.round((selectedObject.opacity ?? 1) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.02"
              value={selectedObject.opacity ?? 1}
              onChange={(e) => onUpdateProperty && onUpdateProperty("opacity", parseFloat(e.target.value))}
            />
          </div>

          <div className="arrange-z-row">
            <button type="button" className="arrange-mini-btn" onClick={onSendToBack} title="Send to Back">
              <ChevronsDown size={13} /> Back
            </button>
            <button type="button" className="arrange-mini-btn" onClick={onBringToFront} title="Bring to Front">
              <ChevronsUp size={13} /> Front
            </button>
            <button type="button" className="arrange-mini-btn" onClick={() => onMoveLayerDown(selectedObject)} title="Send Backward">
              <ChevronDown size={13} /> Back 1
            </button>
            <button type="button" className="arrange-mini-btn" onClick={() => onMoveLayerUp(selectedObject)} title="Bring Forward">
              <ChevronUp size={13} /> Fwd 1
            </button>
          </div>

          {onAlignObject && (
            <div className="arrange-align-grid">
              <button type="button" className="arrange-mini-btn" onClick={() => onAlignObject("left")}>Left</button>
              <button type="button" className="arrange-mini-btn" onClick={() => onAlignObject("center")}>Center</button>
              <button type="button" className="arrange-mini-btn" onClick={() => onAlignObject("right")}>Right</button>
              <button type="button" className="arrange-mini-btn" onClick={() => onAlignObject("top")}>Top</button>
              <button type="button" className="arrange-mini-btn" onClick={() => onAlignObject("middle")}>Middle</button>
              <button type="button" className="arrange-mini-btn" onClick={() => onAlignObject("bottom")}>Bottom</button>
            </div>
          )}

          <div className="arrange-metrics-grid">
            <label className="inspector-field">
              <span className="section-label">W (px)</span>
              <input
                type="number"
                className="inspector-input"
                min="10"
                value={Math.round(selectedObject.getScaledWidth ? selectedObject.getScaledWidth() : (selectedObject.width || 100))}
                onChange={(e) => {
                  const targetW = Math.max(10, Number(e.target.value) || 10);
                  const baseW = selectedObject.width || 100;
                  onUpdateProperty && onUpdateProperty("scaleX", targetW / baseW);
                }}
              />
            </label>
            <label className="inspector-field">
              <span className="section-label">H (px)</span>
              <input
                type="number"
                className="inspector-input"
                min="10"
                value={Math.round(selectedObject.getScaledHeight ? selectedObject.getScaledHeight() : (selectedObject.height || 100))}
                onChange={(e) => {
                  const targetH = Math.max(10, Number(e.target.value) || 10);
                  const baseH = selectedObject.height || 100;
                  onUpdateProperty && onUpdateProperty("scaleY", targetH / baseH);
                }}
              />
            </label>
            <label className="inspector-field">
              <span className="section-label">X</span>
              <input
                type="number"
                className="inspector-input"
                value={Math.round(selectedObject.left || 0)}
                onChange={(e) => onUpdateProperty && onUpdateProperty("left", Number(e.target.value) || 0)}
              />
            </label>
            <label className="inspector-field">
              <span className="section-label">Y</span>
              <input
                type="number"
                className="inspector-input"
                value={Math.round(selectedObject.top || 0)}
                onChange={(e) => onUpdateProperty && onUpdateProperty("top", Number(e.target.value) || 0)}
              />
            </label>
          </div>

          <div className="arrange-rotate-row">
            <label className="inspector-field" style={{ flex: 1 }}>
              <span className="section-label">Angle (°)</span>
              <input
                type="number"
                className="inspector-input"
                value={Math.round(selectedObject.angle || 0)}
                onChange={(e) => onUpdateProperty && onUpdateProperty("angle", Number(e.target.value) || 0)}
              />
            </label>
            <button type="button" className="arrange-mini-btn" onClick={onFlipX} title="Flip Horizontal">
              <FlipHorizontal size={13} /> Flip H
            </button>
            <button type="button" className="arrange-mini-btn" onClick={onFlipY} title="Flip Vertical">
              <FlipVertical size={13} /> Flip V
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
