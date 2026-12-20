import React, { useState } from "react";
import { Download, X, FileImage, FileCode, FileText, Check } from "lucide-react";

export default function ExportModal({
  isOpen,
  onClose,
  onExecuteExport,
  dimensions
}) {
  const [format, setFormat] = useState("png"); // png, jpg, svg, pdf
  const [quality, setQuality] = useState(1); // 1 = 1x (standard), 2 = 2x (retina/print), 3 = 3x (ultra)
  const [transparent, setTransparent] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  if (!isOpen) return null;

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await onExecuteExport({ format, quality, transparent });
      onClose();
    } catch (err) {
      console.error("Export error:", err);
      alert("Export failed: " + err.message);
    } finally {
      setIsExporting(false);
    }
  };

  const calculatedW = dimensions.width * quality;
  const calculatedH = dimensions.height * quality;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="export-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <Download size={20} className="modal-icon" />
            <h3>Export Design</h3>
          </div>
          <button type="button" className="close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Format Selection */}
          <div className="format-selection-group">
            <span className="field-label">File Type</span>
            <div className="format-cards-grid">
              {[
                { id: "png", name: "PNG", desc: "Best for web, graphics & transparency", icon: FileImage },
                { id: "jpg", name: "JPG", desc: "Small file size for photos", icon: FileImage },
                { id: "svg", name: "SVG", desc: "Crisp vector graphics", icon: FileCode },
                { id: "docx", name: "Word (.docx)", desc: "Design as a full-page image", icon: FileText },
                { id: "pdf", name: "PDF", desc: "Standard printable document", icon: FileText }
              ].map((fmt) => {
                const Icon = fmt.icon;
                const isSelected = format === fmt.id;
                return (
                  <div
                    key={fmt.id}
                    className={`format-card ${isSelected ? "selected" : ""}`}
                    onClick={() => setFormat(fmt.id)}
                  >
                    <div className="format-card-top">
                      <Icon size={18} />
                      <span className="format-name">{fmt.name}</span>
                      {isSelected && <Check size={14} className="format-check" />}
                    </div>
                    <span className="format-desc">{fmt.desc}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quality / Scale */}
          {(format === "png" || format === "jpg") && (
            <div className="scale-selection-group">
              <span className="field-label">Resolution Scale</span>
              <div className="scale-pills">
                {[
                  { scale: 1, label: "1x (Standard)" },
                  { scale: 2, label: "2x (Retina / High-Res)" },
                  { scale: 3, label: "3x (Ultra Print)" }
                ].map((s) => (
                  <button
                    key={s.scale}
                    type="button"
                    className={`scale-pill-btn ${quality === s.scale ? "active" : ""}`}
                    onClick={() => setQuality(s.scale)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <small className="calculated-dims-note">
                Export size: {calculatedW} × {calculatedH} px
              </small>
            </div>
          )}

          {/* Transparent option for PNG */}
          {format === "png" && (
            <div className="transparent-export-option">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={transparent}
                  onChange={(e) => setTransparent(e.target.checked)}
                />
                <span>Transparent background (omits canvas background color)</span>
              </label>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="cancel-btn" onClick={onClose} disabled={isExporting}>
            Cancel
          </button>
          <button
            type="button"
            className="confirm-export-btn"
            onClick={handleExport}
            disabled={isExporting}
          >
            {isExporting ? (
              <span>Rendering export...</span>
            ) : (
              <>
                <Download size={16} />
                <span>Download {format.toUpperCase()}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
