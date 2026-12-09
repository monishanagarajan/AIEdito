import React, { useMemo } from "react";
import { EditorGuideOverlay } from "../EditorGuideSystem";

function ImgGuideArt({ kind }) {
  switch (kind) {
    case "upload":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <rect x="10" y="8" width="120" height="56" rx="10" fill="#0f172a" stroke="#06b6d4" strokeDasharray="4 3" />
          <path d="M56 32l14-14 14 14M70 18v26" stroke="#22d3ee" strokeWidth="3" strokeLinecap="round" fill="none" />
          <rect x="26" y="49" width="22" height="10" rx="3" fill="#6366f1" />
          <rect x="52" y="49" width="22" height="10" rx="3" fill="#ec4899" />
          <rect x="78" y="49" width="26" height="10" rx="3" fill="#10b981" />
        </svg>
      );
    case "crop":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <rect x="16" y="10" width="108" height="52" rx="8" fill="#1e293b" />
          <rect x="34" y="16" width="72" height="40" rx="4" fill="#0f172a" stroke="#22d3ee" strokeWidth="2.5" />
          <circle cx="34" cy="16" r="4" fill="#ec4899" />
          <circle cx="106" cy="16" r="4" fill="#ec4899" />
          <circle cx="34" cy="56" r="4" fill="#ec4899" />
          <circle cx="106" cy="56" r="4" fill="#ec4899" />
        </svg>
      );
    case "resize":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <rect x="22" y="14" width="50" height="44" rx="7" fill="#6366f1" opacity="0.8" />
          <rect x="44" y="10" width="74" height="52" rx="7" fill="none" stroke="#22d3ee" strokeWidth="2" strokeDasharray="4 2" />
          <path d="M98 22l12 0 0 12M110 22l-18 18" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        </svg>
      );
    case "rotate":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <rect x="34" y="18" width="32" height="36" rx="6" fill="#06b6d4" transform="rotate(-14 50 36)" />
          <path d="M88 22a16 16 0 1 1-12 26" stroke="#ec4899" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M84 15l6 7-8 4" stroke="#ec4899" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "filters":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <rect x="14" y="12" width="112" height="48" rx="10" fill="#0f172a" stroke="#334155" />
          <line x1="26" y1="26" x2="114" y2="26" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
          <circle cx="82" cy="26" r="6" fill="#f59e0b" />
          <line x1="26" y1="44" x2="114" y2="44" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
          <circle cx="58" cy="44" r="6" fill="#22d3ee" />
        </svg>
      );
    case "color":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <circle cx="48" cy="36" r="18" fill="#ec4899" opacity="0.85" />
          <circle cx="72" cy="36" r="18" fill="#6366f1" opacity="0.85" />
          <circle cx="96" cy="36" r="18" fill="#06b6d4" opacity="0.85" />
        </svg>
      );
    case "bg":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <rect x="18" y="12" width="46" height="48" rx="7" fill="#334155" />
          <circle cx="41" cy="34" r="12" fill="#f472b6" />
          <path d="M70 36h14M80 31l5 5-5 5" stroke="#22d3ee" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <rect x="90" y="12" width="34" height="48" rx="7" fill="#0f172a" stroke="#10b981" strokeDasharray="3 3" />
          <circle cx="107" cy="34" r="11" fill="#f472b6" />
        </svg>
      );
    case "undo":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <path d="M46 28H28l9-9M28 28l9 9M30 28h24c10 0 16 6 16 14s-6 14-16 14h-6" stroke="#22d3ee" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M94 28h18l-9-9M112 28l-9 9M110 28H86c-10 0-16 6-16 14s6 14 16 14h6" stroke="#a855f7" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "save":
    default:
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <rect x="18" y="12" width="44" height="48" rx="8" fill="#6366f1" />
          <rect x="26" y="18" width="28" height="14" rx="3" fill="#ffffff" />
          <rect x="76" y="12" width="46" height="48" rx="8" fill="#0f172a" stroke="#10b981" strokeWidth="2" />
          <path d="M99 24v18M91 34l8 8 8-8" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
  }
}

export default function ImageEditorGuide({ isOpen, onClose, onRestart, setActiveTab }) {
  const steps = useMemo(
    () => [
      {
        id: "img-upload",
        selector: '[data-img-guide="uploads-tab"]',
        title: "1. Uploading & Opening Images",
        purpose:
          "Import photos, logos, or designs from your device onto the Image Editor canvas.",
        howTo:
          "Click the Uploads tab (or '+ Add Image' in the top properties bar) to drag-and-drop or browse an image. Supported formats: PNG, JPG, JPEG, WEBP, and SVG (Upload Document supports PNG, JPG, JPEG).",
        example:
          "If objects already exist on canvas, AIEdito asks whether your new upload should act as an editable Background Image or a Foreground Object.",
        illustration: <ImgGuideArt kind="upload" />,
        onEnter: () => setActiveTab && setActiveTab("uploads")
      },
      {
        id: "img-crop",
        selector: '[data-img-guide="crop-tab"]',
        title: "2. Crop & Aspect Framing",
        purpose:
          "Trim unwanted edges or resize your canvas cleanly for Instagram Square (1:1), Portrait (4:5), Story (9:16), or Landscape (16:9).",
        howTo:
          "Open Crop & Frame, choose a ratio or Fill Frame / Fit Inside / Blur Backdrop Fit, then click 'Start Interactive Crop', drag the crop box, and click 'Apply Crop'.",
        example: "Use 4:5 Portrait + Blur Backdrop Fit to frame vertical photos without cutting heads or text.",
        illustration: <ImgGuideArt kind="crop" />,
        onEnter: () => setActiveTab && setActiveTab("crop")
      },
      {
        id: "img-resize-move",
        selector: '[data-img-guide="properties-bar"]',
        title: "3. Resize & Move Any Selected Object",
        purpose:
          "Change the exact width, height, position, or layer depth of any selected image, logo, badge, shape, or text.",
        howTo:
          "Click any object on canvas, then drag its corner handles or type exact pixels in W × H (keep 🔗 active for proportional resize) and X, Y in the top bar. Open 'Position' to nudge, align, or bring forward/back.",
        example: "Set W = 300 with 🔗 locked to shrink a logo cleanly without stretching it.",
        illustration: <ImgGuideArt kind="resize" />
      },
      {
        id: "img-rotate-flip",
        selector: '[data-img-guide="properties-bar"]',
        title: "4. Rotate & Flip Orientation",
        purpose:
          "Straighten tilted photos, angle badges, or mirror objects horizontally and vertically.",
        howTo:
          "With an object selected, enter a custom angle in 'Rot' or click '+90°' to rotate cleanly. Click the Flip Horizontal or Flip Vertical icons in the top bar (or inside Crop & Frame).",
        example: "Tilt a sticker or badge by Rot = -12° for a dynamic poster layout.",
        illustration: <ImgGuideArt kind="rotate" />
      },
      {
        id: "img-brightness-filters",
        selector: '[data-img-guide="filters-tab"]',
        title: "5. Brightness, Contrast & Photo Filters",
        purpose:
          "Enhance lighting, punch up colors, soften edges, or apply instant filter presets to any selected image layer.",
        howTo:
          "Select an image or cutout and open 'Image & Adjust'. Drag Brightness, Contrast, Saturation, Vibrance, Blur, or Corner Radius sliders — or use the quick Brightness slider directly on the top properties bar.",
        example: "Try Brightness +10% and Contrast +15% to make product photos crisp.",
        illustration: <ImgGuideArt kind="filters" />,
        onEnter: () => setActiveTab && setActiveTab("filters")
      },
      {
        id: "img-color",
        selector: '[data-img-guide="properties-bar"]',
        title: "6. Color Adjustment & Object Recoloring",
        purpose:
          "Change the color tint of selected icons, shapes, badges, or images without affecting the rest of your canvas.",
        howTo:
          "Select an object and pick a shade in the 'Color' swatch on the top bar, then adjust the tint strength slider (click × to reset). For targeted shirt/skin/lip recoloring inside a photo, use the 'Object Edit' tab.",
        example: "Click a pink extracted badge -> pick Sky Blue in Color -> it updates immediately.",
        illustration: <ImgGuideArt kind="color" />
      },
      {
        id: "img-background",
        selector: '[data-img-guide="background-tab"]',
        title: "7. Background Editing & AI Cutout",
        purpose:
          "Remove white/photo backgrounds cleanly, switch to transparency, or replace with solid colors, gradients, or a new editable photo background.",
        howTo:
          "Open 'Background' (or click 'Remove BG' in the top bar), adjust Edge Tolerance, and run 'Remove White / Backdrop' or 'Auto Subject Cutout'. Then pick a swatch, gradient, or 'Upload Image as Background'.",
        example: "Remove BG on a portrait, then upload a new backdrop and choose 'Act as Background Image' so your portrait stays on top.",
        illustration: <ImgGuideArt kind="bg" />,
        onEnter: () => setActiveTab && setActiveTab("background")
      },
      {
        id: "img-undo-redo",
        selector: '[data-img-guide="undo-redo"]',
        title: "8. Undo & Redo Safety",
        purpose:
          "Quickly step backward or forward through your editing history at any time.",
        howTo:
          "Click the Undo (Ctrl+Z) or Redo (Ctrl+Y) arrows in the top navigation bar whenever you want to revert or restore a crop, move, filter, deletion, or AI edit.",
        example: "Accidentally deleted a layer? Press Ctrl+Z or click Undo to bring it right back.",
        illustration: <ImgGuideArt kind="undo" />
      },
      {
        id: "img-save-reopen",
        selector: '[data-img-guide="save-export"]',
        title: "9. Saving & Reopening Your Designs",
        purpose:
          "Store your multi-layer AIEdito project safely in your account so you can continue editing later.",
        howTo:
          "Rename your design title at the top left, then click 'Save'. The status pill shows 'Saved'. To reopen saved designs later, exit to Dashboard -> My Documents or Recent Files and click 'Open →'.",
        example: "All separate layers, cutouts, and text edits stay editable when reopened from My Documents.",
        illustration: <ImgGuideArt kind="save" />
      },
      {
        id: "img-export",
        selector: '[data-img-guide="save-export"]',
        title: "10. Exporting & Downloading Images",
        purpose:
          "Download your finished artwork to your device in crisp print or web-ready formats.",
        howTo:
          "Click 'Export' in the top-right corner, pick your format (PNG with optional Transparent Background, JPG, SVG, or PDF), choose 1x / 2x / 3x resolution scale, and click Export to download.",
        example: "Choose PNG + 2x Retina + Transparent background for crisp logos and stickers.",
        illustration: <ImgGuideArt kind="save" />
      }
    ],
    [setActiveTab]
  );

  return (
    <EditorGuideOverlay
      isOpen={isOpen}
      editorType="image"
      editorLabel="Image Editor"
      steps={steps}
      onClose={onClose}
      onRestart={onRestart}
      completionTitle="Congratulations! You have completed the Image Editor guide."
      completionSubtitle="You can reopen this Guide & Assist anytime from the top Image Editor bar."
    />
  );
}
