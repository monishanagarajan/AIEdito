import React, { useState } from "react";
import { LayoutTemplate, Sparkles, Search } from "lucide-react";
import { TEMPLATES_DATA } from "../utils/templatesData";

export default function TemplatesPanel({ onLoadTemplate }) {
  const [activeCategory, setActiveCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");

  const categories = [
    "All",
    "Posters & Flyers",
    "Social Media",
    "YouTube",
    "Business & Pitch",
    "Quotes & Cards",
    "Marketing"
  ];

  const filteredTemplates = TEMPLATES_DATA.filter((tmpl) => {
    const matchesCategory =
      activeCategory === "All" || tmpl.category === activeCategory;
    const matchesSearch =
      tmpl.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tmpl.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="panel-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <LayoutTemplate size={18} className="panel-icon" />
          <h3>Design Templates</h3>
        </div>
        <p className="panel-description">
          Click any template to load fully editable design layers onto your canvas.
        </p>
      </div>

      <div className="panel-search-bar">
        <Search size={15} className="search-icon" />
        <input
          type="text"
          placeholder="Search templates..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      <div className="category-pills">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`pill-btn ${activeCategory === cat ? "active" : ""}`}
            onClick={() => setActiveCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="templates-grid">
        {filteredTemplates.map((template) => (
          <div
            key={template.id}
            className="template-card"
            onClick={() => onLoadTemplate(template)}
          >
            <div
              className="template-preview-canvas"
              style={{
                backgroundColor: template.backgroundColor || "#ffffff",
                aspectRatio: `${template.dimensions.width} / ${template.dimensions.height}`
              }}
            >
              <div className="template-mock-overlay">
                <span className="template-category-tag">{template.category}</span>
                <span className="template-mock-title">{template.title}</span>
              </div>
            </div>
            <div className="template-card-footer">
              <span className="template-title">{template.title}</span>
              <span className="template-dimensions">
                {template.dimensions.width} × {template.dimensions.height}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
