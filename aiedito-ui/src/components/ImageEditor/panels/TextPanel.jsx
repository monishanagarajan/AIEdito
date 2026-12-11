import React from "react";
import { Type, Sparkles, Check } from "lucide-react";
import { FONT_PAIRINGS, GOOGLE_FONTS } from "../utils/canvasUtils";

const FONT_WEIGHTS = [
  { label: "Light (300)", value: "300" },
  { label: "Regular (400)", value: "400" },
  { label: "Medium (500)", value: "500" },
  { label: "SemiBold (600)", value: "600" },
  { label: "Bold (700)", value: "700" },
  { label: "ExtraBold (800)", value: "800" },
  { label: "Black (900)", value: "900" }
];

export default function TextPanel({
  onAddText,
  onApplyFontPairing,
  detectedTextBlocks = [],
  onEditDetectedBlock,
  onGrabImageText,
  onDecomposeDesign,
  selectedObject,
  isTextEditMode = false,
  onUpdateProperty,
  textAssistState = null,
  onCheckSelectedText,
  onApplyGrammarFix,
  onFitSelectedText
}) {
  const isTextSelected =
    selectedObject && (selectedObject.type === "textbox" || selectedObject.type === "text");
  const showTextStylePresets = Boolean(isTextSelected || isTextEditMode);

  return (
    <div className="panel-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <Type size={18} className="panel-icon" />
          <h3>Smart Text & Typography</h3>
        </div>
        <p className="panel-description">
          Edit text inside your image with matched fonts & untouched background, or add new text.
        </p>
      </div>

      {/* Live Selected Text Font Customizer & AI Mistake Assist */}
      {isTextSelected && onUpdateProperty && (
        <>
        {textAssistState && (
          <div className="ai-tool-card">
            <div className="ai-tool-header" style={{ justifyContent: "space-between", width: "100%" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Sparkles size={15} className="panel-icon" />
                <h4>AI Grammar &amp; Box Assist</h4>
              </span>
              {onCheckSelectedText && (
                <button type="button" className="reset-all-btn" onClick={onCheckSelectedText}>
                  {textAssistState.isChecking ? "Checking..." : "Check Now"}
                </button>
              )}
            </div>

            {textAssistState.issues && textAssistState.issues.length > 0 ? (
              <ul className="ftc-ai-issues" style={{ marginTop: 6 }}>
                {textAssistState.issues.slice(0, 3).map((iss, idx) => (
                  <li key={idx}>{iss}</li>
                ))}
              </ul>
            ) : (
              <p className="panel-description" style={{ margin: "6px 0 0", fontSize: 12 }}>
                {textAssistState.isChecking
                  ? "Checking spelling, grammar & container fit..."
                  : "✓ No grammar mistakes or out-of-box issues detected."}
              </p>
            )}

            <div className="ftc-ai-quick-actions" style={{ marginTop: 8 }}>
              {textAssistState.correctedText &&
                textAssistState.correctedText !== (selectedObject.text || "").trim() &&
                onApplyGrammarFix && (
                  <button type="button" className="ftc-ai-fix-btn" onClick={onApplyGrammarFix}>
                    ✨ Apply Grammar Fix
                  </button>
                )}
              {(textAssistState.overflowsBox || textAssistState.outOfCanvas) && onFitSelectedText && (
                <button type="button" className="ftc-ai-shorten-btn" onClick={onFitSelectedText}>
                  📐 Fit Inside Box
                </button>
              )}
            </div>
          </div>
        )}
        <div className="ai-tool-card">
          <div className="ai-tool-header">
            <Sparkles size={15} className="panel-icon" />
            <h4>Customize Selected Text Style</h4>
          </div>

          <label className="inspector-field">
            <span className="section-label">Font Family</span>
            <select
              className="inspector-select"
              value={selectedObject.fontFamily || "Montserrat"}
              onChange={(e) => onUpdateProperty("fontFamily", e.target.value)}
            >
              {GOOGLE_FONTS.map((font) => (
                <option key={font} value={font} style={{ fontFamily: font }}>
                  {font}
                </option>
              ))}
            </select>
          </label>

          <div className="inspector-two-col">
            <label className="inspector-field">
              <span className="section-label">Weight</span>
              <select
                className="inspector-select"
                value={String(selectedObject.fontWeight || "700")}
                onChange={(e) => onUpdateProperty("fontWeight", e.target.value)}
              >
                {FONT_WEIGHTS.map((w) => (
                  <option key={w.value} value={w.value}>
                    {w.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="inspector-field">
              <span className="section-label">Size (px)</span>
              <input
                type="number"
                className="inspector-input"
                min="6"
                max="300"
                value={Math.round(selectedObject.fontSize || 24)}
                onChange={(e) => onUpdateProperty("fontSize", Number(e.target.value) || 24)}
              />
            </label>
          </div>

          <div className="inspector-row-between">
            <span className="section-label">Color & Effects</span>
            <div className="inspector-inline-controls">
              <input
                type="color"
                className="color-swatch-input"
                value={typeof selectedObject.fill === "string" ? selectedObject.fill : "#111827"}
                onChange={(e) => onUpdateProperty("fill", e.target.value)}
                title="Text Color"
              />
              <button
                type="button"
                className={`pill-btn ${selectedObject.shadow ? "active" : ""}`}
                onClick={() => onUpdateProperty("toggleShadow", !selectedObject.shadow)}
                title="Toggle Drop Shadow"
              >
                Shadow
              </button>
              <button
                type="button"
                className={`pill-btn ${selectedObject.strokeWidth > 0 ? "active" : ""}`}
                onClick={() => onUpdateProperty("toggleOutline", !(selectedObject.strokeWidth > 0))}
                title="Toggle Text Outline"
              >
                Outline
              </button>
            </div>
          </div>
        </div>
        </>
      )}

      {/* Detected In-Image Text & Full Object Separation */}
      {onGrabImageText && (
        <div className="detected-text-panel-section">
          <div className="section-label-row">
            <span className="section-label">In-Image Objects &amp; Text ({detectedTextBlocks.length})</span>
            <button type="button" className="reset-all-btn" onClick={onGrabImageText}>
              🔍 Scan Image
            </button>
          </div>

          {onDecomposeDesign && (
            <button
              type="button"
              className="ai-primary-btn"
              onClick={onDecomposeDesign}
              title="Extract all text AND visual badges/objects into independently movable layers"
            >
              ⚡ Separate All Objects &amp; Text
            </button>
          )}

          {detectedTextBlocks.length > 0 && (
            <div className="detected-text-chips">
              {detectedTextBlocks.map((block) => (
                <button
                  key={block.id}
                  type="button"
                  className={`detected-text-list-item ${block.isEdited ? "edited" : ""}`}
                  onClick={() => {
                    if (onEditDetectedBlock) onEditDetectedBlock(block);
                  }}
                >
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 3, minWidth: 0, flex: 1, overflow: "hidden" }}>
                    {block.roleLabel && (
                      <span style={{ fontSize: "10px", fontWeight: 700, color: "#4f46e5", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                        {block.roleLabel}
                      </span>
                    )}
                    <span className="detected-item-text">{block.text}</span>
                  </div>
                  <span className="detected-item-badge">
                    {block.isEdited ? <Check size={12} /> : "Edit"}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {showTextStylePresets && (
        <>
          <div className="panel-section-divider">
            <span>Add New Text</span>
          </div>

          <div className="text-preset-buttons">
            <button
              type="button"
              className="text-preset-btn heading-preset"
              onClick={() => onAddText("heading")}
            >
              <span className="preset-sample heading-sample">Add a heading</span>
              <span className="preset-meta">48px • Bold</span>
            </button>

            <button
              type="button"
              className="text-preset-btn subheading-preset"
              onClick={() => onAddText("subheading")}
            >
              <span className="preset-sample subheading-sample">Add a subheading</span>
              <span className="preset-meta">32px • Semi-Bold</span>
            </button>

            <button
              type="button"
              className="text-preset-btn body-preset"
              onClick={() => onAddText("body")}
            >
              <span className="preset-sample body-sample">
                Add body text for descriptions and details.
              </span>
              <span className="preset-meta">20px • Regular</span>
            </button>
          </div>

          <div className="panel-section-divider">
            <span>Font Pairings</span>
          </div>

          <div className="font-pairings-list">
            {FONT_PAIRINGS.map((pairing, index) => (
              <div
                key={index}
                className="font-pairing-card"
                onClick={() => onApplyFontPairing(pairing)}
                title="Click to add matched heading + body pair"
              >
                <div className="pairing-header">
                  <span className="pairing-name">{pairing.name}</span>
                  <span className="pairing-tag">{pairing.tag}</span>
                </div>
                <div className="pairing-preview">
                  <span className="pairing-heading-preview" style={{ fontFamily: pairing.headingFont }}>
                    Creative Vision
                  </span>
                  <span className="pairing-body-preview" style={{ fontFamily: pairing.bodyFont }}>
                    Exploring design beyond boundaries.
                  </span>
                </div>
                <div className="pairing-footer">
                  <span>{pairing.headingFont} + {pairing.bodyFont}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
