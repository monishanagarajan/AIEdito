import React from "react";
import {
  Crop,
  Maximize,
  Minimize2,
  Sparkles,
  Check,
  X,
  RotateCw,
  FlipHorizontal,
  FlipVertical
} from "lucide-react";

const IG_RATIOS = [
  { id: "ig-square", label: "IG Square", ratio: "1:1", width: 1080, height: 1080 },
  { id: "ig-portrait", label: "IG Portrait", ratio: "4:5", width: 1080, height: 1350 },
  { id: "ig-story", label: "IG Story / Reel", ratio: "9:16", width: 1080, height: 1920 },
  { id: "ig-wide", label: "Landscape", ratio: "16:9", width: 1920, height: 1080 }
];

export default function CropPanel({
  dimensions,
  hasCanvasImage,
  isCropping,
  cropAspect,
  onStartCrop,
  onApplyCrop,
  onCancelCrop,
  onChangeCropAspect,
  onResizeForInstagram,
  onFitPhotoMode,
  onRotate90,
  onFlipX,
  onFlipY
}) {
  return (
    <div className="panel-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <Crop size={18} className="panel-icon" />
          <h3>Instagram Crop &amp; Frame</h3>
        </div>
        <p className="panel-description">
          Resize to Instagram ratios, crop your photo directly on the canvas, or add a blurred backdrop fit.
        </p>
      </div>

      {/* 1. INSTAGRAM ASPECT RATIOS */}
      <div className="panel-section-divider">
        <span>Instagram Ratios ({dimensions.width} × {dimensions.height})</span>
      </div>

      <div className="crop-ratio-grid">
        {IG_RATIOS.map((p) => {
          const isCurrent = dimensions.width === p.width && dimensions.height === p.height;
          return (
            <button
              key={p.id}
              type="button"
              className={`crop-ratio-card ${isCurrent ? "active" : ""}`}
              onClick={() => onResizeForInstagram(p.width, p.height)}
            >
              <span className="crop-ratio-badge">{p.ratio}</span>
              <span className="crop-ratio-name">{p.label}</span>
              <small>{p.width}×{p.height}</small>
            </button>
          );
        })}
      </div>

      {/* 2. SMART PHOTO FRAMING */}
      {hasCanvasImage && (
        <>
          <div className="panel-section-divider">
            <span>Photo Frame Fit</span>
          </div>

          <div className="crop-fit-row">
            <button
              type="button"
              className="ai-secondary-btn"
              onClick={() => onFitPhotoMode("cover")}
              title="Scale photo to fill the entire frame"
            >
              <Maximize size={13} /> Fill Frame
            </button>
            <button
              type="button"
              className="ai-secondary-btn"
              onClick={() => onFitPhotoMode("contain")}
              title="Fit whole photo inside without cropping"
            >
              <Minimize2 size={13} /> Fit Inside
            </button>
            <button
              type="button"
              className="ai-primary-btn"
              onClick={() => onFitPhotoMode("blur-bg")}
              title="Classic Instagram look: blurred photo behind sharp image"
            >
              <Sparkles size={14} /> Blur Backdrop Fit
            </button>
          </div>
        </>
      )}

      {/* 3. INTERACTIVE IMAGE CROPPER */}
      <div className="panel-section-divider">
        <span>Interactive Crop</span>
      </div>

      {!hasCanvasImage ? (
        <div className="panel-notice-box">
          <p>👉 Add or upload a photo first to crop it on the canvas.</p>
        </div>
      ) : (
        <div className="ai-tool-card">
          <div className="category-pills">
            {["free", "1:1", "4:5", "9:16", "16:9"].map((asp) => (
              <button
                key={asp}
                type="button"
                className={`pill-btn ${cropAspect === asp ? "active" : ""}`}
                onClick={() => onChangeCropAspect(asp)}
              >
                {asp === "free" ? "Freeform" : asp}
              </button>
            ))}
          </div>

          {!isCropping ? (
            <button type="button" className="ai-primary-btn" onClick={onStartCrop}>
              <Crop size={14} />
              <span>Start Crop Selection</span>
            </button>
          ) : (
            <div className="sig-action-row">
              <button type="button" className="clear-mask-btn" onClick={onCancelCrop}>
                <X size={13} />
                <span>Cancel</span>
              </button>
              <button type="button" className="ai-primary-btn" onClick={onApplyCrop}>
                <Check size={14} />
                <span>Apply Crop</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* 4. ROTATE & FLIP */}
      {hasCanvasImage && (
        <>
          <div className="panel-section-divider">
            <span>Rotate &amp; Flip</span>
          </div>
          <div className="crop-transform-row">
            <button type="button" className="ai-secondary-btn" onClick={() => onRotate90(-90)}>
              ↺ -90°
            </button>
            <button type="button" className="ai-secondary-btn" onClick={() => onRotate90(90)}>
              <RotateCw size={13} /> +90°
            </button>
            <button type="button" className="ai-secondary-btn" onClick={onFlipX}>
              <FlipHorizontal size={13} /> Flip H
            </button>
            <button type="button" className="ai-secondary-btn" onClick={onFlipY}>
              <FlipVertical size={13} /> Flip V
            </button>
          </div>
        </>
      )}
    </div>
  );
}
