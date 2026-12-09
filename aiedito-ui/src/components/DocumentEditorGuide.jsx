import React, { useMemo } from "react";
import { EditorGuideOverlay } from "./EditorGuideSystem";

function DocGuideArt({ kind }) {
  switch (kind) {
    case "upload":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <rect x="14" y="10" width="112" height="52" rx="10" fill="#0f172a" stroke="#06b6d4" strokeDasharray="4 3" />
          <rect x="26" y="20" width="24" height="30" rx="4" fill="#ef4444" />
          <text x="38" y="39" textAnchor="middle" fill="#fff" fontSize="8" fontWeight="bold">PDF</text>
          <rect x="58" y="20" width="24" height="30" rx="4" fill="#3b82f6" />
          <text x="70" y="39" textAnchor="middle" fill="#fff" fontSize="7" fontWeight="bold">DOCX</text>
          <rect x="90" y="20" width="24" height="30" rx="4" fill="#10b981" />
          <text x="102" y="39" textAnchor="middle" fill="#fff" fontSize="8" fontWeight="bold">TXT</text>
        </svg>
      );
    case "edit":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <rect x="22" y="10" width="96" height="52" rx="8" fill="#ffffff" stroke="#6366f1" strokeWidth="2" />
          <rect x="34" y="20" width="54" height="6" rx="3" fill="#1e293b" />
          <rect x="34" y="32" width="72" height="4" rx="2" fill="#94a3b8" />
          <rect x="34" y="42" width="60" height="4" rx="2" fill="#94a3b8" />
          <line x1="97" y1="30" x2="97" y2="48" stroke="#06b6d4" strokeWidth="2.5" />
        </svg>
      );
    case "font":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <rect x="14" y="14" width="112" height="44" rx="9" fill="#0f172a" stroke="#6366f1" />
          <text x="44" y="43" textAnchor="middle" fill="#22d3ee" fontSize="22" fontWeight="bold">Aa</text>
          <rect x="74" y="24" width="38" height="10" rx="4" fill="#1e293b" stroke="#a855f7" />
          <text x="93" y="32" textAnchor="middle" fill="#e2e8f0" fontSize="7.5">18 pt</text>
          <rect x="74" y="39" width="38" height="8" rx="4" fill="#334155" />
        </svg>
      );
    case "format":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <rect x="18" y="16" width="28" height="38" rx="7" fill="#6366f1" />
          <text x="32" y="42" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="900">B</text>
          <rect x="56" y="16" width="28" height="38" rx="7" fill="#a855f7" />
          <text x="70" y="42" textAnchor="middle" fill="#fff" fontSize="18" fontStyle="italic" fontWeight="700">I</text>
          <rect x="94" y="16" width="28" height="38" rx="7" fill="#ec4899" />
          <text x="108" y="42" textAnchor="middle" fill="#fff" fontSize="18" textDecoration="underline" fontWeight="700">U</text>
        </svg>
      );
    case "color":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <rect x="16" y="14" width="108" height="44" rx="9" fill="#0f172a" stroke="#334155" />
          <rect x="26" y="25" width="44" height="18" rx="4" fill="#fde047" />
          <text x="48" y="37" textAnchor="middle" fill="#0f172a" fontSize="9" fontWeight="bold">Highlight</text>
          <text x="96" y="38" textAnchor="middle" fill="#38bdf8" fontSize="18" fontWeight="900">A</text>
          <rect x="82" y="44" width="28" height="4" rx="2" fill="#ec4899" />
        </svg>
      );
    case "align":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <rect x="18" y="14" width="46" height="44" rx="7" fill="#0f172a" stroke="#06b6d4" />
          <rect x="25" y="23" width="30" height="4" rx="2" fill="#22d3ee" />
          <rect x="25" y="33" width="22" height="4" rx="2" fill="#cbd5e1" />
          <rect x="25" y="43" width="28" height="4" rx="2" fill="#cbd5e1" />
          <rect x="76" y="14" width="46" height="44" rx="7" fill="#0f172a" stroke="#a855f7" />
          <circle cx="84" cy="25" r="2.5" fill="#ec4899" />
          <rect x="91" y="23" width="24" height="4" rx="2" fill="#e2e8f0" />
          <circle cx="84" cy="36" r="2.5" fill="#ec4899" />
          <rect x="91" y="34" width="20" height="4" rx="2" fill="#e2e8f0" />
          <circle cx="84" cy="47" r="2.5" fill="#ec4899" />
          <rect x="91" y="45" width="24" height="4" rx="2" fill="#e2e8f0" />
        </svg>
      );
    case "table":
      return (
        <svg viewBox="0 0 140 72" aria-hidden="true">
          <rect x="28" y="14" width="84" height="44" rx="6" fill="#0f172a" stroke="#22d3ee" strokeWidth="2" />
          <line x1="28" y1="28" x2="112" y2="28" stroke="#6366f1" strokeWidth="1.5" />
          <line x1="28" y1="43" x2="112" y2="43" stroke="#6366f1" strokeWidth="1.5" />
          <line x1="56" y1="14" x2="56" y2="58" stroke="#6366f1" strokeWidth="1.5" />
          <line x1="84" y1="14" x2="84" y2="58" stroke="#6366f1" strokeWidth="1.5" />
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
          <rect x="20" y="12" width="44" height="48" rx="8" fill="#6366f1" />
          <rect x="28" y="18" width="28" height="14" rx="3" fill="#fff" />
          <rect x="76" y="12" width="44" height="48" rx="8" fill="#0f172a" stroke="#10b981" strokeWidth="2" />
          <text x="98" y="34" textAnchor="middle" fill="#34d399" fontSize="9" fontWeight="bold">PDF</text>
          <path d="M98 38v12M92 45l6 6 6-6" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
  }
}

export default function DocumentEditorGuide({
  isOpen,
  onClose,
  onRestart,
  setActiveRibbonTab
}) {
  const steps = useMemo(
    () => [
      {
        id: "doc-upload",
        selector: '[data-doc-guide="upload-btn"]',
        title: "1. Uploading & Opening Documents",
        purpose:
          "Import files from your device so AIEdito can extract text and layout pages into the Document Editor.",
        howTo:
          "Click '+ Upload' here in the header (or Upload Document from the workspace), select a supported file (.PDF, .DOCX Word, or .TXT up to 25 MB), and click 'Continue to Editor →'.",
        example: "Multi-page PDFs automatically split cleanly into Word-style pages you can edit directly.",
        illustration: <DocGuideArt kind="upload" />
      },
      {
        id: "doc-text-edit",
        selector: '[data-doc-guide="editor-canvas"]',
        title: "2. Direct Text Editing & Title",
        purpose:
          "Write, rewrite, paste, or fix wording anywhere on your document page just like a word processor.",
        howTo:
          "Click inside the document page to place your cursor and type freely. You can also click the document name input at the top bar to rename your file anytime.",
        example: "Live word and character counts update automatically in the bottom status bar.",
        illustration: <DocGuideArt kind="edit" />,
        onEnter: () => setActiveRibbonTab && setActiveRibbonTab("Home")
      },
      {
        id: "doc-font",
        selector: '[data-doc-guide="font-controls"]',
        title: "3. Font Style & Font Size",
        purpose:
          "Customize typography for headings, paragraphs, and quotes across your entire document.",
        howTo:
          "Select the text you want to style, then pick from 70+ fonts (Arial, Times New Roman, Inter, Poppins, etc.), type or pick a Font Size (8–72+), or click A▲ / A▼ and Aa (Change Case).",
        example: "Highlight a heading -> choose 'Playfair Display' -> set Size to 24.",
        illustration: <DocGuideArt kind="font" />,
        onEnter: () => setActiveRibbonTab && setActiveRibbonTab("Home")
      },
      {
        id: "doc-format",
        selector: '[data-doc-guide="format-controls"]',
        title: "4. Bold, Italic, Underline & Formatting",
        purpose:
          "Add emphasis and structured formatting to key words, formulas, or headings.",
        howTo:
          "Select text and click Bold (Ctrl+B), Italic (Ctrl+I), Underline (Ctrl+U — click its arrow for double, dotted, dashed, or wavy underlines), Strikethrough, Subscript, or Superscript.",
        example: "Use Format Painter to copy styling from one heading and paint it onto another.",
        illustration: <DocGuideArt kind="format" />,
        onEnter: () => setActiveRibbonTab && setActiveRibbonTab("Home")
      },
      {
        id: "doc-color",
        selector: '[data-doc-guide="color-controls"]',
        title: "5. Text Color & Highlighting",
        purpose:
          "Color important words or highlight review notes visually.",
        howTo:
          "Select text and click the Font Color ('A') picker to choose a custom ink shade, or click Text Highlight Color to mark phrases in yellow or bright pastel tones.",
        example: "Highlight key dates or action items before exporting your final report.",
        illustration: <DocGuideArt kind="color" />,
        onEnter: () => setActiveRibbonTab && setActiveRibbonTab("Home")
      },
      {
        id: "doc-paragraph",
        selector: '[data-doc-guide="paragraph-controls"]',
        title: "6. Alignment, Bullets & Numbering",
        purpose:
          "Organize lists and align paragraphs cleanly across the page.",
        howTo:
          "Use Align Left, Center, Right, or Justify at the bottom row of Paragraph, and click Bullets or Numbering (with dropdown styles 1,2,3 / a,b,c / i,ii,iii), Indent, Line Spacing, or Borders.",
        example: "Select 3 checklist items and click Bullets to format a clean list in one click.",
        illustration: <DocGuideArt kind="align" />,
        onEnter: () => setActiveRibbonTab && setActiveRibbonTab("Home")
      },
      {
        id: "doc-tables",
        selector: '[data-doc-guide="insert-table"]',
        title: "7. Tables & Insert Tools",
        purpose:
          "Insert structured data tables, links, symbols, images, or page breaks inside your document.",
        howTo:
          "Click the 'Insert' ribbon tab, click 'Table ▾' and hover the grid (up to 8×8) to insert a table. Use '+ Row', '+ Column', and delete controls right beside it to expand or adjust tables.",
        example: "We switched to the Insert tab so you can spot the Table Grid & row/column tools right here.",
        illustration: <DocGuideArt kind="table" />,
        onEnter: () => setActiveRibbonTab && setActiveRibbonTab("Insert")
      },
      {
        id: "doc-undo-redo",
        selector: '[data-doc-guide="undo-redo"]',
        title: "8. Undo & Redo Edits",
        purpose:
          "Quickly reverse an accidental edit or reapply formatting changes.",
        howTo:
          "Click the Undo (Ctrl+Z) or Redo (Ctrl+Y) buttons in the ribbon bar whenever you need to step backward or forward while editing.",
        example: "Press Undo immediately after an unwanted text deletion to restore it cleanly.",
        illustration: <DocGuideArt kind="undo" />
      },
      {
        id: "doc-save-reopen",
        selector: '[data-doc-guide="save-export"]',
        title: "9. Saving & Reopening Saved Documents",
        purpose:
          "Save your edited document to your account database so you never lose progress and can continue editing later.",
        howTo:
          "Click 'Save' in the top-right bar (or click the 'File' ribbon tab). Your updated content is saved under 'My Documents' and 'Recent Files' in the left sidebar — click 'Open →' there anytime to resume editing.",
        example: "Need to take a break? Click Save, then come back via My Documents -> Open →.",
        illustration: <DocGuideArt kind="save" />
      },
      {
        id: "doc-export",
        selector: '[data-doc-guide="save-export"]',
        title: "10. Exporting & Downloading Documents",
        purpose:
          "Preview your layout and download a clean printable PDF document.",
        howTo:
          "Click 'Preview' to inspect the full page layout (with print support), or click 'Export' to generate and download your finished document directly as an A4 PDF file.",
        example: "Export automatically names your download '<document>-edited.pdf'.",
        illustration: <DocGuideArt kind="save" />
      }
    ],
    [setActiveRibbonTab]
  );

  return (
    <EditorGuideOverlay
      isOpen={isOpen}
      editorType="document"
      editorLabel="Document Editor"
      steps={steps}
      onClose={onClose}
      onRestart={onRestart}
      completionTitle="Congratulations! You have completed the Document Editor guide."
      completionSubtitle="You can reopen this Guide & Assist anytime from the top Document Editor toolbar."
    />
  );
}
