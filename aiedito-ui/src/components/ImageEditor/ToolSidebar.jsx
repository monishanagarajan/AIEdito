import React from "react";
import {
  LayoutTemplate,
  Shapes,
  Type,
  UploadCloud,
  SlidersHorizontal,
  Palette,
  Layers,
  PenTool,
  Crop,
  Wand2,
  Map as MapIcon,
  PanelRightClose,
  PanelRightOpen
} from "lucide-react";

export const DOCK_GROUPS = [
  {
    groupLabel: "AI Studio",
    items: [
      { id: "design-map", label: "Design Map", icon: MapIcon, tone: "cyan" },
      { id: "text", label: "Smart Text", icon: Type, tone: "indigo" },
      { id: "inpaint", label: "Object Edit", icon: Wand2, tone: "pink" }
    ]
  },
  {
    groupLabel: "Edit & Canvas",
    items: [
      { id: "crop", label: "Crop", icon: Crop, tone: "emerald" },
      { id: "filters", label: "Adjust", icon: SlidersHorizontal, tone: "amber" },
      { id: "background", label: "Backdrop", icon: Palette, tone: "violet" },
      { id: "layers", label: "Layers", icon: Layers, tone: "sky" }
    ]
  },
  {
    groupLabel: "Elements",
    items: [
      { id: "elements", label: "Shapes", icon: Shapes, tone: "rose" },
      { id: "signature", label: "Sign", icon: PenTool, tone: "teal" },
      { id: "uploads", label: "Uploads", icon: UploadCloud, tone: "orange" },
      { id: "templates", label: "Presets", icon: LayoutTemplate, tone: "blue" }
    ]
  }
];

export const DOCK_TABS = DOCK_GROUPS.flatMap((g) => g.items);

export default function ToolSidebar({ activeTab, setActiveTab }) {
  return (
    <nav className="aiedito-tool-ribbon" aria-label="Image Editing Tools">
      <div className="ribbon-dock-sections">
        {DOCK_GROUPS.map((group) => (
          <div className="dock-section-block" key={group.groupLabel}>
            <div className="dock-section-heading">{group.groupLabel}</div>
            <div className="dock-section-grid">
              {group.items.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-img-guide={`${tab.id}-tab`}
                    className={`studio-ribbon-tab ${isActive ? "active" : ""}`}
                    onClick={() => setActiveTab(isActive ? null : tab.id)}
                    title={tab.label}
                  >
                    <span className={`tool-icon-chip tone-${tab.tone}`}>
                      <Icon size={15} />
                    </span>
                    <span className="tool-tab-label">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="inspector-toggle-pill"
        onClick={() => setActiveTab(activeTab ? null : "text")}
        title={activeTab ? "Hide Tool Inspector" : "Show Tool Inspector"}
      >
        {activeTab ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
        <span>{activeTab ? "Hide Panel" : "Open Tools"}</span>
      </button>
    </nav>
  );
}
