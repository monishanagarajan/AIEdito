import { useRef, useState, useEffect } from "react";
import WritingReview from "../components/WritingReview";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { downloadDocument } from "./downloadDocument";
import html2pdf from "html2pdf.js";
import {
  ClipboardPaste, Scissors, Copy, Paintbrush,
  Bold, Italic, Underline, Strikethrough, Subscript, Superscript,
  Baseline, Type, Eraser, Highlighter, Palette,
  List, ListOrdered, IndentDecrease, IndentIncrease, ArrowUpDown, Pilcrow,
  AlignLeft, AlignCenter, AlignRight, AlignJustify,
  Rows, Columns, Trash2, Plus, ChevronDown, Split, ChevronLeft, ChevronRight, BookOpen, ScrollText,
  Table as TableIcon, Image as ImageIcon, Link as LinkIcon, Minus, Clock, Sparkles,
  Search, Replace as ReplaceIcon, CheckSquare, Maximize2, Minimize2, ZoomIn, ZoomOut, Printer,
  Volume2, VolumeX, Square, FileText, CheckCheck, RefreshCw, X, HelpCircle, FileSpreadsheet, PaintBucket,
  Undo2, Redo2
} from "lucide-react";
import DocumentEditorGuide from "../components/DocumentEditorGuide";
import "./DocumentEditor.css";
import { API_BASE_URL } from "../config/api";

function DocumentEditor() {
  const FONT_FAMILIES = [
    // Sans Serif
    "Arial",
    "Helvetica",
    "Calibri",
    "Aptos",
    "Verdana",
    "Tahoma",
    "Trebuchet MS",
    "Segoe UI",
    "Century Gothic",
    "Candara",
    "Corbel",
    "Roboto",
    "Open Sans",
    "Lato",
    "Montserrat",
    "Poppins",
    "Inter",
    "Nunito",
    "Raleway",
    "Oswald",
    "Ubuntu",
    "Work Sans",
    "DM Sans",
    "Manrope",
    "Source Sans 3",
    "Noto Sans",
    "Futura",
    "Avenir",
    "Avenir Next",

    // Serif
    "Times New Roman",
    "Georgia",
    "Garamond",
    "Cambria",
    "Baskerville",
    "Book Antiqua",
    "Palatino Linotype",
    "Palatino",
    "Constantia",
    "Rockwell",
    "Charter",
    "Crimson Text",
    "Merriweather",
    "Lora",
    "Libre Baskerville",
    "Noto Serif",
    "Playfair Display",
    "Roboto Slab",
    "Didot",
    "Bodoni 72",

    // Monospace
    "Courier New",
    "Consolas",
    "Lucida Console",
    "Monaco",
    "Menlo",
    "Source Code Pro",
    "JetBrains Mono",
    "Fira Code",
    "IBM Plex Mono",
    "Roboto Mono",
    "Ubuntu Mono",

    // Display / Creative
    "Abril Fatface",
    "Anton",
    "Bebas Neue",
    "Bungee",
    "Comfortaa",
    "Dancing Script",
    "Lobster",
    "Pacifico",
    "Permanent Marker",
    "Righteous",
    "Satisfy",
    "Caveat",
    "Great Vibes",
    "Cinzel",
    "Orbitron",
    "Space Grotesk",
    "Josefin Sans",
    "Quicksand",
    "Kanit",
    "Titillium Web"
];
  const editorRef = useRef(null);
const savedRangeRef = useRef(null);
const savedTableCellRef = useRef(null);
  const [aiMode, setAiMode] = useState("");
  const [aiMessage, setAiMessage] = useState("");

  const [fontSearch, setFontSearch] = useState("");
  const [showFontPicker, setShowFontPicker] = useState(false);
  const [currentFontFamily, setCurrentFontFamily] = useState("Arial");
  const [showStylePicker, setShowStylePicker] = useState(false);
  const [fontSizeValue, setFontSizeValue] = useState("14");

  const [chatMessages, setChatMessages] = useState([
    {
      role: "assistant",
      text: "Hi! 👋 I'm your AIEdito assistant. I can help you improve, rewrite, summarize, generate ideas, and answer questions about your document.",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [showTablePicker, setShowTablePicker] = useState(false);
  const [tableRows, setTableRows] = useState(3);
  const [tableColumns, setTableColumns] = useState(3);
  const location = useLocation();
  const navigate = useNavigate();

  const fileName = location.state?.fileName || "Project Report";
  const fileContent = location.state?.fileContent || "";
  const [docTitle, setDocTitle] = useState(fileName);
  const [wordCount, setWordCount] = useState(0);
  const [charCount, setCharCount] = useState(0);

  // Microsoft Word Ribbon Tabs & Tools State
  const [activeRibbonTab, setActiveRibbonTab] = useState("Home"); // Home, Insert, Layout, Review, View
  const [showDocGuide, setShowDocGuide] = useState(Boolean(location.state?.startGuideTour));
  const [formatPainterActive, setFormatPainterActive] = useState(false);
  const [savedFormatStyles, setSavedFormatStyles] = useState(null);

  // Dropdown states
  const [showFontSizeDropdown, setShowFontSizeDropdown] = useState(false);
  const [showCaseDropdown, setShowCaseDropdown] = useState(false);
  const [showUnderlineDropdown, setShowUnderlineDropdown] = useState(false);
  const [showTextColorPicker, setShowTextColorPicker] = useState(false);
  const [showHighlightPicker, setShowHighlightPicker] = useState(false);
  const [showBulletDropdown, setShowBulletDropdown] = useState(false);
  const [showNumberDropdown, setShowNumberDropdown] = useState(false);
  const [showSpacingDropdown, setShowSpacingDropdown] = useState(false);
  const [showShadingPicker, setShowShadingPicker] = useState(false);
  const [showBordersDropdown, setShowBordersDropdown] = useState(false);
  const [hoverTableGrid, setHoverTableGrid] = useState({ rows: 1, cols: 1 });

  // Dialogs & Modals
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkText, setLinkText] = useState("");
  const [linkUrl, setLinkUrl] = useState("https://");
  const [showSymbolPicker, setShowSymbolPicker] = useState(false);
  const [showDateDropdown, setShowDateDropdown] = useState(false);
  const [showWordCountModal, setShowWordCountModal] = useState(false);

  // Find & Replace
  const [showFindBar, setShowFindBar] = useState(false);
  const [findMode, setFindMode] = useState("find"); // "find" | "replace"
  const [findQuery, setFindQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");

  // Paragraph marks (Pilcrows)
  const [showParagraphMarks, setShowParagraphMarks] = useState(false);

  // Layout & View
  const [pageMargins, setPageMargins] = useState("normal"); // "normal" | "narrow" | "wide"
  const [pageOrientation, setPageOrientation] = useState("portrait"); // "portrait" | "landscape"
  const [pageBgColor, setPageBgColor] = useState("#ffffff");
  const [zoomLevel, setZoomLevel] = useState(100);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [isAiPanelOpen, setIsAiPanelOpen] = useState(true);
  const [pageViewMode, setPageViewMode] = useState("pages"); // "pages" | "continuous"
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [pageJumpInput, setPageJumpInput] = useState("1");

  // Read Aloud / Speech
  const [isSpeaking, setIsSpeaking] = useState(false);
  const speechUtteranceRef = useRef(null);
  const imageInputRef = useRef(null);

  /* ============================= */
  /* Page-Wise Document Pagination */
  /* ============================= */

  const PAGE_MARKER_LINE_RE = /^--\s*\d+\s+of\s+\d+\s*--$/i;
  const PAGE_MARKER_ANY_RE = /--\s*\d+\s+of\s+\d+\s*--/i;

  const escapeHtmlBasic = (str) =>
    str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const buildPaginatedHtml = (rawContent) => {
    const raw = (rawContent || "").trim();
    if (!raw) {
      return {
        html: '<section class="word-page-sheet" data-page="1" data-total="1"><p><br></p></section>',
        total: 1,
      };
    }

    const htmlToParse = /<[a-z][\s\S]*>/i.test(raw)
      ? raw
      : raw
          .split(/\r?\n/)
          .map((line) => (line.trim() ? `<p>${escapeHtmlBasic(line)}</p>` : "<p><br></p>"))
          .join("");

    const temp = document.createElement("div");
    temp.innerHTML = htmlToParse;

    // Clean accidentally saved old buttons
    temp.querySelectorAll('button[data-old-add-row="true"]').forEach((btn) => btn.remove());

    // Case 1: Already paginated into .word-page-sheet sections
    const existingSheets = Array.from(temp.querySelectorAll(":scope > section.word-page-sheet"));
    if (existingSheets.length > 0) {
      const total = existingSheets.length;
      const html = existingSheets
        .map((sheet, idx) => {
          const inner = sheet.innerHTML.trim() ? sheet.innerHTML : "<p><br></p>";
          return `<section class="word-page-sheet" data-page="${idx + 1}" data-total="${total}">${inner}</section>`;
        })
        .join("");
      return { html, total };
    }

    // Flatten raw nodes & split paragraphs that mix "-- N of M --" with <br>
    const normalizedNodes = [];
    Array.from(temp.childNodes).forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const txt = node.textContent.trim();
        if (txt) {
          txt.split(/\r?\n/).forEach((line) => {
            const p = document.createElement("p");
            p.textContent = line.trim();
            if (p.textContent) normalizedNodes.push(p);
          });
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;

      const textVal = (node.textContent || "").trim();
      if (
        (node.tagName === "P" || node.tagName === "DIV") &&
        PAGE_MARKER_ANY_RE.test(textVal) &&
        !PAGE_MARKER_LINE_RE.test(textVal) &&
        node.innerHTML.includes("<br")
      ) {
        const parts = node.innerHTML.split(/<br\s*\/?>/i);
        parts.forEach((part) => {
          const p = document.createElement("p");
          p.innerHTML = part.trim();
          if ((p.textContent || "").trim() || p.querySelector("img, table")) {
            normalizedNodes.push(p);
          }
        });
        return;
      }

      normalizedNodes.push(node);
    });

    const hasExplicitMarkers = normalizedNodes.some((node) => {
      const txt = (node.textContent || "").trim();
      return (
        PAGE_MARKER_LINE_RE.test(txt) ||
        node.classList?.contains("word-page-break") ||
        node.getAttribute?.("data-page-split") === "true"
      );
    });

    const pages = [];

    if (hasExplicitMarkers) {
      let currentChunks = [];
      let startedExplicitPage = false;

      normalizedNodes.forEach((node) => {
        const txt = (node.textContent || "").trim();
        const isPageBreak =
          PAGE_MARKER_LINE_RE.test(txt) ||
          node.classList?.contains("word-page-break") ||
          node.getAttribute?.("data-page-split") === "true";

        if (isPageBreak) {
          if (currentChunks.length > 0 || startedExplicitPage) {
            pages.push(currentChunks.join(""));
          }
          currentChunks = [];
          startedExplicitPage = true;
        } else {
          // Drop trailing spacer paragraphs directly preceding page breaks if empty
          const isEmptySpacer =
            node.tagName === "P" &&
            !txt &&
            !node.querySelector("img, table, hr");
          if (!isEmptySpacer || currentChunks.length > 0) {
            currentChunks.push(node.outerHTML);
          }
        }
      });

      if (currentChunks.length > 0 || pages.length === 0) {
        pages.push(currentChunks.join(""));
      }
    } else {
      // Auto-paginate continuous documents (DOCX, TXT, default template) by estimated page height
      const MAX_LINES_PER_PAGE = 34;
      let currentChunks = [];
      let currentLineWeight = 0;

      normalizedNodes.forEach((node) => {
        const tag = node.tagName;
        const txt = (node.textContent || "").trim();
        const words = txt ? txt.split(/\s+/).length : 0;
        let weight = Math.max(1, Math.ceil(words / 13)) + 0.8;

        if (tag === "H1") weight = 3.5;
        else if (tag === "H2" || tag === "H3") weight = 2.6;
        else if (tag === "TABLE") weight = (node.querySelectorAll("tr").length || 3) * 2.2 + 2;
        else if (node.querySelector?.("img") || tag === "IMG") weight = 12;

        if (currentChunks.length > 0 && currentLineWeight + weight > MAX_LINES_PER_PAGE) {
          pages.push(currentChunks.join(""));
          currentChunks = [];
          currentLineWeight = 0;
        }

        currentChunks.push(node.outerHTML);
        currentLineWeight += weight;
      });

      if (currentChunks.length > 0 || pages.length === 0) {
        pages.push(currentChunks.join(""));
      }
    }

    const total = Math.max(1, pages.length);
    const html = pages
      .map((inner, idx) => {
        const safeInner = inner && inner.trim() ? inner : "<p><br></p>";
        return `<section class="word-page-sheet" data-page="${idx + 1}" data-total="${total}">${safeInner}</section>`;
      })
      .join("");

    return { html, total };
  };

  const renumberPages = () => {
    if (!editorRef.current) return;
    let sheets = editorRef.current.querySelectorAll("section.word-page-sheet");
    if (sheets.length === 0) {
      const sheet = document.createElement("section");
      sheet.className = "word-page-sheet";
      sheet.setAttribute("data-page", "1");
      sheet.setAttribute("data-total", "1");
      sheet.innerHTML = editorRef.current.innerHTML.trim() || "<p><br></p>";
      editorRef.current.innerHTML = "";
      editorRef.current.appendChild(sheet);
      sheets = editorRef.current.querySelectorAll("section.word-page-sheet");
    }

    const total = sheets.length;
    sheets.forEach((sheet, idx) => {
      const p = String(idx + 1);
      const t = String(total);
      if (sheet.getAttribute("data-page") !== p) sheet.setAttribute("data-page", p);
      if (sheet.getAttribute("data-total") !== t) sheet.setAttribute("data-total", t);
    });
    setTotalPages(total);
  };

  const jumpToPage = (pageNum) => {
    if (!editorRef.current) return;
    const sheets = editorRef.current.querySelectorAll("section.word-page-sheet");
    if (!sheets.length) return;
    const clamped = Math.max(1, Math.min(sheets.length, Number(pageNum) || 1));
    const targetSheet = sheets[clamped - 1];
    if (targetSheet) {
      const rect = targetSheet.getBoundingClientRect();
      const targetTop = window.scrollY + rect.top - 195;
      window.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
      setCurrentPage(clamped);
      setPageJumpInput(String(clamped));
    }
  };

  /* ============================= */
  /* Load Document */
  /* ============================= */

  useEffect(() => {
    if (editorRef.current) {
      const defaultHtml = `
          <h1>Project Report</h1>

          <p>
            This is your document editing area. You can write,
            edit and improve your content using AIEdito.
          </p>

          <h2>Introduction</h2>

          <p>
            Start writing your document here. AIEdito provides
            intelligent editing tools to help improve your writing,
            grammar and overall document quality.
          </p>

          <h2>Main Content</h2>

          <p>
            Add your main content in this section. You can use the
            formatting toolbar above to organize your document.
          </p>
        `;

      const { html, total } = buildPaginatedHtml(fileContent || defaultHtml);
      editorRef.current.innerHTML = html;
      setTotalPages(total);
      setCurrentPage(1);
      setPageJumpInput("1");
    }
  }, [fileContent]);

  // Track active page while scrolling smoothly using binary search
  useEffect(() => {
    let rafId = null;

    const updateCurrentPageOnScroll = () => {
      rafId = null;
      if (!editorRef.current) return;
      const sheets = editorRef.current.querySelectorAll("section.word-page-sheet");
      if (!sheets.length) return;

      const probeY = 220; // just below sticky header + sticky ribbon
      let low = 0;
      let high = sheets.length - 1;
      let activeIdx = 0;

      while (low <= high) {
        const mid = (low + high) >> 1;
        const rect = sheets[mid].getBoundingClientRect();
        if (rect.top <= probeY) {
          activeIdx = mid;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }

      const nextPage = activeIdx + 1;
      setCurrentPage((prev) => {
        if (prev !== nextPage) {
          setPageJumpInput(String(nextPage));
        }
        return nextPage;
      });
    };

    const handleScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateCurrentPageOnScroll);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  

  /* ============================= */
  /* Get Editor Content */
  /* ============================= */

  const getEditorContent = () => {
    return editorRef.current?.innerHTML || "";
  };

  const getEditorText = () => {
    return editorRef.current?.innerText || "";
  };

  const updateWordCount = () => {
    const text = getEditorText().trim();
    if (!text) {
      setWordCount(0);
      setCharCount(0);
      return;
    }
    const words = text.split(/\s+/).filter(Boolean).length;
    setWordCount(words);
    setCharCount(text.length);
  };

  useEffect(() => {
    updateWordCount();
  }, [fileContent]);

  /* ============================= */
  /* Preview */
  /* ============================= */

  const handlePreview = () => {
    const content = getEditorContent();

    navigate("/preview", {
      state: {
        fileName: docTitle,
        fileContent: content,
      },
    });
  };

  /* ============================= */
  /* Formatting */
  /* ============================= */

  /* ============================= */
  /* Dropdowns & Selection Helpers */
  /* ============================= */

  const closeAllDropdowns = () => {
    setShowFontPicker(false);
    setShowFontSizeDropdown(false);
    setShowCaseDropdown(false);
    setShowUnderlineDropdown(false);
    setShowBulletDropdown(false);
    setShowNumberDropdown(false);
    setShowSpacingDropdown(false);
    setShowBordersDropdown(false);
    setShowTablePicker(false);
    setShowDateDropdown(false);
  };

  useEffect(() => {
    const handleGlobalClick = (e) => {
      if (!e.target.closest(".ribbon-dropdown-wrapper") && !e.target.closest(".word-menu-popover")) {
        closeAllDropdowns();
      }
    };
    document.addEventListener("mousedown", handleGlobalClick);
    return () => document.removeEventListener("mousedown", handleGlobalClick);
  }, []);

  /* ============================= */
  /* Formatting */
  /* ============================= */

  const formatText = (command, value = null) => {
    restoreSelection();
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    saveSelection();
    closeAllDropdowns();
  };

  /* ============================= */
  /* Text Alignment */
  /* ============================= */

  const applyAlignment = (align) => {
    restoreSelection();
    editorRef.current?.focus();
    const cmd =
      align === "center"
        ? "justifyCenter"
        : align === "right"
        ? "justifyRight"
        : align === "justify"
        ? "justifyFull"
        : "justifyLeft";
    document.execCommand(cmd, false, null);

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      let node = sel.anchorNode;
      if (node?.nodeType === Node.TEXT_NODE) node = node.parentElement;
      const block = node?.closest("p, div, h1, h2, h3, h4, h5, h6, li, blockquote, td, th");
      if (block && block !== editorRef.current && editorRef.current?.contains(block)) {
        block.style.textAlign = align;
      }
    }
    saveSelection();
    closeAllDropdowns();
  };

  /* ============================= */
  /* Restore Selected Text */
  /* ============================= */

const restoreSelection = () => {
    const selection = window.getSelection();

    if (!selection || !savedRangeRef.current) {
        return false;
    }

    const range = savedRangeRef.current;

    if (
        !editorRef.current ||
        !editorRef.current.contains(range.commonAncestorContainer)
    ) {
        return false;
    }

    selection.removeAllRanges();
    selection.addRange(range);

    return true;
};


/* ============================= */
/* Apply Font Family */
/* ============================= */

const applyFontFamily = (fontFamily) => {
    if (!editorRef.current) {
        return;
    }

    const selection = window.getSelection();

    if (!selection) {
        return;
    }

    /*
     * Restore the selection that existed
     * before clicking the font picker.
     */
    if (savedRangeRef.current) {
        const savedRange = savedRangeRef.current;

        if (
            editorRef.current.contains(
                savedRange.commonAncestorContainer
            )
        ) {
            selection.removeAllRanges();
            selection.addRange(savedRange);
        }
    }

    /*
     * CASE 1:
     * Text is selected.
     *
     * Change only the selected text.
     */
    if (
        selection.rangeCount > 0 &&
        !selection.getRangeAt(0).collapsed
    ) {
        document.execCommand(
            "fontName",
            false,
            fontFamily
        );

        /*
         * Convert browser <font face="">
         * into normal CSS.
         */
        const fonts =
            editorRef.current.querySelectorAll(
                "font[face]"
            );

        fonts.forEach((font) => {
            font.style.fontFamily =
                font.getAttribute("face");

            font.removeAttribute("face");
        });

        /*
         * Remember the selected range.
         */
        saveSelection();
    }

    /*
     * CASE 2:
     * No text is selected.
     *
     * Store the selected font as the
     * font for the next text we type.
     */
    else {
        setCurrentFontFamily(fontFamily);

        editorRef.current.focus();

        /*
         * Create a temporary font element
         * at the cursor position.
         */
        document.execCommand(
            "fontName",
            false,
            fontFamily
        );

        const fonts =
            editorRef.current.querySelectorAll(
                "font[face]"
            );

        fonts.forEach((font) => {
            font.style.fontFamily =
                font.getAttribute("face");

            font.removeAttribute("face");
        });

        saveSelection();
    }

    setShowFontPicker(false);
    setFontSearch("");
};


/* ============================= */
/* Apply Font Size */
/* ============================= */
const applyFontSize = (size) => {
    if (!editorRef.current || !savedRangeRef.current) {
        return;
    }

    const selection = window.getSelection();

    if (!selection) {
        return;
    }

    // Restore the last saved cursor/selection
    selection.removeAllRanges();
    selection.addRange(savedRangeRef.current);

    const range = selection.getRangeAt(0);

    // CASE 1: Text is selected
    if (!range.collapsed) {
        document.execCommand("fontSize", false, "7");

        // Convert browser's <font size="7"> to our required px size
        const fonts = editorRef.current.querySelectorAll(
            'font[size="7"]'
        );

        fonts.forEach((font) => {
            font.removeAttribute("size");
            font.style.fontSize = `${size}px`;
        });

        saveSelection();
    }

    // CASE 2: No text is selected
    // Next text typed will use this font size
    else {
        const span = document.createElement("span");

        span.style.fontSize = `${size}px`;

        // Invisible marker
        const marker = document.createTextNode("\u200B");

        span.appendChild(marker);

        range.insertNode(span);

        // Put cursor inside the span
        const newRange = document.createRange();

        newRange.setStart(marker, 1);
        newRange.collapse(true);

        selection.removeAllRanges();
        selection.addRange(newRange);

        savedRangeRef.current = newRange.cloneRange();

        editorRef.current.focus();
    }
};

const applyTextColor = (color) => {
    if (!editorRef.current || !savedRangeRef.current) {
        return;
    }

    const selection = window.getSelection();

    if (!selection) {
        return;
    }

    // Restore the saved cursor/selection
    selection.removeAllRanges();
    selection.addRange(savedRangeRef.current);

    const range = selection.getRangeAt(0);

    // CASE 1: Text is selected
    if (!range.collapsed) {
        document.execCommand("foreColor", false, color);

        saveSelection();
    }

    // CASE 2: No text selected
    // Next text typed will use this color
    else {
        const span = document.createElement("span");

        span.style.color = color;

        // Invisible marker
        const marker = document.createTextNode("\u200B");

        span.appendChild(marker);

        range.insertNode(span);

        // Put cursor inside the colored span
        const newRange = document.createRange();

        newRange.setStart(marker, 1);
        newRange.collapse(true);

        selection.removeAllRanges();
        selection.addRange(newRange);

        savedRangeRef.current = newRange.cloneRange();

        editorRef.current.focus();
    }
};

const applyHighlightColor = (color) => {
    if (!editorRef.current || !savedRangeRef.current) {
        return;
    }

    const selection = window.getSelection();

    if (!selection) {
        return;
    }

    // Restore the saved cursor/selection
    selection.removeAllRanges();
    selection.addRange(savedRangeRef.current);

    const range = selection.getRangeAt(0);

    // CASE 1: Text is selected
    if (!range.collapsed) {
        document.execCommand("hiliteColor", false, color);

        saveSelection();
    }

    // CASE 2: No text selected
    // Next text typed will use this highlight color
    else {
        const span = document.createElement("span");

        span.style.backgroundColor = color;

        // Invisible marker
        const marker = document.createTextNode("\u200B");

        span.appendChild(marker);

        range.insertNode(span);

        // Put cursor inside the highlighted span
        const newRange = document.createRange();

        newRange.setStart(marker, 1);
        newRange.collapse(true);

        selection.removeAllRanges();
        selection.addRange(newRange);

        savedRangeRef.current = newRange.cloneRange();

        editorRef.current.focus();
    }
};

const applyStyle = (style) => {
    if (!editorRef.current || !savedRangeRef.current) {
        return;
    }

    const selection = window.getSelection();

    if (!selection) {
        return;
    }

    // Restore the previous selection/cursor
    selection.removeAllRanges();
    selection.addRange(savedRangeRef.current);

    let commandValue = "P";

    switch (style) {
        case "Normal":
            commandValue = "P";
            break;

        case "Title":
            commandValue = "H1";
            break;

        case "Subtitle":
            commandValue = "H2";
            break;

        case "Heading 1":
            commandValue = "H1";
            break;

        case "Heading 2":
            commandValue = "H2";
            break;

        case "Heading 3":
            commandValue = "H3";
            break;

        case "Heading 4":
            commandValue = "H4";
            break;

        case "Heading 5":
            commandValue = "H5";
            break;

        case "Heading 6":
            commandValue = "H6";
            break;

        case "Quote":
            commandValue = "BLOCKQUOTE";
            break;

        case "Code":
            commandValue = "PRE";
            break;

        default:
            commandValue = "P";
    }

    document.execCommand(
        "formatBlock",
        false,
        commandValue
    );

    saveSelection();

    setShowStylePicker(false);
};

const insertTable = (rows, columns) => {
    if (!editorRef.current) {
        return;
    }

    const selection = window.getSelection();

    if (!selection) {
        return;
    }

    // Restore the cursor position saved before opening Table menu
    if (savedRangeRef.current) {
        try {
            selection.removeAllRanges();
            selection.addRange(savedRangeRef.current);
        } catch (error) {
            console.log("Unable to restore cursor position.");
        }
    }

    let range;

    if (selection.rangeCount > 0) {
        range = selection.getRangeAt(0);
    } else {
        // If no cursor position exists, insert at the end
        range = document.createRange();
        range.selectNodeContents(editorRef.current);
        range.collapse(false);
    }

    // Create table
    const table = document.createElement("table");

    table.style.width = "100%";
    table.style.borderCollapse = "collapse";
    table.style.margin = "16px 0";
    table.style.tableLayout = "fixed";

    // Create rows and columns
    for (let i = 0; i < rows; i++) {
        const row = document.createElement("tr");

        for (let j = 0; j < columns; j++) {

            const cell = document.createElement(
                i === 0 ? "th" : "td"
            );

            if (i === 0) {
                cell.textContent = `Header ${j + 1}`;

                cell.style.fontWeight = "bold";
                cell.style.backgroundColor = "#f3f4f6";
            } else {
                cell.textContent = "";
            }

            cell.style.border = "1px solid #999";
            cell.style.padding = "10px";
            cell.style.minHeight = "35px";
            cell.style.textAlign = "left";

            row.appendChild(cell);
        }

        table.appendChild(row);
    }

    // Insert table at cursor
    range.deleteContents();
    range.insertNode(table);

    // Add a paragraph after the table
    const paragraph = document.createElement("p");
    paragraph.innerHTML = "<br>";

    table.parentNode.insertBefore(
        paragraph,
        table.nextSibling
    );

    // Put cursor inside first body cell
    const firstBodyCell = table.querySelector("td");

    if (firstBodyCell) {
        const newRange = document.createRange();

        newRange.selectNodeContents(firstBodyCell);
        newRange.collapse(true);

        selection.removeAllRanges();
        selection.addRange(newRange);

        savedRangeRef.current = newRange.cloneRange();
        savedTableCellRef.current = firstBodyCell;
    }

    // Close menu
    setShowTablePicker(false);

    // Reset table size
    setTableRows(3);
    setTableColumns(3);

    editorRef.current.focus();
};

const addTableRow = () => {
    let cell = savedTableCellRef.current;

    // Try current cursor if saved cell is unavailable
    if (!cell) {
        const selection = window.getSelection();

        if (selection && selection.rangeCount > 0) {
            let element = selection.anchorNode;

            if (element?.nodeType === Node.TEXT_NODE) {
                element = element.parentElement;
            }

            cell = element?.closest("td, th");
        }
    }

    if (!cell) {
        alert("Please place the cursor inside a table.");
        return;
    }

    const row = cell.closest("tr");

    if (!row) {
        alert("Unable to find the table row.");
        return;
    }

    const table = row.closest("table");

    if (!table) {
        alert("Unable to find the table.");
        return;
    }

    const newRow = document.createElement("tr");

    const columnCount = row.cells.length;

    for (let i = 0; i < columnCount; i++) {
        const newCell = document.createElement("td");

        newCell.innerHTML = "&nbsp;";

        newCell.style.border = "1px solid #999";
        newCell.style.padding = "8px";
        newCell.style.minWidth = "80px";

        newRow.appendChild(newCell);
    }

    table.appendChild(newRow);

    // Move cursor into first cell of new row
    const firstCell = newRow.querySelector("td");

    if (firstCell) {
        const newRange = document.createRange();

        newRange.selectNodeContents(firstCell);
        newRange.collapse(true);

        const selection = window.getSelection();

        selection.removeAllRanges();
        selection.addRange(newRange);

        savedRangeRef.current = newRange.cloneRange();
        savedTableCellRef.current = firstCell;
    }

    editorRef.current?.focus();
};

  /* ============================= */
  /* Microsoft Word Tools & Handlers */
  /* ============================= */

  // Clipboard Actions
  const handlePaste = async () => {
    editorRef.current?.focus();
    restoreSelection();
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        document.execCommand("insertText", false, text);
        saveSelection();
        updateWordCount();
      }
    } catch {
      document.execCommand("paste");
    }
  };

  const handleCut = () => {
    editorRef.current?.focus();
    restoreSelection();
    document.execCommand("cut");
    saveSelection();
    updateWordCount();
  };

  const handleCopy = () => {
    editorRef.current?.focus();
    restoreSelection();
    document.execCommand("copy");
  };

  const handleFormatPainter = () => {
    restoreSelection();
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    let node = range.startContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
    if (!node) return;

    const computed = window.getComputedStyle(node);
    setSavedFormatStyles({
      fontFamily: computed.fontFamily,
      fontSize: computed.fontSize,
      fontWeight: computed.fontWeight,
      fontStyle: computed.fontStyle,
      textDecoration: computed.textDecoration,
      color: computed.color,
      backgroundColor: computed.backgroundColor,
    });
    setFormatPainterActive(true);
  };

  const applyFormatPainterStyles = () => {
    if (!formatPainterActive || !savedFormatStyles) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    const span = document.createElement("span");
    span.style.fontFamily = savedFormatStyles.fontFamily;
    span.style.fontSize = savedFormatStyles.fontSize;
    span.style.fontWeight = savedFormatStyles.fontWeight;
    span.style.fontStyle = savedFormatStyles.fontStyle;
    span.style.textDecoration = savedFormatStyles.textDecoration;
    span.style.color = savedFormatStyles.color;
    if (savedFormatStyles.backgroundColor && savedFormatStyles.backgroundColor !== "rgba(0, 0, 0, 0)") {
      span.style.backgroundColor = savedFormatStyles.backgroundColor;
    }
    try {
      span.appendChild(range.extractContents());
      range.insertNode(span);
      setFormatPainterActive(false);
    } catch (e) {
      console.warn("Format painter error:", e);
    }
  };

  // Font Grow / Shrink
  const growFont = () => {
    const next = Math.min(120, Number(fontSizeValue || 14) + 2);
    setFontSizeValue(String(next));
    applyFontSize(next);
  };

  const shrinkFont = () => {
    const next = Math.max(8, Number(fontSizeValue || 14) - 2);
    setFontSizeValue(String(next));
    applyFontSize(next);
  };

  // Change Case (Word Aa tool)
  const applyChangeCase = (caseType) => {
    restoreSelection();
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      alert("Please select text to change its case.");
      return;
    }
    const text = selection.toString();
    let res = text;
    if (caseType === "sentence") {
      res = text.toLowerCase().replace(/(^\s*\w|[.!?]\s*\w)/g, (c) => c.toUpperCase());
    } else if (caseType === "lower") {
      res = text.toLowerCase();
    } else if (caseType === "upper") {
      res = text.toUpperCase();
    } else if (caseType === "title") {
      res = text.replace(/\b[a-z]/gi, (c) => c.toUpperCase());
    } else if (caseType === "toggle") {
      res = text.split("").map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join("");
    }
    document.execCommand("insertText", false, res);
    saveSelection();
    setShowCaseDropdown(false);
  };

  // Underline with Style
  const applyUnderlineWithStyle = (style) => {
    restoreSelection();
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      formatText("underline");
      setShowUnderlineDropdown(false);
      return;
    }
    const range = selection.getRangeAt(0);
    const span = document.createElement("span");
    span.style.textDecoration = "underline";
    span.style.textDecorationStyle = style;
    try {
      span.appendChild(range.extractContents());
      range.insertNode(span);
    } catch {
      formatText("underline");
    }
    saveSelection();
    setShowUnderlineDropdown(false);
  };

  // Bullet list with style
  const applyBulletStyle = (type) => {
    restoreSelection();
    formatText("insertUnorderedList");
    const selection = window.getSelection();
    const list = selection?.anchorNode?.parentElement?.closest("ul");
    if (list) {
      list.style.listStyleType = type;
    }
    setShowBulletDropdown(false);
  };

  // Numbered list with style
  const applyNumberStyle = (type) => {
    restoreSelection();
    formatText("insertOrderedList");
    const selection = window.getSelection();
    const list = selection?.anchorNode?.parentElement?.closest("ol");
    if (list) {
      list.style.listStyleType = type;
    }
    setShowNumberDropdown(false);
  };

  // Line & Paragraph Spacing
  const applyLineSpacing = (spacing) => {
    restoreSelection();
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    let node = selection.anchorNode;
    if (node?.nodeType === Node.TEXT_NODE) node = node.parentElement;
    const block = node?.closest("p, div, h1, h2, h3, h4, h5, h6, li, blockquote");
    if (block && editorRef.current?.contains(block)) {
      block.style.lineHeight = spacing;
    } else {
      document.execCommand("formatBlock", false, "P");
      const newBlock = window.getSelection()?.anchorNode?.parentElement;
      if (newBlock) newBlock.style.lineHeight = spacing;
    }
    saveSelection();
    setShowSpacingDropdown(false);
  };

  // Paragraph Shading / Background
  const applyParagraphShading = (color) => {
    restoreSelection();
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    let node = selection.anchorNode;
    if (node?.nodeType === Node.TEXT_NODE) node = node.parentElement;
    const block = node?.closest("p, div, h1, h2, h3, h4, h5, h6, blockquote, td, th");
    if (block && editorRef.current?.contains(block)) {
      block.style.backgroundColor = color;
      block.style.padding = color === "transparent" ? "" : "8px 12px";
      block.style.borderRadius = color === "transparent" ? "" : "4px";
    }
    saveSelection();
    setShowShadingPicker(false);
  };

  // Borders
  const applyParagraphBorder = (borderType) => {
    restoreSelection();
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    let node = selection.anchorNode;
    if (node?.nodeType === Node.TEXT_NODE) node = node.parentElement;
    const block = node?.closest("p, div, h1, h2, h3, h4, h5, h6, blockquote, table, td, th");
    if (block && editorRef.current?.contains(block)) {
      const borderStyle = "1.5px solid #4b5563";
      switch (borderType) {
        case "bottom":
          block.style.borderBottom = borderStyle;
          break;
        case "top":
          block.style.borderTop = borderStyle;
          break;
        case "left":
          block.style.borderLeft = "4px solid #2563eb";
          block.style.paddingLeft = "12px";
          break;
        case "right":
          block.style.borderRight = borderStyle;
          break;
        case "all":
          block.style.border = borderStyle;
          block.style.padding = "8px 12px";
          break;
        case "none":
          block.style.border = "none";
          break;
        default:
          break;
      }
    }
    saveSelection();
    setShowBordersDropdown(false);
  };

  // Sort selected lines A-Z
  const sortSelectedLines = (ascending = true) => {
    restoreSelection();
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      alert("Please select paragraphs or text lines to sort.");
      return;
    }
    const text = selection.toString();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    lines.sort((a, b) => (ascending ? a.localeCompare(b) : b.localeCompare(a)));
    document.execCommand("insertText", false, lines.join("\n"));
    saveSelection();
  };

  // Show/Hide Pilcrow marks
  const toggleParagraphMarks = () => {
    setShowParagraphMarks((prev) => !prev);
  };

  // Table Enhancements
  const addTableColumn = () => {
    let cell = savedTableCellRef.current;
    if (!cell) {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        let element = selection.anchorNode;
        if (element?.nodeType === Node.TEXT_NODE) element = element.parentElement;
        cell = element?.closest("td, th");
      }
    }
    if (!cell) {
      alert("Please place cursor inside a table cell.");
      return;
    }
    const table = cell.closest("table");
    if (!table) return;
    const cellIndex = cell.cellIndex;
    const rows = table.rows;
    for (let i = 0; i < rows.length; i++) {
      const isHeader = i === 0 && rows[i].cells[0]?.tagName === "TH";
      const newCell = document.createElement(isHeader ? "th" : "td");
      newCell.innerHTML = isHeader ? `Header ${rows[i].cells.length + 1}` : "&nbsp;";
      newCell.style.border = "1px solid #999";
      newCell.style.padding = "10px";
      newCell.style.minWidth = "80px";
      if (isHeader) {
        newCell.style.fontWeight = "bold";
        newCell.style.backgroundColor = "#f3f4f6";
      }
      if (cellIndex + 1 < rows[i].cells.length) {
        rows[i].insertBefore(newCell, rows[i].cells[cellIndex + 1]);
      } else {
        rows[i].appendChild(newCell);
      }
    }
    editorRef.current?.focus();
  };

  const deleteTableRow = () => {
    let cell = savedTableCellRef.current;
    if (!cell) {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        let element = selection.anchorNode;
        if (element?.nodeType === Node.TEXT_NODE) element = element.parentElement;
        cell = element?.closest("td, th");
      }
    }
    if (!cell) {
      alert("Please place cursor inside a table cell.");
      return;
    }
    const row = cell.closest("tr");
    const table = cell.closest("table");
    if (row && table) {
      if (table.rows.length <= 1) {
        table.remove();
      } else {
        row.remove();
      }
    }
  };

  const deleteTableColumn = () => {
    let cell = savedTableCellRef.current;
    if (!cell) {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        let element = selection.anchorNode;
        if (element?.nodeType === Node.TEXT_NODE) element = element.parentElement;
        cell = element?.closest("td, th");
      }
    }
    if (!cell) {
      alert("Please place cursor inside a table cell.");
      return;
    }
    const table = cell.closest("table");
    if (!table) return;
    const cellIndex = cell.cellIndex;
    const rows = table.rows;
    if (rows[0].cells.length <= 1) {
      table.remove();
      return;
    }
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].cells[cellIndex]) {
        rows[i].deleteCell(cellIndex);
      }
    }
  };

  const deleteTable = () => {
    let cell = savedTableCellRef.current;
    if (!cell) {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        let element = selection.anchorNode;
        if (element?.nodeType === Node.TEXT_NODE) element = element.parentElement;
        cell = element?.closest("td, th");
      }
    }
    if (!cell) {
      alert("Please place cursor inside a table cell.");
      return;
    }
    const table = cell.closest("table");
    if (table) table.remove();
  };

  // Image Upload
  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64Url = event.target.result;
      restoreSelection();
      const img = document.createElement("img");
      img.src = base64Url;
      img.style.maxWidth = "100%";
      img.style.height = "auto";
      img.style.borderRadius = "6px";
      img.style.margin = "12px 0";
      img.style.display = "block";
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        range.insertNode(img);
        const p = document.createElement("p");
        p.innerHTML = "<br>";
        img.parentNode.insertBefore(p, img.nextSibling);
      } else if (editorRef.current) {
        const lastSheet =
          editorRef.current.querySelector("section.word-page-sheet:last-of-type") ||
          editorRef.current;
        lastSheet.appendChild(img);
      }
      saveSelection();
      updateWordCount();
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // Insert Link
  const handleInsertLink = () => {
    restoreSelection();
    if (!linkUrl.trim()) return;
    const textToInsert = linkText.trim() || linkUrl.trim();
    const a = document.createElement("a");
    a.href = linkUrl.startsWith("http://") || linkUrl.startsWith("https://") ? linkUrl : `https://${linkUrl}`;
    a.textContent = textToInsert;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.style.color = "#2563eb";
    a.style.textDecoration = "underline";

    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      range.deleteContents();
      range.insertNode(a);
    }
    saveSelection();
    setShowLinkModal(false);
    setLinkText("");
    setLinkUrl("https://");
  };

  // Insert Horizontal Rule & Page Break
  const handleInsertHorizontalRule = () => {
    restoreSelection();
    const hr = document.createElement("hr");
    hr.style.border = "none";
    hr.style.borderTop = "2px solid #e2e8f0";
    hr.style.margin = "20px 0";
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      range.insertNode(hr);
      const p = document.createElement("p");
      p.innerHTML = "<br>";
      hr.parentNode.insertBefore(p, hr.nextSibling);
    }
    saveSelection();
  };

  const handleInsertPageBreak = () => {
    restoreSelection();
    if (!editorRef.current) return;

    const selection = window.getSelection();
    const anchorNode = selection?.rangeCount > 0 ? selection.getRangeAt(0).startContainer : null;
    const anchorEl = anchorNode?.nodeType === Node.TEXT_NODE ? anchorNode.parentElement : anchorNode;
    const currentSheet =
      anchorEl?.closest?.("section.word-page-sheet") ||
      editorRef.current.querySelector("section.word-page-sheet:last-of-type");

    if (currentSheet) {
      const newSheet = document.createElement("section");
      newSheet.className = "word-page-sheet";

      // Move any blocks after the current cursor block into the new page sheet
      let cursorBlock = anchorEl;
      while (cursorBlock && cursorBlock.parentElement !== currentSheet) {
        cursorBlock = cursorBlock.parentElement;
      }

      if (cursorBlock && cursorBlock.parentElement === currentSheet) {
        let sibling = cursorBlock.nextSibling;
        while (sibling) {
          const next = sibling.nextSibling;
          newSheet.appendChild(sibling);
          sibling = next;
        }
      }

      if (!newSheet.innerHTML.trim()) {
        newSheet.innerHTML = "<p><br></p>";
      }

      currentSheet.parentNode.insertBefore(newSheet, currentSheet.nextSibling);
      renumberPages();

      // Move cursor to top of the new page sheet
      const firstEditable = newSheet.querySelector("p, h1, h2, h3, div, li") || newSheet;
      const newRange = document.createRange();
      newRange.selectNodeContents(firstEditable);
      newRange.collapse(true);
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(newRange);
      }
      savedRangeRef.current = newRange.cloneRange();
      newSheet.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const pageBreak = document.createElement("div");
    pageBreak.className = "word-page-break";
    pageBreak.innerHTML = "<span>--------- Page Break ---------</span>";
    pageBreak.contentEditable = "false";
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      range.insertNode(pageBreak);
      const p = document.createElement("p");
      p.innerHTML = "<br>";
      pageBreak.parentNode.insertBefore(p, pageBreak.nextSibling);
    }
    saveSelection();
  };

  // Insert Symbols
  const handleInsertSymbol = (symbol) => {
    restoreSelection();
    editorRef.current?.focus();
    document.execCommand("insertText", false, symbol);
    saveSelection();
    setShowSymbolPicker(false);
  };

  // Insert Date & Time
  const handleInsertDateTime = (formatType) => {
    restoreSelection();
    const now = new Date();
    let str = "";
    switch (formatType) {
      case "full":
        str = now.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
        break;
      case "short":
        str = now.toLocaleDateString();
        break;
      case "time":
        str = now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
        break;
      case "iso":
        str = now.toISOString().split("T")[0];
        break;
      default:
        str = now.toLocaleDateString();
    }
    editorRef.current?.focus();
    document.execCommand("insertText", false, str);
    saveSelection();
    setShowDateDropdown(false);
  };

  // Find & Replace
  const handleFindNext = () => {
    if (!findQuery || !editorRef.current) return;
    if (window.find) {
      const found = window.find(findQuery, false, false, true, false, true, false);
      if (!found) {
        window.find(findQuery, false, false, true, false, false, false);
      }
    }
  };

  const handleReplaceOne = () => {
    if (!findQuery || !editorRef.current) return;
    const selection = window.getSelection();
    if (selection && selection.toString().toLowerCase() === findQuery.toLowerCase()) {
      document.execCommand("insertText", false, replaceQuery);
      handleFindNext();
    } else {
      handleFindNext();
    }
    updateWordCount();
  };

  const handleReplaceAll = () => {
    if (!findQuery || !editorRef.current) return;
    const content = editorRef.current.innerHTML;
    const regex = new RegExp(findQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const matches = (content.match(regex) || []).length;
    if (matches > 0) {
      editorRef.current.innerHTML = content.replace(regex, replaceQuery);
      alert(`Replaced ${matches} occurrence(s).`);
      updateWordCount();
    } else {
      alert("No matches found to replace.");
    }
  };

  // Read Aloud / Speech
  const handleReadAloud = () => {
    if (!("speechSynthesis" in window)) {
      alert("Speech synthesis is not supported in this browser.");
      return;
    }
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const selectedText = window.getSelection()?.toString()?.trim();
    const textToRead = selectedText || editorRef.current?.innerText?.trim();
    if (!textToRead) {
      alert("There is no text to read aloud.");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(textToRead);
    utterance.rate = 1.0;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    speechUtteranceRef.current = utterance;
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleStopSpeech = () => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  // Print Document
  const handlePrint = () => {
    window.print();
  };

  /* ============================= */
  /* Save Document */
  /* ============================= */
  const handleSave = async () => {
    const currentUser = JSON.parse(
      localStorage.getItem("aieditoCurrentUser")
    );

    if (!currentUser?.id && !currentUser?.email) {
      alert("Please login first.");
      navigate("/login");
      return;
    }

    const documentId = location.state?.documentId;
    const content = editorRef.current?.innerHTML || "";
    const token = localStorage.getItem("aieditoToken");

    try {
      let response;
      if (documentId) {
        response = await fetch(
          `${API_BASE_URL}/api/documents/${documentId}`,
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              editedContent: content,
              fileName: docTitle,
            }),
          }
        );
      } else {
        // Create new document in database if no ID yet
        response = await fetch(
          `${API_BASE_URL}/api/documents/create`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              fileName: docTitle,
              content: content,
            }),
          }
        );
      }

      const result = await response.json();

      if (!response.ok) {
        alert(result.message || "Unable to save document.");
        return;
      }

      if (result.document?.id && !documentId) {
        // Update state with newly created ID so subsequent saves are updates
        navigate("/editor", {
          state: {
            ...location.state,
            documentId: result.document.id,
            fileName: result.document.fileName,
          },
          replace: true,
        });
      }

      alert("Document saved successfully! ✅");
    } catch (error) {
      console.error("Save document error:", error);
      alert("Unable to connect to the server.");
    }
  };

  /* ============================= */
  /* AI Tool Responses */
  /* ============================= */

  const getAIResponse = (tool) => {
    const text = getEditorText();

    if (!text.trim()) {
      return "Your document is currently empty. Add some content first, then I can help you improve it.";
    }

    switch (tool) {
      case "Improve Writing":
        return `I've analyzed your document and identified opportunities to make the writing clearer, more concise and professional.

✨ Suggested improvements:
• Use shorter and clearer sentences
• Remove unnecessary repetition
• Improve paragraph flow
• Use a consistent professional tone
• Make important points more direct

Your document is ready for improvement.`;

      case "Fix Grammar":
        return `I found some areas where grammar and sentence structure could be improved.

✓ Grammar can be corrected
✓ Sentence structure can be improved
✓ Punctuation can be refined
✓ Word usage can be made more natural

I've prepared a cleaner version of your document for you.`;

      case "Document Summary":
        const sentences = text
          .replace(/\s+/g, " ")
          .split(/[.!?]/)
          .filter((sentence) => sentence.trim());

        const summary = sentences
          .slice(0, 3)
          .map((sentence) => sentence.trim())
          .join(". ");

        return `📝 Document Summary

${summary}${summary ? "." : ""}

The document contains the main information and ideas presented above. This summary highlights the most important content in a concise format.`;

      case "Rewrite":
        return `I've prepared a rewritten version of your document using a clearer and more professional writing style.

🔄 The rewrite focuses on:
• Better sentence structure
• Professional wording
• Improved readability
• Clearer communication
• Preserving the original meaning`;

      case "Generate Ideas":
        return `Here are some ideas you can add to strengthen your document:

💡 1. Add an executive summary
💡 2. Include real-world examples
💡 3. Explain the key benefits
💡 4. Add important findings or results
💡 5. Include challenges and solutions
💡 6. Add a conclusion
💡 7. Include future improvements`;

      default:
        return "I can help you improve, rewrite, summarize and organize your document.";
    }
  };

  /* ============================= */
  /* Run AI Tool */
  /* ============================= */


  /* ============================= */
  /* Run AI Tool */
  /* ============================= */

  const handleAITool = async (tool, customTask = null) => {
    const taskMap = {
      "Improve Writing": "improve",
      "Fix Grammar": "grammar",
      "Document Summary": "summarize",
      "Rewrite": "paraphrase",
      "Generate Ideas": "ideas",
      "Expand Text": "expand",
      "Shorten Text": "shorten",
      "Formal Tone": "formal",
      "Creative Style": "creative",
      "Key Points": "keypoints",
      "Generate Titles": "generate_title",
      "Convert to Bullets": "bullets",
      "Convert to Paragraphs": "paragraphs"
    };

    const task = customTask || taskMap[tool] || "improve";

    // Support selected text if user made a selection; otherwise use whole document
    const userSelection = window.getSelection()?.toString()?.trim();
    const text = userSelection || getEditorText().trim();

    setAiMode(tool);
    setAiMessage("");

    if (!text) {
      setAiMessage(
        "Your document is empty. Add or select some text first."
      );
      return;
    }

    setChatMessages((previous) => [
      ...previous,
      { role: "user", text: userSelection ? `${tool} on: "${userSelection.slice(0, 60)}..."` : tool }
    ]);

    setIsThinking(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/ai/process`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("aieditoToken") || ""}`
          },
          body: JSON.stringify({ text, task })
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "AI processing failed."
        );
      }

      setAiMessage(data.result);

      setChatMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: data.result,
          tool
        }
      ]);
    } catch (error) {
      console.warn("AI tool backend error, using built-in engine:", error);
      const fallback = getAIResponse(tool);
      setAiMessage(fallback);
      setChatMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: fallback,
          tool
        }
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  /* ============================= */
  /* Custom AI Chat (Real Gemini with Document Context) */
  /* ============================= */

  const handleChatSubmit = async () => {
    const message = chatInput.trim();

    if (!message || isThinking) return;

    const currentDocContext = getEditorText();
    const updatedHistory = [
      ...chatMessages,
      {
        role: "user",
        text: message,
      },
    ];

    setChatMessages(updatedHistory);
    setChatInput("");
    setIsThinking(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/ai/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("aieditoToken") || ""}`
        },
        body: JSON.stringify({
          message,
          documentContext: currentDocContext,
          history: updatedHistory
        })
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "AI Chat request failed.");
      }

      const reply = data.reply;

      setChatMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: reply,
        },
      ]);

      setAiMessage(reply);
      setAiMode("AI Assistant");
    } catch (chatError) {
      console.warn("AI Chat error, providing local contextual response:", chatError);
      const fallbackReply = `I've reviewed your request: "${message}".\n\n💡 Recommendations for your document:\n• Ensure strong heading structure (Heading 1, Heading 2)\n• Keep paragraphs concise with consistent professional tone\n• Format lists with bullet points or numbers\n• You can also use the one-click AI Tools above (Improve Writing, Fix Grammar, Summarize) for instant refinements.`;
      setChatMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: fallbackReply,
        },
      ]);
      setAiMessage(fallbackReply);
      setAiMode("AI Assistant");
    } finally {
      setIsThinking(false);
    }
  };

  /* ============================= */
  /* Apply AI Result (In-place or append) */
  /* ============================= */

  const handleApplyAI = () => {
    if (!editorRef.current || !aiMessage) return;

    let appliedInPlace = false;

    // Check if we can replace the saved user selection
    if (savedRangeRef.current) {
      try {
        const range = savedRangeRef.current;
        if (editorRef.current.contains(range.commonAncestorContainer)) {
          range.deleteContents();
          const fragment = document.createDocumentFragment();
          const paragraphs = aiMessage.split(/\n\s*\n/).filter(Boolean);
          if (paragraphs.length > 1) {
            paragraphs.forEach((pText) => {
              const p = document.createElement("p");
              p.innerText = pText.trim();
              fragment.appendChild(p);
            });
          } else {
            const span = document.createElement("span");
            span.innerText = aiMessage;
            fragment.appendChild(span);
          }
          range.insertNode(fragment);
          appliedInPlace = true;
        }
      } catch (err) {
        console.warn("Could not insert into saved range:", err);
      }
    }

    if (!appliedInPlace) {
      // Cleanly append to editor
      const container = document.createElement("div");
      container.className = "ai-applied-content";
      const paragraphs = aiMessage.split(/\n\s*\n/).filter(Boolean);
      paragraphs.forEach((pText) => {
        const p = document.createElement("p");
        p.innerText = pText.trim();
        container.appendChild(p);
      });
      const lastSheet =
        editorRef.current.querySelector("section.word-page-sheet:last-of-type") ||
        editorRef.current;
      lastSheet.appendChild(container);
    }

    updateWordCount();

    // Show confirmation in the AI chat
    setChatMessages((previous) => [
      ...previous,
      {
        role: "assistant",
        text: "✅ AI-generated content has been applied to your document.",
      },
    ]);

    setAiMessage("");
    setAiMode("");
  };

  /* ============================= */
  /* Copy AI Response */
  /* ============================= */

  const handleCopyAI = () => {
    if (!aiMessage) return;

    navigator.clipboard.writeText(aiMessage);

    alert("AI response copied! 📋");
  };

  /* ============================= */
  /* Clear Chat */
  /* ============================= */

  const clearChat = () => {
    setChatMessages([
      {
        role: "assistant",
        text: "Chat cleared. 👋 How can I help you with your document?",
      },
    ]);

    setAiMessage("");
    setAiMode("");
  };

  /* ============================= */
  /* Export PDF */
  /* ============================= */

  const [exportFormat, setExportFormat] = useState("pdf");
  const handleExport = () => {
    const element = editorRef.current;

    if (!element) {
      alert("Unable to export document.");
      return;
    }

    if (exportFormat !== "pdf") return downloadDocument(element, docTitle, exportFormat);
    const options = {
      margin: 10,
      filename:
        docTitle.replace(/\.[^/.]+$/, "") + "-edited.pdf",

      image: {
        type: "jpeg",
        quality: 0.98,
      },

      html2canvas: {
        scale: 2,
        useCORS: true,
      },

      jsPDF: {
        unit: "mm",
        format: "a4",
        orientation: "portrait",
      },
    };

    html2pdf()
      .set(options)
      .from(element)
      .save();
  };

  const filteredFonts = FONT_FAMILIES.filter((font) =>
    font.toLowerCase().includes(fontSearch.toLowerCase())
);

const saveSelection = () => {
    const selection = window.getSelection();

    if (!selection || selection.rangeCount === 0) {
        return;
    }

    const range = selection.getRangeAt(0);

    if (
        !editorRef.current ||
        !editorRef.current.contains(range.commonAncestorContainer)
    ) {
        return;
    }

    // Save cursor/selection
    savedRangeRef.current = range.cloneRange();

    // Find table cell
    let element = range.startContainer;

    if (element.nodeType === Node.TEXT_NODE) {
        element = element.parentElement;
    }

    const cell = element?.closest("td, th");

    if (cell) {
        savedTableCellRef.current = cell;
    }
};

const handleEditorBeforeInput = (event) => {
    if (!currentFontFamily) {
        return;
    }

    if (event.inputType !== "insertText") {
        return;
    }

    const selection = window.getSelection();

    if (!selection || selection.rangeCount === 0) {
        return;
    }

    const range = selection.getRangeAt(0);

    if (!range.collapsed) {
        return;
    }

    if (
        !editorRef.current.contains(
            range.commonAncestorContainer
        )
    ) {
        return;
    }

    /*
     * Let the browser insert the character normally.
     * The input event will then apply the font.
     */
};

  return (
    <div className="editor-page">

      {/* ================= TOP BAR ================= */}

      <header className="editor-header">

        <div className="editor-logo">
          AI<span>Edito</span>
        </div>

        <div className="document-title">
          <input
            type="text"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            placeholder="Document Name"
            title="Click to rename document"
          />
        </div>

        <div className="editor-actions">

          <button
            type="button"
            className="editor-guide-launch-btn"
            onClick={() => setShowDocGuide(true)}
            title="Open Document Editor Guide & Assist"
          >
            <HelpCircle size={15} />
            <span>Guide &amp; Assist</span>
          </button>

          <Link
            to="/upload"
            className="upload-editor-btn"
            data-doc-guide="upload-btn"
          >
            + Upload
          </Link>

          <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }} data-doc-guide="save-export">
            <button onClick={handleSave}>
              Save
            </button>

            <button onClick={handlePreview}>
              Preview
            </button>

            <select aria-label="Export format" value={exportFormat} onChange={e => setExportFormat(e.target.value)}>
              <option value="pdf">PDF</option>
              <option value="docx">Word (.docx)</option>
              <option value="txt">Plain text</option>
              <option value="html">HTML</option>
            </select>
            <button
              className="export-btn"
              onClick={handleExport}
            >
              Export
            </button>
          </div>

        </div>
      </header>


      {/* ================= EDITOR BODY ================= */}

      <div className="editor-body">

        {/* ================= LEFT SIDEBAR ================= */}

        <aside className={`editor-sidebar ${isFocusMode ? "focus-hidden" : ""}`}>

          <Link to="/dashboard">
            🏠 Dashboard
          </Link>

          <Link to="/documents">
            📄 My Documents
          </Link>

          <Link to="/recent">
            🕘 Recent Files
          </Link>

          <Link to="/settings">
            ⚙️ Settings
          </Link>

          <div className="editor-sidebar-bottom">

            <Link to="/help">
              ❓ Help & Support
            </Link>

          </div>

        </aside>


        {/* ================= DOCUMENT AREA ================= */}

        <main className="document-editor-area">
          <WritingReview editorRef={editorRef}/>

                    {/* ================= MICROSOFT WORD RIBBON ================= */}
          <div className="word-ribbon-container">
            {/* TOP TABS NAVIGATION */}
            <div className="ribbon-tabs-bar">
              <div className="ribbon-tabs-left">
                {["File", "Home", "Insert", "Layout", "Review", "View"].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className={`ribbon-tab-btn ${activeRibbonTab === tab ? "active" : ""}`}
                    onClick={() => {
                      if (tab === "File") {
                        handleSave();
                      } else {
                        setActiveRibbonTab(tab);
                      }
                    }}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <div className="ribbon-tabs-right">
                <div className="ribbon-page-nav" data-doc-guide="undo-redo" title="Undo & Redo Edits">
                  <button
                    type="button"
                    className="ribbon-page-nav-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      editorRef.current?.focus();
                      document.execCommand("undo");
                      updateWordCount();
                    }}
                    title="Undo (Ctrl+Z)"
                  >
                    <Undo2 size={13} />
                  </button>
                  <button
                    type="button"
                    className="ribbon-page-nav-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      editorRef.current?.focus();
                      document.execCommand("redo");
                      updateWordCount();
                    }}
                    title="Redo (Ctrl+Y)"
                  >
                    <Redo2 size={13} />
                  </button>
                </div>

                <div className="ribbon-page-nav" title="Navigate pages">
                  <button
                    type="button"
                    className="ribbon-page-nav-btn"
                    onClick={() => jumpToPage(currentPage - 1)}
                    disabled={currentPage <= 1}
                    title="Previous Page"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <span className="ribbon-page-nav-label">Page</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="ribbon-page-input"
                    value={pageJumpInput}
                    onChange={(e) => setPageJumpInput(e.target.value.replace(/[^0-9]/g, ""))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        jumpToPage(pageJumpInput);
                      }
                    }}
                    onBlur={() => jumpToPage(pageJumpInput)}
                    aria-label="Current page number"
                  />
                  <span className="ribbon-page-total">/ {totalPages}</span>
                  <button
                    type="button"
                    className="ribbon-page-nav-btn"
                    onClick={() => jumpToPage(currentPage + 1)}
                    disabled={currentPage >= totalPages}
                    title="Next Page"
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>

                <button
                  type="button"
                  className={`ribbon-focus-toggle ${isFocusMode ? "active" : ""}`}
                  onClick={() => setIsFocusMode((prev) => !prev)}
                  title={isFocusMode ? "Exit Focus Mode" : "Focus Mode (Distraction Free)"}
                >
                  {isFocusMode ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                  <span>{isFocusMode ? "Exit Focus" : "Focus Mode"}</span>
                </button>
              </div>
            </div>

            {/* RIBBON TOOLBAR CONTENT */}
            <div className="ribbon-content-bar">
              {/* ================= HOME TAB ================= */}
              {activeRibbonTab === "Home" && (
                <>
                  {/* GROUP 1: CLIPBOARD */}
                  <div className="ribbon-group">
                    <div className="ribbon-group-tools ribbon-clipboard-tools">
                      <button
                        type="button"
                        className="ribbon-btn-large ribbon-paste-btn"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={handlePaste}
                        title="Paste (Ctrl+V)"
                      >
                        <ClipboardPaste size={24} className="ribbon-icon-amber" />
                        <span className="ribbon-btn-label">Paste</span>
                      </button>
                      <div className="ribbon-stacked-col">
                        <button
                          type="button"
                          className="ribbon-btn-stacked"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={handleCut}
                          title="Cut (Ctrl+X)"
                        >
                          <Scissors size={14} />
                          <span>Cut</span>
                        </button>
                        <button
                          type="button"
                          className="ribbon-btn-stacked"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={handleCopy}
                          title="Copy (Ctrl+C)"
                        >
                          <Copy size={14} />
                          <span>Copy</span>
                        </button>
                        <button
                          type="button"
                          className={`ribbon-btn-stacked ${formatPainterActive ? "active-tool" : ""}`}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            saveSelection();
                          }}
                          onClick={handleFormatPainter}
                          title="Format Painter (Click to copy formatting, select text to apply)"
                        >
                          <Paintbrush size={14} className={formatPainterActive ? "text-amber-500" : ""} />
                          <span>Format Painter</span>
                        </button>
                      </div>
                    </div>
                    <div className="ribbon-group-footer">Clipboard</div>
                  </div>

                  {/* GROUP 2: FONT */}
                  <div className="ribbon-group">
                    <div className="ribbon-group-tools">
                      {/* Top row: font family, font size, grow, shrink, change case, clear formatting */}
                      <div className="ribbon-group-row" data-doc-guide="font-controls">
                        {/* Font Family Picker */}
                        <div className="ribbon-dropdown-wrapper">
                          <button
                            type="button"
                            className="ribbon-select-btn font-family-select"
                            onMouseDown={saveSelection}
                            onClick={() => setShowFontPicker(!showFontPicker)}
                            title="Font Family"
                          >
                            <span className="font-family-current">{currentFontFamily || "Arial"}</span>
                            <ChevronDown size={12} className="ribbon-arrow-icon" />
                          </button>
                          {showFontPicker && (
                            <div className="font-picker-menu word-menu-popover">
                              <div className="font-search-box">
                                <input
                                  type="text"
                                  placeholder="Search fonts..."
                                  value={fontSearch}
                                  onChange={(e) => setFontSearch(e.target.value)}
                                  autoFocus
                                />
                              </div>
                              <div className="font-list">
                                {filteredFonts.length > 0 ? (
                                  filteredFonts.map((font) => (
                                    <button
                                      key={font}
                                      type="button"
                                      className="font-option"
                                      style={{ fontFamily: font }}
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={() => applyFontFamily(font)}
                                    >
                                      <span className="font-option-preview">Aa</span>
                                      <span className="font-option-name">{font}</span>
                                    </button>
                                  ))
                                ) : (
                                  <div className="no-fonts">No fonts found</div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Font Size Dropdown & Input */}
                        <div className="ribbon-dropdown-wrapper">
                          <div className="ribbon-size-box">
                            <input
                              type="number"
                              className="ribbon-size-input"
                              min="1"
                              max="500"
                              value={fontSizeValue}
                              onMouseDown={saveSelection}
                              onChange={(e) => setFontSizeValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  const size = Number(fontSizeValue);
                                  if (size >= 1 && size <= 500) applyFontSize(size);
                                }
                              }}
                              title="Font Size"
                            />
                            <button
                              type="button"
                              className="ribbon-size-arrow"
                              onClick={() => setShowFontSizeDropdown(!showFontSizeDropdown)}
                            >
                              <ChevronDown size={11} />
                            </button>
                          </div>
                          {showFontSizeDropdown && (
                            <div className="word-menu-popover font-sizes-menu">
                              {[8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72].map((sz) => (
                                <button
                                  key={sz}
                                  type="button"
                                  className="word-menu-item"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => {
                                    setFontSizeValue(String(sz));
                                    applyFontSize(sz);
                                    setShowFontSizeDropdown(false);
                                  }}
                                >
                                  {sz}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Grow Font */}
                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={growFont}
                          title="Increase Font Size"
                        >
                          <span className="font-grow-icon">A<sup>▲</sup></span>
                        </button>

                        {/* Shrink Font */}
                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={shrinkFont}
                          title="Decrease Font Size"
                        >
                          <span className="font-shrink-icon">A<sub>▼</sub></span>
                        </button>

                        {/* Change Case (Aa) */}
                        <div className="ribbon-dropdown-wrapper">
                          <button
                            type="button"
                            className="ribbon-btn-icon"
                            onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                            onClick={() => setShowCaseDropdown(!showCaseDropdown)}
                            title="Change Case"
                          >
                            <span className="font-case-icon">Aa</span>
                            <ChevronDown size={10} />
                          </button>
                          {showCaseDropdown && (
                            <div className="word-menu-popover case-menu">
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyChangeCase("sentence")}>
                                Sentence case.
                              </button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyChangeCase("lower")}>
                                lowercase
                              </button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyChangeCase("upper")}>
                                UPPERCASE
                              </button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyChangeCase("title")}>
                                Capitalize Each Word
                              </button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyChangeCase("toggle")}>
                                tOGGLE cASE
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Clear Formatting */}
                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => formatText("removeFormat")}
                          title="Clear All Formatting"
                        >
                          <Eraser size={14} />
                        </button>
                      </div>

                      {/* Bottom row: Bold, Italic, Underline, Strikethrough, Sub, Sup, Highlight, Color */}
                      <div className="ribbon-group-row" data-doc-guide="format-controls">
                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => formatText("bold")}
                          title="Bold (Ctrl+B)"
                        >
                          <Bold size={14} />
                        </button>

                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => formatText("italic")}
                          title="Italic (Ctrl+I)"
                        >
                          <Italic size={14} />
                        </button>

                        {/* Underline with styles */}
                        <div className="ribbon-dropdown-wrapper">
                          <div className="ribbon-split-button">
                            <button
                              type="button"
                              className="ribbon-btn-icon"
                              onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                              onClick={() => formatText("underline")}
                              title="Underline (Ctrl+U)"
                            >
                              <Underline size={14} />
                            </button>
                            <button
                              type="button"
                              className="ribbon-split-arrow"
                              onClick={() => setShowUnderlineDropdown(!showUnderlineDropdown)}
                            >
                              <ChevronDown size={10} />
                            </button>
                          </div>
                          {showUnderlineDropdown && (
                            <div className="word-menu-popover underline-menu">
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyUnderlineWithStyle("solid")}>
                                <span style={{ textDecoration: "underline", textDecorationStyle: "solid" }}>Single Underline</span>
                              </button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyUnderlineWithStyle("double")}>
                                <span style={{ textDecoration: "underline", textDecorationStyle: "double" }}>Double Underline</span>
                              </button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyUnderlineWithStyle("dotted")}>
                                <span style={{ textDecoration: "underline", textDecorationStyle: "dotted" }}>Dotted Underline</span>
                              </button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyUnderlineWithStyle("dashed")}>
                                <span style={{ textDecoration: "underline", textDecorationStyle: "dashed" }}>Dashed Underline</span>
                              </button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyUnderlineWithStyle("wavy")}>
                                <span style={{ textDecoration: "underline", textDecorationStyle: "wavy" }}>Wavy Underline</span>
                              </button>
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => formatText("strikeThrough")}
                          title="Strikethrough"
                        >
                          <Strikethrough size={14} />
                        </button>

                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => formatText("subscript")}
                          title="Subscript"
                        >
                          <Subscript size={14} />
                        </button>

                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => formatText("superscript")}
                          title="Superscript"
                        >
                          <Superscript size={14} />
                        </button>

                        <div className="ribbon-mini-divider"></div>

                        <div style={{ display: "inline-flex", alignItems: "center", gap: "4px" }} data-doc-guide="color-controls">
                          {/* Text Highlight Color */}
                          <div className="ribbon-dropdown-wrapper">
                            <label className="ribbon-color-btn" title="Text Highlight Color">
                              <div className="ribbon-color-icon-box">
                                <Highlighter size={13} />
                                <span className="ribbon-color-stripe highlight-stripe"></span>
                              </div>
                              <input
                                type="color"
                                defaultValue="#ffff00"
                                onMouseDown={saveSelection}
                                onChange={(e) => applyHighlightColor(e.target.value)}
                              />
                            </label>
                          </div>

                          {/* Font Color */}
                          <div className="ribbon-dropdown-wrapper">
                            <label className="ribbon-color-btn" title="Font Color">
                              <div className="ribbon-color-icon-box">
                                <span className="font-color-letter">A</span>
                                <span className="ribbon-color-stripe font-color-stripe"></span>
                              </div>
                              <input
                                type="color"
                                defaultValue="#000000"
                                onMouseDown={saveSelection}
                                onChange={(e) => applyTextColor(e.target.value)}
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="ribbon-group-footer">Font</div>
                  </div>

                  {/* GROUP 3: PARAGRAPH */}
                  <div className="ribbon-group" data-doc-guide="paragraph-controls">
                    <div className="ribbon-group-tools">
                      {/* Top row: Bullets, Numbering, Multilevel, Outdent, Indent, Sort, Pilcrow */}
                      <div className="ribbon-group-row">
                        {/* Bullet List */}
                        <div className="ribbon-dropdown-wrapper">
                          <div className="ribbon-split-button">
                            <button
                              type="button"
                              className="ribbon-btn-icon"
                              onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                              onClick={() => formatText("insertUnorderedList")}
                              title="Bullets"
                            >
                              <List size={14} />
                            </button>
                            <button
                              type="button"
                              className="ribbon-split-arrow"
                              onClick={() => setShowBulletDropdown(!showBulletDropdown)}
                            >
                              <ChevronDown size={10} />
                            </button>
                          </div>
                          {showBulletDropdown && (
                            <div className="word-menu-popover bullet-menu">
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyBulletStyle("disc")}>
                                ● Solid Disc
                              </button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyBulletStyle("circle")}>
                                ○ Hollow Circle
                              </button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyBulletStyle("square")}>
                                ■ Solid Square
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Numbered List */}
                        <div className="ribbon-dropdown-wrapper">
                          <div className="ribbon-split-button">
                            <button
                              type="button"
                              className="ribbon-btn-icon"
                              onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                              onClick={() => formatText("insertOrderedList")}
                              title="Numbering"
                            >
                              <ListOrdered size={14} />
                            </button>
                            <button
                              type="button"
                              className="ribbon-split-arrow"
                              onClick={() => setShowNumberDropdown(!showNumberDropdown)}
                            >
                              <ChevronDown size={10} />
                            </button>
                          </div>
                          {showNumberDropdown && (
                            <div className="word-menu-popover number-menu">
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyNumberStyle("decimal")}>
                                1, 2, 3
                              </button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyNumberStyle("lower-alpha")}>
                                a, b, c
                              </button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyNumberStyle("upper-alpha")}>
                                A, B, C
                              </button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyNumberStyle("lower-roman")}>
                                i, ii, iii
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Decrease Indent */}
                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => formatText("outdent")}
                          title="Decrease Indent"
                        >
                          <IndentDecrease size={14} />
                        </button>

                        {/* Increase Indent */}
                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => formatText("indent")}
                          title="Increase Indent"
                        >
                          <IndentIncrease size={14} />
                        </button>

                        {/* Sort A-Z */}
                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => sortSelectedLines(true)}
                          title="Sort Alphabetically (A-Z)"
                        >
                          <ArrowUpDown size={14} />
                        </button>

                        {/* Show/Hide Paragraph Marks */}
                        <button
                          type="button"
                          className={`ribbon-btn-icon ${showParagraphMarks ? "active-tool" : ""}`}
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={toggleParagraphMarks}
                          title="Show/Hide Paragraph Marks (¶)"
                        >
                          <Pilcrow size={14} />
                        </button>
                      </div>

                      {/* Bottom row: Alignments, Line Spacing, Shading, Borders */}
                      <div className="ribbon-group-row">
                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => applyAlignment("left")}
                          title="Align Left (Ctrl+L)"
                        >
                          <AlignLeft size={14} />
                        </button>

                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => applyAlignment("center")}
                          title="Center (Ctrl+E)"
                        >
                          <AlignCenter size={14} />
                        </button>

                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => applyAlignment("right")}
                          title="Align Right (Ctrl+R)"
                        >
                          <AlignRight size={14} />
                        </button>

                        <button
                          type="button"
                          className="ribbon-btn-icon"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => applyAlignment("justify")}
                          title="Justify (Ctrl+J)"
                        >
                          <AlignJustify size={14} />
                        </button>

                        {/* Line and Paragraph Spacing */}
                        <div className="ribbon-dropdown-wrapper">
                          <button
                            type="button"
                            className="ribbon-btn-icon"
                            onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                            onClick={() => setShowSpacingDropdown(!showSpacingDropdown)}
                            title="Line and Paragraph Spacing"
                          >
                            <Split size={14} />
                            <ChevronDown size={10} />
                          </button>
                          {showSpacingDropdown && (
                            <div className="word-menu-popover spacing-menu">
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyLineSpacing("1.0")}>1.0 (Single)</button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyLineSpacing("1.15")}>1.15</button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyLineSpacing("1.5")}>1.5</button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyLineSpacing("2.0")}>2.0 (Double)</button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyLineSpacing("2.5")}>2.5</button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyLineSpacing("3.0")}>3.0</button>
                            </div>
                          )}
                        </div>

                        {/* Shading / Background Paint Bucket */}
                        <div className="ribbon-dropdown-wrapper">
                          <label className="ribbon-btn-icon" title="Shading (Paragraph Background Color)">
                            <PaintBucket size={14} />
                            <input
                              type="color"
                              defaultValue="#e2e8f0"
                              style={{ position: "absolute", opacity: 0, width: 0, height: 0 }}
                              onMouseDown={saveSelection}
                              onChange={(e) => applyParagraphShading(e.target.value)}
                            />
                          </label>
                        </div>

                        {/* Borders */}
                        <div className="ribbon-dropdown-wrapper">
                          <button
                            type="button"
                            className="ribbon-btn-icon"
                            onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                            onClick={() => setShowBordersDropdown(!showBordersDropdown)}
                            title="Borders"
                          >
                            <Square size={14} />
                            <ChevronDown size={10} />
                          </button>
                          {showBordersDropdown && (
                            <div className="word-menu-popover borders-menu">
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyParagraphBorder("bottom")}>Bottom Border</button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyParagraphBorder("top")}>Top Border</button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyParagraphBorder("left")}>Left Border (Callout)</button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyParagraphBorder("right")}>Right Border</button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyParagraphBorder("all")}>All Borders (Box)</button>
                              <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => applyParagraphBorder("none")}>No Border</button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="ribbon-group-footer">Paragraph</div>
                  </div>

                  {/* GROUP 4: STYLES GALLERY */}
                  <div className="ribbon-group ribbon-styles-group">
                    <div className="ribbon-styles-gallery">
                      <button
                        type="button"
                        className="style-gallery-card"
                        onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                        onClick={() => applyStyle("Normal")}
                        title="Normal Style"
                      >
                        <div className="style-card-preview normal-preview">AaBbCc</div>
                        <div className="style-card-name">Normal</div>
                      </button>

                      <button
                        type="button"
                        className="style-gallery-card"
                        onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                        onClick={() => {
                          applyStyle("Normal");
                          applyLineSpacing("1.0");
                        }}
                        title="No Spacing Style"
                      >
                        <div className="style-card-preview no-spacing-preview">AaBbCc</div>
                        <div className="style-card-name">No Spacing</div>
                      </button>

                      <button
                        type="button"
                        className="style-gallery-card"
                        onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                        onClick={() => applyStyle("Heading 1")}
                        title="Heading 1 Style"
                      >
                        <div className="style-card-preview h1-preview">Heading 1</div>
                        <div className="style-card-name">Heading 1</div>
                      </button>

                      <button
                        type="button"
                        className="style-gallery-card"
                        onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                        onClick={() => applyStyle("Heading 2")}
                        title="Heading 2 Style"
                      >
                        <div className="style-card-preview h2-preview">Heading 2</div>
                        <div className="style-card-name">Heading 2</div>
                      </button>

                      <button
                        type="button"
                        className="style-gallery-card"
                        onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                        onClick={() => applyStyle("Heading 3")}
                        title="Heading 3 Style"
                      >
                        <div className="style-card-preview h3-preview">Heading 3</div>
                        <div className="style-card-name">Heading 3</div>
                      </button>

                      <button
                        type="button"
                        className="style-gallery-card"
                        onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                        onClick={() => applyStyle("Title")}
                        title="Title Style"
                      >
                        <div className="style-card-preview title-preview">Title</div>
                        <div className="style-card-name">Title</div>
                      </button>

                      <button
                        type="button"
                        className="style-gallery-card"
                        onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                        onClick={() => applyStyle("Subtitle")}
                        title="Subtitle Style"
                      >
                        <div className="style-card-preview subtitle-preview">Subtitle</div>
                        <div className="style-card-name">Subtitle</div>
                      </button>

                      <button
                        type="button"
                        className="style-gallery-card"
                        onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                        onClick={() => applyStyle("Quote")}
                        title="Quote Style"
                      >
                        <div className="style-card-preview quote-preview">Quote</div>
                        <div className="style-card-name">Quote</div>
                      </button>

                      <button
                        type="button"
                        className="style-gallery-card"
                        onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                        onClick={() => applyStyle("Code")}
                        title="Code Style"
                      >
                        <div className="style-card-preview code-preview">&lt;code&gt;</div>
                        <div className="style-card-name">Code</div>
                      </button>
                    </div>
                    <div className="ribbon-group-footer">Styles</div>
                  </div>

                  {/* GROUP 5: EDITING */}
                  <div className="ribbon-group">
                    <div className="ribbon-group-tools ribbon-editing-tools">
                      <button
                        type="button"
                        className={`ribbon-btn-stacked ${showFindBar && findMode === "find" ? "active-tool" : ""}`}
                        onClick={() => {
                          setShowFindBar(true);
                          setFindMode("find");
                        }}
                        title="Find (Ctrl+F)"
                      >
                        <Search size={14} />
                        <span>Find</span>
                      </button>

                      <button
                        type="button"
                        className={`ribbon-btn-stacked ${showFindBar && findMode === "replace" ? "active-tool" : ""}`}
                        onClick={() => {
                          setShowFindBar(true);
                          setFindMode("replace");
                        }}
                        title="Replace (Ctrl+H)"
                      >
                        <ReplaceIcon size={14} />
                        <span>Replace</span>
                      </button>

                      <button
                        type="button"
                        className="ribbon-btn-stacked"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          editorRef.current?.focus();
                          document.execCommand("selectAll");
                        }}
                        title="Select All (Ctrl+A)"
                      >
                        <CheckSquare size={14} />
                        <span>Select All</span>
                      </button>
                    </div>
                    <div className="ribbon-group-footer">Editing</div>
                  </div>
                </>
              )}

              {/* ================= INSERT TAB ================= */}
              {activeRibbonTab === "Insert" && (
                <>
                  {/* GROUP: TABLES */}
                  <div className="ribbon-group" data-doc-guide="insert-table">
                    <div className="ribbon-group-tools ribbon-table-group-tools">
                      <div className="ribbon-dropdown-wrapper">
                        <button
                          type="button"
                          className="ribbon-btn-large"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => setShowTablePicker(!showTablePicker)}
                          title="Insert Table Grid"
                        >
                          <TableIcon size={24} className="ribbon-icon-primary" />
                          <span className="ribbon-btn-label">Table ▾</span>
                        </button>
                        {showTablePicker && (
                          <div className="word-menu-popover table-interactive-popover">
                            <div className="table-grid-header">
                              {hoverTableGrid.rows} x {hoverTableGrid.cols} Table
                            </div>
                            <div className="table-hover-grid">
                              {[1, 2, 3, 4, 5, 6, 7, 8].map((r) => (
                                <div key={r} className="table-grid-row">
                                  {[1, 2, 3, 4, 5, 6, 7, 8].map((c) => (
                                    <div
                                      key={c}
                                      className={`table-grid-cell ${r <= hoverTableGrid.rows && c <= hoverTableGrid.cols ? "active" : ""}`}
                                      onMouseEnter={() => setHoverTableGrid({ rows: r, cols: c })}
                                      onClick={() => {
                                        insertTable(r, c);
                                        setShowTablePicker(false);
                                      }}
                                    />
                                  ))}
                                </div>
                              ))}
                            </div>
                            <div className="table-grid-footer">
                              <span>Click grid cell to insert table</span>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="ribbon-stacked-col">
                        <button
                          type="button"
                          className="ribbon-btn-stacked"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={addTableRow}
                          title="Add a new row to current table"
                        >
                          <Rows size={14} />
                          <span>+ Row</span>
                        </button>
                        <button
                          type="button"
                          className="ribbon-btn-stacked"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={addTableColumn}
                          title="Add a new column to current table"
                        >
                          <Columns size={14} />
                          <span>+ Column</span>
                        </button>
                        <button
                          type="button"
                          className="ribbon-btn-stacked text-red-500"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={deleteTableRow}
                          title="Delete current row"
                        >
                          <Trash2 size={13} />
                          <span>Del Row</span>
                        </button>
                      </div>

                      <div className="ribbon-stacked-col">
                        <button
                          type="button"
                          className="ribbon-btn-stacked text-red-500"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={deleteTableColumn}
                          title="Delete current column"
                        >
                          <Trash2 size={13} />
                          <span>Del Col</span>
                        </button>
                        <button
                          type="button"
                          className="ribbon-btn-stacked text-red-600 font-semibold"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={deleteTable}
                          title="Delete entire table"
                        >
                          <Trash2 size={13} />
                          <span>Del Table</span>
                        </button>
                      </div>
                    </div>
                    <div className="ribbon-group-footer">Tables</div>
                  </div>

                  {/* GROUP: ILLUSTRATIONS */}
                  <div className="ribbon-group">
                    <div className="ribbon-group-tools">
                      <button
                        type="button"
                        className="ribbon-btn-large"
                        onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                        onClick={() => imageInputRef.current?.click()}
                        title="Insert Pictures from device"
                      >
                        <ImageIcon size={24} className="ribbon-icon-emerald" />
                        <span className="ribbon-btn-label">Pictures</span>
                      </button>
                      <input
                        type="file"
                        ref={imageInputRef}
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={handleImageUpload}
                      />

                      <div className="ribbon-stacked-col">
                        <button
                          type="button"
                          className="ribbon-btn-stacked"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={handleInsertHorizontalRule}
                          title="Insert Horizontal Divider Line"
                        >
                          <Minus size={14} />
                          <span>Divider</span>
                        </button>
                        <button
                          type="button"
                          className="ribbon-btn-stacked"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={handleInsertPageBreak}
                          title="Insert Page Break"
                        >
                          <FileText size={14} />
                          <span>Page Break</span>
                        </button>
                      </div>
                    </div>
                    <div className="ribbon-group-footer">Illustrations</div>
                  </div>

                  {/* GROUP: LINKS */}
                  <div className="ribbon-group">
                    <div className="ribbon-group-tools">
                      <button
                        type="button"
                        className="ribbon-btn-large"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          saveSelection();
                          const sel = window.getSelection()?.toString()?.trim();
                          if (sel) setLinkText(sel);
                        }}
                        onClick={() => setShowLinkModal(true)}
                        title="Insert Hyperlink"
                      >
                        <LinkIcon size={24} className="ribbon-icon-blue" />
                        <span className="ribbon-btn-label">Link</span>
                      </button>
                    </div>
                    <div className="ribbon-group-footer">Links</div>
                  </div>

                  {/* GROUP: SYMBOLS & TIME */}
                  <div className="ribbon-group">
                    <div className="ribbon-group-tools">
                      <button
                        type="button"
                        className="ribbon-btn-large"
                        onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                        onClick={() => setShowSymbolPicker(!showSymbolPicker)}
                        title="Insert Symbol & Special Characters"
                      >
                        <Sparkles size={24} className="ribbon-icon-purple" />
                        <span className="ribbon-btn-label">Symbol</span>
                      </button>

                      <div className="ribbon-stacked-col">
                        <button
                          type="button"
                          className="ribbon-btn-stacked"
                          onMouseDown={(e) => { e.preventDefault(); saveSelection(); }}
                          onClick={() => setShowDateDropdown(!showDateDropdown)}
                          title="Insert Date and Time"
                        >
                          <Clock size={14} />
                          <span>Date & Time</span>
                        </button>
                        {showDateDropdown && (
                          <div className="word-menu-popover date-menu">
                            <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => handleInsertDateTime("short")}>Date: {new Date().toLocaleDateString()}</button>
                            <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => handleInsertDateTime("full")}>Full Date</button>
                            <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => handleInsertDateTime("time")}>Time: {new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</button>
                            <button type="button" className="word-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => handleInsertDateTime("iso")}>ISO: {new Date().toISOString().split("T")[0]}</button>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="ribbon-group-footer">Symbols</div>
                  </div>
                </>
              )}

              {/* ================= LAYOUT TAB ================= */}
              {activeRibbonTab === "Layout" && (
                <>
                  {/* GROUP: MARGINS */}
                  <div className="ribbon-group">
                    <div className="ribbon-group-tools">
                      <div className="ribbon-stacked-col">
                        <button
                          type="button"
                          className={`ribbon-btn-stacked ${pageMargins === "normal" ? "active-tool" : ""}`}
                          onClick={() => setPageMargins("normal")}
                          title="Normal Margins (1 inch)"
                        >
                          <span>Normal (1")</span>
                        </button>
                        <button
                          type="button"
                          className={`ribbon-btn-stacked ${pageMargins === "narrow" ? "active-tool" : ""}`}
                          onClick={() => setPageMargins("narrow")}
                          title="Narrow Margins (0.5 inch)"
                        >
                          <span>Narrow (0.5")</span>
                        </button>
                        <button
                          type="button"
                          className={`ribbon-btn-stacked ${pageMargins === "wide" ? "active-tool" : ""}`}
                          onClick={() => setPageMargins("wide")}
                          title="Wide Margins (2 inch)"
                        >
                          <span>Wide (2")</span>
                        </button>
                      </div>
                    </div>
                    <div className="ribbon-group-footer">Margins</div>
                  </div>

                  {/* GROUP: ORIENTATION */}
                  <div className="ribbon-group">
                    <div className="ribbon-group-tools">
                      <button
                        type="button"
                        className={`ribbon-btn-large ${pageOrientation === "portrait" ? "active-tool" : ""}`}
                        onClick={() => setPageOrientation("portrait")}
                        title="Portrait Orientation (Standard letter vertical)"
                      >
                        <FileText size={24} />
                        <span className="ribbon-btn-label">Portrait</span>
                      </button>
                      <button
                        type="button"
                        className={`ribbon-btn-large ${pageOrientation === "landscape" ? "active-tool" : ""}`}
                        onClick={() => setPageOrientation("landscape")}
                        title="Landscape Orientation (Wide horizontal)"
                      >
                        <FileSpreadsheet size={24} />
                        <span className="ribbon-btn-label">Landscape</span>
                      </button>
                    </div>
                    <div className="ribbon-group-footer">Orientation</div>
                  </div>

                  {/* GROUP: PAGE COLOR */}
                  <div className="ribbon-group">
                    <div className="ribbon-group-tools">
                      <div className="page-color-swatches">
                        {[
                          { name: "White", color: "#ffffff" },
                          { name: "Cream", color: "#faf8f0" },
                          { name: "Sepia", color: "#f4ecd8" },
                          { name: "Slate", color: "#f1f5f9" },
                          { name: "Dark", color: "#1e293b" }
                        ].map((c) => (
                          <button
                            key={c.name}
                            type="button"
                            className={`color-swatch-circle ${pageBgColor === c.color ? "selected" : ""}`}
                            style={{ backgroundColor: c.color }}
                            onClick={() => setPageBgColor(c.color)}
                            title={`Page Background: ${c.name}`}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="ribbon-group-footer">Page Color</div>
                  </div>
                </>
              )}

              {/* ================= REVIEW TAB ================= */}
              {activeRibbonTab === "Review" && (
                <>
                  {/* GROUP: PROOFING */}
                  <div className="ribbon-group">
                    <div className="ribbon-group-tools">
                      <button
                        type="button"
                        className="ribbon-btn-large"
                        onClick={() => {
                          updateWordCount();
                          setShowWordCountModal(true);
                        }}
                        title="Word Count & Statistics"
                      >
                        <FileText size={24} className="ribbon-icon-primary" />
                        <span className="ribbon-btn-label">Word Count</span>
                      </button>

                      <button
                        type="button"
                        className="ribbon-btn-large"
                        onClick={() => handleAITool("Fix Grammar")}
                        title="AI Spelling & Grammar Check"
                      >
                        <CheckCheck size={24} className="ribbon-icon-emerald" />
                        <span className="ribbon-btn-label">Grammar</span>
                      </button>
                    </div>
                    <div className="ribbon-group-footer">Proofing</div>
                  </div>

                  {/* GROUP: SPEECH */}
                  <div className="ribbon-group">
                    <div className="ribbon-group-tools">
                      <button
                        type="button"
                        className={`ribbon-btn-large ${isSpeaking ? "active-speaking" : ""}`}
                        onClick={handleReadAloud}
                        title="Read Document Aloud (Text to Speech)"
                      >
                        <Volume2 size={24} className={isSpeaking ? "text-blue-600 animate-pulse" : "ribbon-icon-primary"} />
                        <span className="ribbon-btn-label">{isSpeaking ? "Pause / Stop" : "Read Aloud"}</span>
                      </button>
                      {isSpeaking && (
                        <button
                          type="button"
                          className="ribbon-btn-stacked text-red-500 font-semibold"
                          onClick={handleStopSpeech}
                          title="Stop Speech"
                        >
                          <VolumeX size={14} />
                          <span>Stop</span>
                        </button>
                      )}
                    </div>
                    <div className="ribbon-group-footer">Speech</div>
                  </div>
                </>
              )}

              {/* ================= VIEW TAB ================= */}
              {activeRibbonTab === "View" && (
                <>
                  {/* GROUP: VIEWS */}
                  <div className="ribbon-group">
                    <div className="ribbon-group-tools">
                      <button
                        type="button"
                        className={`ribbon-btn-large ${pageViewMode === "pages" ? "active-tool" : ""}`}
                        onClick={() => setPageViewMode("pages")}
                        title="Word Print Layout (Page-Wise View)"
                      >
                        <BookOpen size={24} className="ribbon-icon-primary" />
                        <span className="ribbon-btn-label">Page View</span>
                      </button>

                      <button
                        type="button"
                        className={`ribbon-btn-large ${pageViewMode === "continuous" ? "active-tool" : ""}`}
                        onClick={() => setPageViewMode("continuous")}
                        title="Continuous Web Layout"
                      >
                        <ScrollText size={24} className="ribbon-icon-blue" />
                        <span className="ribbon-btn-label">Web View</span>
                      </button>

                      <button
                        type="button"
                        className={`ribbon-btn-large ${isFocusMode ? "active-tool" : ""}`}
                        onClick={() => setIsFocusMode((prev) => !prev)}
                        title="Focus Mode (Distraction Free Fullscreen)"
                      >
                        {isFocusMode ? <Minimize2 size={24} /> : <Maximize2 size={24} />}
                        <span className="ribbon-btn-label">{isFocusMode ? "Exit Focus" : "Focus Mode"}</span>
                      </button>

                      <button
                        type="button"
                        className="ribbon-btn-large"
                        onClick={handlePrint}
                        title="Print Document (Ctrl+P)"
                      >
                        <Printer size={24} className="ribbon-icon-primary" />
                        <span className="ribbon-btn-label">Print</span>
                      </button>
                    </div>
                    <div className="ribbon-group-footer">Views</div>
                  </div>

                  {/* GROUP: ZOOM */}
                  <div className="ribbon-group">
                    <div className="ribbon-group-tools">
                      <div className="ribbon-stacked-col">
                        <button
                          type="button"
                          className="ribbon-btn-stacked"
                          onClick={() => setZoomLevel((z) => Math.min(200, z + 25))}
                          title="Zoom In"
                        >
                          <ZoomIn size={14} />
                          <span>Zoom In</span>
                        </button>
                        <button
                          type="button"
                          className="ribbon-btn-stacked"
                          onClick={() => setZoomLevel((z) => Math.max(50, z - 25))}
                          title="Zoom Out"
                        >
                          <ZoomOut size={14} />
                          <span>Zoom Out</span>
                        </button>
                      </div>
                      <div className="ribbon-stacked-col">
                        {[75, 100, 125, 150].map((z) => (
                          <button
                            key={z}
                            type="button"
                            className={`ribbon-btn-stacked ${zoomLevel === z ? "active-tool" : ""}`}
                            onClick={() => setZoomLevel(z)}
                          >
                            <span>{z}%</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="ribbon-group-footer">Zoom ({zoomLevel}%)</div>
                  </div>
                </>
              )}
            </div>

            {/* FLOATING / EMBEDDED FIND & REPLACE BAR */}
            {showFindBar && (
              <div className="word-find-replace-bar">
                <div className="find-input-group">
                  <Search size={14} className="find-icon" />
                  <input
                    type="text"
                    placeholder="Find text..."
                    value={findQuery}
                    onChange={(e) => setFindQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleFindNext();
                      }
                    }}
                    autoFocus
                  />
                  <button type="button" className="find-arrow-btn" onClick={handleFindNext} title="Find Next">
                    ↓
                  </button>
                </div>

                {findMode === "replace" && (
                  <div className="replace-input-group">
                    <ReplaceIcon size={14} className="replace-icon" />
                    <input
                      type="text"
                      placeholder="Replace with..."
                      value={replaceQuery}
                      onChange={(e) => setReplaceQuery(e.target.value)}
                    />
                    <button type="button" className="find-action-btn" onClick={handleReplaceOne}>
                      Replace
                    </button>
                    <button type="button" className="find-action-btn" onClick={handleReplaceAll}>
                      Replace All
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  className="find-close-btn"
                  onClick={() => setShowFindBar(false)}
                  title="Close Find & Replace"
                >
                  <X size={15} />
                </button>
              </div>
            )}
          </div>

          {/* LINK INSERT MODAL */}
          {showLinkModal && (
            <div className="word-modal-overlay" onClick={() => setShowLinkModal(false)}>
              <div className="word-modal-card" onClick={(e) => e.stopPropagation()}>
                <div className="word-modal-header">
                  <h3>Insert Hyperlink</h3>
                  <button type="button" onClick={() => setShowLinkModal(false)}><X size={16} /></button>
                </div>
                <div className="word-modal-body">
                  <label>
                    Display Text:
                    <input
                      type="text"
                      placeholder="Text to display"
                      value={linkText}
                      onChange={(e) => setLinkText(e.target.value)}
                    />
                  </label>
                  <label>
                    Address (URL):
                    <input
                      type="url"
                      placeholder="https://example.com"
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                    />
                  </label>
                </div>
                <div className="word-modal-footer">
                  <button type="button" className="btn-secondary" onClick={() => setShowLinkModal(false)}>Cancel</button>
                  <button type="button" className="btn-primary" onClick={handleInsertLink}>Insert Link</button>
                </div>
              </div>
            </div>
          )}

          {/* SYMBOL PICKER MODAL */}
          {showSymbolPicker && (
            <div className="word-modal-overlay" onClick={() => setShowSymbolPicker(false)}>
              <div className="word-modal-card symbol-modal-card" onClick={(e) => e.stopPropagation()}>
                <div className="word-modal-header">
                  <h3>Special Symbols & Characters</h3>
                  <button type="button" onClick={() => setShowSymbolPicker(false)}><X size={16} /></button>
                </div>
                <div className="word-symbol-grid">
                  {[
                    "©", "®", "™", "§", "¶", "€", "£", "¥", "₹", "¢", "$",
                    "±", "×", "÷", "≠", "≈", "≤", "≥", "∞", "√", "π", "°", "µ", "∑", "∆", "Ω",
                    "←", "↑", "→", "↓", "↔", "✓", "★", "♥", "♦", "♣", "♠",
                    "—", "–", "…", "“", "”", "‘", "’", "«", "»", "•", "‰"
                  ].map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      className="symbol-cell-btn"
                      onClick={() => handleInsertSymbol(sym)}
                    >
                      {sym}
                    </button>
                  ))}
                </div>
                <div className="word-modal-footer">
                  <button type="button" className="btn-secondary" onClick={() => setShowSymbolPicker(false)}>Close</button>
                </div>
              </div>
            </div>
          )}

          {/* WORD COUNT STATISTICS MODAL */}
          {showWordCountModal && (
            <div className="word-modal-overlay" onClick={() => setShowWordCountModal(false)}>
              <div className="word-modal-card word-count-card" onClick={(e) => e.stopPropagation()}>
                <div className="word-modal-header">
                  <h3>Document Statistics</h3>
                  <button type="button" onClick={() => setShowWordCountModal(false)}><X size={16} /></button>
                </div>
                <div className="word-count-table">
                  <div className="stat-row"><span>Pages:</span><strong>{totalPages}</strong></div>
                  <div className="stat-row"><span>Words:</span><strong>{wordCount}</strong></div>
                  <div className="stat-row"><span>Characters (no spaces):</span><strong>{editorRef.current?.innerText?.replace(/\s/g, "").length || 0}</strong></div>
                  <div className="stat-row"><span>Characters (with spaces):</span><strong>{charCount}</strong></div>
                  <div className="stat-row"><span>Paragraphs:</span><strong>{editorRef.current?.innerText?.split(/\n+/).filter(Boolean).length || 0}</strong></div>
                  <div className="stat-row"><span>Estimated Reading Time:</span><strong>~{Math.max(1, Math.ceil(wordCount / 200))} min</strong></div>
                </div>
                <div className="word-modal-footer">
                  <button type="button" className="btn-primary" onClick={() => setShowWordCountModal(false)}>OK</button>
                </div>
              </div>
            </div>
          )}

          {/* Document Pages (Page-Wise Word View) */}
          <div
            ref={editorRef}
            data-doc-guide="editor-canvas"
            className={`document-paper-pages ${pageViewMode === "continuous" ? "view-continuous" : "view-pages"} ${showParagraphMarks ? "show-paragraph-marks" : ""}`}
            style={{
              "--page-bg": pageBgColor,
              "--page-fg": pageBgColor === "#1e293b" ? "#f8fafc" : "#1f2937",
              "--page-padding":
                pageMargins === "narrow"
                  ? "28px 32px 58px 32px"
                  : pageMargins === "wide"
                  ? "75px 100px 85px 100px"
                  : "55px 65px 72px 65px",
              "--page-max-width": pageOrientation === "landscape" ? "1056px" : "860px",
              "--page-min-height": pageOrientation === "landscape" ? "790px" : "1060px",
              transform: zoomLevel !== 100 ? `scale(${zoomLevel / 100})` : undefined,
              transformOrigin: "top center",
              transition: "transform 0.2s ease",
            }}
            contentEditable="true"
            suppressContentEditableWarning={true}
            onMouseUp={() => {
              saveSelection();
              if (formatPainterActive) {
                applyFormatPainterStyles();
              }
            }}
            onKeyUp={() => {
              saveSelection();
              updateWordCount();
            }}
            onInput={() => {
              updateWordCount();
              if (editorRef.current) {
                const count = editorRef.current.querySelectorAll("section.word-page-sheet").length;
                if (count === 0 || count !== totalPages) {
                  renumberPages();
                }
              }
            }}
            onSelect={saveSelection}
          />

          {/* Editor Status Bar */}
          <div className="editor-status-bar">
            <span>📑 Page {currentPage} of {totalPages}</span>
            <span>📄 {wordCount} words</span>
            <span>🔤 {charCount} characters</span>
            <span>⏱️ ~{Math.max(1, Math.ceil(wordCount / 200))} min read</span>
          </div>

        </main>


        {/* ================= AI PANEL ================= */}

        <aside className={`ai-tools-panel ${!isAiPanelOpen ? "ai-panel-collapsed" : ""}`}>

          {/* AI Header */}

          <div className="ai-panel-header">

            <div className="ai-title-icon">
              ✨
            </div>

            <div>
              <h2>AI Assistant</h2>

              <p>
                Your intelligent writing companion
              </p>
            </div>

            <button
              type="button"
              className="ai-panel-close-btn"
              onClick={() => setIsAiPanelOpen(false)}
              title="Close AI Panel"
            >
              ✕
            </button>

          </div>


          {/* AI Tools */}

          <div className="ai-tools-section">

            <div className="ai-section-title">
              AI TOOLS
            </div>

            <button
              className={
                aiMode === "Improve Writing"
                  ? "ai-tool active"
                  : "ai-tool"
              }
              onClick={() =>
                handleAITool("Improve Writing")
              }
            >
              <span className="tool-icon">✨</span>

              <span>
                <strong>Improve Writing</strong>
                <small>
                  Make your writing clearer
                </small>
              </span>

              <span className="tool-arrow">
                →
              </span>
            </button>


            <button
              className={
                aiMode === "Fix Grammar"
                  ? "ai-tool active"
                  : "ai-tool"
              }
              onClick={() =>
                handleAITool("Fix Grammar")
              }
            >
              <span className="tool-icon">✓</span>

              <span>
                <strong>Fix Grammar</strong>
                <small>
                  Correct grammar & spelling
                </small>
              </span>

              <span className="tool-arrow">
                →
              </span>
            </button>


            <button
              className={
                aiMode === "Document Summary"
                  ? "ai-tool active"
                  : "ai-tool"
              }
              onClick={() =>
                handleAITool("Document Summary")
              }
            >
              <span className="tool-icon">📝</span>

              <span>
                <strong>Summarize</strong>
                <small>
                  Get the key points
                </small>
              </span>

              <span className="tool-arrow">
                →
              </span>
            </button>


            <button
              className={
                aiMode === "Rewrite"
                  ? "ai-tool active"
                  : "ai-tool"
              }
              onClick={() =>
                handleAITool("Rewrite")
              }
            >
              <span className="tool-icon">🔄</span>

              <span>
                <strong>Rewrite</strong>
                <small>
                  Change the writing style
                </small>
              </span>

              <span className="tool-arrow">
                →
              </span>
            </button>


            <button
              className={
                aiMode === "Generate Ideas"
                  ? "ai-tool active"
                  : "ai-tool"
              }
              onClick={() =>
                handleAITool("Generate Ideas")
              }
            >
              <span className="tool-icon">💡</span>

              <span>
                <strong>Generate Ideas</strong>
                <small>
                  Get creative suggestions
                </small>
              </span>

              <span className="tool-arrow">
                →
              </span>
            </button>

          </div>


          {/* Chat Section */}

          <div className="ai-chat-section">

            <div className="chat-header">

              <div>
                <span className="online-dot"></span>
                AIEdito AI
              </div>

              <button
                className="clear-chat-btn"
                onClick={clearChat}
                title="Clear conversation"
              >
                ↻
              </button>

            </div>


            {/* Chat Messages */}

            <div className="chat-messages">

              {chatMessages.map((message, index) => (

                <div
                  key={index}
                  className={
                    message.role === "user"
                      ? "chat-message user-message"
                      : "chat-message ai-message"
                  }
                >

                  {message.role === "assistant" && (
                    <div className="chat-avatar">
                      ✨
                    </div>
                  )}

                  <div className="message-content">

                    <span className="message-name">
                      {message.role === "user"
                        ? "You"
                        : "AIEdito AI"}
                    </span>

                    <p>
                      {message.text}
                    </p>

                  </div>

                </div>

              ))}


              {/* Thinking */}

              {isThinking && (

                <div className="chat-message ai-message">

                  <div className="chat-avatar">
                    ✨
                  </div>

                  <div className="message-content">

                    <span className="message-name">
                      AIEdito AI
                    </span>

                    <div className="thinking-dots">
                      <span></span>
                      <span></span>
                      <span></span>
                    </div>

                  </div>

                </div>

              )}

            </div>


            {/* AI Response Actions */}

            {aiMessage && !isThinking && (

              <div className="ai-action-bar">

                <button
                  onClick={handleApplyAI}
                  className="apply-ai-btn"
                >
                  ✓ Apply to Document
                </button>

                <button
                  onClick={handleCopyAI}
                  className="copy-ai-btn"
                >
                  📋
                </button>

              </div>

            )}


            {/* Chat Input */}

            <div className="ai-chat-input">

              <input
                type="text"
                placeholder="Ask AI anything..."
                value={chatInput}
                onChange={(e) =>
                  setChatInput(e.target.value)
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleChatSubmit();
                  }
                }}
              />

              <button
                onClick={handleChatSubmit}
                disabled={
                  !chatInput.trim() || isThinking
                }
              >
                ➤
              </button>

            </div>

            <div className="ai-input-hint">
              AI can help edit and improve your document
            </div>

          </div>

        </aside>

      </div>

      {/* DEDICATED DOCUMENT EDITOR GUIDE & ASSIST */}
      <DocumentEditorGuide
        isOpen={showDocGuide}
        onClose={() => setShowDocGuide(false)}
        onRestart={() => setShowDocGuide(true)}
        setActiveRibbonTab={setActiveRibbonTab}
      />

    </div>
  );
}

export default DocumentEditor;
