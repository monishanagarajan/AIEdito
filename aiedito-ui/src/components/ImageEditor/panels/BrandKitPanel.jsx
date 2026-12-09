import React, { useState } from "react";
import { BookmarkCheck, Plus, Trash2 } from "lucide-react";
import { GOOGLE_FONTS } from "../utils/canvasUtils";

export default function BrandKitPanel({
  brandKit,
  onUpdateBrandKit,
  onApplyColor,
  onApplyFont
}) {
  const [newColor, setNewColor] = useState("#6366f1");
  const [brandName, setBrandName] = useState(brandKit?.name || "My Brand");

  const handleAddColor = () => {
    if (newColor && !brandKit.colors.includes(newColor)) {
      onUpdateBrandKit({
        ...brandKit,
        colors: [...brandKit.colors, newColor]
      });
    }
  };

  const handleRemoveColor = (colorToRemove) => {
    onUpdateBrandKit({
      ...brandKit,
      colors: brandKit.colors.filter((c) => c !== colorToRemove)
    });
  };

  return (
    <div className="panel-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <BookmarkCheck size={18} className="panel-icon" />
          <h3>Brand Kit</h3>
        </div>
        <p className="panel-description">
          Store and quickly apply consistent brand colors, fonts, and identities to your designs.
        </p>
      </div>

      <div className="brand-name-box">
        <label>
          Brand Name
          <input
            type="text"
            className="brand-input"
            value={brandName}
            onChange={(e) => {
              setBrandName(e.target.value);
              onUpdateBrandKit({ ...brandKit, name: e.target.value });
            }}
            placeholder="e.g. Acme Corp"
          />
        </label>
      </div>

      <div className="panel-section-divider">
        <span>Brand Color Palette</span>
      </div>

      <div className="brand-colors-list">
        {brandKit.colors?.map((color) => (
          <div key={color} className="brand-color-chip">
            <button
              type="button"
              className="brand-color-preview"
              style={{ backgroundColor: color }}
              onClick={() => onApplyColor(color)}
              title={`Click to apply ${color} to selected object`}
            />
            <span className="brand-color-code">{color}</span>
            <button
              type="button"
              className="remove-color-btn"
              onClick={() => handleRemoveColor(color)}
              title="Remove color from Brand Kit"
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}
      </div>

      <div className="add-color-row">
        <input
          type="color"
          className="brand-color-picker-input"
          value={newColor}
          onChange={(e) => setNewColor(e.target.value)}
        />
        <span className="selected-hex">{newColor}</span>
        <button
          type="button"
          className="add-color-btn"
          onClick={handleAddColor}
        >
          <Plus size={14} />
          <span>Add to Kit</span>
        </button>
      </div>

      <div className="panel-section-divider">
        <span>Brand Typography</span>
      </div>

      <div className="brand-fonts-list">
        <div className="brand-font-card">
          <div className="inspector-row-between">
            <span className="font-level">Primary Heading</span>
            <button
              type="button"
              className="apply-palette-btn"
              onClick={() => onApplyFont(brandKit.headingFont || "Montserrat")}
            >
              Apply Font
            </button>
          </div>
          <select
            className="inspector-select"
            value={brandKit.headingFont || "Montserrat"}
            style={{ fontFamily: brandKit.headingFont || "Montserrat" }}
            onChange={(e) =>
              onUpdateBrandKit({ ...brandKit, headingFont: e.target.value })
            }
          >
            {GOOGLE_FONTS.map((font) => (
              <option key={font} value={font} style={{ fontFamily: font }}>
                {font}
              </option>
            ))}
          </select>
        </div>

        <div className="brand-font-card">
          <div className="inspector-row-between">
            <span className="font-level">Body & Paragraphs</span>
            <button
              type="button"
              className="apply-palette-btn"
              onClick={() => onApplyFont(brandKit.bodyFont || "Inter")}
            >
              Apply Font
            </button>
          </div>
          <select
            className="inspector-select"
            value={brandKit.bodyFont || "Inter"}
            style={{ fontFamily: brandKit.bodyFont || "Inter" }}
            onChange={(e) =>
              onUpdateBrandKit({ ...brandKit, bodyFont: e.target.value })
            }
          >
            {GOOGLE_FONTS.map((font) => (
              <option key={font} value={font} style={{ fontFamily: font }}>
                {font}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
