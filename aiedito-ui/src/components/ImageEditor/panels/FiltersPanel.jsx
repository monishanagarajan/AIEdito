import React from "react";
import { SlidersHorizontal, RotateCcw, Sparkles } from "lucide-react";

export const FILTER_PRESETS = [
  { id: "normal", name: "Normal", adjustments: { brightness: 0, contrast: 0, saturation: 0, vibrance: 0, blur: 0, hue: 0, noise: 0, cornerRadius: 0, grayscale: false, sepia: false, invert: false } },
  { id: "clarendon", name: "Clarendon", adjustments: { brightness: 0.04, contrast: 0.25, saturation: 0.28, vibrance: 0.2, blur: 0, hue: -0.02, noise: 0, cornerRadius: 0, grayscale: false, sepia: false, invert: false } },
  { id: "juno", name: "Juno", adjustments: { brightness: 0.06, contrast: 0.18, saturation: 0.35, vibrance: 0.3, blur: 0, hue: 0.04, noise: 0, cornerRadius: 0, grayscale: false, sepia: false, invert: false } },
  { id: "lark", name: "Lark", adjustments: { brightness: 0.12, contrast: -0.05, saturation: 0.15, vibrance: 0.15, blur: 0, hue: -0.04, noise: 0, cornerRadius: 0, grayscale: false, sepia: false, invert: false } },
  { id: "gingham", name: "Gingham", adjustments: { brightness: 0.08, contrast: -0.15, saturation: -0.18, vibrance: 0, blur: 0, hue: 0.03, noise: 0, cornerRadius: 0, grayscale: false, sepia: false, invert: false } },
  { id: "vintage", name: "Vintage", adjustments: { brightness: 0.05, contrast: 0.15, saturation: -0.1, vibrance: 0, blur: 0, hue: 0.05, noise: 12, cornerRadius: 0, grayscale: false, sepia: true, invert: false } },
  { id: "warm", name: "Warm Sun", adjustments: { brightness: 0.08, contrast: 0.1, saturation: 0.25, vibrance: 0.2, blur: 0, hue: 0.05, noise: 0, cornerRadius: 0, grayscale: false, sepia: false, invert: false } },
  { id: "cinematic", name: "Cinematic", adjustments: { brightness: 0.02, contrast: 0.3, saturation: 0.15, vibrance: 0.1, blur: 0, hue: -0.05, noise: 0, cornerRadius: 0, grayscale: false, sepia: false, invert: false } },
  { id: "dramatic", name: "Dramatic", adjustments: { brightness: -0.05, contrast: 0.45, saturation: -0.2, vibrance: 0, blur: 0, hue: 0, noise: 0, cornerRadius: 0, grayscale: false, sepia: false, invert: false } },
  { id: "bw", name: "Moon B&W", adjustments: { brightness: 0.05, contrast: 0.28, saturation: 0, vibrance: 0, blur: 0, hue: 0, noise: 0, cornerRadius: 0, grayscale: true, sepia: false, invert: false } },
  { id: "soft", name: "Soft Glow", adjustments: { brightness: 0.1, contrast: -0.1, saturation: 0.1, vibrance: 0.1, blur: 0.08, hue: 0, noise: 0, cornerRadius: 0, grayscale: false, sepia: false, invert: false } }
];

export default function FiltersPanel({
  selectedObject,
  hasCanvasImage = false,
  filterValues,
  onChangeFilter,
  onApplyPreset,
  onResetFilters
}) {
  const isImageSelected =
    selectedObject && (selectedObject.type === "image" || selectedObject.type === "fabricImage");
  const hasTargetImage = hasCanvasImage || isImageSelected;
  const targetLabel = isImageSelected
    ? (selectedObject.aieditoName || "Selected Image Layer")
    : "Canvas Image";

  return (
    <div className="panel-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <SlidersHorizontal size={18} className="panel-icon" />
          <h3>Image &amp; Object Color</h3>
        </div>
        <p className="panel-description">
          Adjust brightness, color tint, filters, and corner rounding for <strong>{targetLabel}</strong>.
        </p>
      </div>

      {!hasTargetImage ? (
        <div className="panel-notice-box">
          <p>👉 Upload or add an image to the canvas to adjust its lighting and filters.</p>
        </div>
      ) : (
        <>
          <div className="filter-presets-section">
            <div className="section-label-row">
              <span className="section-label">Style Presets</span>
              <button
                type="button"
                className="reset-all-btn"
                onClick={onResetFilters}
                title="Reset all adjustments to default"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            </div>

            <div className="filter-presets-grid">
              {FILTER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="preset-chip-btn"
                  onClick={() => onApplyPreset(preset.adjustments)}
                >
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="panel-section-divider">
            <span>Manual Adjustments</span>
          </div>

          <div className="adjustment-sliders-list">
            {/* Brightness */}
            <div className="slider-control-group">
              <div className="slider-header">
                <span>Brightness</span>
                <span className="slider-val">
                  {Math.round((filterValues.brightness || 0) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="-1"
                max="1"
                step="0.02"
                value={filterValues.brightness || 0}
                onChange={(e) => onChangeFilter("brightness", parseFloat(e.target.value))}
              />
            </div>

            {/* Contrast */}
            <div className="slider-control-group">
              <div className="slider-header">
                <span>Contrast</span>
                <span className="slider-val">
                  {Math.round((filterValues.contrast || 0) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="-1"
                max="1"
                step="0.02"
                value={filterValues.contrast || 0}
                onChange={(e) => onChangeFilter("contrast", parseFloat(e.target.value))}
              />
            </div>

            {/* Saturation */}
            <div className="slider-control-group">
              <div className="slider-header">
                <span>Saturation</span>
                <span className="slider-val">
                  {Math.round((filterValues.saturation || 0) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="-1"
                max="1"
                step="0.02"
                value={filterValues.saturation || 0}
                onChange={(e) => onChangeFilter("saturation", parseFloat(e.target.value))}
              />
            </div>

            {/* Vibrance */}
            <div className="slider-control-group">
              <div className="slider-header">
                <span>Vibrance</span>
                <span className="slider-val">
                  {Math.round((filterValues.vibrance || 0) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="-1"
                max="1"
                step="0.02"
                value={filterValues.vibrance || 0}
                onChange={(e) => onChangeFilter("vibrance", parseFloat(e.target.value))}
              />
            </div>

            {/* Per-Object Color Tint / Recolor (Logos, Symbols, Signatures, Cutouts) */}
            <div className="inspector-row-between">
              <span className="section-label">Object Color Tint</span>
              <div className="inspector-inline-controls">
                <input
                  type="color"
                  className="color-swatch-input"
                  value={filterValues.tintColor || "#6366f1"}
                  onChange={(e) => onChangeFilter("tintColor", e.target.value)}
                  title="Pick object tint color"
                />
                <span className="slider-val">{Math.round((filterValues.tintAmount || 0) * 100)}%</span>
              </div>
            </div>
            <div className="slider-control-group">
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={filterValues.tintAmount || 0}
                onChange={(e) => onChangeFilter("tintAmount", parseFloat(e.target.value))}
                title="Adjust color tint strength on selected logo/symbol/object"
              />
            </div>

            {/* Rounded Photo Corners */}
            <div className="slider-control-group">
              <div className="slider-header">
                <span>Rounded Corners</span>
                <span className="slider-val">
                  {Math.round(filterValues.cornerRadius || 0)}px
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="120"
                step="2"
                value={filterValues.cornerRadius || 0}
                onChange={(e) => onChangeFilter("cornerRadius", Number(e.target.value))}
              />
            </div>

            {/* Film Grain / Noise */}
            <div className="slider-control-group">
              <div className="slider-header">
                <span>Film Grain</span>
                <span className="slider-val">
                  {Math.round(filterValues.noise || 0)}
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="80"
                step="2"
                value={filterValues.noise || 0}
                onChange={(e) => onChangeFilter("noise", Number(e.target.value))}
              />
            </div>

            {/* Blur */}
            <div className="slider-control-group">
              <div className="slider-header">
                <span>Blur</span>
                <span className="slider-val">
                  {Math.round((filterValues.blur || 0) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.02"
                value={filterValues.blur || 0}
                onChange={(e) => onChangeFilter("blur", parseFloat(e.target.value))}
              />
            </div>

            {/* Hue Rotation */}
            <div className="slider-control-group">
              <div className="slider-header">
                <span>Hue Shift</span>
                <span className="slider-val">
                  {Math.round((filterValues.hue || 0) * 180)}°
                </span>
              </div>
              <input
                type="range"
                min="-1"
                max="1"
                step="0.05"
                value={filterValues.hue || 0}
                onChange={(e) => onChangeFilter("hue", parseFloat(e.target.value))}
              />
            </div>

            {/* Toggles: Grayscale, Sepia, Invert */}
            <div className="filter-toggles-row">
              <label className="toggle-label">
                <input
                  type="checkbox"
                  checked={!!filterValues.grayscale}
                  onChange={(e) => onChangeFilter("grayscale", e.target.checked)}
                />
                <span>Grayscale</span>
              </label>

              <label className="toggle-label">
                <input
                  type="checkbox"
                  checked={!!filterValues.sepia}
                  onChange={(e) => onChangeFilter("sepia", e.target.checked)}
                />
                <span>Sepia</span>
              </label>

              <label className="toggle-label">
                <input
                  type="checkbox"
                  checked={!!filterValues.invert}
                  onChange={(e) => onChangeFilter("invert", e.target.checked)}
                />
                <span>Invert</span>
              </label>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
