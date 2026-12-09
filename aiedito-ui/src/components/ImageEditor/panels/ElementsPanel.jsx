import React, { useState } from "react";
import { Shapes, Smile, Search } from "lucide-react";
import { BASIC_SHAPES, STICKERS_ICONS } from "../utils/elementsData";

export default function ElementsPanel({ onAddShape, onAddSticker }) {
  const [activeTab, setActiveTab] = useState("shapes");
  const [search, setSearch] = useState("");

  const filteredStickers = STICKERS_ICONS.filter((st) =>
    st.name.toLowerCase().includes(search.toLowerCase()) ||
    st.category.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="panel-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <Shapes size={18} className="panel-icon" />
          <h3>Elements & Shapes</h3>
        </div>
        <p className="panel-description">
          Add vector shapes, decorative icons, frames, and stickers.
        </p>
      </div>

      <div className="element-subtabs">
        <button
          type="button"
          className={`subtab-btn ${activeTab === "shapes" ? "active" : ""}`}
          onClick={() => setActiveTab("shapes")}
        >
          Geometric Shapes
        </button>
        <button
          type="button"
          className={`subtab-btn ${activeTab === "stickers" ? "active" : ""}`}
          onClick={() => setActiveTab("stickers")}
        >
          Stickers & Icons
        </button>
      </div>

      {activeTab === "shapes" && (
        <div className="shapes-grid">
          {BASIC_SHAPES.map((shape) => (
            <button
              key={shape.id}
              type="button"
              className="shape-card-btn"
              onClick={() => onAddShape(shape)}
              title={`Add ${shape.name}`}
            >
              <div className="shape-preview-box">
                {shape.id === "rect" && <div className="preview-rect" />}
                {shape.id === "rounded-rect" && <div className="preview-rounded-rect" />}
                {shape.id === "circle" && <div className="preview-circle" />}
                {shape.id === "ellipse" && <div className="preview-ellipse" />}
                {shape.id === "triangle" && <div className="preview-triangle" />}
                {shape.id === "star" && <span className="preview-symbol">★</span>}
                {shape.id === "line" && <div className="preview-line" />}
                {shape.id === "arrow" && <span className="preview-symbol">➔</span>}
                {shape.id === "speech-bubble" && <span className="preview-symbol">💬</span>}
              </div>
              <span className="shape-label">{shape.name}</span>
            </button>
          ))}
        </div>
      )}

      {activeTab === "stickers" && (
        <>
          <div className="panel-search-bar">
            <Search size={15} className="search-icon" />
            <input
              type="text"
              placeholder="Search stickers..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="stickers-grid">
            {filteredStickers.map((sticker) => (
              <button
                key={sticker.id}
                type="button"
                className="sticker-card-btn"
                onClick={() => onAddSticker(sticker)}
                title={`Add ${sticker.name}`}
              >
                <span className="sticker-emoji">{sticker.symbol}</span>
                <span className="sticker-name">{sticker.name}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
