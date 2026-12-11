import React, { useEffect, useRef, useState, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import * as fabric from "fabric";
import html2pdf from "html2pdf.js";
import "./CanvaEditor.css";
import { API_BASE_URL } from "../../config/api";

// Subcomponents & Panels
import TopNavigation from "./TopNavigation";
import ToolSidebar from "./ToolSidebar";
import PropertiesBar from "./PropertiesBar";
import ExportModal from "./ExportModal";
import TemplatesPanel from "./panels/TemplatesPanel";
import ElementsPanel from "./panels/ElementsPanel";
import TextPanel from "./panels/TextPanel";
import UploadsPanel from "./panels/UploadsPanel";
import FiltersPanel from "./panels/FiltersPanel";
import BackgroundPanel from "./panels/BackgroundPanel";
import LayersPanel from "./panels/LayersPanel";
import SignaturePanel from "./panels/SignaturePanel";
import CropPanel from "./panels/CropPanel";
import ObjectInpaintPanel from "./panels/ObjectInpaintPanel";
import DesignMapPanel from "./panels/DesignMapPanel";
import LeftContentOutline from "./panels/LeftContentOutline";
import ImageEditorGuide from "./ImageEditorGuide";

// Utilities
import {
  CANVAS_PRESETS,
  createStarPoints,
  createArrowPath,
  createSpeechBubblePath
} from "./utils/canvasUtils";
import {
  consolidateSemanticOcrBlocks,
  normalizeBlockText,
  detectClientVisualObjects,
  buildCanvasWordTargets
} from "./utils/ocrBlockUtils";

export default function CanvaEditor() {
  const location = useLocation();
  const navigate = useNavigate();

  // Route State & Initial Props
  const initialFileName = location.state?.fileName || "Untitled Design";
  const initialImageUrl = location.state?.imageUrl || "";
  const initialDocumentId = location.state?.documentId || null;
  const initialOcrData = location.state?.ocrData || null;
  const initialSavedDesignContent = location.state?.savedDesignContent || null;

  // Design Meta State
  const [title, setTitle] = useState(initialFileName);
  const [documentId, setDocumentId] = useState(initialDocumentId);
  const [activePreset, setActivePreset] = useState("instagram-post");
  const [dimensions, setDimensions] = useState({ width: 1080, height: 1080 });
  const [zoom, setZoom] = useState(1);
  const [backgroundColor, setBackgroundColor] = useState("#ffffff");
  const [isTransparent, setIsTransparent] = useState(false);
  const [saveStatus, setSaveStatus] = useState("saved"); // "saved", "saving", "unsaved"

  // UI Panels State (Right Inspector — closed by default until user selects a tool or text)
  const [activeTab, setActiveTab] = useState(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [showImageGuide, setShowImageGuide] = useState(Boolean(location.state?.startGuideTour));

  // Canvas Refs & State
  const canvasContainerRef = useRef(null);
  const canvasElementRef = useRef(null);
  const fabricCanvasRef = useRef(null);

  const [selectedObject, setSelectedObject] = useState(null);
  const [layersList, setLayersList] = useState([]);
  const [uploadedAssets, setUploadedAssets] = useState(() =>
    initialImageUrl
      ? [{ id: "initial-upload", name: initialFileName, url: initialImageUrl }]
      : []
  );

  // History Stack Refs & UI Booleans (Ref-backed so canvas listeners & Ctrl+Z never go stale)
  const historyStackRef = useRef([]);
  const historyPtrRef = useRef(-1);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const isHistoryActionRef = useRef(false);

  // Filters State for Selected Image
  const [filterValues, setFilterValues] = useState({
    brightness: 0,
    contrast: 0,
    saturation: 0,
    vibrance: 0,
    blur: 0,
    hue: 0,
    noise: 0,
    cornerRadius: 0,
    grayscale: false,
    sepia: false,
    invert: false
  });

  // Instagram Crop & Backdrop State
  const [bgGradient, setBgGradient] = useState(null);
  const [isCropping, setIsCropping] = useState(false);
  const [cropAspect, setCropAspect] = useState("free");
  const cropRectRef = useRef(null);

  // AI, Object Inpaint (Brush / Lasso) & Inline Text Content Modal State
  const [isMaskingMode, setIsMaskingMode] = useState(false);
  const [selectorTool, setSelectorTool] = useState("brush"); // "brush" | "lasso"
  const selectorToolRef = useRef("brush");
  const [floatingInpaintPrompt, setFloatingInpaintPrompt] = useState("");
  const [maskStrokeCount, setMaskStrokeCount] = useState(0);
  const [brushSize, setBrushSize] = useState(30);
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [aiStatusMessage, setAiStatusMessage] = useState("");
  const [editingTextModal, setEditingTextModal] = useState(null); // { block, text }
  const [pendingImagePlacement, setPendingImagePlacement] = useState(null); // { dataUrl, name, targetToReplace }
  const [autoFitOnSave, setAutoFitOnSave] = useState(true);
  const [textAssistState, setTextAssistState] = useState({
    isChecking: false,
    text: "",
    hasMistakes: false,
    overflowsBox: false,
    outOfCanvas: false,
    overflowDetail: "",
    correctedText: "",
    conciseText: "",
    issues: []
  });
  const textAssistDebounceRef = useRef(null);
  const latestAssistTextRef = useRef("");

  // Phase 1: Design Intelligence Map State
  const [designMap, setDesignMap] = useState(null);
  const [isAnalyzingMap, setIsAnalyzingMap] = useState(false);
  const [highlightedMapElementId, setHighlightedMapElementId] = useState(null);

  // Precise In-Image Text Detection & Click-to-Edit State
  const pristineImageRef = useRef(null); // { url, width, height }
  const [pristineImageState, setPristineImageState] = useState(null);
  const latestInpaintedUrlRef = useRef(null);
  const [detectedTextBlocks, setDetectedTextBlocks] = useState([]);
  const [editedWordIds, setEditedWordIds] = useState([]);
  const [canvasSelectionMode, setCanvasSelectionMode] = useState("words"); // "words" | "sections"
  const [detectedObjects, setDetectedObjects] = useState([]);
  const [isTextEditMode, setIsTextEditMode] = useState(false);
  const [hoveredBlockId, setHoveredBlockId] = useState(null);
  const [hoveredObjectId, setHoveredObjectId] = useState(null);
  const [isOutlineOpen, setIsOutlineOpen] = useState(true);
  const [isComparingOriginal, setIsComparingOriginal] = useState(false);
  const [hasTextEdits, setHasTextEdits] = useState(false);
  const [overlaySyncTick, setOverlaySyncTick] = useState(0);
  const dimensionsRef = useRef(dimensions);

  // Origin-safe helper: returns visual top-left of any Fabric object on canvas
  const getObjectTopLeft = (obj) => {
    if (!obj) return { left: 0, top: 0 };
    const scaledW = (obj.width || 0) * (obj.scaleX || 1);
    const scaledH = (obj.height || 0) * (obj.scaleY || 1);
    let left = obj.left || 0;
    let top = obj.top || 0;
    if (obj.originX === "center") left -= scaledW / 2;
    else if (obj.originX === "right") left -= scaledW;
    if (obj.originY === "center") top -= scaledH / 2;
    else if (obj.originY === "bottom") top -= scaledH;
    return { left, top };
  };

  // Brand Kit State (persisted locally)
  const [brandKit, setBrandKit] = useState(() => {
    try {
      const saved = localStorage.getItem("aieditoBrandKit");
      if (saved) return JSON.parse(saved);
    } catch (_) {}
    return {
      name: "My Brand",
      colors: ["#6366f1", "#0f172a", "#3b82f6", "#f8fafc", "#ec4899"],
      headingFont: "Montserrat",
      bodyFont: "Inter"
    };
  });

  const handleUpdateBrandKit = (nextKit) => {
    setBrandKit(nextKit);
    try {
      localStorage.setItem("aieditoBrandKit", JSON.stringify(nextKit));
    } catch (_) {}
  };

  const exitMaskingIfActive = useCallback(() => {
    const canvas = fabricCanvasRef.current;
    if (canvas) {
      canvas.isDrawingMode = false;
    }
    setIsMaskingMode(false);
  }, []);

  // ============================================================
  // 1. FABRIC CANVAS INITIALIZATION & EVENT LISTENERS
  // ============================================================
  useEffect(() => {
    if (!canvasElementRef.current) return;

    if (fabricCanvasRef.current) {
      fabricCanvasRef.current.dispose();
      fabricCanvasRef.current = null;
    }

    const defaultProps = {
      originX: "left",
      originY: "top",
      borderColor: "#6366f1",
      cornerColor: "#ffffff",
      cornerStrokeColor: "#6366f1",
      cornerSize: 10,
      cornerStyle: "circle",
      transparentCorners: false,
      borderScaleFactor: 2,
      padding: 6
    };

    if (fabric.FabricObject?.ownDefaults) {
      Object.assign(fabric.FabricObject.ownDefaults, defaultProps);
    }
    if (fabric.FabricImage?.ownDefaults) {
      Object.assign(fabric.FabricImage.ownDefaults, { originX: "left", originY: "top" });
    }
    if (fabric.Path?.ownDefaults) {
      Object.assign(fabric.Path.ownDefaults, { originX: "left", originY: "top" });
    }
    if (fabric.Textbox?.ownDefaults) {
      Object.assign(fabric.Textbox.ownDefaults, { originX: "left", originY: "top" });
    }
    if (fabric.IText?.ownDefaults) {
      Object.assign(fabric.IText.ownDefaults, { originX: "left", originY: "top" });
    }

    const canvas = new fabric.Canvas(canvasElementRef.current, {
      width: dimensionsRef.current.width,
      height: dimensionsRef.current.height,
      backgroundColor: isTransparent ? "transparent" : backgroundColor,
      preserveObjectStacking: true,
      selection: true
    });

    fabricCanvasRef.current = canvas;

    // Canva Magnetic Snapping Guides
    const SNAP_TOLERANCE = 8;
    let guideLineX = null;
    let guideLineY = null;

    const clearGuides = () => {
      if (guideLineX) {
        canvas.remove(guideLineX);
        guideLineX = null;
      }
      if (guideLineY) {
        canvas.remove(guideLineY);
        guideLineY = null;
      }
    };

    const handleObjectMoving = (e) => {
      const obj = e.target;
      if (!obj) return;
      if (obj.type === "textbox" || obj.type === "text") {
        evaluateFabricTextboxAssist(obj, false);
      }

      const curW = dimensionsRef.current.width;
      const curH = dimensionsRef.current.height;
      const objW = obj.getScaledWidth();
      const objH = obj.getScaledHeight();
      const { left: tlX, top: tlY } = getObjectTopLeft(obj);
      const objCenterX = tlX + objW / 2;
      const objCenterY = tlY + objH / 2;

      const canvasCenterX = curW / 2;
      const canvasCenterY = curH / 2;

      if (Math.abs(objCenterX - canvasCenterX) < SNAP_TOLERANCE) {
        const snapLeft = obj.originX === "center" ? canvasCenterX : canvasCenterX - objW / 2;
        obj.set({ left: snapLeft });
        if (!guideLineX) {
          guideLineX = new fabric.Line([canvasCenterX, 0, canvasCenterX, curH], {
            originX: "left",
            originY: "top",
            stroke: "#ec4899",
            strokeWidth: 1.5,
            strokeDashArray: [4, 4],
            selectable: false,
            evented: false
          });
          canvas.add(guideLineX);
        }
      } else if (guideLineX) {
        canvas.remove(guideLineX);
        guideLineX = null;
      }

      if (Math.abs(objCenterY - canvasCenterY) < SNAP_TOLERANCE) {
        const snapTop = obj.originY === "center" ? canvasCenterY : canvasCenterY - objH / 2;
        obj.set({ top: snapTop });
        if (!guideLineY) {
          guideLineY = new fabric.Line([0, canvasCenterY, curW, canvasCenterY], {
            originX: "left",
            originY: "top",
            stroke: "#ec4899",
            strokeWidth: 1.5,
            strokeDashArray: [4, 4],
            selectable: false,
            evented: false
          });
          canvas.add(guideLineY);
        }
      } else if (guideLineY) {
        canvas.remove(guideLineY);
        guideLineY = null;
      }
      setOverlaySyncTick((t) => t + 1);
    };

    const syncOverlay = () => setOverlaySyncTick((t) => t + 1);

    canvas.on("object:moving", handleObjectMoving);
    canvas.on("object:scaling", syncOverlay);
    canvas.on("object:rotating", syncOverlay);
    canvas.on("object:modified", clearGuides);
    canvas.on("object:modified", syncOverlay);
    canvas.on("mouse:up", clearGuides);

    // Selection listeners
    const handleSelectionChange = () => {
      const active = canvas.getActiveObject();
      setSelectedObject(active || null);
      if (active && (active.type === "image" || active.type === "fabricImage")) {
        extractFiltersFromObject(active);
      } else if (active && (active.type === "textbox" || active.type === "text")) {
        evaluateFabricTextboxAssist(active, true);
      }
    };

    const handleObjectChange = () => {
      syncLayers();
      if (!isHistoryActionRef.current) {
        pushHistory();
        setSaveStatus("unsaved");
      }
    };

    canvas.on("selection:created", handleSelectionChange);
    canvas.on("selection:updated", handleSelectionChange);
    canvas.on("selection:cleared", () => {
      setSelectedObject(null);
      setTextAssistState((prev) => ({
        ...prev,
        hasMistakes: false,
        overflowsBox: false,
        outOfCanvas: false,
        overflowDetail: "",
        issues: []
      }));
    });
    canvas.on("text:changed", (ev) => {
      const tb = ev?.target;
      if (tb && (tb.type === "textbox" || tb.type === "text")) {
        evaluateFabricTextboxAssist(tb, true);
      }
    });
    canvas.on("editing:entered", (ev) => {
      const tb = ev?.target;
      if (tb && (tb.type === "textbox" || tb.type === "text")) {
        evaluateFabricTextboxAssist(tb, true);
      }
    });
    canvas.on("object:scaling", (ev) => {
      const obj = ev?.target;
      if (obj && (obj.type === "textbox" || obj.type === "text")) {
        evaluateFabricTextboxAssist(obj, false);
      }
    });
    canvas.on("path:created", (ev) => {
      if (ev?.path) {
        const isLasso = selectorToolRef.current === "lasso";
        ev.path.set({
          originX: "left",
          originY: "top",
          isMaskStroke: true,
          isLassoLoop: isLasso,
          selectable: false,
          evented: false,
          fill: isLasso ? "rgba(99, 102, 241, 0.28)" : null,
          stroke: isLasso ? "#ffffff" : "rgba(236, 72, 153, 0.72)",
          strokeWidth: isLasso ? 2.5 : ev.path.strokeWidth,
          strokeDashArray: isLasso ? [6, 4] : null,
          aieditoName: isLasso ? "Lasso Selection" : "Brush Selection"
        });
        canvas.renderAll();
        setMaskStrokeCount(canvas.getObjects().filter((o) => o.isMaskStroke).length);
      }
    });
    canvas.on("object:modified", handleObjectChange);
    canvas.on("object:added", handleObjectChange);
    canvas.on("object:removed", handleObjectChange);

    // Initial Saved Design, Image, or Starter loading if opened from Dashboard/Upload
    let loadedFromSaved = false;
    if (initialSavedDesignContent && typeof initialSavedDesignContent === "string") {
      try {
        const parsedSaved = JSON.parse(initialSavedDesignContent);
        if (parsedSaved?.canvasData && Array.isArray(parsedSaved.canvasData.objects)) {
          loadedFromSaved = true;
          loadSavedDesignState(canvas, parsedSaved, initialOcrData);
        }
      } catch (_) {}
    }
    if (!loadedFromSaved) {
      if (initialImageUrl) {
        loadInitialImageAndOCR(canvas, initialImageUrl, initialOcrData);
      } else {
        // Load default starter template
        loadDefaultStarter(canvas);
      }
    }

    // Fit canvas to screen on mount
    fitCanvasToScreen(dimensionsRef.current.width, dimensionsRef.current.height);

    return () => {
      canvas.dispose();
      fabricCanvasRef.current = null;
    };
  }, []);

  // Sync canvas dimensions without disposing objects
  useEffect(() => {
    dimensionsRef.current = dimensions;
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    canvas.setDimensions({ width: dimensions.width, height: dimensions.height });
    canvas.renderAll();
  }, [dimensions.width, dimensions.height]);

  // Sync canvas background color or Instagram gradient
  useEffect(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    if (isTransparent) {
      canvas.backgroundColor = "transparent";
    } else if (bgGradient) {
      canvas.backgroundColor = new fabric.Gradient({
        type: "linear",
        coords: { x1: 0, y1: 0, x2: dimensions.width, y2: dimensions.height },
        colorStops: [
          { offset: 0, color: bgGradient.c1 },
          { offset: 1, color: bgGradient.c2 }
        ]
      });
    } else {
      canvas.backgroundColor = backgroundColor;
    }
    canvas.renderAll();
    setSaveStatus("unsaved");
  }, [backgroundColor, bgGradient, isTransparent, dimensions.width, dimensions.height]);

  // Auto-exit Object Edit brush/lasso or Crop box when switching tabs
  useEffect(() => {
    if (activeTab !== "inpaint") {
      exitMaskingIfActive();
    }
    if (activeTab !== "crop" && cropRectRef.current) {
      const canvas = fabricCanvasRef.current;
      if (canvas) {
        canvas.remove(cropRectRef.current);
        canvas.renderAll();
      }
      cropRectRef.current = null;
      setIsCropping(false);
    }
  }, [activeTab, exitMaskingIfActive]);

  // ============================================================
  // 2. ZOOM & FIT TO SCREEN
  // ============================================================
  const fitCanvasToScreen = useCallback((w = dimensions.width, h = dimensions.height) => {
    if (!canvasContainerRef.current || !w || !h) return;
    const container = canvasContainerRef.current;
    const availableW = Math.max(240, container.clientWidth - 96);
    const availableH = Math.max(200, container.clientHeight - 165);

    const scaleW = availableW / w;
    const scaleH = availableH / h;
    // Fit workspace cleanly without stretching small canvases to blurry extreme zoom levels
    const newZoom = Math.min(scaleW, scaleH, 1.5);
    setZoom(Math.max(0.15, Number(newZoom.toFixed(2))));
  }, [dimensions.width, dimensions.height]);

  useEffect(() => {
    const t = setTimeout(() => {
      fitCanvasToScreen(dimensionsRef.current.width, dimensionsRef.current.height);
    }, 80);
    return () => clearTimeout(t);
  }, [isOutlineOpen, activeTab, fitCanvasToScreen]);

  const syncLayers = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const objs = canvas.getObjects();
    setLayersList([...objs]);
  };

  // ============================================================
  // 3. HISTORY STACK (UNDO / REDO — REF-BACKED & CTRL+Z SAFE)
  // ============================================================
  const updateHistoryFlags = () => {
    setCanUndo(historyPtrRef.current > 0);
    setCanRedo(historyPtrRef.current < historyStackRef.current.length - 1);
  };

  const pushHistory = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || isHistoryActionRef.current) return;

    const jsonStr = JSON.stringify(
      canvas.toJSON([
        "aieditoId",
        "aieditoName",
        "aieditoType",
        "aieditoRole",
        "aieditoBoxBounds",
        "perPixelTargetFind",
        "customType",
        "isReplacementText",
        "sourceRegionId",
        "aieditoFilterValues",
        "aieditoBlurBg",
        "isMaskStroke",
        "isLassoLoop"
      ])
    );

    const snapshot = {
      jsonStr,
      width: canvas.width || dimensionsRef.current.width,
      height: canvas.height || dimensionsRef.current.height
    };

    const current = historyStackRef.current[historyPtrRef.current];
    if (current && current.jsonStr === jsonStr && current.width === snapshot.width && current.height === snapshot.height) {
      return;
    }

    const nextStack = historyStackRef.current.slice(0, historyPtrRef.current + 1);
    nextStack.push(snapshot);
    // Cap at 40 snapshots to keep memory bounded
    if (nextStack.length > 40) {
      nextStack.shift();
    }
    historyStackRef.current = nextStack;
    historyPtrRef.current = nextStack.length - 1;
    updateHistoryFlags();
  };

  const restoreHistorySnapshot = async (snap) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !snap) return;

    isHistoryActionRef.current = true;
    try {
      if (snap.width && snap.height) {
        setDimensions({ width: snap.width, height: snap.height });
        canvas.setDimensions({ width: snap.width, height: snap.height });
      }
      await canvas.loadFromJSON(JSON.parse(snap.jsonStr));
      canvas.getObjects().forEach((obj) => {
        if (obj.aieditoFilterValues && (obj.type === "image" || obj.type === "fabricImage")) {
          applyFilterValuesToImage(obj, obj.aieditoFilterValues);
        }
      });
      canvas.renderAll();
      setSelectedObject(canvas.getActiveObject() || null);
      setMaskStrokeCount(canvas.getObjects().filter((o) => o.isMaskStroke).length);
      syncLayers();
      setSaveStatus("unsaved");
    } finally {
      isHistoryActionRef.current = false;
      updateHistoryFlags();
    }
  };

  const handleUndo = async () => {
    if (historyPtrRef.current <= 0) return;
    historyPtrRef.current -= 1;
    await restoreHistorySnapshot(historyStackRef.current[historyPtrRef.current]);
  };

  const handleRedo = async () => {
    if (historyPtrRef.current >= historyStackRef.current.length - 1) return;
    historyPtrRef.current += 1;
    await restoreHistorySnapshot(historyStackRef.current[historyPtrRef.current]);
  };

  // Keyboard Shortcuts: Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z, Ctrl+D, Delete, Arrow nudge
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) || e.target.isContentEditable) {
        if (e.key === "Escape") setEditingTextModal(null);
        return;
      }

      const active = fabricCanvasRef.current?.getActiveObject();
      if (active?.isEditing) {
        return;
      }

      const keyLow = (e.key || "").toLowerCase();
      if ((e.ctrlKey || e.metaKey) && keyLow === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && (keyLow === "y" || (keyLow === "z" && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && keyLow === "d") {
        e.preventDefault();
        handleDuplicateSelected();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (active) {
          e.preventDefault();
          handleDeleteSelected();
        }
      } else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        if (active) {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 1;
          if (e.key === "ArrowUp") active.set("top", active.top - step);
          if (e.key === "ArrowDown") active.set("top", active.top + step);
          if (e.key === "ArrowLeft") active.set("left", active.left - step);
          if (e.key === "ArrowRight") active.set("left", active.left + step);
          active.setCoords();
          fabricCanvasRef.current.renderAll();
          setSaveStatus("unsaved");
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // ============================================================
  // 4. STARTER TEMPLATE & INITIAL IMAGE / OCR LOADING
  // ============================================================
  const loadDefaultStarter = (canvas) => {
    // Beautiful clean starter composition
    const circle = new fabric.Circle({
      radius: 200,
      fill: "#e0e7ff",
      left: dimensions.width / 2 - 200,
      top: dimensions.height / 2 - 250,
      opacity: 0.6
    });

    const heading = new fabric.Textbox("Design Your Story", {
      left: dimensions.width / 2 - 260,
      top: dimensions.height / 2 - 80,
      width: 520,
      fontSize: 54,
      fontFamily: "Montserrat",
      fontWeight: "bold",
      fill: "#1e1b4b",
      textAlign: "center"
    });

    const body = new fabric.Textbox(
      "Click anywhere to edit, customize fonts, add shapes, or generate visuals with AI.",
      {
        left: dimensions.width / 2 - 220,
        top: dimensions.height / 2 + 30,
        width: 440,
        fontSize: 20,
        fontFamily: "Inter",
        fill: "#64748b",
        textAlign: "center"
      }
    );

    canvas.add(circle, heading, body);
    canvas.renderAll();
    syncLayers();
    pushHistory();
  };

  // ============================================================
  // 4A. LIVE AI GRAMMAR, SPELLING & OUT-OF-BOX TEXT ASSIST
  // ============================================================
  const measureModalTextFit = (textVal, block, existingTb) => {
    const cleanText = String(textVal || "");
    const curDims = dimensionsRef.current || { width: 882, height: 556 };
    const imgObj = getActiveOrPrimaryImage();
    const scaleX = existingTb ? 1 : imgObj?.scaleX || 1;
    const scaleY = existingTb ? 1 : imgObj?.scaleY || 1;
    const imgLeft = !existingTb && imgObj ? getObjectTopLeft(imgObj).left : 0;
    const imgTop = !existingTb && imgObj ? getObjectTopLeft(imgObj).top : 0;

    const rawLineH = block?.lineHeightPx || (block?.height ? block.height / Math.max(1, block?.lines?.length || 1) : 16);
    const fontPx = existingTb?.fontSize || Math.max(8, Math.round(rawLineH * 0.95 * scaleY));
    const fontFamily = existingTb?.fontFamily || "Inter";
    const boxW = Math.max(24, existingTb ? existingTb.width * (existingTb.scaleX || 1) : (block?.width || 80) * scaleX * 1.15 + 10);
    const boxH = Math.max(14, existingTb?.aieditoBoxBounds?.height || (block?.height || 20) * scaleY * 1.35);
    const boxLeft = existingTb ? getObjectTopLeft(existingTb).left : imgLeft + (block?.left || 0) * scaleX;
    const boxTop = existingTb ? getObjectTopLeft(existingTb).top : imgTop + (block?.top || 0) * scaleY;

    let overflowsBox = false;
    let maxWordPx = 0;
    let totalLines = 1;
    try {
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.font = `600 ${fontPx}px "${fontFamily}", sans-serif`;
      const paragraphs = cleanText.split("\n");
      totalLines = 0;
      for (const para of paragraphs) {
        const words = para.split(/\s+/).filter(Boolean);
        if (words.length === 0) {
          totalLines += 1;
          continue;
        }
        let line = "";
        for (const word of words) {
          const wWidth = ctx.measureText(word).width;
          if (wWidth > maxWordPx) maxWordPx = wWidth;
          const testLine = line ? `${line} ${word}` : word;
          if (ctx.measureText(testLine).width > boxW && line) {
            totalLines += 1;
            line = word;
          } else {
            line = testLine;
          }
        }
        totalLines += 1;
      }
    } catch {
      totalLines = Math.max(1, Math.ceil(cleanText.length / Math.max(8, Math.floor(boxW / Math.max(8, fontPx * 0.55)))));
    }

    const estHeight = totalLines * fontPx * 1.18;
    if (maxWordPx > boxW * 1.04 || estHeight > boxH * 1.32) {
      overflowsBox = true;
    }

    const outOfCanvas =
      boxLeft < -2 ||
      boxTop < -2 ||
      boxLeft + boxW > curDims.width + 6 ||
      boxTop + estHeight > curDims.height + 6;

    const reasons = [];
    if (maxWordPx > boxW * 1.04) reasons.push(`word exceeds ${Math.round(boxW)}px box width`);
    if (estHeight > boxH * 1.32) reasons.push(`wraps past ${Math.round(boxH)}px box height`);
    if (outOfCanvas) reasons.push("extends outside canvas edge");

    const maxCharsHint = Math.max(8, Math.floor((boxW / Math.max(7, fontPx * 0.55)) * Math.max(1, Math.round(boxH / (fontPx * 1.2)))));
    return {
      overflowsBox,
      outOfCanvas,
      overflowDetail: reasons.join(" & "),
      maxCharsHint
    };
  };

  const evaluateFabricTextboxFit = (tb) => {
    const curDims = dimensionsRef.current || { width: 882, height: 556 };
    const { left, top } = getObjectTopLeft(tb);
    const curW = (tb.width || 100) * (tb.scaleX || 1);
    const curH = (tb.height || 40) * (tb.scaleY || 1);
    const bounds = tb.aieditoBoxBounds;

    const outOfCanvas =
      left < -2 ||
      top < -2 ||
      left + curW > curDims.width + 4 ||
      top + curH > curDims.height + 4;

    const overflowsBox = Boolean(
      bounds && (curW > bounds.width * 1.18 || curH > bounds.height * 1.35)
    );

    const reasons = [];
    if (overflowsBox) reasons.push("text overflows original box");
    if (outOfCanvas) reasons.push("extends outside canvas");

    const fontPx = tb.fontSize || 20;
    const targetW = bounds?.width || curW;
    const targetH = bounds?.height || curH;
    const maxCharsHint = Math.max(8, Math.floor((targetW / Math.max(7, fontPx * 0.55)) * Math.max(1, Math.round(targetH / (fontPx * 1.2)))));

    return {
      overflowsBox,
      outOfCanvas,
      overflowDetail: reasons.join(" & "),
      maxCharsHint
    };
  };

  const requestBackendTextAssist = async (rawText, layoutInfo, originalText = "") => {
    const clean = String(rawText || "").trim();
    if (!clean) {
      setTextAssistState({
        isChecking: false,
        text: "",
        hasMistakes: false,
        overflowsBox: false,
        outOfCanvas: false,
        overflowDetail: "",
        correctedText: "",
        conciseText: "",
        issues: []
      });
      return;
    }

    latestAssistTextRef.current = rawText;
    setTextAssistState((prev) => ({
      ...prev,
      isChecking: true,
      text: rawText,
      overflowsBox: layoutInfo.overflowsBox,
      outOfCanvas: layoutInfo.outOfCanvas,
      overflowDetail: layoutInfo.overflowDetail
    }));

    try {
      const res = await fetch(`${API_BASE_URL}/api/image-ai/text-assist`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: rawText,
          originalText,
          overflowsBox: layoutInfo.overflowsBox,
          outOfCanvas: layoutInfo.outOfCanvas,
          maxCharsHint: layoutInfo.maxCharsHint
        })
      });
      const data = await res.json();
      if (latestAssistTextRef.current !== rawText) return;
      if (!res.ok || !data.success) throw new Error(data.message || "Assist unavailable");

      setTextAssistState({
        isChecking: false,
        text: rawText,
        hasMistakes: Boolean(data.hasMistakes) || layoutInfo.overflowsBox || layoutInfo.outOfCanvas,
        overflowsBox: layoutInfo.overflowsBox,
        outOfCanvas: layoutInfo.outOfCanvas,
        overflowDetail: layoutInfo.overflowDetail,
        correctedText: data.correctedText || rawText,
        conciseText: data.conciseText || data.correctedText || rawText,
        issues: Array.isArray(data.issues) ? data.issues : []
      });
    } catch {
      if (latestAssistTextRef.current !== rawText) return;
      setTextAssistState((prev) => ({
        ...prev,
        isChecking: false,
        hasMistakes: layoutInfo.overflowsBox || layoutInfo.outOfCanvas,
        overflowsBox: layoutInfo.overflowsBox,
        outOfCanvas: layoutInfo.outOfCanvas,
        overflowDetail: layoutInfo.overflowDetail,
        correctedText: rawText,
        conciseText: rawText,
        issues: layoutInfo.overflowDetail ? [`Layout: ${layoutInfo.overflowDetail}`] : []
      }));
    }
  };

  const evaluateFabricTextboxAssist = (tb, runGrammarApi = false) => {
    if (!tb) return;
    const txt = tb.text || "";
    const layoutInfo = evaluateFabricTextboxFit(tb);

    setTextAssistState((prev) => ({
      ...prev,
      text: txt,
      overflowsBox: layoutInfo.overflowsBox,
      outOfCanvas: layoutInfo.outOfCanvas,
      overflowDetail: layoutInfo.overflowDetail,
      hasMistakes:
        (prev.text === txt && prev.hasMistakes) ||
        layoutInfo.overflowsBox ||
        layoutInfo.outOfCanvas
    }));

    if (runGrammarApi) {
      if (textAssistDebounceRef.current) clearTimeout(textAssistDebounceRef.current);
      textAssistDebounceRef.current = setTimeout(() => {
        requestBackendTextAssist(txt, layoutInfo, "");
      }, 550);
    }
  };

  const handleFitTextboxInBox = (targetTb = null) => {
    const canvas = fabricCanvasRef.current;
    const tb = targetTb || canvas?.getActiveObject();
    if (!canvas || !tb || (tb.type !== "textbox" && tb.type !== "text")) return;

    const bounds = tb.aieditoBoxBounds;
    const curDims = dimensionsRef.current || { width: 882, height: 556 };

    if (bounds) {
      tb.set({ width: Math.max(60, bounds.width) });
      let fs = tb.fontSize || 24;
      tb.initDimensions();
      while (fs > 10 && tb.height > bounds.height * 1.15) {
        fs -= 1;
        tb.set({ fontSize: fs });
        tb.initDimensions();
      }
    }

    tb.setCoords();
    const curW = (tb.width || 100) * (tb.scaleX || 1);
    const curH = (tb.height || 40) * (tb.scaleY || 1);
    const { left, top } = getObjectTopLeft(tb);
    const clampedLeft = Math.max(4, Math.min(Math.max(4, curDims.width - curW - 4), left));
    const clampedTop = Math.max(4, Math.min(Math.max(4, curDims.height - curH - 4), top));
    tb.set({ left: clampedLeft, top: clampedTop });
    tb.setCoords();

    canvas.renderAll();
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
    evaluateFabricTextboxAssist(tb, false);
  };

  const applyFontFitAfterSave = (tb, targetBoxBounds) => {
    if (!tb || !targetBoxBounds) return;
    const curDims = dimensionsRef.current || { width: 1080, height: 720 };
    const tbLeft = tb.left || 0;
    const maxAvailW = Math.max(24, curDims.width - tbLeft - 8);
    const targetW = Math.min(maxAvailW, Math.max(16, targetBoxBounds.width || tb.width || 40));

    let naturalW = targetW;
    try {
      const ctx = document.createElement("canvas").getContext("2d");
      const lines = String(tb.text || "").split("\n");
      ctx.font = `${tb.fontStyle || "normal"} ${tb.fontWeight || "500"} ${tb.fontSize || 16}px "${tb.fontFamily || "Inter"}", sans-serif`;
      const maxLineW = Math.max(...lines.map((ln) => ctx.measureText(ln).width), 8);
      if (tb.aieditoIsWord) {
        naturalW = Math.min(maxAvailW, Math.max(targetW, Math.ceil(maxLineW) + 8));
      } else {
        naturalW = targetW;
      }
    } catch (_) {}

    tb.set({ width: naturalW });
    tb.initDimensions();

    if (autoFitOnSave) {
      let fs = tb.fontSize || 16;
      const minFs = Math.max(8, Math.round(fs * 0.72));
      const maxAllowedH = Math.max(targetBoxBounds.height * 1.25, fs * 1.55);
      while (fs > minFs && tb.height > maxAllowedH) {
        fs -= 1;
        tb.set({ fontSize: fs });
        tb.initDimensions();
      }
    }
    tb.setCoords();
  };

  useEffect(() => {
    if (!editingTextModal) return;
    const layoutInfo = measureModalTextFit(
      editingTextModal.text,
      editingTextModal.block,
      editingTextModal.existingTextbox
    );
    if (textAssistDebounceRef.current) clearTimeout(textAssistDebounceRef.current);
    setTextAssistState((prev) => ({
      ...prev,
      text: editingTextModal.text,
      overflowsBox: layoutInfo.overflowsBox,
      outOfCanvas: layoutInfo.outOfCanvas,
      overflowDetail: layoutInfo.overflowDetail,
      hasMistakes: layoutInfo.overflowsBox || layoutInfo.outOfCanvas || (prev.text === editingTextModal.text && prev.hasMistakes)
    }));
    textAssistDebounceRef.current = setTimeout(() => {
      requestBackendTextAssist(
        editingTextModal.text,
        layoutInfo,
        editingTextModal.block?.text || ""
      );
    }, 550);
    return () => {
      if (textAssistDebounceRef.current) clearTimeout(textAssistDebounceRef.current);
    };
  }, [editingTextModal?.text, editingTextModal?.block?.id]);

  // ============================================================
  // 4B. IN-IMAGE TEXT INPAINTING & CLICK-TO-EDIT ENGINE
  // ============================================================
  const getActiveOrPrimaryImage = useCallback(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return null;
    const active = canvas.getActiveObject();
    if (active && (active.type === "image" || active.type === "fabricImage")) {
      return active;
    }
    const images = canvas.getObjects().filter((o) => o.type === "image" || o.type === "fabricImage");
    return images[0] || null;
  }, []);

  // Extract real foreground text ink color by contrasting interior pixels against perimeter background
  const detectInkColor = (imgObject, block) => {
    try {
      const natW = imgObject._element?.naturalWidth || imgObject.width || 800;
      const natH = imgObject._element?.naturalHeight || imgObject.height || 600;
      const off = document.createElement("canvas");
      off.width = natW;
      off.height = natH;
      const ctx = off.getContext("2d");
      ctx.drawImage(imgObject._element, 0, 0, natW, natH);

      const rx = Math.max(0, Math.round(block.left || 0));
      const ry = Math.max(0, Math.round(block.top || 0));
      const rw = Math.max(1, Math.min(natW - rx, Math.round(block.width || 80)));
      const rh = Math.max(1, Math.min(natH - ry, Math.round(block.height || 20)));

      // Sample perimeter ring around box to estimate background color
      const sx = Math.max(0, rx - 3);
      const sy = Math.max(0, ry - 3);
      const sw = Math.min(natW - sx, rw + 6);
      const sh = Math.min(natH - sy, rh + 6);
      const patch = ctx.getImageData(sx, sy, sw, sh);
      const data = patch.data;

      let bgR = 0, bgG = 0, bgB = 0, bgCount = 0;
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          if (y < 2 || y >= sh - 2 || x < 2 || x >= sw - 2) {
            const idx = (y * sw + x) * 4;
            bgR += data[idx];
            bgG += data[idx + 1];
            bgB += data[idx + 2];
            bgCount++;
          }
        }
      }
      if (bgCount > 0) {
        bgR /= bgCount;
        bgG /= bgCount;
        bgB /= bgCount;
      }

      // Rank interior pixels by color distance from background
      const innerPixels = [];
      const step = Math.max(1, Math.floor((rw * rh) / 1500));
      let pxIdx = 0;
      for (let y = 2; y < sh - 2; y++) {
        for (let x = 2; x < sw - 2; x++) {
          pxIdx++;
          if (pxIdx % step !== 0) continue;
          const idx = (y * sw + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
          innerPixels.push({ r, g, b, dist });
        }
      }

      if (innerPixels.length === 0) {
        const bgLum = (bgR * 299 + bgG * 587 + bgB * 114) / 1000;
        return bgLum > 140 ? "#0f172a" : "#ffffff";
      }

      innerPixels.sort((a, b) => b.dist - a.dist);
      const topN = Math.max(1, Math.floor(innerPixels.length * 0.14));
      let inkR = 0, inkG = 0, inkB = 0;
      for (let i = 0; i < topN; i++) {
        inkR += innerPixels[i].r;
        inkG += innerPixels[i].g;
        inkB += innerPixels[i].b;
      }
      inkR = Math.round(inkR / topN);
      inkG = Math.round(inkG / topN);
      inkB = Math.round(inkB / topN);

      if (inkR > 220 && inkG > 220 && inkB > 220) return "#ffffff";
      if (inkR < 35 && inkG < 35 && inkB < 35) return "#0f172a";

      const toHex = (v) => v.toString(16).padStart(2, "0");
      return `#${toHex(inkR)}${toHex(inkG)}${toHex(inkB)}`;
    } catch (e) {
      return "#ffffff";
    }
  };

  // Filter out decorative symbol/icon false positives (e.g. % graphics misread as "olo", "elo", "0%", "o/o")
  const isValidEditableTextRegion = (reg) => {
    const txt = (reg?.text || "").trim();
    if (!txt) return false;
    const conf = Number(reg?.confidence ?? 90);
    if (conf < 45) return false;
    const lower = txt.toLowerCase();
    if (
      [
        "olo", "elo", "eo", "ole", "0le", "ol0", "0l0",
        "o/o", "0/0", "o/0", "0/o", "%/", "/%", "0%", "o%", "%0", "%o", "/o", "o/"
      ].includes(lower)
    ) {
      return false;
    }
    if (txt.length === 1 && ["0", "o", "O", "%", "/", "\\", "|"].includes(txt)) return false;
    if (txt.includes("%") && !/[1-9]/.test(txt)) return false;
    if (txt.length <= 2 && !/\d/.test(txt) && !txt.includes("%") && conf < 68) return false;
    return true;
  };

  // Normalize OCR mixed-case artifacts only on true all-caps display text
  const normalizeDetectedText = (txt) => normalizeBlockText(txt);

  // Client-side fallback stroke-aware inpainting if offline
  const fallbackClientInpaint = (imgObject, regions) => {
    try {
      const natW = imgObject._element?.naturalWidth || imgObject.width || 800;
      const natH = imgObject._element?.naturalHeight || imgObject.height || 600;

      const offCanvas = document.createElement("canvas");
      offCanvas.width = natW;
      offCanvas.height = natH;
      const ctx = offCanvas.getContext("2d");
      ctx.drawImage(imgObject._element, 0, 0, natW, natH);

      const expandedRegions = regions.flatMap((r) =>
        Array.isArray(r.lines) && r.lines.length > 0 ? r.lines : [r]
      );
      for (const reg of expandedRegions) {
        if (!reg.text?.trim() && !reg.width) continue;

        const rx = Math.max(0, Math.round((reg.left || 0) - 1));
        const ry = Math.max(0, Math.round((reg.top || 0) - 1));
        const rw = Math.min(natW - rx, Math.round((reg.width || 60) + 2));
        const rh = Math.min(natH - ry, Math.round((reg.height || 16) + 2));
        if (rw < 2 || rh < 2) continue;

        const sx = Math.max(0, rx - 3);
        const sy = Math.max(0, ry - 3);
        const sw = Math.min(natW - sx, rw + 6);
        const sh = Math.min(natH - sy, rh + 6);
        const patch = ctx.getImageData(sx, sy, sw, sh);
        const d = patch.data;

        const borderPixels = [];
        const innerLums = [];
        for (let y = 0; y < sh; y++) {
          for (let x = 0; x < sw; x++) {
            const i = (y * sw + x) * 4;
            const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
            if (y < 2 || y >= sh - 2 || x < 2 || x >= sw - 2) {
              borderPixels.push({ r: d[i], g: d[i + 1], b: d[i + 2], lum });
            } else {
              innerLums.push(lum);
            }
          }
        }
        borderPixels.sort((a, b) => a.lum - b.lum);
        innerLums.sort((a, b) => a - b);
        const p15Inner = innerLums[Math.floor(innerLums.length * 0.15)] ?? 128;
        const p85Inner = innerLums[Math.floor(innerLums.length * 0.85)] ?? 128;
        const medBorder = borderPixels[Math.floor(borderPixels.length * 0.5)]?.lum ?? 240;
        const darkTextOnLight = (medBorder - p15Inner) >= (p85Inner - medBorder);
        const cleanSlice = darkTextOnLight
          ? borderPixels.slice(Math.floor(borderPixels.length * 0.5))
          : borderPixels.slice(0, Math.max(1, Math.ceil(borderPixels.length * 0.5)));
        const bgSample = cleanSlice[Math.floor(cleanSlice.length * 0.5)] || { r: 245, g: 245, b: 245 };
        const bgR = bgSample.r, bgG = bgSample.g, bgB = bgSample.b;

        const out = new Uint8ClampedArray(d);
        const isMask = new Uint8Array(sw * sh);
        for (let y = 2; y < sh - 2; y++) {
          for (let x = 2; x < sw - 2; x++) {
            const i = (y * sw + x) * 4;
            const dist = Math.hypot(d[i] - bgR, d[i + 1] - bgG, d[i + 2] - bgB);
            if (dist > 20) isMask[y * sw + x] = 1;
          }
        }

        for (let pass = 0; pass < 10; pass++) {
          for (let y = 2; y < sh - 2; y++) {
            for (let x = 2; x < sw - 2; x++) {
              const pos = y * sw + x;
              if (!isMask[pos]) continue;
              let rSum = 0, gSum = 0, bSum = 0, cnt = 0;
              const nbs = [pos - 1, pos + 1, pos - sw, pos + sw];
              for (const nb of nbs) {
                if (!isMask[nb]) {
                  const ni = nb * 4;
                  rSum += out[ni]; gSum += out[ni + 1]; bSum += out[ni + 2]; cnt++;
                }
              }
              if (cnt > 0) {
                const i = pos * 4;
                out[i] = Math.round(rSum / cnt);
                out[i + 1] = Math.round(gSum / cnt);
                out[i + 2] = Math.round(bSum / cnt);
                if (pass >= 3) isMask[pos] = 0;
              }
            }
          }
        }
        // Clean any leftover masked core directly to clean background color
        for (let y = 2; y < sh - 2; y++) {
          for (let x = 2; x < sw - 2; x++) {
            const pos = y * sw + x;
            if (isMask[pos]) {
              const i = pos * 4;
              out[i] = bgR; out[i + 1] = bgG; out[i + 2] = bgB;
            }
          }
        }

        patch.data.set(out);
        ctx.putImageData(patch, sx, sy);
      }

      return offCanvas.toDataURL("image/png");
    } catch (e) {
      console.error("Fallback client inpaint error:", e);
      return imgObject._element?.src || "";
    }
  };

  // Convert external/blob URLs to same-origin data URLs so HTMLCanvasElement never gets tainted
  const urlToSafeDataUrl = async (url) => {
    if (!url || typeof url !== "string") return "";
    if (url.startsWith("data:")) return url;
    try {
      const response = await fetch(url, { mode: "cors", cache: "no-store" });
      const blob = await response.blob();
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : url);
        reader.onerror = () => reject(new Error("Failed to read image blob"));
        reader.readAsDataURL(blob);
      });
    } catch (err) {
      console.warn("urlToSafeDataUrl fallback:", err);
      return url;
    }
  };

  const imageObjectToDataUrl = async (imgObj) => {
    const src = imgObj?._element?.src || "";
    if (src.startsWith("data:")) return src;
    try {
      const natW = imgObj?._element?.naturalWidth || imgObj?.width || 800;
      const natH = imgObj?._element?.naturalHeight || imgObj?.height || 600;
      const off = document.createElement("canvas");
      off.width = natW;
      off.height = natH;
      const ctx = off.getContext("2d");
      ctx.drawImage(imgObj._element, 0, 0, off.width, off.height);
      return off.toDataURL("image/png");
    } catch (taintErr) {
      return await urlToSafeDataUrl(src);
    }
  };

  // Primary Inpainting: Calls backend OpenCV Telea inpainting engine + font-style detector
  // STRICT GUARANTEE: final[mask == 0] = original[mask == 0] (100% background preservation)
  const callBackendInpaint = async (imgObj, regionsToInpaint) => {
    const token = localStorage.getItem("aieditoToken");
    const dataUrl = await imageObjectToDataUrl(imgObj);

    try {
      const res = await fetch(`${API_BASE_URL}/api/image-ai/inpaint-text`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token || ""}`
        },
        body: JSON.stringify({
          imageBase64: dataUrl,
          regions: regionsToInpaint
        })
      });

      const data = await res.json();
      if (res.ok && data.success && data.inpaintedImage) {
        return {
          inpaintedImage: data.inpaintedImage,
          styles: Array.isArray(data.metadata?.styles) ? data.metadata.styles : []
        };
      }
    } catch (apiErr) {
      console.warn("Backend inpaint failed, using client-side fallback:", apiErr);
    }

    return {
      inpaintedImage: fallbackClientInpaint(imgObj, regionsToInpaint),
      styles: []
    };
  };

  // Scan image and detect text regions for Click-to-Edit mode
  const handleGrabImageText = async (targetObj = null) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const imgObj = targetObj || getActiveOrPrimaryImage();
    if (!imgObj || (imgObj.type !== "image" && imgObj.type !== "fabricImage")) {
      alert("Please place or select an image on the canvas first to edit its text.");
      return;
    }

    const token = localStorage.getItem("aieditoToken");
    setIsProcessingAI(true);
    setAiStatusMessage("🔍 Scanning image & detecting text regions with OCR...");

    try {
      const natW = imgObj._element?.naturalWidth || imgObj.width || 800;
      const natH = imgObj._element?.naturalHeight || imgObj.height || 600;
      const dataUrl = await imageObjectToDataUrl(imgObj);

      // Record pristine untouched image if not recorded yet
      if (!pristineImageRef.current) {
        pristineImageRef.current = { url: dataUrl, width: natW, height: natH };
        setPristineImageState({ url: dataUrl, width: natW, height: natH });
        latestInpaintedUrlRef.current = dataUrl;
      }

      const res = await fetch(`${API_BASE_URL}/api/image-ai/extract-text`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token || ""}`
        },
        body: JSON.stringify({ imageBase64: dataUrl })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to extract text from image.");
      }

      const regions = data.regions || [];
      const objectsList = Array.isArray(data.objects) ? data.objects : [];
      if (regions.length === 0 && objectsList.length === 0) {
        setAiStatusMessage("ℹ️ No text found inside this image.");
        setTimeout(() => setAiStatusMessage(""), 3500);
        setIsProcessingAI(false);
        return;
      }

      const validRegions = regions.filter(isValidEditableTextRegion);
      const blocks = consolidateSemanticOcrBlocks(validRegions, natW, natH);
      const imgEl = typeof imgObj.getElement === "function" ? imgObj.getElement() : imgObj._element;
      const finalObjectsList =
        objectsList.length > 0
          ? objectsList
          : detectClientVisualObjects(imgEl, blocks);

      const mappedObjects = finalObjectsList.map((obj, idx) => ({
        ...obj,
        id: obj.id || `obj-${Date.now()}-${idx}`,
        isExtracted: false,
        extractedLayerId: null
      }));

      setDetectedTextBlocks(blocks);
      setEditedWordIds([]);
      setDetectedObjects(mappedObjects);
      setIsTextEditMode(blocks.length > 0);
      setIsOutlineOpen(true);

      // Persist upgraded OCR blocks/objects back to DB so re-opening later stays complete
      if (documentId && data.ocrEngineV2) {
        fetch(`${API_BASE_URL}/api/documents/${documentId}`, {
          method: "PUT",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token || ""}`
          },
          body: JSON.stringify({
            extractedText: JSON.stringify({
              text: data.text || blocks.map((b) => b.text).join("\n\n"),
              regions: data.regions || [],
              objects: finalObjectsList,
              ocrEngineV2: true
            })
          })
        }).catch(() => {});
      }

      if (!data.ocrEngineV2) {
        setAiStatusMessage(
          "⚠️ Older backend process active: restart 'node server.js' in backend/, then click Re-Scan OCR & Objects for 100% full text."
        );
      } else {
        const engineLabel =
          data.ocrSource === "azure-document-intelligence"
            ? "Azure Document AI"
            : data.ocrSource === "gemini-vision"
            ? "Vision AI"
            : "Local OCR";
        setAiStatusMessage(
          `✨ Found ${blocks.length} text section${blocks.length === 1 ? "" : "s"} & ${mappedObjects.length} object${mappedObjects.length === 1 ? "" : "s"} (${engineLabel})!`
        );
      }
      setTimeout(() => setAiStatusMessage(""), 5500);
    } catch (err) {
      console.error("Grab text error:", err);
      alert("Unable to detect text: " + (err.message || "Server error"));
      setAiStatusMessage("");
    } finally {
      setIsProcessingAI(false);
    }
  };

  const handleSelectOrEditBlock = async (block) => {
    const canvas = fabricCanvasRef.current;
    if (block.isEdited && canvas) {
      const targetTb = canvas
        .getObjects()
        .find((o) => o.sourceRegionId === block.id || o.aieditoId === block.replacementTextboxId);
      if (targetTb) {
        canvas.setActiveObject(targetTb);
        canvas.renderAll();
        setEditingTextModal({
          block,
          text: targetTb.text || block.text,
          existingTextbox: targetTb
        });
        return;
      }
    }
    setEditingTextModal({
      block,
      text: normalizeDetectedText(block.text),
      existingTextbox: null
    });
  };

  const computeMatchedBoxProps = (block, matchedStyle, fallbackColor, scaleX, scaleY, imgLeft, imgTop, textValue) => {
    const curDims = dimensionsRef.current || { width: 1080, height: 720 };
    const lineCount = Array.isArray(block.lines) && block.lines.length > 0 ? block.lines.length : 1;
    const baseLineH = block.lineHeightPx || block.height / lineCount;
    const isWordTarget = Boolean(block.parentBlockId);
    const isMultiLineBlock = !isWordTarget && (block.role === "body" || lineCount > 1);

    const rawFontPx = matchedStyle?.exactFontSize
      ? Math.min(matchedStyle.exactFontSize, Math.round(baseLineH * 1.15))
      : Math.round(baseLineH * 0.96);
    const tbFontSize = Math.max(7, Math.round(rawFontPx * scaleY));

    let tbFontWeight = matchedStyle?.fontWeight || (block.role === "heading" ? "700" : block.role === "subheading" ? "600" : "400");
    if (block.role === "body" && baseLineH < 18 && ["800", "900"].includes(String(tbFontWeight))) {
      tbFontWeight = "500";
    }
    const tbFontFamily = matchedStyle?.fontFamily || (block.role === "body" ? "Inter" : brandKit.headingFont || "Poppins");
    const tbFontStyle = isWordTarget && (block.height || 0) < 18 ? "normal" : (matchedStyle?.fontStyle || "normal");

    const tbLeft = Math.max(0, Math.min(curDims.width - 16, imgLeft + block.left * scaleX));
    const tbTop = Math.max(0, Math.min(curDims.height - 10, imgTop + block.top * scaleY - Math.round(tbFontSize * 0.08)));
    const maxAvailW = Math.max(20, curDims.width - tbLeft - 4);

    let measuredTextW = block.width * scaleX;
    try {
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.font = `${tbFontStyle} ${tbFontWeight} ${tbFontSize}px "${tbFontFamily}", sans-serif`;
      const lines = String(textValue || "").split("\n");
      measuredTextW = Math.max(...lines.map((ln) => ctx.measureText(ln).width), block.width * scaleX);
    } catch (_) {}

    const rawTbW = isMultiLineBlock
      ? Math.max(block.width * scaleX + 8, 48)
      : Math.max(block.width * scaleX + 4, Math.ceil(measuredTextW) + 6);
    const tbWidth = Math.min(maxAvailW, rawTbW);

    return {
      tbFontSize,
      tbFontWeight,
      tbFontFamily,
      tbFontStyle,
      tbLeft,
      tbTop,
      tbWidth,
      isWordTarget,
      fillColor: matchedStyle?.inkColor || fallbackColor
    };
  };

  // Interactive Click-to-Edit: Inpaint a single selected text region & overlay matched editable Fabric Textbox
  const handleEditSingleTextBlock = async (block, overrideText = null) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const imgObj = getActiveOrPrimaryImage();
    if (!imgObj) {
      alert("Please select the image first.");
      return;
    }

    setIsProcessingAI(true);
    setAiStatusMessage(`✨ Matching font style & removing "${block.text}" cleanly...`);

    try {
      const fallbackColor = detectInkColor(imgObj, block);
      const tbId = `tb-${block.id}`;
      const savedScaleX = imgObj.scaleX || 1;
      const savedScaleY = imgObj.scaleY || 1;
      const { left: imgLeft, top: imgTop } = getObjectTopLeft(imgObj);

      // 1. Inpaint ONLY the letter strokes & analyze exact original typography
      const inpaintRes = await callBackendInpaint(imgObj, [block]);
      const inpaintedDataUrl = inpaintRes.inpaintedImage;
      const matchedStyle = inpaintRes.styles?.[0] || null;

      // 2. Update active image source with cleanly inpainted image while preserving scale & filters
      const savedFilters = imgObj.aieditoFilterValues;
      await imgObj.setSrc(inpaintedDataUrl, { crossOrigin: "anonymous" });
      imgObj.set({
        scaleX: savedScaleX,
        scaleY: savedScaleY,
        left: imgLeft,
        top: imgTop
      });
      imgObj.setCoords();
      if (savedFilters) applyFilterValuesToImage(imgObj, savedFilters);
      latestInpaintedUrlRef.current = inpaintedDataUrl;

      const finalText =
        typeof overrideText === "string" && overrideText.trim()
          ? overrideText
          : normalizeDetectedText(block.text);

      // 3. Create editable Fabric Textbox matching original font style, cap-height, weight, color & shadow
      const {
        tbFontSize,
        tbFontWeight,
        tbFontFamily,
        tbFontStyle,
        tbLeft,
        tbTop,
        tbWidth,
        isWordTarget,
        fillColor
      } = computeMatchedBoxProps(
        block,
        matchedStyle,
        fallbackColor,
        savedScaleX,
        savedScaleY,
        imgLeft,
        imgTop,
        finalText
      );

      const tb = new fabric.Textbox(finalText, {
        originX: "left",
        originY: "top",
        left: tbLeft,
        top: tbTop,
        width: tbWidth,
        fontSize: tbFontSize,
        lineHeight: 1.12,
        fontFamily: tbFontFamily,
        fontWeight: tbFontWeight,
        fontStyle: tbFontStyle,
        fill: fillColor,
        shadow: matchedStyle?.hasShadow
          ? new fabric.Shadow({ color: "rgba(15, 23, 42, 0.35)", blur: 6, offsetX: 1, offsetY: 2 })
          : null,
        textAlign: "left",
        editable: true,
        cornerColor: "#ffffff",
        cornerStrokeColor: "#6366f1",
        borderColor: "#6366f1",
        cornerSize: 10,
        cornerStyle: "circle",
        borderScaleFactor: 2,
        transparentCorners: false,
        padding: 4,
        aieditoId: tbId,
        aieditoType: "replacement-text",
        aieditoIsWord: isWordTarget,
        aieditoBoxBounds: {
          left: tbLeft,
          top: tbTop,
          width: tbWidth,
          height: Math.max(block.height * savedScaleY * 1.22, tbFontSize * 1.4)
        },
        isReplacementText: true,
        sourceRegionId: block.id
      });

      applyFontFitAfterSave(tb, tb.aieditoBoxBounds);
      canvas.add(tb);
      canvas.setActiveObject(tb);
      canvas.renderAll();

      // Only enter inline editing when opened without pre-typed modal text
      if (overrideText === null) {
        tb.enterEditing();
        tb.selectAll();
      }

      if (block.parentBlockId) {
        const nextEditedWords = [...new Set([...editedWordIds, block.id])];
        setEditedWordIds(nextEditedWords);
        const updatedBlocks = detectedTextBlocks.map((b) => {
          if (b.id !== block.parentBlockId) return b;
          const parentWords = buildCanvasWordTargets([b]);
          const allParentWordsEdited =
            parentWords.length > 0 && parentWords.every((pw) => nextEditedWords.includes(pw.id));
          const updatedWords = Array.isArray(b.words)
            ? b.words.map((w, idx) => (`${b.id}-w-${idx}` === block.id ? { ...w, text: finalText } : w))
            : b.words;
          return {
            ...b,
            words: updatedWords,
            isEdited: allParentWordsEdited ? true : b.isEdited
          };
        });
        setDetectedTextBlocks(updatedBlocks);
        const remainingCanvasWords = buildCanvasWordTargets(updatedBlocks).filter(
          (w) => !nextEditedWords.includes(w.id)
        );
        if (remainingCanvasWords.length === 0 && updatedBlocks.every((b) => b.isEdited)) {
          setIsTextEditMode(false);
        }
      } else {
        const updatedBlocks = detectedTextBlocks.map((b) =>
          b.id === block.id
            ? { ...b, text: finalText, isEdited: true, replacementTextboxId: tbId }
            : b
        );
        setDetectedTextBlocks(updatedBlocks);
        if (updatedBlocks.every((b) => b.isEdited)) {
          setIsTextEditMode(false);
        }
      }
      setHasTextEdits(true);
      setSaveStatus("unsaved");
      pushHistory();
      syncLayers();

      setAiStatusMessage(`✅ Saved "${finalText}" (${tb.fontFamily} ${tb.fontWeight}, ${Math.round(tb.fontSize)}px)`);
      setTimeout(() => setAiStatusMessage(""), 3800);
    } catch (err) {
      console.error("Edit single text block error:", err);
      alert("Failed to edit text block: " + err.message);
    } finally {
      setIsProcessingAI(false);
    }
  };

  // Batch Inpaint: Converts all detected text blocks in the image to style-matched editable textboxes
  const handleEditAllBlocks = async () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const imgObj = getActiveOrPrimaryImage();
    if (!imgObj) return;

    const uneditedBlocks = detectedTextBlocks.filter((b) => !b.isEdited);
    if (uneditedBlocks.length === 0) return;

    setIsProcessingAI(true);
    setAiStatusMessage(`✨ Matching fonts & preserving background across ${uneditedBlocks.length} blocks...`);

    try {
      const savedScaleX = imgObj.scaleX || 1;
      const savedScaleY = imgObj.scaleY || 1;
      const { left: imgLeft, top: imgTop } = getObjectTopLeft(imgObj);

      // Sample fallback ink colors BEFORE inpainting erases original pixels
      const inkColorMap = new Map();
      for (const block of uneditedBlocks) {
        inkColorMap.set(block.id, detectInkColor(imgObj, block));
      }

      const inpaintRes = await callBackendInpaint(imgObj, uneditedBlocks);
      const inpaintedDataUrl = inpaintRes.inpaintedImage;
      const stylesList = inpaintRes.styles || [];

      const savedFilters = imgObj.aieditoFilterValues;
      await imgObj.setSrc(inpaintedDataUrl, { crossOrigin: "anonymous" });
      imgObj.set({
        scaleX: savedScaleX,
        scaleY: savedScaleY,
        left: imgLeft,
        top: imgTop
      });
      imgObj.setCoords();
      if (savedFilters) applyFilterValuesToImage(imgObj, savedFilters);
      latestInpaintedUrlRef.current = inpaintedDataUrl;

      const createdBoxes = [];

      for (let i = 0; i < uneditedBlocks.length; i++) {
        const block = uneditedBlocks[i];
        const matchedStyle = stylesList[i] || null;
        const textVal = normalizeDetectedText(block.text);
        const tbId = `tb-${block.id}`;
        const {
          tbFontSize,
          tbFontWeight,
          tbFontFamily,
          tbFontStyle,
          tbLeft,
          tbTop,
          tbWidth,
          fillColor
        } = computeMatchedBoxProps(
          block,
          matchedStyle,
          inkColorMap.get(block.id) || "#111827",
          savedScaleX,
          savedScaleY,
          imgLeft,
          imgTop,
          textVal
        );

        const tb = new fabric.Textbox(textVal, {
          originX: "left",
          originY: "top",
          left: tbLeft,
          top: tbTop,
          width: tbWidth,
          fontSize: tbFontSize,
          lineHeight: 1.12,
          fontFamily: tbFontFamily,
          fontWeight: tbFontWeight,
          fontStyle: tbFontStyle,
          fill: fillColor,
          shadow: matchedStyle?.hasShadow
            ? new fabric.Shadow({ color: "rgba(15, 23, 42, 0.35)", blur: 6, offsetX: 1, offsetY: 2 })
            : null,
          textAlign: "left",
          editable: true,
          cornerColor: "#ffffff",
          cornerStrokeColor: "#6366f1",
          borderColor: "#6366f1",
          cornerSize: 10,
          cornerStyle: "circle",
          borderScaleFactor: 2,
          transparentCorners: false,
          padding: 4,
          aieditoId: tbId,
          aieditoType: "replacement-text",
          aieditoBoxBounds: {
            left: tbLeft,
            top: tbTop,
            width: tbWidth,
            height: Math.max(block.height * savedScaleY * 1.22, tbFontSize * 1.4)
          },
          isReplacementText: true,
          sourceRegionId: block.id
        });

        canvas.add(tb);
        createdBoxes.push(tb);
      }

      setDetectedTextBlocks((prev) =>
        prev.map((b) => ({ ...b, isEdited: true, replacementTextboxId: `tb-${b.id}` }))
      );
      setIsTextEditMode(false);
      setHasTextEdits(true);
      setActiveTab("text");

      if (createdBoxes.length > 0) {
        canvas.setActiveObject(createdBoxes[0]);
      }

      canvas.renderAll();
      pushHistory();
      syncLayers();

      setAiStatusMessage(`🎉 ${uneditedBlocks.length} style-matched text layers ready! Click any text to edit.`);
      setTimeout(() => setAiStatusMessage(""), 4500);
    } catch (err) {
      console.error("Edit all blocks error:", err);
      alert("Failed to inpaint text blocks: " + err.message);
    } finally {
      setIsProcessingAI(false);
    }
  };

  // Before / After Comparison: Hold to View Untouched Original
  const handleStartCompare = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !pristineImageRef.current) return;

    const imgObj = getActiveOrPrimaryImage();
    if (!imgObj) return;

    // Temporarily hide all replacement textboxes
    canvas.getObjects().forEach((obj) => {
      if (obj.isReplacementText || obj.aieditoType === "replacement-text") {
        obj.set("visible", false);
      }
    });

    imgObj.setSrc(pristineImageRef.current.url, { crossOrigin: "anonymous" }).then(() => {
      canvas.renderAll();
      setIsComparingOriginal(true);
    });
  };

  const handleEndCompare = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const imgObj = getActiveOrPrimaryImage();
    if (!imgObj) return;

    const restoreUrl = latestInpaintedUrlRef.current || pristineImageRef.current?.url;
    if (restoreUrl) {
      imgObj.setSrc(restoreUrl, { crossOrigin: "anonymous" }).then(() => {
        // Restore visibility of replacement textboxes
        canvas.getObjects().forEach((obj) => {
          if (obj.isReplacementText || obj.aieditoType === "replacement-text") {
            obj.set("visible", true);
          }
        });
        canvas.renderAll();
        setIsComparingOriginal(false);
      });
    } else {
      setIsComparingOriginal(false);
    }
  };

  // Reset to Pristine Original Image: Discards inpainting and text replacement
  const handleResetToOriginalImage = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !pristineImageRef.current) return;

    const confirmed = window.confirm(
      "Reset image back to pristine original? All inpainting and text modifications will be discarded."
    );
    if (!confirmed) return;

    const imgObj = getActiveOrPrimaryImage();
    if (!imgObj) return;

    // Remove all replacement textboxes
    const toRemove = canvas.getObjects().filter((obj) => obj.isReplacementText || obj.aieditoType === "replacement-text");
    toRemove.forEach((tb) => canvas.remove(tb));

    // Restore pristine image source safely
    imgObj.setSrc(pristineImageRef.current.url, { crossOrigin: "anonymous" }).then(() => {
      latestInpaintedUrlRef.current = pristineImageRef.current.url;
      setDetectedTextBlocks((prev) =>
        prev.map((b) => ({ ...b, isEdited: false, replacementTextboxId: null }))
      );
      setHasTextEdits(false);
      canvas.renderAll();
      pushHistory();
      syncLayers();
      setAiStatusMessage("↺ Image restored to pristine original.");
      setTimeout(() => setAiStatusMessage(""), 3500);
    });
  };

  // ============================================================
  // 4C. SMART DESIGN ELEMENT DECOMPOSITION (CANVA-STYLE MULTI-LAYER ENGINE)
  // ============================================================
  const handleDecomposeDesign = async (targetObj = null) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const imgObj = targetObj || getActiveOrPrimaryImage();
    if (!imgObj || (imgObj.type !== "image" && imgObj.type !== "fabricImage")) {
      alert("Please select the poster or design image on the canvas first.");
      return;
    }

    const token = localStorage.getItem("aieditoToken");
    setIsProcessingAI(true);
    setAiStatusMessage("🔍 Analyzing design & decomposing into editable Canva layers...");

    try {
      const natW = imgObj._element?.naturalWidth || imgObj.width || 800;
      const natH = imgObj._element?.naturalHeight || imgObj.height || 600;
      const dataUrl = await imageObjectToDataUrl(imgObj);

      // Preserve pristine original before decomposition
      if (!pristineImageRef.current) {
        pristineImageRef.current = { url: dataUrl, width: natW, height: natH };
        setPristineImageState({ url: dataUrl, width: natW, height: natH });
      }

      const res = await fetch(`${API_BASE_URL}/api/image-ai/decompose-design`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token || ""}`
        },
        body: JSON.stringify({ imageBase64: dataUrl })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to decompose design elements.");
      }

      const { canvas: canvasMeta, elements = [] } = data;
      if (elements.length === 0) {
        setAiStatusMessage("ℹ️ No individual elements could be separated.");
        setTimeout(() => setAiStatusMessage(""), 3500);
        return;
      }

      setAiStatusMessage(`✨ Creating ${elements.length} editable canvas layers...`);

      // 1. Adjust canvas dimensions to match the design exactly
      const finalW = canvasMeta?.width || natW;
      const finalH = canvasMeta?.height || natH;
      setDimensions({ width: finalW, height: finalH });
      canvas.setDimensions({ width: finalW, height: finalH });

      // 2. Clear previous canvas objects
      canvas.clear();
      canvas.backgroundColor = isTransparent ? "transparent" : backgroundColor;

      let primarySelected = null;

      // 3. Reconstruct multi-layer canvas elements in proper z-order
      for (const el of elements) {
        if (el.type === "image" && el.src) {
          const isBaseBg = el.id === "elem-base-background";
          const fabricImg = await fabric.FabricImage.fromURL(el.src, { crossOrigin: "anonymous" });
          const safeLeft = isBaseBg ? 0 : Math.max(0, Math.min(finalW - 8, el.left || 0));
          const safeTop = isBaseBg ? 0 : Math.max(0, Math.min(finalH - 8, el.top || 0));
          fabricImg.set({
            originX: "left",
            originY: "top",
            left: safeLeft,
            top: safeTop,
            scaleX: el.scaleX || 1,
            scaleY: el.scaleY || 1,
            aieditoId: el.id,
            aieditoName: el.name,
            aieditoRole: isBaseBg ? "background" : "object",
            perPixelTargetFind: !isBaseBg,
            selectable: el.selectable !== false,
            evented: true,
            cornerColor: "#ffffff",
            cornerStrokeColor: "#6366f1",
            borderColor: "#6366f1",
            cornerSize: 10,
            cornerStyle: "circle",
            borderScaleFactor: 2,
            padding: 4
          });
          canvas.add(fabricImg);
        } else if (el.type === "textbox") {
          const safeTbLeft = Math.max(0, Math.min(finalW - 24, el.left || 0));
          const safeTbTop = Math.max(0, Math.min(finalH - 14, el.top || 0));
          const safeTbW = Math.min(Math.max(24, finalW - safeTbLeft - 4), el.width || 120);
          const tb = new fabric.Textbox(el.text, {
            originX: "left",
            originY: "top",
            left: safeTbLeft,
            top: safeTbTop,
            width: safeTbW,
            fontSize: el.fontSize,
            fontFamily: el.fontFamily || "Montserrat",
            fontWeight: el.fontWeight || "bold",
            fontStyle: el.fontStyle || "normal",
            fill: el.fill || "#ffffff",
            shadow: el.hasShadow
              ? new fabric.Shadow({ color: "rgba(15, 23, 42, 0.35)", blur: 6, offsetX: 1, offsetY: 2 })
              : null,
            textAlign: el.textAlign || "left",
            lineHeight: el.lineHeight || 1.15,
            aieditoId: el.id,
            aieditoName: el.name,
            aieditoBoxBounds: {
              left: el.left,
              top: el.top,
              width: el.width,
              height: Math.max((el.fontSize || 24) * 2.1, 44)
            },
            isReplacementText: true,
            editable: true,
            cornerColor: "#ffffff",
            cornerStrokeColor: "#6366f1",
            borderColor: "#6366f1",
            cornerSize: 10,
            cornerStyle: "circle",
            borderScaleFactor: 2,
            padding: 4
          });
          canvas.add(tb);

          // Select the primary heading ("SUMMER" or first text) so user can immediately edit
          if (!primarySelected || el.name?.toLowerCase().includes("summer")) {
            primarySelected = tb;
          }
        }
      }

      // Close the DOM text edit overlay since all layers are now real Fabric objects
      setIsTextEditMode(false);
      setDetectedTextBlocks([]);
      setDetectedObjects([]);
      setHasTextEdits(true);

      if (primarySelected) {
        canvas.setActiveObject(primarySelected);
      }

      canvas.renderAll();
      syncLayers();
      pushHistory();
      fitCanvasToScreen(finalW, finalH);

      setAiStatusMessage(
        `🎉 Done! ${elements.length} clean layers created (Background + Separated Objects + Editable Text).`
      );
      setTimeout(() => setAiStatusMessage(""), 5000);
    } catch (err) {
      console.error("Decomposition error:", err);
      alert("Unable to decompose design: " + (err.message || "Server error"));
      setAiStatusMessage("");
    } finally {
      setIsProcessingAI(false);
    }
  };

  // ============================================================
  // 4D. PHASE 1: DESIGN INTELLIGENCE MAP ENGINE
  // ============================================================
  const handleAnalyzeDesignMap = async (targetObj = null) => {
    const imgObj = targetObj || getActiveOrPrimaryImage();
    if (!imgObj) {
      alert("Please add or open an image first to analyze its Design Intelligence Map.");
      return;
    }

    setIsAnalyzingMap(true);
    setAiStatusMessage("🗺️ Building Design Intelligence Map (OCR, Logos, Photos, Signatures, QR)...");

    try {
      const dataUrl = await imageObjectToDataUrl(imgObj);
      const token = localStorage.getItem("aieditoToken");
      const res = await fetch(`${API_BASE_URL}/api/image-ai/analyze-design`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token || ""}`
        },
        body: JSON.stringify({ imageBase64: dataUrl })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Design Intelligence Map analysis failed.");
      }
      setDesignMap(data);
      setAiStatusMessage(`🗺️ Mapped ${data.elementCount} elements cleanly.`);
      setTimeout(() => setAiStatusMessage(""), 3500);
    } catch (err) {
      console.error("Design map error:", err);
      alert("Design Intelligence Map: " + err.message);
      setAiStatusMessage("");
    } finally {
      setIsAnalyzingMap(false);
    }
  };

  // Auto-analyze when user opens Design Map for an unmapped image
  useEffect(() => {
    if (activeTab === "design-map" && !designMap && !isAnalyzingMap) {
      const primary = getActiveOrPrimaryImage();
      if (primary) {
        handleAnalyzeDesignMap(primary);
      }
    }
  }, [activeTab]);

  // Restore Saved Design State from Database (canvas layers + inpainted images + edited textboxes)
  const loadSavedDesignState = async (canvas, savedDesign, fallbackOcrData = null) => {
    try {
      const savedDims = savedDesign?.dimensions || { width: 1080, height: 720 };
      if (savedDesign.title) setTitle(savedDesign.title);
      if (savedDesign.backgroundColor) setBackgroundColor(savedDesign.backgroundColor);
      if (typeof savedDesign.isTransparent === "boolean") setIsTransparent(savedDesign.isTransparent);
      if (savedDesign.brandKit) setBrandKit(savedDesign.brandKit);

      setDimensions(savedDims);
      canvas.setDimensions(savedDims);

      await canvas.loadFromJSON(savedDesign.canvasData);
      canvas.getObjects().forEach((obj) => {
        if (obj.aieditoFilterValues && (obj.type === "image" || obj.type === "fabricImage")) {
          applyFilterValuesToImage(obj, obj.aieditoFilterValues);
        }
        if ((obj.type === "image" || obj.type === "fabricImage") && !pristineImageRef.current) {
          const el = obj.getElement?.() || obj._element;
          const natW = el?.naturalWidth || obj.width || savedDims.width;
          const natH = el?.naturalHeight || obj.height || savedDims.height;
          pristineImageRef.current = { url: el?.src || "", width: natW, height: natH };
          setPristineImageState({ url: el?.src || "", width: natW, height: natH });
          latestInpaintedUrlRef.current = el?.src || "";
        }
      });

      const ocrState = savedDesign.ocrState || fallbackOcrData;
      if (ocrState?.regions && Array.isArray(ocrState.regions) && ocrState.regions.length > 0) {
        setDetectedTextBlocks(ocrState.regions);
        setEditedWordIds(Array.isArray(ocrState.editedWordIds) ? ocrState.editedWordIds : []);
        setDetectedObjects(Array.isArray(ocrState.objects) ? ocrState.objects : []);
        setIsOutlineOpen(true);
        setIsTextEditMode(ocrState.regions.some((r) => !r.isEdited));
      }

      canvas.renderAll();
      syncLayers();
      pushHistory();
      fitCanvasToScreen(savedDims.width, savedDims.height);
    } catch (err) {
      console.error("Error loading saved design:", err);
      if (initialImageUrl) {
        loadInitialImageAndOCR(canvas, initialImageUrl, initialOcrData);
      }
    }
  };

  // Initial Image and OCR Loading
  const loadInitialImageAndOCR = async (canvas, imgUrl, ocrData) => {
    try {
      const safeUrl = await urlToSafeDataUrl(imgUrl);
      const img = await fabric.FabricImage.fromURL(safeUrl, { crossOrigin: "anonymous" });
      const imgW = img.width || 1080;
      const imgH = img.height || 1080;

      // Scale compact images cleanly into an HD workspace resolution so overlays, strokes & text render sharp
      const longestSide = Math.max(imgW, imgH);
      const workScale = longestSide > 0 && longestSide < 960
        ? Number(Math.min(3, Math.max(1.5, 1080 / longestSide)).toFixed(2))
        : 1;
      const canvasW = Math.round(imgW * workScale);
      const canvasH = Math.round(imgH * workScale);

      setDimensions({ width: canvasW, height: canvasH });
      canvas.setDimensions({ width: canvasW, height: canvasH });

      img.set({
        originX: "left",
        originY: "top",
        left: 0,
        top: 0,
        scaleX: canvasW / imgW,
        scaleY: canvasH / imgH,
        selectable: true
      });
      img.setCoords();
      canvas.add(img);
      canvas.setActiveObject(img);

      // Save pristine original image as same-origin data URL so Compare / Reset / Export never taint canvas
      pristineImageRef.current = { url: safeUrl, width: imgW, height: imgH };
      setPristineImageState({ url: safeUrl, width: imgW, height: imgH });
      latestInpaintedUrlRef.current = safeUrl;

      // If OCR text regions exist, populate detectedTextBlocks & detectedObjects
      if (ocrData?.regions && Array.isArray(ocrData.regions) && ocrData.regions.length > 0) {
        const validRegions = ocrData.regions.filter(isValidEditableTextRegion);
        const blocks = consolidateSemanticOcrBlocks(validRegions, imgW, imgH);
        const imgEl = typeof img.getElement === "function" ? img.getElement() : img._element;
        const rawObjs =
          Array.isArray(ocrData.objects) && ocrData.objects.length > 0
            ? ocrData.objects
            : detectClientVisualObjects(imgEl, blocks);
        const mappedObjects = rawObjs.map((obj, idx) => ({
          ...obj,
          id: obj.id || `obj-${Date.now()}-${idx}`,
          isExtracted: false,
          extractedLayerId: null
        }));
        setDetectedTextBlocks(blocks);
        setEditedWordIds([]);
        setDetectedObjects(mappedObjects);
        setIsTextEditMode(true);
        setIsOutlineOpen(true);
        // Auto-upgrade legacy/fragmented DB OCR scans when image is opened so all paragraphs & words load
        const isLegacyFragmented =
          !ocrData.ocrEngineV2 &&
          !ocrData.regions.some((r) => r.roleLabel && Array.isArray(r.words) && r.words.length > 0);
        if (isLegacyFragmented) {
          setAiStatusMessage("🔄 Upgrading scan to extract all paragraphs, words & objects...");
          setTimeout(() => handleGrabImageText(img), 250);
        } else {
          setAiStatusMessage(`✨ Detected ${blocks.length} text section${blocks.length === 1 ? "" : "s"} & ${mappedObjects.length} object${mappedObjects.length === 1 ? "" : "s"}! Click any word or part to edit.`);
          setTimeout(() => setAiStatusMessage(""), 4500);
        }
      }

      canvas.renderAll();
      syncLayers();
      pushHistory();
      fitCanvasToScreen(canvasW, canvasH);
    } catch (err) {
      console.error("Error loading initial image to canvas:", err);
    }
  };

  // Extract a detected visual object into an independent editable canvas layer
  const handleEditDetectedObject = async (obj) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !obj) return;

    if (obj.isExtracted && obj.extractedLayerId) {
      const existingLayer = canvas
        .getObjects()
        .find((o) => o.aieditoId === obj.extractedLayerId || o.id === obj.extractedLayerId);
      if (existingLayer) {
        canvas.setActiveObject(existingLayer);
        canvas.renderAll();
        setSelectedObject(existingLayer);
        return;
      }
    }

    const imgObj = getActiveOrPrimaryImage();
    if (!imgObj) {
      alert("Please open an image first to edit objects inside it.");
      return;
    }

    setIsProcessingAI(true);
    setAiStatusMessage(`🎨 Extracting "${obj.name || "Object"}" into an editable layer...`);

    try {
      const natW = imgObj._element?.naturalWidth || imgObj.width || 800;
      const natH = imgObj._element?.naturalHeight || imgObj.height || 600;
      const imgDataUrl = await imageObjectToDataUrl(imgObj);

      const maskCanvas = document.createElement("canvas");
      maskCanvas.width = natW;
      maskCanvas.height = natH;
      const mctx = maskCanvas.getContext("2d");
      mctx.fillStyle = "#000000";
      mctx.fillRect(0, 0, natW, natH);
      mctx.fillStyle = "#ffffff";
      mctx.fillRect(
        Math.max(0, Math.round(obj.left) - 2),
        Math.max(0, Math.round(obj.top) - 2),
        Math.min(natW, Math.round(obj.width) + 4),
        Math.min(natH, Math.round(obj.height) + 4)
      );
      const maskDataUrl = maskCanvas.toDataURL("image/png");

      const token = localStorage.getItem("aieditoToken");
      const res = await fetch(`${API_BASE_URL}/api/image-ai/extract-layer`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token || ""}`
        },
        body: JSON.stringify({
          imageUrl: imgDataUrl,
          maskUrl: maskDataUrl
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Unable to extract visual object.");
      }

      if (json.cleanedBaseImageUrl) {
        const savedFilters = imgObj.aieditoFilterValues;
        await imgObj.setSrc(json.cleanedBaseImageUrl, { crossOrigin: "anonymous" });
        if (savedFilters) applyFilterValuesToImage(imgObj, savedFilters);
        latestInpaintedUrlRef.current = json.cleanedBaseImageUrl;
      }

      const layerSrc = obj.previewSrc || json.layerImageUrl;
      const layerImg = await fabric.FabricImage.fromURL(layerSrc, { crossOrigin: "anonymous" });
      const scaleX = imgObj.scaleX || 1;
      const scaleY = imgObj.scaleY || 1;
      const { left: imgLeft, top: imgTop } = getObjectTopLeft(imgObj);
      const layerId = `extracted-obj-${Date.now()}`;
      const natLW = layerImg.width || obj.width || 60;
      const natLH = layerImg.height || obj.height || 60;

      layerImg.set({
        originX: "left",
        originY: "top",
        left: Math.max(0, Math.min(dimensions.width - 8, imgLeft + obj.left * scaleX)),
        top: Math.max(0, Math.min(dimensions.height - 8, imgTop + obj.top * scaleY)),
        scaleX: (obj.width * scaleX) / natLW,
        scaleY: (obj.height * scaleY) / natLH,
        selectable: true,
        cornerColor: "#ffffff",
        cornerStrokeColor: "#10b981",
        borderColor: "#10b981",
        cornerSize: 10,
        cornerStyle: "circle",
        borderScaleFactor: 2,
        transparentCorners: false,
        aieditoId: layerId,
        aieditoName: obj.name || "Extracted Object"
      });
      layerImg.setCoords();
      canvas.add(layerImg);
      canvas.setActiveObject(layerImg);
      canvas.renderAll();

      setDetectedObjects((prev) =>
        prev.map((o) =>
          o.id === obj.id ? { ...o, isExtracted: true, extractedLayerId: layerId } : o
        )
      );
      setSelectedObject(layerImg);
      syncLayers();
      pushHistory();
      setSaveStatus("unsaved");
      setAiStatusMessage(`✨ "${obj.name}" is now an independent editable layer! Move, resize, replace, or delete it.`);
      setTimeout(() => setAiStatusMessage(""), 4500);
    } catch (err) {
      console.error("Extract object error:", err);
      alert("Could not isolate object: " + (err.message || "Server error"));
      setAiStatusMessage("");
    } finally {
      setIsProcessingAI(false);
    }
  };

  // ============================================================
  // 5. ADDING OBJECTS (TEXT, SHAPES, STICKERS, IMAGES)
  // ============================================================
  const handleAddText = (type = "heading", text = "") => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    let fontSize = 48;
    let fontWeight = "bold";
    let defaultText = text || "Add a heading";
    let fontFamily = brandKit.headingFont || "Montserrat";

    if (type === "subheading") {
      fontSize = 32;
      fontWeight = "600";
      defaultText = text || "Add a subheading";
      fontFamily = brandKit.headingFont || "Montserrat";
    } else if (type === "body") {
      fontSize = 20;
      fontWeight = "normal";
      defaultText = text || "Add body text with your descriptions and details.";
      fontFamily = brandKit.bodyFont || "Inter";
    }

    const safeScale = dimensions.width < 700 ? Math.max(0.6, dimensions.width / 800) : 1;
    const scaledFontSize = Math.round(fontSize * safeScale);
    const tbWidth = Math.min(320, Math.max(180, dimensions.width - 40));

    const textbox = new fabric.Textbox(defaultText, {
      originX: "left",
      originY: "top",
      left: Math.max(20, (dimensions.width - tbWidth) / 2),
      top: Math.max(20, dimensions.height / 2 - scaledFontSize),
      width: tbWidth,
      fontSize: scaledFontSize,
      fontWeight,
      fontFamily,
      fill: "#1e1b4b",
      textAlign: "center",
      editable: true
    });

    canvas.add(textbox);
    canvas.setActiveObject(textbox);
    canvas.renderAll();
    textbox.enterEditing();
    textbox.selectAll();
  };

  const handleApplyFontPairing = (pairing) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const heading = new fabric.Textbox("Elegant Headline", {
      originX: "left",
      originY: "top",
      left: Math.max(20, dimensions.width / 2 - 200),
      top: Math.max(20, dimensions.height / 2 - 70),
      width: Math.min(400, dimensions.width - 40),
      fontSize: 52,
      fontWeight: "bold",
      fontFamily: pairing.headingFont,
      fill: "#0f172a",
      textAlign: "center"
    });

    const body = new fabric.Textbox("Harmonious body typography crafted for clarity and style.", {
      originX: "left",
      originY: "top",
      left: Math.max(20, dimensions.width / 2 - 200),
      top: Math.max(20, dimensions.height / 2 + 10),
      width: Math.min(400, dimensions.width - 40),
      fontSize: 22,
      fontFamily: pairing.bodyFont,
      fill: "#64748b",
      textAlign: "center"
    });

    exitMaskingIfActive();
    canvas.add(heading, body);
    canvas.setActiveObject(heading);
    canvas.renderAll();
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
  };

  const handleAddShape = (shapeConfig) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    exitMaskingIfActive();

    const centerX = dimensions.width / 2;
    const centerY = dimensions.height / 2;
    let shapeObj = null;

    switch (shapeConfig.id) {
      case "rect":
      case "rounded-rect":
        shapeObj = new fabric.Rect({
          originX: "left",
          originY: "top",
          left: centerX - 80,
          top: centerY - 80,
          width: shapeConfig.width || 160,
          height: shapeConfig.height || 160,
          fill: shapeConfig.fill || "#6366f1",
          rx: shapeConfig.rx || 0,
          ry: shapeConfig.ry || 0
        });
        break;

      case "circle":
        shapeObj = new fabric.Circle({
          originX: "left",
          originY: "top",
          left: centerX - 80,
          top: centerY - 80,
          radius: shapeConfig.radius || 80,
          fill: shapeConfig.fill || "#ec4899"
        });
        break;

      case "ellipse":
        shapeObj = new fabric.Ellipse({
          originX: "left",
          originY: "top",
          left: centerX - 100,
          top: centerY - 60,
          rx: shapeConfig.rx || 100,
          ry: shapeConfig.ry || 60,
          fill: shapeConfig.fill || "#8b5cf6"
        });
        break;

      case "triangle":
        shapeObj = new fabric.Triangle({
          originX: "left",
          originY: "top",
          left: centerX - 80,
          top: centerY - 80,
          width: 160,
          height: 160,
          fill: shapeConfig.fill || "#f59e0b"
        });
        break;

      case "star":
        shapeObj = new fabric.Polygon(createStarPoints(5, 75, 38), {
          originX: "left",
          originY: "top",
          left: centerX - 75,
          top: centerY - 75,
          fill: shapeConfig.fill || "#eab308"
        });
        break;

      case "line":
        shapeObj = new fabric.Line([centerX - 100, centerY, centerX + 100, centerY], {
          originX: "left",
          originY: "top",
          stroke: shapeConfig.fill || "#0f172a",
          strokeWidth: 4
        });
        break;

      case "arrow":
        shapeObj = new fabric.Path(createArrowPath(160, 48), {
          originX: "left",
          originY: "top",
          left: centerX - 80,
          top: centerY - 24,
          fill: shapeConfig.fill || "#10b981"
        });
        break;

      case "speech-bubble":
        shapeObj = new fabric.Path(createSpeechBubblePath(180, 120, 16), {
          originX: "left",
          originY: "top",
          left: centerX - 90,
          top: centerY - 60,
          fill: shapeConfig.fill || "#06b6d4"
        });
        break;

      default:
        shapeObj = new fabric.Rect({
          originX: "left",
          originY: "top",
          left: centerX - 75,
          top: centerY - 75,
          width: 150,
          height: 150,
          fill: "#6366f1"
        });
    }

    if (shapeObj) {
      shapeObj.set({ aieditoName: shapeConfig.name || shapeConfig.id || "Shape" });
      canvas.add(shapeObj);
      canvas.setActiveObject(shapeObj);
      canvas.renderAll();
      syncLayers();
      pushHistory();
      setSaveStatus("unsaved");
    }
  };

  const handleAddSticker = (sticker) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    exitMaskingIfActive();

    const stickerObj = new fabric.Textbox(sticker.symbol, {
      originX: "left",
      originY: "top",
      left: dimensions.width / 2 - 50,
      top: dimensions.height / 2 - 50,
      width: 110,
      fontSize: 80,
      textAlign: "center",
      editable: false,
      aieditoName: sticker.name || "Sticker"
    });

    canvas.add(stickerObj);
    canvas.setActiveObject(stickerObj);
    canvas.renderAll();
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
  };

  const placeImageOnCanvas = async ({ dataUrl, name = "Image", mode = "object", targetToReplace = null }) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !dataUrl) return;
    exitMaskingIfActive();

    try {
      const safeUrl = dataUrl.startsWith("data:") ? dataUrl : await urlToSafeDataUrl(dataUrl);
      const img = await fabric.FabricImage.fromURL(safeUrl, { crossOrigin: "anonymous" });

      if (mode === "background") {
        const w = Math.max(1, img.width || dimensions.width);
        const h = Math.max(1, img.height || dimensions.height);
        const coverScale = Math.max(dimensions.width / w, dimensions.height / h);

        img.set({
          originX: "left",
          originY: "top",
          left: Math.round((dimensions.width - w * coverScale) / 2),
          top: Math.round((dimensions.height - h * coverScale) / 2),
          scaleX: coverScale,
          scaleY: coverScale,
          selectable: true,
          evented: true,
          hasControls: true,
          aieditoName: name || "Background Image",
          aieditoRole: "background"
        });

        // Remove replaced target or prior dedicated background layer while keeping all other objects on top
        const toRemove = new Set();
        if (targetToReplace) toRemove.add(targetToReplace);
        canvas.getObjects().forEach((obj) => {
          if (obj.aieditoRole === "background") toRemove.add(obj);
        });
        toRemove.forEach((obj) => canvas.remove(obj));

        canvas.add(img);
        canvas.sendObjectToBack(img);
        setIsTransparent(false);
        setBgGradient(null);
      } else if (targetToReplace) {
        const targetW = Math.max(20, targetToReplace.getScaledWidth());
        const targetH = Math.max(20, targetToReplace.getScaledHeight());
        const idx = canvas.getObjects().indexOf(targetToReplace);

        img.set({
          originX: targetToReplace.originX || "left",
          originY: targetToReplace.originY || "top",
          left: targetToReplace.left || 0,
          top: targetToReplace.top || 0,
          scaleX: targetW / Math.max(1, img.width || targetW),
          scaleY: targetH / Math.max(1, img.height || targetH),
          angle: targetToReplace.angle || 0,
          opacity: targetToReplace.opacity ?? 1,
          flipX: !!targetToReplace.flipX,
          flipY: !!targetToReplace.flipY,
          shadow: targetToReplace.shadow || null,
          selectable: true,
          evented: true,
          hasControls: true,
          aieditoName: name || targetToReplace.aieditoName || "Image Object",
          aieditoRole:
            targetToReplace.aieditoRole === "background"
              ? "element"
              : (targetToReplace.aieditoRole || "element"),
          aieditoFilterValues: targetToReplace.aieditoFilterValues
            ? { ...targetToReplace.aieditoFilterValues }
            : null
        });

        if (img.aieditoFilterValues) {
          applyFilterValuesToImage(img, img.aieditoFilterValues);
        }

        canvas.add(img);
        if (idx >= 0) canvas.moveObjectTo(img, idx);
        canvas.remove(targetToReplace);
      } else {
        const maxDim = Math.min(dimensions.width * 0.65, dimensions.height * 0.65);
        const scale = Math.min(maxDim / (img.width || maxDim), maxDim / (img.height || maxDim), 1);

        img.set({
          originX: "left",
          originY: "top",
          left: Math.max(0, dimensions.width / 2 - (img.width * scale) / 2),
          top: Math.max(0, dimensions.height / 2 - (img.height * scale) / 2),
          scaleX: scale,
          scaleY: scale,
          selectable: true,
          evented: true,
          hasControls: true,
          aieditoName: name || "Image Object",
          aieditoRole: "element"
        });

        canvas.add(img);
      }

      img.setCoords();
      canvas.setActiveObject(img);
      canvas.renderAll();
      setSelectedObject(img);
      setOverlaySyncTick((t) => t + 1);
      syncLayers();
      pushHistory();
      setSaveStatus("unsaved");

      if (!pristineImageRef.current) {
        pristineImageRef.current = { url: safeUrl, width: img.width, height: img.height };
        setPristineImageState({ url: safeUrl, width: img.width, height: img.height });
        latestInpaintedUrlRef.current = safeUrl;
        setHasTextEdits(false);
        setDetectedTextBlocks([]);
        setIsTextEditMode(false);
      }
    } catch (err) {
      console.error("Error placing image onto canvas:", err);
      alert("Failed to place image onto canvas.");
    }
  };

  const handleInsertAsset = async (imageUrl, options = {}) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    exitMaskingIfActive();

    try {
      const safeUrl = imageUrl.startsWith("data:") ? imageUrl : await urlToSafeDataUrl(imageUrl);
      if (options.placementMode) {
        await placeImageOnCanvas({
          dataUrl: safeUrl,
          name: options.name || "Uploaded Image",
          mode: options.placementMode,
          targetToReplace: options.targetToReplace || null
        });
        return;
      }

      const hasExistingObjects = (canvas.getObjects()?.length || 0) > 0;
      if (hasExistingObjects || options.targetToReplace) {
        setPendingImagePlacement({
          dataUrl: safeUrl,
          name: options.name || "Uploaded Image",
          targetToReplace: options.targetToReplace || null
        });
        return;
      }

      await placeImageOnCanvas({
        dataUrl: safeUrl,
        name: options.name || "Image",
        mode: "object"
      });
    } catch (err) {
      console.error("Error inserting asset onto canvas:", err);
      alert("Failed to insert image onto canvas.");
    }
  };

  const handleUploadFile = (file, options = {}) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result;
      if (dataUrl) {
        setUploadedAssets((prev) => [
          { id: Date.now(), name: file.name, url: dataUrl },
          ...prev
        ]);
        handleInsertAsset(dataUrl, { name: file.name, ...options });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteAsset = (id) => {
    setUploadedAssets((prev) => prev.filter((a) => a.id !== id));
  };

  // Load a complete pre-built Template (Fabric v7 safe — strips read-only `type`)
  const handleLoadTemplate = async (template) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    exitMaskingIfActive();

    if (canvas.getObjects().length > 0) {
      const confirmed = window.confirm(
        `Load "${template.title}"? This will replace current canvas content.`
      );
      if (!confirmed) return;
    }

    setDimensions(template.dimensions);
    setBackgroundColor(template.backgroundColor || "#ffffff");
    setIsTransparent(false);
    setTitle(template.title);
    setDetectedTextBlocks([]);
    setDetectedObjects([]);
    setIsTextEditMode(false);
    setHasTextEdits(false);
    pristineImageRef.current = null;
    setPristineImageState(null);
    latestInpaintedUrlRef.current = null;

    canvas.clear();
    canvas.setDimensions({ width: template.dimensions.width, height: template.dimensions.height });
    canvas.backgroundColor = template.backgroundColor || "#ffffff";

    for (const el of template.elements) {
      const { type, text, path: svgPath, points, ...cleanProps } = el;
      const baseProps = {
        originX: "left",
        originY: "top",
        ...cleanProps
      };

      let obj = null;
      if (type === "rect") {
        obj = new fabric.Rect(baseProps);
      } else if (type === "circle") {
        obj = new fabric.Circle(baseProps);
      } else if (type === "ellipse") {
        obj = new fabric.Ellipse(baseProps);
      } else if (type === "triangle") {
        obj = new fabric.Triangle(baseProps);
      } else if (type === "line") {
        const linePts = points || [el.x1 || 0, el.y1 || 0, el.x2 || 100, el.y2 || 0];
        obj = new fabric.Line(linePts, baseProps);
      } else if (type === "polygon") {
        obj = new fabric.Polygon(points || [], baseProps);
      } else if (type === "path") {
        obj = new fabric.Path(svgPath, baseProps);
      } else if (type === "textbox") {
        obj = new fabric.Textbox(text || "", {
          width: baseProps.width || Math.max(240, template.dimensions.width - (baseProps.left || 0) - 60),
          ...baseProps
        });
      }
      if (obj) canvas.add(obj);
    }

    canvas.renderAll();
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
    fitCanvasToScreen(template.dimensions.width, template.dimensions.height);
  };

  const handleInsertDrawnSignature = async (dataUrl) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !dataUrl) return;
    try {
      const sigImg = await fabric.FabricImage.fromURL(dataUrl, { crossOrigin: "anonymous" });
      const targetMaxW = Math.min(220, dimensions.width * 0.45);
      const scale = Math.min(targetMaxW / (sigImg.width || 220), 1);
      sigImg.set({
        originX: "left",
        originY: "top",
        left: Math.max(20, dimensions.width - (sigImg.width * scale) - 36),
        top: Math.max(20, dimensions.height - (sigImg.height * scale) - 36),
        scaleX: scale,
        scaleY: scale,
        aieditoName: "Signature"
      });
      canvas.add(sigImg);
      canvas.setActiveObject(sigImg);
      canvas.renderAll();
      syncLayers();
      pushHistory();
    } catch (err) {
      console.error("Insert signature error:", err);
    }
  };

  const handleInsertTypedSignature = (text, fontFamily, color) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !text) return;
    const tbWidth = Math.min(260, Math.max(150, dimensions.width * 0.45));
    const fontSize = dimensions.width < 700 ? 32 : 42;
    const sigBox = new fabric.Textbox(text, {
      originX: "left",
      originY: "top",
      left: Math.max(20, dimensions.width - tbWidth - 32),
      top: Math.max(20, dimensions.height - 80),
      width: tbWidth,
      fontSize,
      fontFamily,
      fill: color || "#0f172a",
      textAlign: "center",
      editable: true,
      aieditoName: `Signature (${text})`
    });
    canvas.add(sigBox);
    canvas.setActiveObject(sigBox);
    canvas.renderAll();
    syncLayers();
    pushHistory();
  };

  // ============================================================
  // 6. OBJECT PROPERTY UPDATES & TRANSFORMATIONS
  // ============================================================
  const handleUpdateProperty = (propName, value) => {
    const canvas = fabricCanvasRef.current;
    const active = canvas?.getActiveObject();
    if (!active) return;

    if (propName === "toggleShadow") {
      active.set(
        "shadow",
        value
          ? new fabric.Shadow({ color: "rgba(15, 23, 42, 0.4)", blur: 8, offsetX: 2, offsetY: 3 })
          : null
      );
    } else if (propName === "toggleOutline") {
      active.set({
        stroke: value ? "#0f172a" : null,
        strokeWidth: value ? 1.5 : 0
      });
    } else if (propName === "scaledWidth") {
      const targetW = Math.max(10, Number(value) || 10);
      const baseW = Math.max(1, active.width || 1);
      active.set("scaleX", targetW / baseW);
    } else if (propName === "scaledHeight") {
      const targetH = Math.max(10, Number(value) || 10);
      const baseH = Math.max(1, active.height || 1);
      active.set("scaleY", targetH / baseH);
    } else {
      active.set(propName, value);
    }

    active.setCoords();
    canvas.renderAll();
    setSelectedObject(active);
    setOverlaySyncTick((t) => t + 1);
    setSaveStatus("unsaved");
  };

  const handleDeleteSelected = (targetObj = null) => {
    const canvas = fabricCanvasRef.current;
    const isFabricObj = targetObj && typeof targetObj === "object" && "type" in targetObj;
    const target = isFabricObj ? targetObj : canvas?.getActiveObject();
    if (!canvas || !target) return;

    canvas.remove(target);
    if (canvas.getActiveObject() === target) {
      canvas.discardActiveObject();
      setSelectedObject(null);
    }
    canvas.renderAll();
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
  };

  const handleDuplicateSelected = async (targetObj = null) => {
    const canvas = fabricCanvasRef.current;
    const isFabricObj = targetObj && typeof targetObj === "object" && "type" in targetObj;
    const target = isFabricObj ? targetObj : canvas?.getActiveObject();
    if (!canvas || !target) return;

    const cloned = await target.clone();
    cloned.set({
      left: (target.left || 0) + 25,
      top: (target.top || 0) + 25,
      evented: true
    });
    canvas.add(cloned);
    canvas.setActiveObject(cloned);
    canvas.renderAll();
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
  };

  const handleBringToFront = () => {
    const canvas = fabricCanvasRef.current;
    const active = canvas?.getActiveObject();
    if (!active) return;
    canvas.bringObjectToFront(active);
    canvas.renderAll();
    syncLayers();
  };

  const handleSendToBack = () => {
    const canvas = fabricCanvasRef.current;
    const active = canvas?.getActiveObject();
    if (!active) return;
    canvas.sendObjectToBack(active);
    canvas.renderAll();
    syncLayers();
  };

  const handleBringForward = () => {
    const canvas = fabricCanvasRef.current;
    const active = canvas?.getActiveObject();
    if (!active) return;
    canvas.bringObjectForward(active);
    canvas.renderAll();
    syncLayers();
  };

  const handleSendBackward = () => {
    const canvas = fabricCanvasRef.current;
    const active = canvas?.getActiveObject();
    if (!active) return;
    canvas.sendObjectBackwards(active);
    canvas.renderAll();
    syncLayers();
  };

  const handleAlignObject = (alignment) => {
    const canvas = fabricCanvasRef.current;
    const active = canvas?.getActiveObject();
    if (!active) return;

    const canvasW = dimensions.width;
    const canvasH = dimensions.height;
    const objW = active.getScaledWidth();
    const objH = active.getScaledHeight();

    switch (alignment) {
      case "left":
        active.set({ left: 0 });
        break;
      case "center":
        active.set({ left: (canvasW - objW) / 2 });
        break;
      case "right":
        active.set({ left: canvasW - objW });
        break;
      case "top":
        active.set({ top: 0 });
        break;
      case "middle":
        active.set({ top: (canvasH - objH) / 2 });
        break;
      case "bottom":
        active.set({ top: canvasH - objH });
        break;
      default:
        break;
    }
    active.setCoords();
    canvas.renderAll();
    setSelectedObject(active);
    setOverlaySyncTick((t) => t + 1);
    setSaveStatus("unsaved");
  };

  const handleFlipX = () => {
    const canvas = fabricCanvasRef.current;
    const active = canvas?.getActiveObject();
    if (!active) return;
    active.set("flipX", !active.flipX);
    active.setCoords();
    canvas.renderAll();
    setSelectedObject(active);
    setOverlaySyncTick((t) => t + 1);
    pushHistory();
    setSaveStatus("unsaved");
  };

  const handleFlipY = () => {
    const canvas = fabricCanvasRef.current;
    const active = canvas?.getActiveObject();
    if (!active) return;
    active.set("flipY", !active.flipY);
    active.setCoords();
    canvas.renderAll();
    setSelectedObject(active);
    setOverlaySyncTick((t) => t + 1);
    pushHistory();
    setSaveStatus("unsaved");
  };

  const handleReplaceSelectedImage = (file) => {
    const canvas = fabricCanvasRef.current;
    const target = canvas?.getActiveObject();
    if (!canvas || !file) return;
    if (!target || (target.type !== "image" && target.type !== "fabricImage")) {
      handleUploadFile(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result;
      if (!dataUrl) return;
      setUploadedAssets((prev) => [
        { id: Date.now(), name: file.name, url: dataUrl },
        ...prev
      ]);
      setPendingImagePlacement({
        dataUrl,
        name: file.name || target.aieditoName || "Replaced Image",
        targetToReplace: target
      });
    };
    reader.readAsDataURL(file);
  };

  const handleToggleSelectedImageRole = () => {
    const canvas = fabricCanvasRef.current;
    const active = canvas?.getActiveObject();
    if (!canvas || !active || (active.type !== "image" && active.type !== "fabricImage")) return;

    if (active.aieditoRole === "background") {
      active.set({ aieditoRole: "element" });
      canvas.bringObjectForward(active);
    } else {
      const w = Math.max(1, active.width || dimensions.width);
      const h = Math.max(1, active.height || dimensions.height);
      const coverScale = Math.max(dimensions.width / w, dimensions.height / h);
      active.set({
        originX: "left",
        originY: "top",
        left: Math.round((dimensions.width - w * coverScale) / 2),
        top: Math.round((dimensions.height - h * coverScale) / 2),
        scaleX: coverScale,
        scaleY: coverScale,
        aieditoRole: "background",
        selectable: true,
        evented: true,
        hasControls: true
      });
      canvas.sendObjectToBack(active);
      setIsTransparent(false);
      setBgGradient(null);
    }

    active.setCoords();
    canvas.setActiveObject(active);
    canvas.renderAll();
    setSelectedObject(active);
    setOverlaySyncTick((t) => t + 1);
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
  };

  // ============================================================
  // 7. PHOTO ADJUSTMENTS & FILTERS ENGINE
  // ============================================================
  const DEFAULT_FILTER_VALUES = {
    brightness: 0,
    contrast: 0,
    saturation: 0,
    vibrance: 0,
    blur: 0,
    hue: 0,
    noise: 0,
    tintColor: "#6366f1",
    tintAmount: 0,
    cornerRadius: 0,
    grayscale: false,
    sepia: false,
    invert: false
  };

  const extractFiltersFromObject = (obj) => {
    setFilterValues(obj?.aieditoFilterValues ? { ...DEFAULT_FILTER_VALUES, ...obj.aieditoFilterValues } : { ...DEFAULT_FILTER_VALUES });
  };

  const applyFilterValuesToImage = (imgObj, newValues) => {
    if (!imgObj || (imgObj.type !== "image" && imgObj.type !== "fabricImage")) return;
    imgObj.aieditoFilterValues = { ...newValues };
    imgObj.filters = [];

    if (newValues.brightness) {
      imgObj.filters.push(new fabric.filters.Brightness({ brightness: newValues.brightness }));
    }
    if (newValues.contrast) {
      imgObj.filters.push(new fabric.filters.Contrast({ contrast: newValues.contrast }));
    }
    if (newValues.saturation) {
      imgObj.filters.push(new fabric.filters.Saturation({ saturation: newValues.saturation }));
    }
    if (newValues.vibrance && fabric.filters.Vibrance) {
      imgObj.filters.push(new fabric.filters.Vibrance({ vibrance: newValues.vibrance }));
    }
    if (newValues.tintAmount > 0 && fabric.filters.BlendColor) {
      imgObj.filters.push(
        new fabric.filters.BlendColor({
          color: newValues.tintColor || "#6366f1",
          mode: "tint",
          alpha: newValues.tintAmount
        })
      );
    }
    if (newValues.blur) {
      imgObj.filters.push(new fabric.filters.Blur({ blur: newValues.blur }));
    }
    if (newValues.hue) {
      imgObj.filters.push(new fabric.filters.HueRotation({ rotation: newValues.hue }));
    }
    if (newValues.noise && fabric.filters.Noise) {
      imgObj.filters.push(new fabric.filters.Noise({ noise: newValues.noise }));
    }
    if (newValues.grayscale) {
      imgObj.filters.push(new fabric.filters.Grayscale());
    }
    if (newValues.sepia) {
      imgObj.filters.push(new fabric.filters.Sepia());
    }
    if (newValues.invert) {
      imgObj.filters.push(new fabric.filters.Invert());
    }

    if (newValues.cornerRadius > 0) {
      const iw = imgObj.width || 100;
      const ih = imgObj.height || 100;
      const rx = newValues.cornerRadius / Math.max(0.1, imgObj.scaleX || 1);
      const ry = newValues.cornerRadius / Math.max(0.1, imgObj.scaleY || 1);
      imgObj.set(
        "clipPath",
        new fabric.Rect({
          originX: "center",
          originY: "center",
          left: 0,
          top: 0,
          width: iw,
          height: ih,
          rx,
          ry
        })
      );
    } else {
      imgObj.set("clipPath", null);
    }

    imgObj.applyFilters();
  };

  const applyFiltersToActiveImage = (newValues) => {
    const canvas = fabricCanvasRef.current;
    const targetImg = getActiveOrPrimaryImage();
    if (!canvas || !targetImg) return;

    applyFilterValuesToImage(targetImg, newValues);
    canvas.renderAll();
    setOverlaySyncTick((t) => t + 1);
    setSaveStatus("unsaved");
  };

  const handleChangeSelectedImageColor = (hex) => {
    const nextTint = (filterValues?.tintAmount || 0) > 0 ? filterValues.tintAmount : 0.7;
    const updated = { ...filterValues, tintColor: hex, tintAmount: nextTint };
    setFilterValues(updated);
    applyFiltersToActiveImage(updated);
  };

  const handleChangeFilter = (key, val) => {
    const updated = { ...filterValues, [key]: val };
    setFilterValues(updated);
    applyFiltersToActiveImage(updated);
  };

  const handleApplyPreset = (adjustments) => {
    setFilterValues(adjustments);
    applyFiltersToActiveImage(adjustments);
  };

  const handleResetFilters = () => {
    const cleared = { ...DEFAULT_FILTER_VALUES };
    setFilterValues(cleared);
    applyFiltersToActiveImage(cleared);
  };

  // ============================================================
  // 7B. INSTAGRAM CROP, ASPECT RESIZE, BLUR BACKDROP & ROTATE
  // ============================================================
  const parseAspectRatioVal = (asp) => {
    if (asp === "1:1") return 1;
    if (asp === "4:5") return 4 / 5;
    if (asp === "9:16") return 9 / 16;
    if (asp === "16:9") return 16 / 9;
    return null;
  };

  const handleResizeForInstagram = (newW, newH) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    setDimensions({ width: newW, height: newH });
    canvas.setDimensions({ width: newW, height: newH });

    const targetImg = getActiveOrPrimaryImage();
    if (targetImg && !targetImg.aieditoBlurBg) {
      const iw = targetImg.width || newW;
      const ih = targetImg.height || newH;
      const scale = Math.min(newW / iw, newH / ih);
      targetImg.set({
        originX: "left",
        originY: "top",
        left: (newW - iw * scale) / 2,
        top: (newH - ih * scale) / 2,
        scaleX: scale,
        scaleY: scale
      });
      targetImg.setCoords();
    }

    canvas.renderAll();
    fitCanvasToScreen(newW, newH);
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
  };

  const handleFitPhotoMode = async (mode) => {
    const canvas = fabricCanvasRef.current;
    const targetImg = getActiveOrPrimaryImage();
    if (!canvas || !targetImg) return;

    const cw = dimensions.width;
    const ch = dimensions.height;
    const iw = targetImg.width || cw;
    const ih = targetImg.height || ch;

    // Remove previous blur backdrop helper layer if any
    const oldBg = canvas.getObjects().find((o) => o.aieditoBlurBg);
    if (oldBg && oldBg !== targetImg) {
      canvas.remove(oldBg);
    }

    if (mode === "cover") {
      const scale = Math.max(cw / iw, ch / ih);
      targetImg.set({
        originX: "left",
        originY: "top",
        left: (cw - iw * scale) / 2,
        top: (ch - ih * scale) / 2,
        scaleX: scale,
        scaleY: scale
      });
    } else if (mode === "contain") {
      const scale = Math.min(cw / iw, ch / ih);
      targetImg.set({
        originX: "left",
        originY: "top",
        left: (cw - iw * scale) / 2,
        top: (ch - ih * scale) / 2,
        scaleX: scale,
        scaleY: scale
      });
    } else if (mode === "blur-bg") {
      const containScale = Math.min((cw * 0.92) / iw, (ch * 0.92) / ih);
      targetImg.set({
        originX: "left",
        originY: "top",
        left: (cw - iw * containScale) / 2,
        top: (ch - ih * containScale) / 2,
        scaleX: containScale,
        scaleY: containScale,
        shadow: new fabric.Shadow({ color: "rgba(15, 23, 42, 0.35)", blur: 24, offsetX: 0, offsetY: 8 })
      });

      const clonedBg = await targetImg.clone();
      const coverScale = Math.max(cw / iw, ch / ih);
      clonedBg.set({
        originX: "left",
        originY: "top",
        left: (cw - iw * coverScale) / 2,
        top: (ch - ih * coverScale) / 2,
        scaleX: coverScale,
        scaleY: coverScale,
        shadow: null,
        clipPath: null,
        aieditoBlurBg: true,
        aieditoName: "Blur Backdrop",
        selectable: true
      });
      clonedBg.filters = [new fabric.filters.Blur({ blur: 0.48 })];
      clonedBg.applyFilters();
      canvas.add(clonedBg);
      canvas.sendObjectToBack(clonedBg);
    }

    targetImg.setCoords();
    canvas.setActiveObject(targetImg);
    canvas.renderAll();
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
  };

  const handleCancelCrop = () => {
    const canvas = fabricCanvasRef.current;
    if (canvas && cropRectRef.current) {
      canvas.remove(cropRectRef.current);
      canvas.renderAll();
    }
    cropRectRef.current = null;
    setIsCropping(false);
  };

  const handleStartCrop = (aspectOverride = cropAspect) => {
    const canvas = fabricCanvasRef.current;
    const targetImg = getActiveOrPrimaryImage();
    if (!canvas || !targetImg) return;

    if (cropRectRef.current) {
      canvas.remove(cropRectRef.current);
    }

    const { left: imgLeft, top: imgTop } = getObjectTopLeft(targetImg);
    const dispW = (targetImg.width || dimensions.width) * (targetImg.scaleX || 1);
    const dispH = (targetImg.height || dimensions.height) * (targetImg.scaleY || 1);

    const ratio = parseAspectRatioVal(aspectOverride);
    let boxW = dispW * 0.8;
    let boxH = dispH * 0.8;
    if (ratio) {
      if (boxW / boxH > ratio) {
        boxW = boxH * ratio;
      } else {
        boxH = boxW / ratio;
      }
    }

    const cropBox = new fabric.Rect({
      originX: "left",
      originY: "top",
      left: imgLeft + (dispW - boxW) / 2,
      top: imgTop + (dispH - boxH) / 2,
      width: Math.max(40, boxW),
      height: Math.max(40, boxH),
      fill: "rgba(99, 102, 241, 0.14)",
      stroke: "#6366f1",
      strokeWidth: 3,
      strokeDashArray: [8, 5],
      cornerColor: "#ffffff",
      cornerStrokeColor: "#6366f1",
      transparentCorners: false,
      lockRotation: true,
      lockUniScaling: Boolean(ratio),
      aieditoCropBox: true,
      aieditoName: "Crop Area",
      excludeFromExport: true
    });

    cropRectRef.current = cropBox;
    canvas.add(cropBox);
    canvas.setActiveObject(cropBox);
    canvas.renderAll();
    setIsCropping(true);
  };

  const handleChangeCropAspect = (asp) => {
    setCropAspect(asp);
    if (isCropping) {
      handleStartCrop(asp);
    }
  };

  const handleApplyCrop = async () => {
    const canvas = fabricCanvasRef.current;
    const targetImg = getActiveOrPrimaryImage();
    const cropBox = cropRectRef.current;
    if (!canvas || !targetImg || !cropBox) return;

    const { left: cropLeft, top: cropTop } = getObjectTopLeft(cropBox);
    const cropW = cropBox.getScaledWidth();
    const cropH = cropBox.getScaledHeight();

    const { left: imgLeft, top: imgTop } = getObjectTopLeft(targetImg);
    const natW = targetImg._element?.naturalWidth || targetImg.width || 800;
    const natH = targetImg._element?.naturalHeight || targetImg.height || 600;
    const dispW = (targetImg.width || natW) * (targetImg.scaleX || 1);
    const dispH = (targetImg.height || natH) * (targetImg.scaleY || 1);

    const sx = Math.max(0, Math.round(((cropLeft - imgLeft) / (dispW || 1)) * natW));
    const sy = Math.max(0, Math.round(((cropTop - imgTop) / (dispH || 1)) * natH));
    const sw = Math.max(20, Math.min(natW - sx, Math.round((cropW / (dispW || 1)) * natW)));
    const sh = Math.max(20, Math.min(natH - sy, Math.round((cropH / (dispH || 1)) * natH)));

    const off = document.createElement("canvas");
    off.width = sw;
    off.height = sh;
    const ctx = off.getContext("2d");
    ctx.drawImage(targetImg._element, sx, sy, sw, sh, 0, 0, sw, sh);
    const croppedDataUrl = off.toDataURL("image/png");

    const croppedImg = await fabric.FabricImage.fromURL(croppedDataUrl, { crossOrigin: "anonymous" });
    croppedImg.set({
      originX: "left",
      originY: "top",
      left: Math.max(0, cropLeft),
      top: Math.max(0, cropTop),
      scaleX: cropW / (sw || cropW),
      scaleY: cropH / (sh || cropH)
    });

    const savedFilters = targetImg.aieditoFilterValues;
    const idx = canvas.getObjects().indexOf(targetImg);
    canvas.remove(cropBox);
    canvas.remove(targetImg);
    if (savedFilters) applyFilterValuesToImage(croppedImg, savedFilters);
    canvas.add(croppedImg);
    if (idx >= 0) canvas.moveObjectTo(croppedImg, idx);
    canvas.setActiveObject(croppedImg);
    cropRectRef.current = null;
    setIsCropping(false);
    canvas.renderAll();
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
  };

  const handleRotate90 = (deltaAngle) => {
    const canvas = fabricCanvasRef.current;
    const targetImg = getActiveOrPrimaryImage();
    if (!canvas || !targetImg) return;
    targetImg.rotate(((targetImg.angle || 0) + deltaAngle) % 360);
    targetImg.setCoords();
    canvas.setActiveObject(targetImg);
    canvas.renderAll();
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
  };

  // ============================================================
  // 8. LAYERS MANAGEMENT HANDLERS
  // ============================================================
  const handleSelectLayer = (obj) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !obj) return;
    canvas.setActiveObject(obj);
    canvas.renderAll();
    setSelectedObject(obj);
  };

  const handleToggleLayerVisibility = (obj) => {
    obj.set("visible", obj.visible === false);
    fabricCanvasRef.current?.renderAll();
    syncLayers();
  };

  const handleToggleLayerLock = (obj) => {
    const target = obj || fabricCanvasRef.current?.getActiveObject();
    if (!target) return;
    const isLocked = !target.selectable && !target.evented;
    target.set({
      selectable: isLocked,
      evented: isLocked,
      hasControls: isLocked
    });
    if (!isLocked && fabricCanvasRef.current?.getActiveObject() === target) {
      fabricCanvasRef.current.discardActiveObject();
      setSelectedObject(null);
    } else if (isLocked) {
      setSelectedObject(target);
    }
    fabricCanvasRef.current?.renderAll();
    setOverlaySyncTick((t) => t + 1);
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
  };

  const handleMoveLayerUp = (obj) => {
    fabricCanvasRef.current?.bringObjectForward(obj);
    fabricCanvasRef.current?.renderAll();
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
  };

  const handleMoveLayerDown = (obj) => {
    fabricCanvasRef.current?.sendObjectBackwards(obj);
    fabricCanvasRef.current?.renderAll();
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
  };

  // ============================================================
  // 9. AI CREATIVE STUDIO & BACKEND API INTEGRATIONS
  // ============================================================
  const handleGenerateImage = async (prompt, aspectRatio) => {
    setIsProcessingAI(true);
    setAiStatusMessage("Synthesizing image with neural diffusion model...");

    try {
      const token = localStorage.getItem("aieditoToken");
      const res = await fetch(`${API_BASE_URL}/api/image-ai/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ prompt, aspectRatio })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Image generation failed.");
      }

      await handleInsertAsset(data.imageUrl);
      setUploadedAssets((prev) => [
        { id: Date.now(), name: `AI: ${prompt.slice(0, 20)}`, url: data.imageUrl },
        ...prev
      ]);
    } catch (err) {
      console.error("Generate error:", err);
      alert("AI Generation: " + err.message);
    } finally {
      setIsProcessingAI(false);
      setAiStatusMessage("");
    }
  };

  const handleRemoveBackground = async (mode = "auto", tolerance = 36) => {
    const safeMode = typeof mode === "string" ? mode : "auto";
    const safeTolerance = Number.isFinite(Number(tolerance)) ? Number(tolerance) : 36;
    const canvas = fabricCanvasRef.current;
    const targetImg = getActiveOrPrimaryImage();
    if (!canvas || !targetImg) {
      alert("Please add or select an image on the canvas first.");
      return;
    }

    setIsProcessingAI(true);
    setAiStatusMessage(
      safeMode === "white"
        ? "Removing white / solid backdrop cleanly..."
        : "Detecting subject & removing background..."
    );

    try {
      const dataUrl = await imageObjectToDataUrl(targetImg);
      const token = localStorage.getItem("aieditoToken");

      const res = await fetch(`${API_BASE_URL}/api/image-ai/remove-bg`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token || ""}`
        },
        body: JSON.stringify({ imageUrl: dataUrl, mode: safeMode, tolerance: safeTolerance })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Background removal failed.");
      }

      const safeUrl = data.imageUrl.startsWith("data:")
        ? data.imageUrl
        : await urlToSafeDataUrl(data.imageUrl);
      const cutout = await fabric.FabricImage.fromURL(safeUrl, { crossOrigin: "anonymous" });
      const { left: imgLeft, top: imgTop } = getObjectTopLeft(targetImg);
      const prevW = (targetImg.width || 1) * (targetImg.scaleX || 1);
      const prevH = (targetImg.height || 1) * (targetImg.scaleY || 1);

      cutout.set({
        originX: "left",
        originY: "top",
        left: imgLeft,
        top: imgTop,
        scaleX: prevW / (cutout.width || prevW),
        scaleY: prevH / (cutout.height || prevH),
        angle: targetImg.angle || 0
      });

      const savedFilters = targetImg.aieditoFilterValues;
      const idx = canvas.getObjects().indexOf(targetImg);
      canvas.remove(targetImg);
      if (savedFilters) applyFilterValuesToImage(cutout, savedFilters);
      canvas.add(cutout);
      if (idx >= 0) canvas.moveObjectTo(cutout, idx);
      canvas.setActiveObject(cutout);
      setSelectedObject(cutout);
      setIsTransparent(true);
      setBgGradient(null);
      canvas.backgroundColor = "transparent";
      canvas.renderAll();
      syncLayers();
      pushHistory();
      setSaveStatus("unsaved");
      setAiStatusMessage("✓ Background removed! Choose a backdrop color, gradient, or export PNG.");
      setTimeout(() => setAiStatusMessage(""), 4000);
    } catch (err) {
      console.error("Remove BG error:", err);
      alert("Background Removal: " + err.message);
      setAiStatusMessage("");
    } finally {
      setIsProcessingAI(false);
    }
  };

  const handleUpscaleImage = async () => {
    const canvas = fabricCanvasRef.current;
    const targetImg = getActiveOrPrimaryImage();
    if (!canvas || !targetImg) {
      alert("Please add or select an image on the canvas first.");
      return;
    }

    setIsProcessingAI(true);
    setAiStatusMessage("Running 2x super-resolution upscaler...");

    try {
      const dataUrl = await imageObjectToDataUrl(targetImg);
      const token = localStorage.getItem("aieditoToken");

      const res = await fetch(`${API_BASE_URL}/api/image-ai/upscale`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token || ""}`
        },
        body: JSON.stringify({ imageUrl: dataUrl })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Upscaling failed.");
      }

      const safeUrl = data.imageUrl.startsWith("data:")
        ? data.imageUrl
        : await urlToSafeDataUrl(data.imageUrl);
      const upscaled = await fabric.FabricImage.fromURL(safeUrl, { crossOrigin: "anonymous" });
      const { left: imgLeft, top: imgTop } = getObjectTopLeft(targetImg);
      const prevW = (targetImg.width || 1) * (targetImg.scaleX || 1);
      const prevH = (targetImg.height || 1) * (targetImg.scaleY || 1);

      upscaled.set({
        originX: "left",
        originY: "top",
        left: imgLeft,
        top: imgTop,
        scaleX: prevW / (upscaled.width || prevW),
        scaleY: prevH / (upscaled.height || prevH),
        angle: targetImg.angle || 0
      });

      const savedFilters = targetImg.aieditoFilterValues;
      const idx = canvas.getObjects().indexOf(targetImg);
      canvas.remove(targetImg);
      if (savedFilters) applyFilterValuesToImage(upscaled, savedFilters);
      canvas.add(upscaled);
      if (idx >= 0) canvas.moveObjectTo(upscaled, idx);
      canvas.setActiveObject(upscaled);
      canvas.renderAll();
      syncLayers();
      pushHistory();
      setSaveStatus("unsaved");
    } catch (err) {
      console.error("Upscale error:", err);
      alert("AI Upscale: " + err.message);
    } finally {
      setIsProcessingAI(false);
      setAiStatusMessage("");
    }
  };

  // ============================================================
  // 10. MASKING & INPAINTING (MAGIC ERASER / OBJECT REPLACE)
  // ============================================================
  const handleSelectInpaintTool = (tool) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    selectorToolRef.current = tool;
    setSelectorTool(tool);
    setIsMaskingMode(true);
    canvas.isDrawingMode = true;
    canvas.discardActiveObject();
    canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.width = tool === "lasso" ? 3 : brushSize;
    canvas.freeDrawingBrush.color =
      tool === "lasso" ? "rgba(255, 255, 255, 0.9)" : "rgba(236, 72, 153, 0.65)";
    canvas.renderAll();
  };

  const handleToggleMaskingMode = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const nextMode = !isMaskingMode;
    setIsMaskingMode(nextMode);
    canvas.isDrawingMode = nextMode;

    if (nextMode) {
      handleSelectInpaintTool(selectorToolRef.current);
    }
  };

  const handleChangeBrushSize = (newSize) => {
    setBrushSize(newSize);
    if (fabricCanvasRef.current?.freeDrawingBrush) {
      fabricCanvasRef.current.freeDrawingBrush.width = newSize;
    }
  };

  const handleClearMask = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const strokes = canvas.getObjects().filter((o) => o.isMaskStroke);
    strokes.forEach((p) => canvas.remove(p));
    setMaskStrokeCount(0);
    canvas.renderAll();
    syncLayers();
  };

  const buildMaskDataUrlForImage = async (targetImg, maskStrokes) => {
    const natW = targetImg._element?.naturalWidth || targetImg.width || dimensions.width;
    const natH = targetImg._element?.naturalHeight || targetImg.height || dimensions.height;
    const dispW = (targetImg.width || natW) * (targetImg.scaleX || 1);
    const dispH = (targetImg.height || natH) * (targetImg.scaleY || 1);
    const { left: imgLeft, top: imgTop } = getObjectTopLeft(targetImg);

    const scaleToNatX = natW / (dispW || 1);
    const scaleToNatY = natH / (dispH || 1);

    const offscreen = new fabric.StaticCanvas(null, {
      width: natW,
      height: natH,
      backgroundColor: "#000000"
    });

    for (const stroke of maskStrokes) {
      const cloned = await stroke.clone();
      const { left: sLeft, top: sTop } = getObjectTopLeft(stroke);
      cloned.set({
        originX: "left",
        originY: "top",
        left: (sLeft - imgLeft) * scaleToNatX,
        top: (sTop - imgTop) * scaleToNatY,
        scaleX: (stroke.scaleX || 1) * scaleToNatX,
        scaleY: (stroke.scaleY || 1) * scaleToNatY,
        stroke: "#ffffff",
        opacity: 1,
        fill: stroke.isLassoLoop ? "#ffffff" : null,
        strokeDashArray: null,
        visible: true
      });
      cloned.setCoords();
      offscreen.add(cloned);
    }

    offscreen.renderAll();
    const maskDataUrl = offscreen.toDataURL({ format: "png" });
    offscreen.dispose();
    return maskDataUrl;
  };

  const handleApplyInpaint = async (prompt, mode = "erase") => {
    const canvas = fabricCanvasRef.current;
    const targetImg = getActiveOrPrimaryImage();
    if (!canvas || !targetImg) {
      alert("Please add or select an image on the canvas first.");
      return;
    }

    const maskStrokes = canvas.getObjects().filter((o) => o.isMaskStroke);
    if (maskStrokes.length === 0) {
      alert("Please click 'Start Painting Mask' and paint over the area you want to edit first.");
      return;
    }

    setIsProcessingAI(true);
    setAiStatusMessage(
      mode === "erase"
        ? "Erasing masked area while preserving background..."
        : `Replacing masked area: "${(prompt || "").slice(0, 30)}..."`
    );

    try {
      maskStrokes.forEach((p) => p.set("visible", false));
      const cleanDataUrl = await imageObjectToDataUrl(targetImg);
      maskStrokes.forEach((p) => p.set("visible", true));

      const maskDataUrl = await buildMaskDataUrlForImage(targetImg, maskStrokes);
      const token = localStorage.getItem("aieditoToken");

      const res = await fetch(`${API_BASE_URL}/api/image-ai/inpaint`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token || ""}`
        },
        body: JSON.stringify({
          imageUrl: cleanDataUrl,
          maskUrl: maskDataUrl,
          prompt: prompt || "",
          mode
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Inpainting failed.");
      }

      const safeUrl = data.imageUrl.startsWith("data:")
        ? data.imageUrl
        : await urlToSafeDataUrl(data.imageUrl);
      const inpainted = await fabric.FabricImage.fromURL(safeUrl, { crossOrigin: "anonymous" });
      const { left: imgLeft, top: imgTop } = getObjectTopLeft(targetImg);
      const prevW = (targetImg.width || 1) * (targetImg.scaleX || 1);
      const prevH = (targetImg.height || 1) * (targetImg.scaleY || 1);

      inpainted.set({
        originX: "left",
        originY: "top",
        left: imgLeft,
        top: imgTop,
        scaleX: prevW / (inpainted.width || prevW),
        scaleY: prevH / (inpainted.height || prevH),
        angle: targetImg.angle || 0
      });

      const savedFilters = targetImg.aieditoFilterValues;
      const idx = canvas.getObjects().indexOf(targetImg);
      canvas.remove(targetImg);
      if (savedFilters) applyFilterValuesToImage(inpainted, savedFilters);
      canvas.add(inpainted);
      if (idx >= 0) canvas.moveObjectTo(inpainted, idx);
      canvas.setActiveObject(inpainted);
      handleClearMask();
      setIsMaskingMode(false);
      canvas.isDrawingMode = false;
      latestInpaintedUrlRef.current = safeUrl;
      canvas.renderAll();
      syncLayers();
      pushHistory();
      setSaveStatus("unsaved");
    } catch (err) {
      console.error("Inpaint error:", err);
      alert("Smart Erase Error: " + err.message);
    } finally {
      setIsProcessingAI(false);
      setAiStatusMessage("");
    }
  };

  const handleApplySelectiveRecolor = async (recolorMode, targetColor, intensity, brightnessShift) => {
    const canvas = fabricCanvasRef.current;
    const targetImg = getActiveOrPrimaryImage();
    if (!canvas || !targetImg) {
      alert("Please add or select an image on the canvas first.");
      return;
    }

    const maskStrokes = canvas.getObjects().filter((o) => o.isMaskStroke);
    if (maskStrokes.length === 0) {
      alert("Please paint with Brush or draw a Lasso loop over the skin, shirt, lips, or object first.");
      return;
    }

    setIsProcessingAI(true);
    setAiStatusMessage(`Applying natural ${recolorMode} color retouch...`);

    try {
      maskStrokes.forEach((p) => p.set("visible", false));
      const cleanDataUrl = await imageObjectToDataUrl(targetImg);
      maskStrokes.forEach((p) => p.set("visible", true));

      const maskDataUrl = await buildMaskDataUrlForImage(targetImg, maskStrokes);
      const token = localStorage.getItem("aieditoToken");

      const res = await fetch(`${API_BASE_URL}/api/image-ai/recolor`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token || ""}`
        },
        body: JSON.stringify({
          imageUrl: cleanDataUrl,
          maskUrl: maskDataUrl,
          recolorMode,
          targetColor,
          intensity,
          brightnessShift
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Selective recolor failed.");
      }

      const recolored = await fabric.FabricImage.fromURL(data.imageUrl, { crossOrigin: "anonymous" });
      const { left: imgLeft, top: imgTop } = getObjectTopLeft(targetImg);
      const prevW = (targetImg.width || 1) * (targetImg.scaleX || 1);
      const prevH = (targetImg.height || 1) * (targetImg.scaleY || 1);

      recolored.set({
        originX: "left",
        originY: "top",
        left: imgLeft,
        top: imgTop,
        scaleX: prevW / (recolored.width || prevW),
        scaleY: prevH / (recolored.height || prevH),
        angle: targetImg.angle || 0,
        aieditoName: targetImg.aieditoName || "Edited Photo"
      });

      const savedFilters = targetImg.aieditoFilterValues;
      const idx = canvas.getObjects().indexOf(targetImg);
      canvas.remove(targetImg);
      if (savedFilters) applyFilterValuesToImage(recolored, savedFilters);
      canvas.add(recolored);
      if (idx >= 0) canvas.moveObjectTo(recolored, idx);
      canvas.setActiveObject(recolored);
      handleClearMask();
      setIsMaskingMode(false);
      canvas.isDrawingMode = false;
      latestInpaintedUrlRef.current = data.imageUrl;
      canvas.renderAll();
      syncLayers();
      pushHistory();
      setSaveStatus("unsaved");
      setAiStatusMessage(`✓ ${recolorMode} color updated cleanly! (Ctrl+Z to undo)`);
      setTimeout(() => setAiStatusMessage(""), 3500);
    } catch (err) {
      console.error("Selective recolor error:", err);
      alert("Recolor Error: " + err.message);
      setAiStatusMessage("");
    } finally {
      setIsProcessingAI(false);
    }
  };

  const handleExtractMaskAsLayer = async () => {
    const canvas = fabricCanvasRef.current;
    const targetImg = getActiveOrPrimaryImage();
    if (!canvas || !targetImg) {
      alert("Please add or select an image on the canvas first.");
      return;
    }

    const maskStrokes = canvas.getObjects().filter((o) => o.isMaskStroke);
    if (maskStrokes.length === 0) {
      alert("Please brush or lasso the logo, symbol, signature, or object you want to extract first.");
      return;
    }

    setIsProcessingAI(true);
    setAiStatusMessage("Extracting selected object into its own movable layer...");

    try {
      maskStrokes.forEach((p) => p.set("visible", false));
      const cleanDataUrl = await imageObjectToDataUrl(targetImg);
      maskStrokes.forEach((p) => p.set("visible", true));

      const maskDataUrl = await buildMaskDataUrlForImage(targetImg, maskStrokes);
      const token = localStorage.getItem("aieditoToken");

      const res = await fetch(`${API_BASE_URL}/api/image-ai/extract-layer`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token || ""}`
        },
        body: JSON.stringify({
          imageUrl: cleanDataUrl,
          maskUrl: maskDataUrl
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Layer extraction failed.");
      }

      const { left: imgLeft, top: imgTop } = getObjectTopLeft(targetImg);
      const natW = targetImg._element?.naturalWidth || targetImg.width || 800;
      const natH = targetImg._element?.naturalHeight || targetImg.height || 600;
      const scaleToDispX = ((targetImg.width || natW) * (targetImg.scaleX || 1)) / (natW || 1);
      const scaleToDispY = ((targetImg.height || natH) * (targetImg.scaleY || 1)) / (natH || 1);

      const cleanedBase = await fabric.FabricImage.fromURL(data.cleanedBaseImageUrl, { crossOrigin: "anonymous" });
      cleanedBase.set({
        originX: "left",
        originY: "top",
        left: imgLeft,
        top: imgTop,
        scaleX: scaleToDispX,
        scaleY: scaleToDispY,
        angle: targetImg.angle || 0,
        aieditoName: targetImg.aieditoName || "Base Image"
      });

      const extractedLayer = await fabric.FabricImage.fromURL(data.layerImageUrl, { crossOrigin: "anonymous" });
      extractedLayer.set({
        originX: "left",
        originY: "top",
        left: imgLeft + (data.bounds?.left || 0) * scaleToDispX,
        top: imgTop + (data.bounds?.top || 0) * scaleToDispY,
        scaleX: scaleToDispX,
        scaleY: scaleToDispY,
        aieditoName: "Extracted Object"
      });

      const savedFilters = targetImg.aieditoFilterValues;
      const idx = canvas.getObjects().indexOf(targetImg);
      canvas.remove(targetImg);
      if (savedFilters) applyFilterValuesToImage(cleanedBase, savedFilters);
      canvas.add(cleanedBase);
      if (idx >= 0) canvas.moveObjectTo(cleanedBase, idx);
      canvas.add(extractedLayer);
      canvas.setActiveObject(extractedLayer);
      setSelectedObject(extractedLayer);

      handleClearMask();
      setIsMaskingMode(false);
      canvas.isDrawingMode = false;
      latestInpaintedUrlRef.current = data.cleanedBaseImageUrl;
      canvas.renderAll();
      syncLayers();
      pushHistory();
      setSaveStatus("unsaved");
      setAiStatusMessage("✓ Object extracted! Drag, resize, recolor, adjust brightness, or delete it independently.");
      setTimeout(() => setAiStatusMessage(""), 4500);
    } catch (err) {
      console.error("Extract layer error:", err);
      alert("Extract Layer Error: " + err.message);
      setAiStatusMessage("");
    } finally {
      setIsProcessingAI(false);
    }
  };

  // ============================================================
  // 11. PERSISTENCE & SAVE TO DATABASE
  // ============================================================
  const handleSaveDesign = async () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    setSaveStatus("saving");
    const currentUser = JSON.parse(localStorage.getItem("aieditoCurrentUser") || "{}");
    const token = localStorage.getItem("aieditoToken");

    if (!currentUser?.id) {
      alert("Please log in to save your designs.");
      setSaveStatus("unsaved");
      return;
    }

    try {
      const designPayload = {
        title: title || "Untitled Design",
        dimensions: dimensions,
        backgroundColor: backgroundColor,
        isTransparent: isTransparent,
        brandKit: brandKit,
        canvasData: canvas.toJSON([
          "aieditoId",
          "customType",
          "aieditoType",
          "aieditoName",
          "aieditoRole",
          "aieditoBoxBounds",
          "aieditoFilterValues",
          "aieditoIsWord",
          "isReplacementText",
          "sourceRegionId"
        ]),
        ocrState: {
          text: detectedTextBlocks.map((b) => b.text).join("\n\n"),
          regions: detectedTextBlocks,
          objects: detectedObjects,
          editedWordIds: editedWordIds,
          ocrEngineV2: true
        }
      };

      const jsonString = JSON.stringify(designPayload);

      if (documentId) {
        // Update existing document
        const res = await fetch(`${API_BASE_URL}/api/documents/${documentId}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            fileName: title,
            content: jsonString,
            extractedText: JSON.stringify(designPayload.ocrState)
          })
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
      } else {
        // Create new document
        const res = await fetch(`${API_BASE_URL}/api/documents/create`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            fileName: title,
            content: jsonString
          })
        });
        const data = await res.json();
        if (data.success && data.document?.id) {
          setDocumentId(data.document.id);
        }
      }

      setSaveStatus("saved");
    } catch (err) {
      console.error("Save design error:", err);
      setSaveStatus("unsaved");
      alert("Failed to save design: " + err.message);
    }
  };

  // Autosave every 45s if unsaved
  useEffect(() => {
    const interval = setInterval(() => {
      if (saveStatus === "unsaved") {
        handleSaveDesign();
      }
    }, 45000);
    return () => clearInterval(interval);
  }, [saveStatus, title, dimensions, backgroundColor, isTransparent]);

  // ============================================================
  // 12. HIGH-RESOLUTION EXPORT ENGINE (PNG, JPG, SVG, PDF)
  // ============================================================
  const handleExecuteExport = async ({ format, quality, transparent }) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const exportMultiplier = Number(quality) || 1;
    const sanitizedTitle = (title || "design").replace(/[^a-zA-Z0-9_-]/g, "_");

    if (format === "png" || format === "jpg") {
      const originalBg = canvas.backgroundColor;
      if (transparent && format === "png") {
        canvas.backgroundColor = "transparent";
      }

      const dataUrl = canvas.toDataURL({
        format: format === "jpg" ? "jpeg" : "png",
        multiplier: exportMultiplier,
        quality: format === "jpg" ? 0.95 : 1
      });

      canvas.backgroundColor = originalBg;
      canvas.renderAll();

      // Trigger browser download
      const link = document.createElement("a");
      link.download = `${sanitizedTitle}_${dimensions.width * exportMultiplier}x${dimensions.height * exportMultiplier}.${format}`;
      link.href = dataUrl;
      link.click();
    } else if (format === "svg") {
      const svgData = canvas.toSVG();
      const blob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.download = `${sanitizedTitle}.svg`;
      link.href = url;
      link.click();
      URL.revokeObjectURL(url);
    } else if (format === "pdf") {
      // PDF export via html2pdf
      const dataUrl = canvas.toDataURL({ format: "png", multiplier: 2 });
      const img = new Image();
      img.src = dataUrl;
      img.onload = () => {
        const container = document.createElement("div");
        container.style.width = `${dimensions.width}px`;
        container.style.height = `${dimensions.height}px`;
        container.appendChild(img);
        img.style.width = "100%";
        img.style.height = "100%";

        const opt = {
          margin: 0,
          filename: `${sanitizedTitle}.pdf`,
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: { scale: 2 },
          jsPDF: {
            unit: "pt",
            format: [dimensions.width, dimensions.height],
            orientation: dimensions.width > dimensions.height ? "landscape" : "portrait"
          }
        };

        html2pdf().from(container).set(opt).save();
      };
    }
  };

  // ============================================================
  // 13. RENDER CANVA-STYLE SaaS LAYOUT
  // ============================================================
  return (
    <div className="canva-editor-workspace">
      {/* 1. TOP HEADER TOOLBAR */}
      <TopNavigation
        title={title}
        setTitle={setTitle}
        dimensions={dimensions}
        setDimensions={setDimensions}
        activePreset={activePreset}
        setActivePreset={setActivePreset}
        zoom={zoom}
        setZoom={setZoom}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onSave={handleSaveDesign}
        saveStatus={saveStatus}
        onOpenExport={() => setIsExportModalOpen(true)}
        onBack={() => navigate("/documents")}
        onFitToScreen={() => fitCanvasToScreen()}
        onOpenGuide={() => setShowImageGuide(true)}
      />

      <div className="canva-editor-body">
        {/* 2. NEAT LEFT VERTICAL STUDIO TOOL RAIL (All Tools Uncongested) */}
        <ToolSidebar activeTab={activeTab} setActiveTab={setActiveTab} />

        {/* 2B. LEFT STRUCTURED OCR CONTENT & OBJECTS OUTLINE */}
        <LeftContentOutline
          isOpen={isOutlineOpen}
          onToggleOpen={() => setIsOutlineOpen((v) => !v)}
          detectedTextBlocks={detectedTextBlocks}
          detectedObjects={detectedObjects}
          hoveredBlockId={hoveredBlockId}
          hoveredObjectId={hoveredObjectId}
          onHoverBlock={setHoveredBlockId}
          onHoverObject={setHoveredObjectId}
          onEditBlock={handleSelectOrEditBlock}
          onEditObject={handleEditDetectedObject}
          onScanImage={() => handleGrabImageText()}
          isProcessingAI={isProcessingAI}
          hasCanvasImage={layersList.some((o) => o.type === "image" || o.type === "fabricImage")}
        />

        {/* 3. MAIN WHITE CANVAS STAGE & CONTEXTUAL PROPERTIES */}
        <main className="canva-canvas-viewport" ref={canvasContainerRef}>
          {/* Contextual Object Properties Bar */}
          <PropertiesBar
            selectedObject={selectedObject}
            hasCanvasImage={layersList.some((o) => o.type === "image" || o.type === "fabricImage")}
            onUpdateProperty={handleUpdateProperty}
            onDeleteSelected={handleDeleteSelected}
            onDuplicateSelected={handleDuplicateSelected}
            onBringToFront={handleBringToFront}
            onSendToBack={handleSendToBack}
            onBringForward={handleBringForward}
            onSendBackward={handleSendBackward}
            onAlignObject={handleAlignObject}
            onFlipX={handleFlipX}
            onFlipY={handleFlipY}
            onToggleLockSelected={() => handleToggleLayerLock(selectedObject)}
            canvasBackgroundColor={backgroundColor}
            onChangeCanvasBg={(c) => {
              setIsTransparent(false);
              setBackgroundColor(c);
            }}
            onQuickAddText={handleAddText}
            onQuickAddShape={(type) => handleAddShape({ id: type })}
            onAddImageFile={handleUploadFile}
            onReplaceImageFile={handleReplaceSelectedImage}
            onToggleImageRole={handleToggleSelectedImageRole}
            filterValues={filterValues}
            onChangeImageColor={handleChangeSelectedImageColor}
            onChangeImageFilter={handleChangeFilter}
            onOpenFilters={() => setActiveTab("filters")}
            onTriggerRemoveBg={() => handleRemoveBackground("auto")}
            onGrabImageText={() => handleGrabImageText()}
            isTextEditMode={isTextEditMode}
            onStartCompare={handleStartCompare}
            onEndCompare={handleEndCompare}
            isComparingOriginal={isComparingOriginal}
            onResetImageText={handleResetToOriginalImage}
            hasTextEdits={hasTextEdits}
            onDecomposeDesign={() => handleDecomposeDesign()}
          />

          {/* Floating AI Status Banner */}
          {aiStatusMessage && (
            <div className="canva-floating-ai-banner">
              {isProcessingAI && <div className="canva-spinner-mini" />}
              <span>{aiStatusMessage}</span>
            </div>
          )}

          {/* Live Canvas Text AI Grammar & Out-of-Box Guard Pill */}
          {!editingTextModal &&
            selectedObject &&
            (selectedObject.type === "textbox" || selectedObject.type === "text") &&
            (textAssistState.isChecking ||
              textAssistState.hasMistakes ||
              textAssistState.overflowsBox ||
              textAssistState.outOfCanvas) && (
              <div className="canvas-text-assist-pill" role="status">
                <span className="cta-badge">
                  {textAssistState.isChecking ? "🔍 AI Checking..." : "✨ AI Text Assist"}
                </span>
                <span className="cta-msg">
                  {textAssistState.issues[0] ||
                    (textAssistState.overflowDetail
                      ? `Out of box: ${textAssistState.overflowDetail}`
                      : "Text suggestions ready")}
                </span>
                {textAssistState.correctedText &&
                  textAssistState.correctedText !== (selectedObject.text || "").trim() && (
                    <button
                      type="button"
                      className="cta-btn fix"
                      onClick={() => {
                        selectedObject.set("text", textAssistState.correctedText);
                        fabricCanvasRef.current?.renderAll();
                        syncLayers();
                        pushHistory();
                        setSaveStatus("unsaved");
                        evaluateFabricTextboxAssist(selectedObject, false);
                      }}
                    >
                      Fix Grammar
                    </button>
                  )}
                {(textAssistState.overflowsBox || textAssistState.outOfCanvas) && (
                  <button
                    type="button"
                    className="cta-btn fit"
                    onClick={() => handleFitTextboxInBox(selectedObject)}
                  >
                    Fit Inside Box
                  </button>
                )}
              </div>
            )}

          {/* Precision Smart Text Bar */}
          {isTextEditMode && !isComparingOriginal && (
            <div className="text-detection-top-bar">
              <div className="detection-info">
                <span className="sparkle-icon">✨</span>
                <span className="detection-title">AIEdito Smart Text:</span>
                <span className="detection-count">
                  {detectedTextBlocks.filter((b) => !b.isEdited).length} unedited block
                  {detectedTextBlocks.filter((b) => !b.isEdited).length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="detection-actions">
                <div className="selection-mode-toggle" title="Switch canvas selection between individual Words and grouped Sections">
                  <button
                    type="button"
                    className={`mode-chip-btn ${canvasSelectionMode === "words" ? "active" : ""}`}
                    onClick={() => setCanvasSelectionMode("words")}
                  >
                    Words
                  </button>
                  <button
                    type="button"
                    className={`mode-chip-btn ${canvasSelectionMode === "sections" ? "active" : ""}`}
                    onClick={() => setCanvasSelectionMode("sections")}
                  >
                    Sections
                  </button>
                </div>
                <button
                  type="button"
                  className="action-pill-btn primary"
                  onClick={() => handleDecomposeDesign()}
                  title="Separate poster into independent draggable layers: text, graphics, badges, and background"
                >
                  ⚡ Separate All Layers
                </button>
                <button
                  type="button"
                  className="action-pill-btn"
                  onClick={handleEditAllBlocks}
                  disabled={detectedTextBlocks.every((b) => b.isEdited)}
                  title="Inpaint and make all text blocks editable at once"
                >
                  ✏️ Edit All Text
                </button>
                <button
                  type="button"
                  className="action-pill-btn secondary"
                  onClick={() => setIsTextEditMode(false)}
                  title="Close Selection Mode"
                >
                  ✕ Done
                </button>
              </div>
            </div>
          )}

          {/* Interactive Fabric Canvas Stage */}
          <div className="canvas-centering-wrapper">
            <div
              className="canvas-zoom-sizer"
              style={{
                width: `${Math.round(dimensions.width * zoom)}px`,
                height: `${Math.round(dimensions.height * zoom)}px`,
                margin: "auto",
                flexShrink: 0,
                position: "relative"
              }}
            >
            <div
              className={`canvas-paper-frame ${isTransparent ? "transparent-grid-bg" : ""}`}
              style={{
                width: `${dimensions.width}px`,
                height: `${dimensions.height}px`,
                transform: `scale(${zoom})`,
                transformOrigin: "top left",
                position: "relative"
              }}
            >
              <canvas ref={canvasElementRef} />

              {/* Interactive In-Image Text & Object Bounding Box Overlays (suppressed during Brush/Lasso painting) */}
              {!isComparingOriginal &&
                !isMaskingMode &&
                activeTab !== "inpaint" &&
                (isTextEditMode || (isOutlineOpen && detectedObjects.some((o) => !o.isExtracted))) && (
                <div className="canvas-interactive-text-overlay" data-sync={overlaySyncTick}>
                  {isTextEditMode &&
                    (canvasSelectionMode === "words"
                      ? buildCanvasWordTargets(detectedTextBlocks).filter((w) => !editedWordIds.includes(w.id))
                      : detectedTextBlocks.filter((block) => !block.isEdited)
                    ).map((block) => {
                    const targetImg = getActiveOrPrimaryImage();
                    if (!targetImg) return null;
                    const natW = targetImg._element?.naturalWidth || targetImg.width || dimensions.width;
                    const natH = targetImg._element?.naturalHeight || targetImg.height || dimensions.height;
                    const normX = (targetImg.width * (targetImg.scaleX || 1)) / (natW || 1);
                    const normY = (targetImg.height * (targetImg.scaleY || 1)) / (natH || 1);
                    const { left: imgLeft, top: imgTop } = getObjectTopLeft(targetImg);

                    const rawLeft = imgLeft + block.left * normX;
                    const rawTop = imgTop + block.top * normY;
                    const rawWidth = block.width * normX;
                    const rawHeight = block.height * normY;

                    // Strictly clamp to canvas bounds so NO selection box can ever appear outside the canvas!
                    const cLeft = Math.max(0, Math.min(dimensions.width - 4, rawLeft));
                    const cTop = Math.max(0, Math.min(dimensions.height - 4, rawTop));
                    const cWidth = Math.max(4, Math.min(dimensions.width - cLeft, rawWidth));
                    const cHeight = Math.max(6, Math.min(dimensions.height - cTop, rawHeight));

                    return (
                      <div
                        key={block.id}
                        className={`text-detection-block ${
                          canvasSelectionMode === "words" ? "word-mode" : ""
                        } ${block.isEdited ? "edited" : "unedited"} ${
                          hoveredBlockId === block.id || (block.parentBlockId && hoveredBlockId === block.parentBlockId)
                            ? "hovered"
                            : ""
                        }`}
                        style={{
                          left: `${cLeft}px`,
                          top: `${cTop}px`,
                          width: `${cWidth}px`,
                          height: `${cHeight}px`
                        }}
                        onMouseEnter={() => setHoveredBlockId(block.id)}
                        onMouseLeave={() => setHoveredBlockId(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!block.isEdited) {
                            setEditingTextModal({
                              block,
                              text: normalizeDetectedText(block.text),
                              existingTextbox: null
                            });
                          }
                        }}
                        title={`✏️ Click to edit "${block.text}" (auto-matches font & preserves background)`}
                      >
                        <div className="text-detection-badge">
                          <span className="badge-icon">✏️</span>
                          <span className="badge-text">
                            {canvasSelectionMode === "words" ? block.text : (block.roleLabel || block.text)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  {detectedObjects
                    .filter((obj) => !obj.isExtracted)
                    .map((obj) => {
                      const targetImg = getActiveOrPrimaryImage();
                      if (!targetImg) return null;
                      const natW = targetImg._element?.naturalWidth || targetImg.width || dimensions.width;
                      const natH = targetImg._element?.naturalHeight || targetImg.height || dimensions.height;
                      const normX = (targetImg.width * (targetImg.scaleX || 1)) / (natW || 1);
                      const normY = (targetImg.height * (targetImg.scaleY || 1)) / (natH || 1);
                      const { left: imgLeft, top: imgTop } = getObjectTopLeft(targetImg);
                      const oLeft = Math.max(0, Math.min(dimensions.width - 8, imgLeft + obj.left * normX));
                      const oTop = Math.max(0, Math.min(dimensions.height - 8, imgTop + obj.top * normY));
                      const oWidth = Math.max(8, Math.min(dimensions.width - oLeft, obj.width * normX));
                      const oHeight = Math.max(8, Math.min(dimensions.height - oTop, obj.height * normY));
                      return (
                        <div
                          key={obj.id}
                          className={`object-detection-block ${hoveredObjectId === obj.id ? "hovered" : ""}`}
                          style={{
                            left: `${oLeft}px`,
                            top: `${oTop}px`,
                            width: `${oWidth}px`,
                            height: `${oHeight}px`
                          }}
                          onMouseEnter={() => setHoveredObjectId(obj.id)}
                          onMouseLeave={() => setHoveredObjectId(null)}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditDetectedObject(obj);
                          }}
                          title={`Click to extract & edit "${obj.name}"`}
                        >
                          <div className="object-detection-badge">
                            <span>🎨 {obj.name}</span>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}

              {/* Design Intelligence Map Highlight Box */}
              {highlightedMapElementId && designMap?.elements && (() => {
                const targetEl = designMap.elements.find((el) => el.id === highlightedMapElementId);
                const baseImg = getActiveOrPrimaryImage();
                if (!targetEl || !baseImg || targetEl.type === "background") return null;
                const natW = baseImg._element?.naturalWidth || baseImg.width || dimensions.width;
                const natH = baseImg._element?.naturalHeight || baseImg.height || dimensions.height;
                const nx = ((baseImg.width || natW) * (baseImg.scaleX || 1)) / (natW || 1);
                const ny = ((baseImg.height || natH) * (baseImg.scaleY || 1)) / (natH || 1);
                const { left: imgLeft, top: imgTop } = getObjectTopLeft(baseImg);
                return (
                  <div
                    className="map-element-highlight-box"
                    style={{
                      left: `${imgLeft + targetEl.bbox.left * nx}px`,
                      top: `${imgTop + targetEl.bbox.top * ny}px`,
                      width: `${targetEl.bbox.width * nx}px`,
                      height: `${targetEl.bbox.height * ny}px`
                    }}
                  >
                    <span className="map-highlight-pill">
                      {targetEl.type} • {targetEl.editability}
                    </span>
                  </div>
                );
              })()}

              {/* Comparison Watermark Overlay */}
              {isComparingOriginal && (
                <div className="canvas-compare-badge">
                  <div className="compare-pulse-dot" />
                  <span>ORIGINAL (BEFORE) — RELEASE BUTTON TO RESUME EDITING</span>
                </div>
              )}
            </div>
            </div>
          </div>

          {/* Floating "Text content" Card (Outside canvas-paper-frame so never clipped on small images) */}
          {editingTextModal && (
            <div
              className="floating-text-content-card"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="ftc-header">
                <span>{editingTextModal.block?.roleLabel || "Text content"}</span>
                <small>Edit &amp; match original style</small>
              </div>
              <textarea
                className="ftc-textarea"
                rows={
                  editingTextModal.block?.lines?.length > 2 ||
                  (editingTextModal.text || "").length > 85
                    ? 5
                    : 3
                }
                autoFocus
                value={editingTextModal.text}
                onChange={(e) =>
                  setEditingTextModal((prev) => (prev ? { ...prev, text: e.target.value } : null))
                }
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    const modalData = editingTextModal;
                    setEditingTextModal(null);
                    if (modalData.existingTextbox) {
                      modalData.existingTextbox.set("text", modalData.text);
                      applyFontFitAfterSave(modalData.existingTextbox, modalData.existingTextbox.aieditoBoxBounds);
                      setDetectedTextBlocks((prev) =>
                        prev.map((b) =>
                          b.id === modalData.existingTextbox.sourceRegionId
                            ? { ...b, text: modalData.text, isEdited: true }
                            : b
                        )
                      );
                      fabricCanvasRef.current?.renderAll();
                      syncLayers();
                      pushHistory();
                      setSaveStatus("unsaved");
                      evaluateFabricTextboxAssist(modalData.existingTextbox, false);
                    } else {
                      handleEditSingleTextBlock(modalData.block, modalData.text);
                    }
                  } else if (e.key === "Escape") {
                    setEditingTextModal(null);
                  }
                }}
              />

              {/* Live AI Grammar & Out-of-Box Assistant */}
              <div
                className={`ftc-ai-assist-box ${
                  textAssistState.overflowsBox || textAssistState.outOfCanvas
                    ? "warn-box"
                    : textAssistState.hasMistakes
                    ? "warn-grammar"
                    : "clean"
                }`}
              >
                <div className="ftc-ai-assist-top">
                  <strong>
                    {textAssistState.isChecking
                      ? "🔍 AI Checking Grammar & Fit..."
                      : textAssistState.overflowsBox || textAssistState.outOfCanvas
                      ? "⚠️ Out of Box / Layout Alert"
                      : textAssistState.hasMistakes
                      ? "✨ AI Caught Text Mistakes"
                      : "✓ Grammar & Box Fit Look Good"}
                  </strong>
                  <button
                    type="button"
                    className="ftc-mini-recheck"
                    onClick={() => {
                      const info = measureModalTextFit(
                        editingTextModal.text,
                        editingTextModal.block,
                        editingTextModal.existingTextbox
                      );
                      requestBackendTextAssist(
                        editingTextModal.text,
                        info,
                        editingTextModal.block?.text || ""
                      );
                    }}
                  >
                    Check
                  </button>
                </div>

                {textAssistState.issues.length > 0 && (
                  <ul className="ftc-ai-issues">
                    {textAssistState.issues.slice(0, 3).map((iss, idx) => (
                      <li key={idx}>{iss}</li>
                    ))}
                  </ul>
                )}

                <div className="ftc-ai-quick-actions">
                  {textAssistState.correctedText &&
                    textAssistState.correctedText !== editingTextModal.text.trim() && (
                      <button
                        type="button"
                        className="ftc-ai-fix-btn"
                        onClick={() =>
                          setEditingTextModal((prev) =>
                            prev ? { ...prev, text: textAssistState.correctedText } : null
                          )
                        }
                      >
                        ✨ Apply Fix: "{textAssistState.correctedText.slice(0, 22)}
                        {textAssistState.correctedText.length > 22 ? "..." : ""}"
                      </button>
                    )}
                  {(textAssistState.overflowsBox || textAssistState.outOfCanvas) &&
                    textAssistState.conciseText &&
                    textAssistState.conciseText !== editingTextModal.text.trim() && (
                      <button
                        type="button"
                        className="ftc-ai-shorten-btn"
                        onClick={() =>
                          setEditingTextModal((prev) =>
                            prev ? { ...prev, text: textAssistState.conciseText } : null
                          )
                        }
                      >
                        ✂️ Shorten to Fit Box
                      </button>
                    )}
                </div>

                <label className="ftc-autofit-toggle">
                  <input
                    type="checkbox"
                    checked={autoFitOnSave}
                    onChange={(e) => setAutoFitOnSave(e.target.checked)}
                  />
                  <span>Auto-fit font size inside box if too long</span>
                </label>
              </div>

              <div className="ftc-actions">
                <button
                  type="button"
                  className="ftc-cancel-btn"
                  onClick={() => setEditingTextModal(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="ftc-save-btn"
                  onClick={() => {
                    const modalData = editingTextModal;
                    setEditingTextModal(null);
                    if (modalData.existingTextbox) {
                      modalData.existingTextbox.set("text", modalData.text);
                      applyFontFitAfterSave(modalData.existingTextbox, modalData.existingTextbox.aieditoBoxBounds);
                      setDetectedTextBlocks((prev) =>
                        prev.map((b) =>
                          b.id === modalData.existingTextbox.sourceRegionId
                            ? { ...b, text: modalData.text, isEdited: true }
                            : b
                        )
                      );
                      fabricCanvasRef.current?.renderAll();
                      syncLayers();
                      pushHistory();
                      setSaveStatus("unsaved");
                      evaluateFabricTextboxAssist(modalData.existingTextbox, false);
                    } else {
                      handleEditSingleTextBlock(modalData.block, modalData.text);
                    }
                  }}
                >
                  Save
                </button>
              </div>
            </div>
          )}

          {/* Image Placement Choice Dialog: Act as Background vs Editable Object */}
          {pendingImagePlacement && (
            <div
              className="image-placement-backdrop"
              onClick={() => setPendingImagePlacement(null)}
            >
              <div
                className="image-placement-modal"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="ipm-header">
                  <img
                    src={pendingImagePlacement.dataUrl}
                    alt={pendingImagePlacement.name}
                    className="ipm-thumb"
                  />
                  <div className="ipm-title-col">
                    <h4>How should this image be placed?</h4>
                    <p>
                      Existing canvas objects will stay safely on top if you set this as the
                      editable background.
                    </p>
                  </div>
                </div>

                <div className="ipm-choices">
                  <button
                    type="button"
                    className="ipm-choice-btn bg-choice"
                    onClick={() => {
                      const pending = pendingImagePlacement;
                      setPendingImagePlacement(null);
                      placeImageOnCanvas({
                        ...pending,
                        mode: "background"
                      });
                    }}
                  >
                    <strong>Act as Background Image</strong>
                    <span>
                      Places behind all existing objects &amp; remains fully editable (resize,
                      move, color, filters).
                    </span>
                  </button>

                  <button
                    type="button"
                    className="ipm-choice-btn obj-choice"
                    onClick={() => {
                      const pending = pendingImagePlacement;
                      setPendingImagePlacement(null);
                      placeImageOnCanvas({
                        ...pending,
                        mode: "object"
                      });
                    }}
                  >
                    <strong>Act as Object Layer</strong>
                    <span>
                      {pendingImagePlacement.targetToReplace
                        ? "Replaces the selected object in place while keeping its size & layer order."
                        : "Adds as an independent element alongside your other objects."}
                    </span>
                  </button>
                </div>

                <div className="ipm-footer">
                  <button
                    type="button"
                    className="ftc-cancel-btn"
                    onClick={() => setPendingImagePlacement(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Floating On-Canvas Selector Bar */}
          {activeTab === "inpaint" && !isComparingOriginal && (
            <div className="floating-inpaint-bar" onClick={(e) => e.stopPropagation()}>
              <div className="fib-mode-group">
                <button
                  type="button"
                  className={`fib-mode-btn ${isMaskingMode && selectorTool === "brush" ? "active" : ""}`}
                  onClick={() => handleSelectInpaintTool("brush")}
                >
                  Brush
                </button>
                <button
                  type="button"
                  className={`fib-mode-btn ${isMaskingMode && selectorTool === "lasso" ? "active" : ""}`}
                  onClick={() => handleSelectInpaintTool("lasso")}
                >
                  Lasso
                </button>
              </div>
              <input
                type="text"
                className="fib-prompt-input"
                placeholder="Remove person / object or prompt..."
                value={floatingInpaintPrompt}
                onChange={(e) => setFloatingInpaintPrompt(e.target.value)}
              />
              <button
                type="button"
                className="fib-apply-btn"
                disabled={isProcessingAI || maskStrokeCount === 0}
                onClick={() => {
                  const trimmed = floatingInpaintPrompt.trim();
                  const isRemoval = !trimmed || /^\s*(remove|erase|delete|clean)/i.test(trimmed);
                  handleApplyInpaint(trimmed || "remove object cleanly", isRemoval ? "erase" : "replace");
                }}
              >
                {isProcessingAI ? "Working..." : "Apply"}
              </button>
              {maskStrokeCount > 0 && (
                <button
                  type="button"
                  className="fib-clear-btn"
                  onClick={handleClearMask}
                >
                  Clear
                </button>
              )}
            </div>
          )}
        </main>

        {/* 4. RIGHT STUDIO INSPECTOR PANEL (AIEdito Native Right Panel) */}
        {activeTab && (
          <aside className="canva-panel-drawer">
            {activeTab === "design-map" && (
              <DesignMapPanel
                designMap={designMap}
                isAnalyzing={isAnalyzingMap}
                hasCanvasImage={layersList.some((o) => o.type === "image" || o.type === "fabricImage")}
                highlightedElementId={highlightedMapElementId}
                onHoverElement={setHighlightedMapElementId}
                onSelectElement={(el) => setHighlightedMapElementId(el.id)}
                onRunAnalysis={() => handleAnalyzeDesignMap()}
                onEditTextElement={(el) => {
                  setEditingTextModal({
                    block: {
                      id: el.id,
                      text: el.textContent || el.label,
                      left: el.bbox.left,
                      top: el.bbox.top,
                      width: el.bbox.width,
                      height: el.bbox.height,
                      confidence: el.confidence
                    },
                    text: el.textContent || el.label,
                    existingTextbox: null
                  });
                }}
              />
            )}
            {activeTab === "text" && (
              <TextPanel
                onAddText={handleAddText}
                onApplyFontPairing={handleApplyFontPairing}
                detectedTextBlocks={detectedTextBlocks}
                onEditDetectedBlock={handleSelectOrEditBlock}
                onGrabImageText={() => handleGrabImageText()}
                onDecomposeDesign={() => handleDecomposeDesign()}
                selectedObject={selectedObject}
                isTextEditMode={isTextEditMode}
                onUpdateProperty={handleUpdateProperty}
                textAssistState={textAssistState}
                onCheckSelectedText={() => {
                  if (selectedObject && (selectedObject.type === "textbox" || selectedObject.type === "text")) {
                    const info = evaluateFabricTextboxFit(selectedObject);
                    requestBackendTextAssist(selectedObject.text || "", info, "");
                  }
                }}
                onApplyGrammarFix={() => {
                  if (
                    selectedObject &&
                    (selectedObject.type === "textbox" || selectedObject.type === "text") &&
                    textAssistState.correctedText
                  ) {
                    selectedObject.set("text", textAssistState.correctedText);
                    fabricCanvasRef.current?.renderAll();
                    syncLayers();
                    pushHistory();
                    setSaveStatus("unsaved");
                    evaluateFabricTextboxAssist(selectedObject, false);
                  }
                }}
                onFitSelectedText={() => handleFitTextboxInBox(selectedObject)}
              />
            )}
            {activeTab === "inpaint" && (
              <ObjectInpaintPanel
                hasCanvasImage={layersList.some((o) => o.type === "image" || o.type === "fabricImage")}
                isMaskingMode={isMaskingMode}
                selectorTool={selectorTool}
                brushSize={brushSize}
                maskStrokeCount={maskStrokeCount}
                isProcessingAI={isProcessingAI}
                onSelectToolAndPaint={handleSelectInpaintTool}
                onStopPainting={exitMaskingIfActive}
                onChangeBrushSize={handleChangeBrushSize}
                onClearMask={handleClearMask}
                onApplyInpaint={handleApplyInpaint}
                onApplyRecolor={handleApplySelectiveRecolor}
                onExtractLayer={handleExtractMaskAsLayer}
              />
            )}
            {activeTab === "crop" && (
              <CropPanel
                dimensions={dimensions}
                hasCanvasImage={layersList.some((o) => o.type === "image" || o.type === "fabricImage")}
                isCropping={isCropping}
                cropAspect={cropAspect}
                onStartCrop={() => handleStartCrop()}
                onApplyCrop={handleApplyCrop}
                onCancelCrop={handleCancelCrop}
                onChangeCropAspect={handleChangeCropAspect}
                onResizeForInstagram={handleResizeForInstagram}
                onFitPhotoMode={handleFitPhotoMode}
                onRotate90={handleRotate90}
                onFlipX={() => {
                  const targetImg = getActiveOrPrimaryImage();
                  if (targetImg) {
                    targetImg.set("flipX", !targetImg.flipX);
                    fabricCanvasRef.current?.renderAll();
                  }
                }}
                onFlipY={() => {
                  const targetImg = getActiveOrPrimaryImage();
                  if (targetImg) {
                    targetImg.set("flipY", !targetImg.flipY);
                    fabricCanvasRef.current?.renderAll();
                  }
                }}
              />
            )}
            {activeTab === "signature" && (
              <SignaturePanel
                onInsertDrawnSignature={handleInsertDrawnSignature}
                onInsertTypedSignature={handleInsertTypedSignature}
              />
            )}
            {activeTab === "templates" && (
              <TemplatesPanel onLoadTemplate={handleLoadTemplate} />
            )}
            {activeTab === "elements" && (
              <ElementsPanel
                onAddShape={handleAddShape}
                onAddSticker={handleAddSticker}
              />
            )}
            {activeTab === "uploads" && (
              <UploadsPanel
                uploadedAssets={uploadedAssets}
                onUploadFile={handleUploadFile}
                onInsertAsset={handleInsertAsset}
                onDeleteAsset={handleDeleteAsset}
              />
            )}
            {activeTab === "filters" && (
              <FiltersPanel
                selectedObject={selectedObject}
                hasCanvasImage={layersList.some((o) => o.type === "image" || o.type === "fabricImage")}
                filterValues={filterValues}
                onChangeFilter={handleChangeFilter}
                onApplyPreset={handleApplyPreset}
                onResetFilters={handleResetFilters}
              />
            )}
            {activeTab === "background" && (
              <BackgroundPanel
                backgroundColor={backgroundColor}
                onChangeBgColor={(c) => {
                  setIsTransparent(false);
                  setBgGradient(null);
                  setBackgroundColor(c);
                }}
                onChangeBgGradient={(g) => {
                  setIsTransparent(false);
                  setBgGradient(g);
                }}
                isTransparent={isTransparent}
                onToggleTransparent={setIsTransparent}
                hasCanvasImage={layersList.some((o) => o.type === "image" || o.type === "fabricImage")}
                onRemoveImageBackground={(mode, tol) => handleRemoveBackground(mode, tol)}
                onRestoreOriginalImage={handleResetToOriginalImage}
                onUploadBackgroundImage={(file) =>
                  handleUploadFile(file, { placementMode: "background" })
                }
                isProcessingAI={isProcessingAI}
              />
            )}
            {activeTab === "layers" && (
              <LayersPanel
                layers={layersList}
                selectedObject={selectedObject}
                onSelectLayer={handleSelectLayer}
                onToggleVisibility={handleToggleLayerVisibility}
                onToggleLock={handleToggleLayerLock}
                onDuplicateLayer={handleDuplicateSelected}
                onDeleteLayer={handleDeleteSelected}
                onMoveLayerUp={handleMoveLayerUp}
                onMoveLayerDown={handleMoveLayerDown}
                onBringToFront={handleBringToFront}
                onSendToBack={handleSendToBack}
                onAlignObject={handleAlignObject}
                onUpdateProperty={handleUpdateProperty}
                onFlipX={handleFlipX}
                onFlipY={handleFlipY}
              />
            )}
          </aside>
        )}
      </div>

      {/* 5. EXPORT & DOWNLOAD MODAL */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        onExecuteExport={handleExecuteExport}
        dimensions={dimensions}
      />

      {/* 6. DEDICATED IMAGE EDITOR GUIDE & ASSIST */}
      <ImageEditorGuide
        isOpen={showImageGuide}
        onClose={() => setShowImageGuide(false)}
        onRestart={() => setShowImageGuide(true)}
        setActiveTab={setActiveTab}
      />
    </div>
  );
}
