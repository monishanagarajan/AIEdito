import React, { useState } from "react";
import {
  Map as MapIcon,
  RefreshCw,
  Loader2,
  Type,
  Image as ImageIcon,
  PenTool,
  QrCode,
  Shapes,
  Sparkles,
  Layers,
  Award,
  Pencil
} from "lucide-react";

const TYPE_META = {
  text: { label: "Text", icon: Type },
  logo: { label: "Logo", icon: Award },
  photograph: { label: "Photo", icon: ImageIcon },
  signature: { label: "Signature", icon: PenTool },
  qr_code: { label: "QR Code", icon: QrCode },
  shape: { label: "Shape", icon: Shapes },
  symbol: { label: "Symbol", icon: Sparkles },
  decorative: { label: "Decorative", icon: Sparkles },
  background: { label: "Background", icon: Layers }
};

const EDITABILITY_LABELS = {
  editable: { text: "Editable", cls: "editable" },
  partially_editable: { text: "Partially Editable", cls: "partial" },
  flattened: { text: "Flattened", cls: "flattened" }
};

export default function DesignMapPanel({
  designMap,
  isAnalyzing = false,
  hasCanvasImage = false,
  highlightedElementId = null,
  onHoverElement,
  onSelectElement,
  onEditTextElement,
  onRunAnalysis
}) {
  const [filterType, setFilterType] = useState("all");

  const elements = designMap?.elements || [];
  const filteredElements =
    filterType === "all"
      ? elements
      : elements.filter((el) => el.type === filterType);

  const summaryEntries = Object.entries(designMap?.summaryByType || {});

  return (
    <div className="panel-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <MapIcon size={18} className="panel-icon" />
          <h3>Design Intelligence Map</h3>
        </div>
        <p className="panel-description">
          Inspect real detected elements, confidence, spatial relationships, and honest editability before changing anything.
        </p>
      </div>

      {!hasCanvasImage ? (
        <div className="panel-notice-box">
          <p>👉 Upload or open a design/certificate/photo first to build its Design Intelligence Map.</p>
        </div>
      ) : (
        <>
          <button
            type="button"
            className="ai-primary-btn"
            disabled={isAnalyzing}
            onClick={onRunAnalysis}
          >
            {isAnalyzing ? (
              <>
                <Loader2 size={15} className="spinning-loader" />
                <span>Mapping Elements...</span>
              </>
            ) : (
              <>
                <RefreshCw size={14} />
                <span>{elements.length > 0 ? "Re-Analyze Design Map" : "Build Design Intelligence Map"}</span>
              </>
            )}
          </button>

          {elements.length > 0 && (
            <>
              <div className="category-pills">
                <button
                  type="button"
                  className={`pill-btn ${filterType === "all" ? "active" : ""}`}
                  onClick={() => setFilterType("all")}
                >
                  All ({elements.length})
                </button>
                {summaryEntries.map(([tKey, count]) => (
                  <button
                    key={tKey}
                    type="button"
                    className={`pill-btn ${filterType === tKey ? "active" : ""}`}
                    onClick={() => setFilterType(tKey)}
                  >
                    {(TYPE_META[tKey]?.label || tKey)} ({count})
                  </button>
                ))}
              </div>

              <div className="design-map-list">
                {filteredElements.map((el) => {
                  const meta = TYPE_META[el.type] || { label: el.type, icon: Layers };
                  const Icon = meta.icon;
                  const editBadge = EDITABILITY_LABELS[el.editability] || EDITABILITY_LABELS.flattened;
                  const isHighlighted = highlightedElementId === el.id;

                  return (
                    <div
                      key={el.id}
                      className={`design-map-card ${isHighlighted ? "highlighted" : ""}`}
                      onMouseEnter={() => onHoverElement && onHoverElement(el.id)}
                      onMouseLeave={() => onHoverElement && onHoverElement(null)}
                      onClick={() => onSelectElement && onSelectElement(el)}
                    >
                      <div className="dmc-top-row">
                        <div className="dmc-title-wrap">
                          <span
                            className="dmc-color-dot"
                            style={{ backgroundColor: el.estimatedColor || "#6366f1" }}
                            title={`Estimated Color: ${el.estimatedColor}`}
                          />
                          <Icon size={14} className="panel-icon" />
                          <span className="dmc-label">{el.label}</span>
                        </div>
                        <span className={`dmc-edit-badge ${editBadge.cls}`}>
                          {editBadge.text}
                        </span>
                      </div>

                      <div className="dmc-meta-row">
                        <span>{meta.label} • {el.role}</span>
                        <span>{Math.round(el.confidence || 0)}% conf</span>
                      </div>

                      <div className="dmc-coords-row">
                        <span>
                          ({el.position?.x}, {el.position?.y}) • {el.dimensions?.width}×{el.dimensions?.height}px
                        </span>
                        {el.type === "text" && onEditTextElement && (
                          <button
                            type="button"
                            className="apply-palette-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditTextElement(el);
                            }}
                          >
                            <Pencil size={11} /> Edit
                          </button>
                        )}
                      </div>

                      {el.style && (
                        <div className="dmc-style-line">
                          Style: {el.style.fontFamily} • {el.style.fontWeight} • {el.style.exactFontSize}px
                        </div>
                      )}

                      {el.relationships && el.relationships.length > 0 && (
                        <div className="dmc-rel-line">
                          {el.relationships.map((r, idx) => (
                            <span key={idx} className="dmc-rel-chip">
                              {r.relation} {r.targetLabel}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
