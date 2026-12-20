import React, { useState, useEffect, useRef } from "react";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Copy,
  Trash2,
  BringToFront,
  SendToBack,
  FlipHorizontal,
  FlipVertical,
  Palette,
  Layers,
  Sparkles,
  SlidersHorizontal,
  Type,
  Pipette,
  CaseUpper,
  SlidersVertical,
  Move,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Eye,
  RotateCcw,
  RotateCw,
  ScanText,
  ImagePlus,
  RefreshCw,
  Lock,
  Unlock,
  Link,
  Unlink,
  Sun,
  X
} from "lucide-react";
import { GOOGLE_FONTS } from "./utils/canvasUtils";

function CompactNumInput({ value, onCommit, min = -9999, max = 9999, title, className = "number-mini-input" }) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = (raw) => {
    const num = Number(raw);
    if (!Number.isFinite(num) || String(raw).trim() === "") {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, Math.round(num)));
    setDraft(String(clamped));
    if (clamped !== value) {
      onCommit(clamped);
    }
  };

  return (
    <input
      type="number"
      min={min}
      max={max}
      className={className}
      title={title}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => commit(draft)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          commit(draft);
          e.target.blur();
        } else if (e.key === "Escape") {
          setDraft(String(value));
          e.target.blur();
        }
      }}
    />
  );
}

export default function PropertiesBar({
  selectedObject,
  hasCanvasImage = false,
  onUpdateProperty,
  onDeleteSelected,
  onDuplicateSelected,
  onBringToFront,
  onSendToBack,
  onBringForward,
  onSendBackward,
  onAlignObject,
  onFlipX,
  onFlipY,
  onToggleLockSelected,
  canvasBackgroundColor,
  onChangeCanvasBg,
  onQuickAddText,
  onSwapShape,
  onQuickAddShape,
  onAddImageFile,
  onReplaceImageFile,
  onToggleImageRole,
  filterValues,
  onChangeImageColor,
  onChangeImageFilter,
  onOpenFilters,
  onTriggerRemoveBg,
  onGrabImageText,
  isTextEditMode = false,
  onStartCompare,
  onEndCompare,
  isComparingOriginal = false,
  onResetImageText,
  hasTextEdits = false,
  onDecomposeDesign
}) {
  const [showSpacingPopover, setShowSpacingPopover] = useState(false);
  const [showPositionPopover, setShowPositionPopover] = useState(false);
  const [lockAspectRatio, setLockAspectRatio] = useState(true);
  const positionPopoverRef = useRef(null);
  const spacingPopoverRef = useRef(null);
  const addImageInputRef = useRef(null);
  const replaceImageInputRef = useRef(null);

  const handleFileInput = (e, handler) => {
    const file = e.target.files?.[0];
    if (file && handler) {
      handler(file);
    }
    e.target.value = "";
  };

  // Close popovers on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        positionPopoverRef.current &&
        !positionPopoverRef.current.contains(e.target) &&
        !e.target.closest(".position-toggle-btn")
      ) {
        setShowPositionPopover(false);
      }
      if (
        spacingPopoverRef.current &&
        !spacingPopoverRef.current.contains(e.target) &&
        !e.target.closest(".spacing-toggle-btn")
      ) {
        setShowSpacingPopover(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Eyedropper API support
  const handlePickColor = async () => {
    if (window.EyeDropper) {
      try {
        const eyeDropper = new window.EyeDropper();
        const result = await eyeDropper.open();
        if (result?.sRGBHex) {
          onUpdateProperty("fill", result.sRGBHex);
        }
      } catch (err) {
        // User dismissed eyedropper
      }
    }
  };

  // Toggle uppercase / lowercase case
  const handleToggleCase = () => {
    if (!selectedObject?.text) return;
    const current = selectedObject.text;
    const isAllUpper = current === current.toUpperCase();
    const newText = isAllUpper
      ? current.toLowerCase().replace(/(^\w|\s\w)/g, (m) => m.toUpperCase())
      : current.toUpperCase();
    onUpdateProperty("text", newText);
  };

  if (!selectedObject) {
    // Default canvas background & quick action bar
    return (
      <div className="canva-properties-bar canvas-default-bar" data-img-guide="properties-bar">
        <div className="ribbon-cluster">
          <div className="ribbon-cluster-items">
            <span className="prop-label">BG Color</span>
            <div className="color-swatch-wrapper">
              <input
                type="color"
                className="color-swatch-input"
                value={canvasBackgroundColor || "#ffffff"}
                onChange={(e) => onChangeCanvasBg(e.target.value)}
                title="Canvas background color"
              />
              <span className="color-hex-text">{canvasBackgroundColor || "#ffffff"}</span>
            </div>
          </div>
          <div className="ribbon-cluster-title">Canvas</div>
        </div>

        <div className="ribbon-cluster">
          <div className="ribbon-cluster-items">
            <input
              ref={addImageInputRef}
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={(e) => handleFileInput(e, onAddImageFile)}
            />
            <button
              type="button"
              className="prop-btn quick-action"
              onClick={() => addImageInputRef.current?.click()}
              title="Upload & add a new image layer onto canvas"
            >
              <ImagePlus size={14} />
              <span>+ Add Image</span>
            </button>
            <button
              type="button"
              className="prop-btn quick-action"
              onClick={() => onQuickAddText("heading")}
            >
              + Add Heading
            </button>
            <button
              type="button"
              className="prop-btn quick-action"
              onClick={() => onQuickAddShape("rect")}
            >
              + Rectangle
            </button>
            <button
              type="button"
              className="prop-btn quick-action"
              onClick={() => onQuickAddShape("circle")}
            >
              + Circle
            </button>
          </div>
          <div className="ribbon-cluster-title">Quick Insert</div>
        </div>

        {hasCanvasImage && (
          <div className="ribbon-cluster">
            <div className="ribbon-cluster-items">
              <button
                type="button"
                className={`prop-btn action-chip ai-highlight ${isTextEditMode ? "active-glow" : ""}`}
                onClick={onGrabImageText}
                title="Detect and edit text inside your image"
              >
                <ScanText size={14} />
                <span>{isTextEditMode ? "Edit Text" : "Edit Image Text"}</span>
              </button>
              <button
                type="button"
                className="prop-btn action-chip"
                onClick={onOpenFilters}
                title="Adjust photo brightness, contrast, filters"
              >
                <SlidersHorizontal size={14} />
                <span>Adjust Image</span>
              </button>
              <button
                type="button"
                className="prop-btn action-chip ai-highlight"
                onClick={onTriggerRemoveBg}
                title="Remove image background"
              >
                <Sparkles size={14} />
                <span>Remove BG</span>
              </button>
            </div>
            <div className="ribbon-cluster-title">AI Quick Tools</div>
          </div>
        )}
      </div>
    );
  }

  const isText = selectedObject.type === "textbox" || selectedObject.type === "text";
  const isImage = selectedObject.type === "image" || selectedObject.type === "fabricImage";
  const isShape = !isText && !isImage;
  const isLocked = !selectedObject.selectable && !selectedObject.evented;

  const curW = Math.max(1, Math.round((selectedObject.width || 0) * (selectedObject.scaleX || 1)));
  const curH = Math.max(1, Math.round((selectedObject.height || 0) * (selectedObject.scaleY || 1)));
  const curX = Math.round(selectedObject.left || 0);
  const curY = Math.round(selectedObject.top || 0);
  const curAngle = Math.round(selectedObject.angle || 0);

  const imgFilters = selectedObject.aieditoFilterValues || filterValues || {};
  const activeTintColor = imgFilters.tintColor || "#6366f1";
  const activeTintAmount = Number(imgFilters.tintAmount || 0);
  const activeBrightness = Number(imgFilters.brightness || 0);

  const handleResizeWidth = (newW) => {
    const safeW = Math.max(5, newW);
    if (lockAspectRatio && curW > 0 && curH > 0) {
      const ratio = curH / curW;
      onUpdateProperty("scaledWidth", safeW);
      onUpdateProperty("scaledHeight", Math.max(5, Math.round(safeW * ratio)));
    } else {
      onUpdateProperty("scaledWidth", safeW);
    }
  };

  const handleResizeHeight = (newH) => {
    const safeH = Math.max(5, newH);
    if (lockAspectRatio && curW > 0 && curH > 0) {
      const ratio = curW / curH;
      onUpdateProperty("scaledHeight", safeH);
      onUpdateProperty("scaledWidth", Math.max(5, Math.round(safeH * ratio)));
    } else {
      onUpdateProperty("scaledHeight", safeH);
    }
  };

  return (
    <div className={`canva-properties-bar active-object-bar ${isImage ? "image-tools" : isText ? "text-tools" : "shape-tools"}`} data-img-guide="properties-bar">
      <input
        ref={addImageInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => handleFileInput(e, onAddImageFile)}
      />
      <input
        ref={replaceImageInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => handleFileInput(e, onReplaceImageFile)}
      />
      {/* 1. TEXT PROPERTIES */}
      {isText && (
        <>
          <div className="ribbon-cluster">
            <div className="ribbon-cluster-items">
              <select
                className="font-family-select"
                value={selectedObject.fontFamily || "Montserrat"}
                onChange={(e) => onUpdateProperty("fontFamily", e.target.value)}
                title="Font Family"
              >
                {GOOGLE_FONTS.map((font) => (
                  <option key={font} value={font} style={{ fontFamily: font }}>
                    {font}
                  </option>
                ))}
              </select>

              <select
                className="font-weight-select"
                value={String(selectedObject.fontWeight || "700")}
                onChange={(e) => onUpdateProperty("fontWeight", e.target.value)}
                title="Font Weight"
              >
                <option value="300">Light</option>
                <option value="400">Regular</option>
                <option value="500">Medium</option>
                <option value="600">SemiBold</option>
                <option value="700">Bold</option>
                <option value="800">ExtraBold</option>
                <option value="900">Black</option>
              </select>

              <div className="font-size-stepper">
                <button
                  type="button"
                  className="step-btn"
                  onClick={() =>
                    onUpdateProperty(
                      "fontSize",
                      Math.max(6, (Number(selectedObject.fontSize) || 24) - 2)
                    )
                  }
                >
                  -
                </button>
                <input
                  type="number"
                  className="font-size-input"
                  min="6"
                  max="300"
                  value={Math.round(selectedObject.fontSize || 24)}
                  onChange={(e) =>
                    onUpdateProperty("fontSize", Number(e.target.value) || 24)
                  }
                />
                <button
                  type="button"
                  className="step-btn"
                  onClick={() =>
                    onUpdateProperty(
                      "fontSize",
                      Math.min(300, (Number(selectedObject.fontSize) || 24) + 2)
                    )
                  }
                >
                  +
                </button>
              </div>
            </div>
            <div className="ribbon-cluster-title">Font</div>
          </div>

          {/* Text Color & Style */}
          <div className="ribbon-cluster">
            <div className="ribbon-cluster-items">
              <div className="color-swatch-wrapper" title="Text Color">
                <input
                  type="color"
                  className="color-swatch-input"
                  value={typeof selectedObject.fill === "string" ? selectedObject.fill : "#000000"}
                  onChange={(e) => onUpdateProperty("fill", e.target.value)}
                />
              </div>

              {window.EyeDropper && (
                <button
                  type="button"
                  className="prop-btn"
                  onClick={handlePickColor}
                  title="Eyedropper: Pick color from canvas"
                >
                  <Pipette size={15} />
                </button>
              )}

              <button
                type="button"
                className={`prop-btn ${
                  ["bold", "700", "800", "900"].includes(String(selectedObject.fontWeight)) ? "active" : ""
                }`}
                onClick={() => {
                  const isCurrentlyBold = ["bold", "700", "800", "900"].includes(
                    String(selectedObject.fontWeight)
                  );
                  onUpdateProperty("fontWeight", isCurrentlyBold ? "400" : "700");
                }}
                title="Bold (Ctrl+B)"
              >
                <Bold size={16} />
              </button>

              <button
                type="button"
                className={`prop-btn ${selectedObject.fontStyle === "italic" ? "active" : ""}`}
                onClick={() =>
                  onUpdateProperty(
                    "fontStyle",
                    selectedObject.fontStyle === "italic" ? "normal" : "italic"
                  )
                }
                title="Italic (Ctrl+I)"
              >
                <Italic size={16} />
              </button>

              <button
                type="button"
                className={`prop-btn ${selectedObject.underline ? "active" : ""}`}
                onClick={() => onUpdateProperty("underline", !selectedObject.underline)}
                title="Underline (Ctrl+U)"
              >
                <Underline size={16} />
              </button>

              <button
                type="button"
                className={`prop-btn ${selectedObject.linethrough ? "active" : ""}`}
                onClick={() => onUpdateProperty("linethrough", !selectedObject.linethrough)}
                title="Strikethrough"
              >
                <Strikethrough size={16} />
              </button>

              <button
                type="button"
                className="prop-btn"
                onClick={handleToggleCase}
                title="Uppercase / Lowercase Toggle (aA)"
              >
                <CaseUpper size={16} />
              </button>
            </div>
            <div className="ribbon-cluster-title">Style</div>
          </div>

          {/* Alignment */}
          <div className="ribbon-cluster">
            <div className="ribbon-cluster-items">
              <button
                type="button"
                className={`prop-btn ${selectedObject.textAlign === "left" ? "active" : ""}`}
                onClick={() => onUpdateProperty("textAlign", "left")}
                title="Align Left"
              >
                <AlignLeft size={16} />
              </button>
              <button
                type="button"
                className={`prop-btn ${selectedObject.textAlign === "center" ? "active" : ""}`}
                onClick={() => onUpdateProperty("textAlign", "center")}
                title="Align Center"
              >
                <AlignCenter size={16} />
              </button>
              <button
                type="button"
                className={`prop-btn ${selectedObject.textAlign === "right" ? "active" : ""}`}
                onClick={() => onUpdateProperty("textAlign", "right")}
                title="Align Right"
              >
                <AlignRight size={16} />
              </button>
              <button
                type="button"
                className={`prop-btn ${selectedObject.textAlign === "justify" ? "active" : ""}`}
                onClick={() => onUpdateProperty("textAlign", "justify")}
                title="Justify"
              >
                <AlignJustify size={16} />
              </button>

              {/* Typography Spacing Popover */}
              <div className="relative-popover-anchor">
                <button
                  type="button"
                  className={`prop-btn spacing-toggle-btn ${showSpacingPopover ? "active" : ""}`}
                  onClick={() => setShowSpacingPopover(!showSpacingPopover)}
                  title="Letter & Line Spacing"
                >
                  <SlidersVertical size={16} />
                </button>

                {showSpacingPopover && (
                  <div className="canva-mini-popover spacing-popover" ref={spacingPopoverRef}>
                    <div className="popover-row">
                      <span className="popover-label">Letter Spacing</span>
                      <input
                        type="range"
                        min="-50"
                        max="300"
                        step="5"
                        value={selectedObject.charSpacing || 0}
                        onChange={(e) => onUpdateProperty("charSpacing", Number(e.target.value) || 0)}
                      />
                      <span className="popover-val">{selectedObject.charSpacing || 0}</span>
                    </div>

                    <div className="popover-row">
                      <span className="popover-label">Line Spacing</span>
                      <input
                        type="range"
                        min="0.8"
                        max="2.5"
                        step="0.05"
                        value={selectedObject.lineHeight || 1.15}
                        onChange={(e) => onUpdateProperty("lineHeight", parseFloat(e.target.value) || 1.15)}
                      />
                      <span className="popover-val">
                        {(selectedObject.lineHeight || 1.15).toFixed(2)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {hasTextEdits && (
                <>
                  <button
                    type="button"
                    className={`prop-btn action-chip compare-chip ${isComparingOriginal ? "active-comparing" : ""}`}
                    onMouseDown={onStartCompare}
                    onMouseUp={onEndCompare}
                    onMouseLeave={onEndCompare}
                    onTouchStart={onStartCompare}
                    onTouchEnd={onEndCompare}
                    title="Hold to view the untouched original background & text"
                  >
                    <Eye size={15} />
                    <span>Compare</span>
                  </button>
                  <button
                    type="button"
                    className="prop-btn action-chip reset-chip"
                    onClick={onResetImageText}
                    title="Reset all image text back to original"
                  >
                    <RotateCcw size={15} />
                    <span>Reset</span>
                  </button>
                </>
              )}
            </div>
            <div className="ribbon-cluster-title">Paragraph</div>
          </div>
        </>
      )}

      {/* 2. SHAPE PROPERTIES */}
      {isShape && (
        <div className="ribbon-cluster">
          <div className="ribbon-cluster-items">
            {["rect","circle"].includes(selectedObject.type) && (
              <button type="button" className="prop-btn action-chip" onClick={onSwapShape}>
                {selectedObject.type === "circle" ? "To rectangle" : "To circle"}
              </button>
            )}
            <div className="color-swatch-wrapper" title="Fill Color">
              <span className="prop-micro-label">Fill</span>
              <input
                type="color"
                className="color-swatch-input"
                value={typeof selectedObject.fill === "string" ? selectedObject.fill : "#6366f1"}
                onChange={(e) => onUpdateProperty("fill", e.target.value)}
              />
            </div>

            {window.EyeDropper && (
              <button
                type="button"
                className="prop-btn"
                onClick={handlePickColor}
                title="Eyedropper: Pick color from canvas"
              >
                <Pipette size={15} />
              </button>
            )}

            <div className="color-swatch-wrapper" title="Border / Stroke Color">
              <span className="prop-micro-label">Border</span>
              <input
                type="color"
                className="color-swatch-input"
                value={selectedObject.stroke || "#000000"}
                onChange={(e) => onUpdateProperty("stroke", e.target.value)}
              />
            </div>

            <div className="stroke-width-group" title="Border Width">
              <span className="prop-micro-label">Width</span>
              <input
                type="number"
                min="0"
                max="50"
                className="number-mini-input"
                value={selectedObject.strokeWidth || 0}
                onChange={(e) => onUpdateProperty("strokeWidth", Number(e.target.value) || 0)}
              />
            </div>

            {selectedObject.type === "rect" && (
              <div className="stroke-width-group" title="Corner Rounding">
                <span className="prop-micro-label">Radius</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  className="number-mini-input"
                  value={selectedObject.rx || 0}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 0;
                    onUpdateProperty("rx", val);
                    onUpdateProperty("ry", val);
                  }}
                />
              </div>
            )}
          </div>
          <div className="ribbon-cluster-title">Shape Style</div>
        </div>
      )}

      {/* 3. IMAGE PROPERTIES */}
      {isImage && (
        <>
          <div className="ribbon-cluster">
            <div className="ribbon-cluster-items">
              <button
                type="button"
                className="prop-btn action-chip ai-highlight decompose-chip"
                onClick={onDecomposeDesign}
                title="Separate flattened image into independent editable text, graphics, and background layers"
              >
                <Sparkles size={14} />
                <span>Separate</span>
              </button>

              <button
                type="button"
                className={`prop-btn action-chip ai-highlight ${isTextEditMode ? "active-glow" : ""}`}
                onClick={onGrabImageText}
                title="Scan text and graphics for editing"
              >
                <Type size={14} />
                <span>Edit Text</span>
              </button>

              <button
                type="button"
                className="prop-btn action-chip ai-highlight"
                onClick={onTriggerRemoveBg}
                title="Remove Background using AI"
              >
                <Sparkles size={14} />
                <span>Remove BG</span>
              </button>

              <button
                type="button"
                className={`prop-btn action-chip compare-chip ${isComparingOriginal ? "active-comparing" : ""}`}
                onMouseDown={onStartCompare}
                onMouseUp={onEndCompare}
                onMouseLeave={onEndCompare}
                onTouchStart={onStartCompare}
                onTouchEnd={onEndCompare}
                disabled={!hasTextEdits}
                title={hasTextEdits ? "Hold down to view untouched original image" : "Edit some text first to compare with original"}
              >
                <Eye size={14} />
                <span>Compare</span>
              </button>

              <button
                type="button"
                className="prop-btn action-chip reset-chip"
                onClick={onResetImageText}
                disabled={!hasTextEdits}
                title={hasTextEdits ? "Reset image back to pristine original (discards text edits)" : "No text edits to reset"}
              >
                <RotateCcw size={14} />
                <span>Reset</span>
              </button>
            </div>
            <div className="ribbon-cluster-title">AI Tools</div>
          </div>

          <div className="ribbon-cluster">
            <div className="ribbon-cluster-items">
              <button
                type="button"
                className="prop-btn action-chip"
                onClick={onOpenFilters}
                title="Adjust photo filters & colors"
              >
                <SlidersHorizontal size={14} />
                <span>Filters</span>
              </button>

              <div className="prop-inline-box" title="Change Object Color / Tint">
                <span className="prop-micro-label">Color</span>
                <input
                  type="color"
                  className="color-swatch-input mini"
                  value={activeTintColor}
                  onChange={(e) => onChangeImageColor && onChangeImageColor(e.target.value)}
                  title="Pick tint color for this object"
                />
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  className="opacity-slider compact"
                  value={activeTintAmount}
                  onChange={(e) => onChangeImageFilter && onChangeImageFilter("tintAmount", parseFloat(e.target.value))}
                  title={`Color tint strength: ${Math.round(activeTintAmount * 100)}%`}
                />
                {activeTintAmount > 0 && (
                  <button
                    type="button"
                    className="prop-clear-mini-btn"
                    onClick={() => onChangeImageFilter && onChangeImageFilter("tintAmount", 0)}
                    title="Reset color tint"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              <div className="prop-inline-box" title="Object Brightness">
                <Sun size={13} className="prop-micro-icon" />
                <input
                  type="range"
                  min="-0.6"
                  max="0.6"
                  step="0.05"
                  className="opacity-slider compact"
                  value={activeBrightness}
                  onChange={(e) => onChangeImageFilter && onChangeImageFilter("brightness", parseFloat(e.target.value))}
                  title={`Brightness: ${Math.round(activeBrightness * 100)}%`}
                />
              </div>

              <button
                type="button"
                className="prop-btn action-chip"
                onClick={() => replaceImageInputRef.current?.click()}
                title="Replace selected image/logo in place (keeps size & position)"
              >
                <RefreshCw size={14} />
                <span>Replace</span>
              </button>

              <button
                type="button"
                className="prop-btn action-chip"
                onClick={() => addImageInputRef.current?.click()}
                title="Add another image onto the canvas"
              >
                <ImagePlus size={14} />
                <span>+ Image</span>
              </button>

              {onToggleImageRole && (
                <button
                  type="button"
                  className={`prop-btn action-chip ${selectedObject.aieditoRole === "background" ? "active" : ""}`}
                  onClick={onToggleImageRole}
                  title={
                    selectedObject.aieditoRole === "background"
                      ? "Currently acting as Background Image (editable). Click to switch to normal Object Layer."
                      : "Set this image as Canvas Background (keeps all existing objects on top & stays editable)"
                  }
                >
                  <Layers size={14} />
                  <span>{selectedObject.aieditoRole === "background" ? "As Object" : "As BG"}</span>
                </button>
              )}
            </div>
            <div className="ribbon-cluster-title">Color &amp; Media</div>
          </div>
        </>
      )}

      {!isImage && (
        <div className="ribbon-cluster">
          <div className="ribbon-cluster-items">
            <button
              type="button"
              className="prop-btn action-chip"
              onClick={() => addImageInputRef.current?.click()}
              title="Insert a new image onto the canvas"
            >
              <ImagePlus size={14} />
              <span>+ Add Image</span>
            </button>
          </div>
          <div className="ribbon-cluster-title">Insert</div>
        </div>
      )}

      {/* 4. COMMON OBJECT TRANSFORM & ARRANGE CLUSTERS */}
      <div className="ribbon-cluster">
        <div className="ribbon-cluster-items">
          {/* Resize W x H */}
          <div className="prop-transform-pair" title="Resize Object (Width × Height px)">
            <span className="prop-micro-label">W</span>
            <CompactNumInput
              value={curW}
              min={5}
              max={4000}
              className="number-mini-input dim"
              title="Width (px)"
              onCommit={handleResizeWidth}
            />
            <button
              type="button"
              className={`prop-lock-ratio-btn ${lockAspectRatio ? "active" : ""}`}
              onClick={() => setLockAspectRatio(!lockAspectRatio)}
              title={lockAspectRatio ? "Proportional resize ON (click to unlock aspect ratio)" : "Proportional resize OFF"}
            >
              {lockAspectRatio ? <Link size={12} /> : <Unlink size={12} />}
            </button>
            <span className="prop-micro-label">H</span>
            <CompactNumInput
              value={curH}
              min={5}
              max={4000}
              className="number-mini-input dim"
              title="Height (px)"
              onCommit={handleResizeHeight}
            />
          </div>

          {/* Move X, Y */}
          <div className="prop-transform-pair" title="Move Object Position (X, Y px)">
            <span className="prop-micro-label">X</span>
            <CompactNumInput
              value={curX}
              min={-2000}
              max={4000}
              className="number-mini-input dim"
              title="Horizontal X position (px)"
              onCommit={(val) => onUpdateProperty("left", val)}
            />
            <span className="prop-micro-label">Y</span>
            <CompactNumInput
              value={curY}
              min={-2000}
              max={4000}
              className="number-mini-input dim"
              title="Vertical Y position (px)"
              onCommit={(val) => onUpdateProperty("top", val)}
            />
          </div>

          {/* Rotate */}
          <div className="prop-transform-pair" title="Rotation Angle (°)">
            <span className="prop-micro-label">Rot</span>
            <CompactNumInput
              value={curAngle}
              min={-360}
              max={360}
              className="number-mini-input dim-sm"
              title="Rotation angle in degrees"
              onCommit={(val) => onUpdateProperty("angle", val)}
            />
            <button
              type="button"
              className="prop-btn mini-icon-btn"
              onClick={() => onUpdateProperty("angle", (curAngle + 90) % 360)}
              title="Rotate +90°"
            >
              <RotateCw size={14} />
            </button>
          </div>

          {/* Position Popover */}
          <div className="relative-popover-anchor">
            <button
              type="button"
              className={`prop-btn action-chip position-toggle-btn ${showPositionPopover ? "active" : ""}`}
              onClick={() => setShowPositionPopover(!showPositionPopover)}
              title="Align, Nudge & Layer Position"
            >
              <Move size={14} />
              <span>Position</span>
            </button>

            {showPositionPopover && (
              <div className="canva-mini-popover position-popover" ref={positionPopoverRef}>
                <div className="position-section">
                  <span className="position-section-title">Nudge Move (10px)</span>
                  <div className="position-nudge-row">
                    <button type="button" onClick={() => onUpdateProperty("left", curX - 10)} title="Move Left 10px">
                      <ArrowLeft size={13} />
                    </button>
                    <button type="button" onClick={() => onUpdateProperty("top", curY - 10)} title="Move Up 10px">
                      <ArrowUp size={13} />
                    </button>
                    <button type="button" onClick={() => onUpdateProperty("top", curY + 10)} title="Move Down 10px">
                      <ArrowDown size={13} />
                    </button>
                    <button type="button" onClick={() => onUpdateProperty("left", curX + 10)} title="Move Right 10px">
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>

                <div className="position-section">
                  <span className="position-section-title">Align to Page</span>
                  <div className="position-grid">
                    <button type="button" onClick={() => onAlignObject && onAlignObject("top")}>
                      ⬆ Top
                    </button>
                    <button type="button" onClick={() => onAlignObject && onAlignObject("middle")}>
                      ↕ Middle
                    </button>
                    <button type="button" onClick={() => onAlignObject && onAlignObject("bottom")}>
                      ⬇ Bottom
                    </button>
                    <button type="button" onClick={() => onAlignObject && onAlignObject("left")}>
                      ⬅ Left
                    </button>
                    <button type="button" onClick={() => onAlignObject && onAlignObject("center")}>
                      ↔ Center
                    </button>
                    <button type="button" onClick={() => onAlignObject && onAlignObject("right")}>
                      ➡ Right
                    </button>
                  </div>
                </div>

                <div className="position-section">
                  <span className="position-section-title">Layer Ordering</span>
                  <div className="position-grid">
                    <button type="button" onClick={onBringForward}>
                      Forward
                    </button>
                    <button type="button" onClick={onSendBackward}>
                      Backward
                    </button>
                    <button type="button" onClick={onBringToFront}>
                      To Front
                    </button>
                    <button type="button" onClick={onSendToBack}>
                      To Back
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="ribbon-cluster-title">Size &amp; Position</div>
      </div>

      <div className="ribbon-cluster last">
        <div className="ribbon-cluster-items">
          {/* Opacity */}
          <div className="opacity-slider-group" title="Opacity">
            <span className="prop-micro-label">Opacity</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              className="opacity-slider"
              value={selectedObject.opacity ?? 1}
              onChange={(e) => onUpdateProperty("opacity", parseFloat(e.target.value))}
            />
            <span className="opacity-val">
              {Math.round((selectedObject.opacity ?? 1) * 100)}%
            </span>
          </div>

          {!isText && (
            <button
              type="button"
              className={`prop-btn action-chip ${selectedObject.shadow ? "active" : ""}`}
              onClick={() => onUpdateProperty("toggleShadow", !selectedObject.shadow)}
              title="Toggle Drop Shadow"
            >
              Shadow
            </button>
          )}

          <button
            type="button"
            className={`prop-btn ${isLocked ? "active" : ""}`}
            onClick={onToggleLockSelected}
            title={isLocked ? "Unlock Object" : "Lock Object Position & Size (unlock later in Layers tab)"}
          >
            {isLocked ? <Lock size={15} /> : <Unlock size={15} />}
          </button>

          <button
            type="button"
            className="prop-btn"
            onClick={onFlipX}
            title="Flip Horizontally"
          >
            <FlipHorizontal size={16} />
          </button>

          <button
            type="button"
            className="prop-btn"
            onClick={onFlipY}
            title="Flip Vertically"
          >
            <FlipVertical size={16} />
          </button>

          <button
            type="button"
            className="prop-btn"
            onClick={onDuplicateSelected}
            title="Duplicate Element (Ctrl+D)"
          >
            <Copy size={16} />
          </button>

          <button
            type="button"
            className="prop-btn delete-prop-btn"
            onClick={onDeleteSelected}
            title="Delete Element (Del / Backspace)"
          >
            <Trash2 size={16} />
          </button>
        </div>
        <div className="ribbon-cluster-title">Arrange</div>
      </div>
    </div>
  );
}
