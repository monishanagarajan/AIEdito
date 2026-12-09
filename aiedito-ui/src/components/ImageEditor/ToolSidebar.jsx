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

export const DOCK_TABS = [
  { id: "design-map", label: "Design Map", icon: MapIcon },
  { id: "text", label: "Smart Text", icon: Type },
  { id: "inpaint", label: "Object Edit", icon: Wand2 },
  { id: "crop", label: "Crop & Frame", icon: Crop },
  { id: "filters", label: "Image & Adjust", icon: SlidersHorizontal },
  { id: "background", label: "Background", icon: Palette },
  { id: "layers", label: "Layers", icon: Layers },
  { id: "elements", label: "Shapes", icon: Shapes },
  { id: "signature", label: "Signature", icon: PenTool },
  { id: "uploads", label: "Uploads", icon: UploadCloud },
  { id: "templates", label: "Presets", icon: LayoutTemplate }
];

export default function ToolSidebar({ activeTab, setActiveTab }) {
  return (
    <nav className="aiedito-tool-ribbon" aria-label="Image Editing Tools">
      <div className="ribbon-scroll-strip">
        {DOCK_TABS.map((tab) => {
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
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        className="inspector-toggle-pill"
        onClick={() => setActiveTab(activeTab ? null : "text")}
        title={activeTab ? "Hide Tool Inspector" : "Show Tool Inspector"}
      >
        {activeTab ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
        <span>{activeTab ? "Hide Panel" : "Show Panel"}</span>
      </button>
    </nav>
  );
}
