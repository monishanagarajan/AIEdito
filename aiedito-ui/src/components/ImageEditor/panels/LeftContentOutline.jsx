import React from "react";
import {
  FileScan,
  Heading,
  Type,
  AlignLeft,
  Shapes,
  Pencil,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Move
} from "lucide-react";

export default function LeftContentOutline({
  isOpen,
  onToggleOpen,
  detectedTextBlocks = [],
  detectedObjects = [],
  hoveredBlockId = null,
  hoveredObjectId = null,
  onHoverBlock,
  onHoverObject,
  onEditBlock,
  onEditObject,
  onScanImage,
  isProcessingAI = false,
  hasCanvasImage = false
}) {
  if (!hasCanvasImage) {
    return null;
  }

  if (!isOpen) {
    return (
      <div className="left-outline-collapsed-strip">
        <button
          type="button"
          className="outline-expand-pill"
          onClick={onToggleOpen}
          title="Open OCR Content & Objects Outline"
        >
          <ChevronRight size={15} />
          <span>OCR Outline</span>
          {(detectedTextBlocks.length > 0 || detectedObjects.length > 0) && (
            <span className="outline-pill-count">
              {detectedTextBlocks.length + detectedObjects.length}
            </span>
          )}
        </button>
      </div>
    );
  }

  const headings = detectedTextBlocks.filter((b) => b.role === "heading");
  const subheadings = detectedTextBlocks.filter((b) => b.role === "subheading");
  const bodies = detectedTextBlocks.filter(
    (b) => b.role !== "heading" && b.role !== "subheading"
  );

  const renderTextGroup = (items, IconComponent, defaultPrefix) =>
    items.map((block, idx) => {
      const label = block.roleLabel || `${defaultPrefix}${items.length > 1 ? ` ${idx + 1}` : ""}`;
      const isHovered = hoveredBlockId === block.id;
      return (
        <div
          key={block.id}
          className={`outline-block-card ${isHovered ? "hovered" : ""} ${
            block.isEdited ? "edited" : ""
          }`}
          onMouseEnter={() => onHoverBlock && onHoverBlock(block.id)}
          onMouseLeave={() => onHoverBlock && onHoverBlock(null)}
          onClick={() => onEditBlock && onEditBlock(block)}
        >
          <div className="outline-block-top">
            <span className={`outline-role-tag role-${block.role || "body"}`}>
              <IconComponent size={11} />
              <span>{label}</span>
            </span>
            <span className="outline-edit-chip">
              {block.isEdited ? (
                <>
                  <Check size={11} /> Edited
                </>
              ) : (
                <>
                  <Pencil size={11} /> Edit
                </>
              )}
            </span>
          </div>
          <p className="outline-full-text">{block.text}</p>
        </div>
      );
    });

  return (
    <aside className="canva-left-outline-drawer" aria-label="Detected OCR Content Outline">
      <div className="outline-drawer-header">
        <div className="outline-header-title">
          <FileScan size={16} className="outline-title-icon" />
          <div>
            <h3>Scanned Content</h3>
            <p>Select any part to edit directly</p>
          </div>
        </div>
        <button
          type="button"
          className="outline-collapse-btn"
          onClick={onToggleOpen}
          title="Collapse OCR Outline"
          aria-label="Collapse OCR Outline"
        >
          <ChevronLeft size={16} />
        </button>
      </div>

      <div className="outline-actions-row">
        <button
          type="button"
          className="outline-rescan-btn"
          disabled={isProcessingAI}
          onClick={onScanImage}
        >
          <FileScan size={13} />
          <span>{detectedTextBlocks.length > 0 ? "Re-Scan OCR & Objects" : "Scan Text & Objects"}</span>
        </button>
      </div>

      <div className="outline-scroll-body">
        {detectedTextBlocks.length === 0 && detectedObjects.length === 0 ? (
          <div className="outline-empty-box">
            <p>Click <strong>Scan Text &amp; Objects</strong> above to organize headings, subheadings, body paragraphs, and visual objects here.</p>
          </div>
        ) : (
          <>
            {headings.length > 0 && (
              <div className="outline-section-group">
                <div className="outline-section-heading">Heading</div>
                {renderTextGroup(headings, Heading, "Heading")}
              </div>
            )}

            {subheadings.length > 0 && (
              <div className="outline-section-group">
                <div className="outline-section-heading">Subheadings</div>
                {renderTextGroup(subheadings, Type, "Subheading")}
              </div>
            )}

            {bodies.length > 0 && (
              <div className="outline-section-group">
                <div className="outline-section-heading">Body Content</div>
                {renderTextGroup(bodies, AlignLeft, "Body Content")}
              </div>
            )}

            {detectedObjects.length > 0 && (
              <div className="outline-section-group">
                <div className="outline-section-heading">Objects in the Image</div>
                {detectedObjects.map((obj, idx) => {
                  const isHovered = hoveredObjectId === obj.id;
                  return (
                    <div
                      key={obj.id || idx}
                      className={`outline-object-card ${isHovered ? "hovered" : ""} ${
                        obj.isExtracted ? "edited" : ""
                      }`}
                      onMouseEnter={() => onHoverObject && onHoverObject(obj.id)}
                      onMouseLeave={() => onHoverObject && onHoverObject(null)}
                      onClick={() => onEditObject && onEditObject(obj)}
                    >
                      <div className="outline-object-thumb">
                        {obj.previewSrc ? (
                          <img src={obj.previewSrc} alt={obj.name || "Object"} />
                        ) : (
                          <Shapes size={18} />
                        )}
                      </div>
                      <div className="outline-object-meta">
                        <strong>{obj.name || `Object ${idx + 1}`}</strong>
                        <span>
                          {obj.width}×{obj.height}px • {obj.type || "object"}
                        </span>
                      </div>
                      <span className="outline-edit-chip">
                        {obj.isExtracted ? (
                          <>
                            <Move size={11} /> Select
                          </>
                        ) : (
                          <>
                            <Layers size={11} /> Edit
                          </>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
