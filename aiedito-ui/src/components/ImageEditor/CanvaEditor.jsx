import React, { useEffect, useRef, useState, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import * as fabric from "fabric";
import {LiveProof, SaveProof} from "./EditorProof";
import "../WritingReview.css";
import { snapshot, exportPdf } from "./utils/pdfProject";
import { detectBoxes, mergeBoxes, eraseBox, intersectsBox } from "./utils/backgroundObjects";
import { backdropColor, fitBackdrop, inkFor, isTextBackdrop, paintBackdrop } from "./utils/textBackdrop";
import { prepareTextScan, scanBounds, reviewLines } from "./utils/scanClarity";
import { installScanRendering, layoutScanLine, prepareFlatEdit, matchScanInk } from "./utils/scanRendering";
import { brandedName, brandedSvg, designDocx, renderExport } from "./utils/designExport";
import { highlightedRun, selectedScanRange } from "./utils/scanSelection";
import { jsPDF } from "jspdf";
import "./CanvaEditor.css";
import { takeGraphics } from "./utils/scanPreview";
import ScanProofMarks from "./ScanProofMarks";
import { useScanGrammar } from "./utils/useScanGrammar";
import { draftCorrections, mergeCorrections } from "./utils/scanGrammar";
import { useGrammarCheck } from "./utils/useGrammarCheck";
import { grammarInput } from "./utils/grammarCheck";
import { focusedWord, wordChoices, wordCorrection } from "./utils/wordChoices";
import { clearEdgeColor, pageOverflow, fitTextBox, groupTextLayers, gapWordRange, wordSelection, suggestions, textRange, replaceRange, wordAt, spellingMarks, updateSpan } from "./utils/textFlow";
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

function PdfStrip({pages,index,ready,onSelect}) {
  const strip=useRef(null);
  React.useLayoutEffect(()=>{
    const node=strip.current;
    const start=Math.min(index-index%5,Math.max(0,pages.length-5));
    node.scrollLeft=start*node.clientWidth/5;
  },[index,pages.length]);
  return <nav className="pdf-pages" aria-label="PDF pages">
    <div className="pdf-strip" ref={strip}>
      {pages.map((p,i)=><button key={i} disabled={!ready} aria-current={i===index}
        title={p.warning || "Page "+(i+1)} onClick={()=>{if(i!==index) onSelect(i);}}>
        <img src={p.thumbnail} alt=""/>{i+1}{p.warning && " ⚠"}</button>)}
    </div>
    {!ready && <span>Loading page…</span>}
  </nav>;
}

export default function CanvaEditor() {
  const location = useLocation();
  const [version,reset]=useState(0);
  const source=useRef(null);
  const [project] = useState(() => {
    const data = location.state?.savedDesignContent;
    return data?.startsWith?.('{"pdfPages":') ? JSON.parse(data) : null;
  });
  const [index,selectPage] = useState(0);
  function refresh(){
    if(!window.confirm("Discard changes and restore the original upload?")) return;
    if(project) Object.assign(project,JSON.parse(location.state.savedDesignContent));
    reset(v=>v+1);
  }
  return <DesignPage key={version+"-"+index} refresh={refresh} original={source} restoring={version>0} project={project} index={index} selectPage={selectPage}/>;
}

function DesignPage({project,index,selectPage,refresh,original,restoring}) {
  const [checking,setChecking]=useState(false);
  const page = project?.pdfPages[index];
  const [ready,setReady] = useState(!page);
  const location = useLocation();
  const navigate = useNavigate();

  // Route State & Initial Props
  const initialFileName = project?.title || location.state?.fileName || "Untitled Design";
  const initialImageUrl = project ? "" : original.current?.url || location.state?.imageUrl || "";
  const initialDocumentId = location.state?.documentId || null;
  const initialOcrData = original.current?.ocr || location.state?.ocrData || null;
  const initialSavedDesignContent = restoring && original.current?.layout
    ? original.current.layout : restoring && initialImageUrl ? null : location.state?.savedDesignContent || null;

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
  const preparedLayersRef = useRef(null);
  const scannedImageRef = useRef(null);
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
  const modalInput = useRef(null);
  const styleRange = useRef(null);
  const draftRef = useRef(null);
  const openCanvasWord = useRef(null);
  const [caret, setCaret] = useState(0);
  const [inlineEdit, setInlineEdit] = useState(null);
  const [copyStatus,setCopyStatus]=useState("");
  const [editingTextModal, setEditingTextModal] = useState(null); // { block, text }
  const [pendingImagePlacement, setPendingImagePlacement] = useState(null); // { dataUrl, name, targetToReplace }
  useEffect(() => {
    if (!editingTextModal) return;
    const [start,end] = editingTextModal.selection || [editingTextModal.text.length,editingTextModal.text.length];
    if (editingTextModal.selection && !draftRef.current?.tb.isEditing) {
      modalInput.current?.focus({preventScroll:true});
    }
    modalInput.current?.setSelectionRange(start,end);
    setCopyStatus("");
    setCaret(end);
  }, [editingTextModal?.block?.id, editingTextModal?.selection]);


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
  const assistRequest = useRef(0);
  const grammar = useGrammarCheck(draftRef.current,editingTextModal?.text);
  const focusWord = editingTextModal && focusedWord(editingTextModal.text,caret);
  const spellingWorker = useRef(null);
  const [dictionaryResult,setDictionaryResult] = useState(null);
  const typedWord = focusWord?.word;
  useEffect(()=>{
    if (!typedWord) return;
    const timer = setTimeout(()=>{
      if (!spellingWorker.current) {
        spellingWorker.current = new Worker(new URL("./utils/spelling.worker.js",import.meta.url),{type:"module"});
      }
      const worker = spellingWorker.current;
      worker.onmessage = ({data})=>{
        if (data.word===typedWord) setDictionaryResult(data);
      };
      worker.postMessage(typedWord);
    },180);
    return ()=>clearTimeout(timer);
  },[typedWord]);
  useEffect(()=>()=>{ spellingWorker.current?.terminate(); spellingWorker.current=null; },[]);
  const dictionaryChoices = typedWord && dictionaryResult?.word===typedWord ? dictionaryResult.choices : [];
  const currentAssist = editingTextModal && textAssistState.text===editingTextModal.text;
  const aiChoices = currentAssist && focusWord?.start===textAssistState.focusStart
    ? textAssistState.wordSuggestions : undefined;
  const activeTypo = focusWord && wordCorrection(editingTextModal.text,focusWord,
    currentAssist ? textAssistState.correctedText : "",aiChoices,dictionaryChoices);

  // Phase 1: Design Intelligence Map State
  const [designMap, setDesignMap] = useState(null);
  const [isAnalyzingMap, setIsAnalyzingMap] = useState(false);
  const [highlightedMapElementId, setHighlightedMapElementId] = useState(null);

  // Precise In-Image Text Detection & Click-to-Edit State
  const pristineImageRef = useRef(null); // { url, width, height }
  const [pristineImageState, setPristineImageState] = useState(null);
  const latestInpaintedUrlRef = useRef(null);
  const [detectedTextBlocks, setDetectedTextBlocks] = useState([]);
  const scannedBlocksRef = useRef([]);
  scannedBlocksRef.current = detectedTextBlocks;
  const [editedWordIds, setEditedWordIds] = useState([]);
  const [movingLayer,setMovingLayer] = useState(false);
  const [canvasSelectionMode, setCanvasSelectionMode] = useState("words"); // "words" | "sections"
  const [textBackdrop,setTextBackdrop] = useState(null);
  const [detectedObjects, setDetectedObjects] = useState([]);
  const scanObjectsRef = useRef([]);
  scanObjectsRef.current = detectedObjects;
  const scanBands=React.useMemo(()=>detectedObjects.filter(obj=>!obj.isExtracted && (obj.backdropColor ||
    isTextBackdrop(obj,detectedTextBlocks))),[detectedObjects,detectedTextBlocks]);
  const scanWords=React.useMemo(()=>buildCanvasWordTargets(detectedTextBlocks),[detectedTextBlocks]);
  const [isTextEditMode, setIsTextEditMode] = useState(false);
  const scanIssues=useScanGrammar(detectedTextBlocks);
  useEffect(()=>{
    const base=scannedImageRef.current;
    if(!base || project || base.aieditoRole==="background") return;
    // The scan must still receive hit tests to lift previously untouched text.
    // The foreground layers own movement while separate objects are present.
    const separated=detectedObjects.some(o=>o.isExtracted) ||
      detectedTextBlocks.some(b=>b.isEdited || b.wordEdits);
    if(separated && base.selectable) {
      base.set("selectable",false);
      if(base.canvas?.getActiveObject()===base) base.canvas.discardActiveObject();
      base.canvas?.requestRenderAll();
    }
  },[detectedObjects,detectedTextBlocks,project]);
  const grammarIssues=mergeCorrections(
    draftCorrections(scanIssues,draftRef.current,editingTextModal?.text),grammar?.issues || []);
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
            excludeFromExport:true,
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
            excludeFromExport:true,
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
    };

    const syncOverlay = () => setOverlaySyncTick((t) => t + 1);

    canvas.on("before:render", ({ctx}) => {
      ctx.imageSmoothingQuality = "high";
    });
    canvas.on("object:moving", handleObjectMoving);

    canvas.on("object:modified", clearGuides);
    canvas.on("object:modified", syncOverlay);
    canvas.on("mouse:up", clearGuides);

    // Selection listeners
    const handleSelectionChange = () => {
      const active = canvas.getActiveObject();
      if(active) {
        const graphic=/logo|icon|graphic|symbol|badge|sticker/i.test(active.aieditoName || "");
        const color=active.text!==undefined ? "#9333ea" : active.type==="rect" ? "#059669"
          : active.type==="image" && !graphic ? "#0284c7" : "#ea580c";
        active.set({borderColor:color,cornerStrokeColor:color,borderScaleFactor:2,hasBorders:true});
        canvas.requestRenderAll();
      }
      const draft = draftRef.current;
      if (active && draft && draft.tb !== active && !draft.closing) draft.commit();
      if (styleRange.current?.tb !== active) styleRange.current = null;
      setSelectedObject(active || null);
      if(active?.aieditoRole==="object" || active?.aieditoType==="background-box") setMovingLayer(true);
      if (active && (active.type === "image" || active.type === "fabricImage")) {
        extractFiltersFromObject(active);
      } else if (active && (active.type === "textbox" || active.type === "text")) {
        evaluateFabricTextboxAssist(active, false);
      }
    };

    const handleObjectChange = (event) => {
      const obj = event?.target;
      if(obj?.excludeFromExport || isHistoryActionRef.current) return;
      // Once moved outside its original panel, fit future edits to the page.
      if (event?.transform?.action === "drag" && obj?.aieditoBoxBounds?.panel) {
        const panel = obj.aieditoBoxBounds.panel;
        const box = obj.getBoundingRect();
        if (box.left < panel.left || box.top < panel.top ||
            box.left + box.width > panel.right || box.top + box.height > panel.bottom) {
          delete obj.aieditoBoxBounds.panel;
        }
      }

      if (event?.transform?.action === "resizing" && obj?.aieditoBoxBounds) obj.aieditoBoxBounds.manualWidth = obj.width*(obj.aieditoBoxBounds.fitScale || 1);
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
    const trackTyping = ({target:tb}) => {
      if (!tb?.isEditing) return;
      setInlineEdit({tb, text:tb.text, caret:tb.hiddenTextarea?.selectionStart ?? tb.selectionStart});
    };
    canvas.on("text:editing:entered", trackTyping);
    canvas.on("text:selection:changed", ev => {
      trackTyping(ev);
      const tb = ev.target;
      if (tb?.isEditing) {
        styleRange.current = tb.selectionEnd > tb.selectionStart
          ? {tb,start:tb.selectionStart,end:tb.selectionEnd} : null;
        setOverlaySyncTick(t => t+1);
      }
    });
    canvas.on("mouse:up", ev => {
      const tb = ev.target;
      if (tb?.isEditing && tb.selectionEnd > tb.selectionStart && draftRef.current?.tb === tb && !draftRef.current.target) {
        const draft = draftRef.current;
        draft.section = false;
        draft.start = tb.selectionStart;
        draft.end = tb.selectionEnd;
        draft.word = tb.graphemeSplit(tb.text).slice(draft.start,draft.end).join("");
        draft.originalStart = draft.start;
        draft.originalEnd = draft.end;
        setEditingTextModal(prev=>({...prev,text:draft.word,range:true,word:false,selection:[0,draft.word.length]}));
        return;
      }
      if (ev.isClick && ev.e.detail>=2 && ev.target?.sourceRegionId && ev.target.type === "textbox")
        openCanvasWord.current?.(ev.target, ev.e);
    });
    canvas.on("text:editing:exited", () => setInlineEdit(null));
    canvas.on("text:changed", (ev) => {
      trackTyping(ev);
      const target = ev.target;
      const draft = draftRef.current;
      if (draft && draft.tb === target) {
        draft.changed = true;
        const total = target.graphemeSplit(target.text);
        const originalLength = target.graphemeSplit(draft.original).length;
        const outside = draft.section || draft.target ? 0 : originalLength - (draft.originalEnd-draft.originalStart);
        draft.start = outside ? draft.originalStart : 0;
        draft.end = Math.max(draft.start,total.length-outside+draft.start);
        draft.word = total.slice(draft.start,draft.end).join("");
        setCaret(total.slice(draft.start,Math.min(target.selectionStart,draft.end)).join("").length);
        fitTextBox(target,target.aieditoBoxBounds,dimensionsRef.current);
        recordDraft(draft);
        setEditingTextModal(prev=>prev && {...prev,text:draft.word});
        canvas.requestRenderAll();
        return;
      }
      if (target?.aieditoBoxBounds) {
        fitTextBox(target, target.aieditoBoxBounds, dimensionsRef.current);
        setDetectedTextBlocks(prev => prev.map(b => {
          if (b.id === target.sourceRegionId) return {...b,text:target.text};
          if (target.sourceRegionId in (b.wordEdits || {})) return draftBlock({block:b,target:{id:target.sourceRegionId},tb:target});
          return b;
        }));
        canvas.requestRenderAll();
      }
      const tb = ev?.target;
      if (tb && (tb.type === "textbox" || tb.type === "text")) {
        evaluateFabricTextboxAssist(tb, true);
        pushHistory();
        setSaveStatus("unsaved");
      }
    });
    canvas.on("text:editing:entered", (ev) => {
      const tb = ev?.target;
      if (tb && (tb.type === "textbox" || tb.type === "text")) {
        evaluateFabricTextboxAssist(tb, false);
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
    let loadedFromSaved = Boolean(page);
    if (page) queueMicrotask(()=>{
      if (fabricCanvasRef.current===canvas) loadSavedDesignState(canvas,page);
    });
    else if (initialSavedDesignContent && typeof initialSavedDesignContent === "string") {
      try {
        const parsedSaved = JSON.parse(initialSavedDesignContent);
        if (parsedSaved?.canvasData && Array.isArray(parsedSaved.canvasData.objects)) {
          loadedFromSaved = true;
          original.current ??= parsedSaved.originalUpload || (initialImageUrl ? {url:initialImageUrl,ocr:parsedSaved.originalOcr || initialOcrData}:null);
          queueMicrotask(()=>{
            if(fabricCanvasRef.current===canvas) loadSavedDesignState(canvas, parsedSaved, initialOcrData);
          });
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

  // Render vector text and controls at display resolution even on small artboards.
  useEffect(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const density = window.devicePixelRatio || 1;
    const boost = Math.min(3, Math.ceil(zoom), Math.max(1, Math.floor(4096 / Math.max(dimensions.width, dimensions.height))));
    const ratio = Math.max(density, Math.min(4, density * boost));
    if (canvas.getRetinaScaling() === ratio) return;
    canvas.getRetinaScaling = () => canvas.enableRetinaScaling ? ratio : 1;
    canvas.setTargetFindTolerance(canvas.targetFindTolerance);
    canvas.setDimensions(dimensions);
    canvas.requestRenderAll();
  }, [zoom, dimensions]);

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
    const style = getComputedStyle(container);
    const width = container.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = container.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    if (width <= 0 || height <= 0) return;
    const fit = Math.min(width / w, height / h);
    // Leave breathing room around small uploads without resizing the source pixels.
    setZoom(fit > 1 ? Math.min(1.5, Math.max(1, fit * 0.92)) : fit);
    container.scrollTo(0, 0);
  }, [dimensions.width, dimensions.height]);

  useEffect(() => {
    const stage = canvasContainerRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(() => fitCanvasToScreen());
    observer.observe(stage);
    return () => observer.disconnect();
  }, [fitCanvasToScreen]);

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
    const draft = draftRef.current;
    setCanUndo(draft?.step > 0 || historyPtrRef.current > 0);
    setCanRedo(draft && draft.steps.length>1 ? draft.step < draft.steps.length-1 :
      historyPtrRef.current < historyStackRef.current.length - 1);
  };

  const pushHistory = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || isHistoryActionRef.current || draftRef.current) return;

    // Keep immutable image sources outside the serialized object transforms.
    const sources=[];
    const jsonStr = JSON.stringify(
      canvas.toObject([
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
        "selectable",
        "evented",
        "isMaskStroke",
        "isLassoLoop"
      ]), (key,value)=>key==="src" && typeof value==="string" && value.startsWith("data:image/")
        ? sources.push(value)-1 : value
    );

    const snapshot = {
      sources,
      jsonStr,
      scannedBlocks: structuredClone(scannedBlocksRef.current),
      detectedObjects: structuredClone(scanObjectsRef.current),
      width: canvas.width || dimensionsRef.current.width,
      height: canvas.height || dimensionsRef.current.height
    };

    const current = historyStackRef.current[historyPtrRef.current];
    if (current && current.jsonStr === jsonStr && current.sources?.length===sources.length && sources.every((src,i)=>current.sources[i]===src) && current.width === snapshot.width && current.height === snapshot.height) {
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
        dimensionsRef.current={width:snap.width,height:snap.height};
        setDimensions({ width: snap.width, height: snap.height });
        canvas.setDimensions({ width: snap.width, height: snap.height });
      }
      canvas.discardActiveObject();
      setTextBackdrop(null);
      await canvas.loadFromJSON(JSON.parse(snap.jsonStr,(key,value)=>
        key==="src" && Number.isInteger(value) ? snap.sources[value] : value));
      const bg = canvas.backgroundColor;
      setIsTransparent(bg==="transparent");
      if (typeof bg==="string" && bg!=="transparent") setBackgroundColor(bg);
      setBgGradient(bg?.colorStops?.length>=2 ? {c1:bg.colorStops[0].color,c2:bg.colorStops[1].color} : null);
      styleRange.current = null;
      scannedImageRef.current = canvas.getObjects().find(o=>o.type==="image") || null;
      if (snap.detectedObjects) {
        scanObjectsRef.current = snap.detectedObjects;
        setDetectedObjects(snap.detectedObjects);
      }
      if (scannedImageRef.current) latestInpaintedUrlRef.current = scannedImageRef.current.getSrc();
      if (snap.scannedBlocks) {
        scannedBlocksRef.current = snap.scannedBlocks;
        setDetectedTextBlocks(snap.scannedBlocks);
        setIsTextEditMode(scannedImageRef.current?.aieditoType==="scan-background" || snap.scannedBlocks.some(b=>!b.isEdited));
      }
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

  // Draft edits stay local until Save or a selection change. Undo must not
  // reload the canvas while a word is still being typed.
  const recordDraft = draft => {
    const {tb,word,start,end} = draft;
    const props = {};
    for (const key of ["text","fill","fontFamily","fontSize","fontWeight","fontStyle","underline",
      "linethrough","textAlign","charSpacing","lineHeight","left","top","width","scaleX","scaleY","angle","opacity"]) {
      props[key]=tb[key];
    }
    props.styles=structuredClone(tb.styles);
    props.aieditoBoxBounds=structuredClone(tb.aieditoBoxBounds);
    draft.steps.splice(draft.step+1);
    draft.steps.push({word,start,end,props});
    if (draft.steps.length>80) draft.steps.shift();
    draft.step=draft.steps.length-1;
    updateHistoryFlags();
  };

  const historyQueue = useRef(Promise.resolve());
  const moveHistory = direction => {
    const draft = draftRef.current;
    const entry = draft?.steps[draft.step+direction];
    if (entry) {
      const {tb} = draft;
      if (tb.isEditing) tb.exitEditing();
      draft.step+=direction;
      draft.changed=entry!==draft.initialStep;
      draft.show?.();
      Object.assign(draft,{word:entry.word,start:entry.start,end:entry.end});
      tb.set({...entry.props,styles:structuredClone(entry.props.styles),
        aieditoBoxBounds:structuredClone(entry.props.aieditoBoxBounds),dirty:true});
      tb.initDimensions();
      tb.setCoords();
      styleRange.current=draft;
      const cursor=entry.word.length;
      if (!document.activeElement?.matches(".outline-active-edit")) modalInput.current?.focus();
      setEditingTextModal(prev=>prev && {...prev,text:entry.word,selection:[cursor,cursor]});
      tb.canvas?.requestRenderAll();
      updateHistoryFlags();
      return;
    }
    if (draft && direction>0 && draft.steps.length>1) return;
    if (draft) draft.commit();
    historyQueue.current=historyQueue.current.then(async()=>{
      const next=historyPtrRef.current+direction;
      const snapshot=historyStackRef.current[next];
      if (!snapshot) return;
      await restoreHistorySnapshot(snapshot);
      historyPtrRef.current=next;
      updateHistoryFlags();
    }).catch(error=>{
      console.error("History restore failed",error);
      setAiStatusMessage("Could not restore this edit.");
    });
  };
  const handleUndo = () => moveHistory(-1);
  const handleRedo = () => moveHistory(1);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if(document.querySelector(".editor-save[open]")) return;
      const active = fabricCanvasRef.current?.getActiveObject();
      const keyLow = (e.key || "").toLowerCase();
      const command = e.ctrlKey || e.metaKey;
      const editorInput = e.target===modalInput.current || e.target===active?.hiddenTextarea ||
        e.target.matches?.(".outline-active-edit,input[type=color],input[type=range]");
      const unrelatedInput = !editorInput && (e.target.isContentEditable ||
        ["INPUT","TEXTAREA","SELECT"].includes(e.target.tagName));
      if (command && !unrelatedInput && !e.isComposing && (keyLow==="z" || keyLow==="y")) {
        e.preventDefault();
        e.stopPropagation();
        moveHistory(keyLow==="y" || e.shiftKey ? 1 : -1);
        return;
      }
      if (draftRef.current || ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) || e.target.isContentEditable) {
        if (e.key === "Escape") draftRef.current?.cancel?.();
        return;
      }

      if (active?.isEditing) return;
      if (command && keyLow === "d") {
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
          pushHistory();
          setSaveStatus("unsaved");
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown,true);
    return () => window.removeEventListener("keydown", handleKeyDown,true);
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
  const evaluateFabricTextboxFit = tb => pageOverflow(tb, dimensionsRef.current);
  const measureModalTextFit = (_, block, existing) => {
    const tb = draftRef.current?.tb || existing;
    return tb ? evaluateFabricTextboxFit(tb) : {overflowsBox:false,outOfCanvas:false,overflowDetail:""};
  };

  const requestBackendTextAssist = async (rawText, layoutInfo, originalText = "", focus = null, instruction = "") => {
    const request = ++assistRequest.current;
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
      const token = localStorage.getItem("aieditoToken");
      const res = await fetch(`${API_BASE_URL}/api/image-ai/text-assist`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...(token ? {Authorization: "Bearer " + token} : {}) },
        body: JSON.stringify({
          text: rawText,
          instruction,
          focus: focus && {word:focus.word,start:focus.start},
          context: draftRef.current && !draftRef.current.section
            ? grammarInput(draftRef.current,rawText) : undefined,
          originalText,
          overflowsBox: layoutInfo.overflowsBox,
          outOfCanvas: layoutInfo.outOfCanvas,
          maxCharsHint: layoutInfo.maxCharsHint
        })
      });
      const data = await res.json();
      if (request !== assistRequest.current || latestAssistTextRef.current !== rawText) return;
      if (!res.ok || !data.success) throw new Error(data.message || "Assist unavailable");

      setTextAssistState({
        isChecking: false,
        text: rawText,
        hasMistakes: Boolean(data.hasMistakes) || layoutInfo.overflowsBox || layoutInfo.outOfCanvas,
        overflowsBox: layoutInfo.overflowsBox,
        outOfCanvas: layoutInfo.outOfCanvas,
        overflowDetail: layoutInfo.overflowDetail,
        focusStart: focus?.start,
        source: data.source,
        prompted: Boolean(instruction),
        wordSuggestions: data.wordSuggestions,
        correctedText: data.correctedText || rawText,
        conciseText: data.conciseText || data.correctedText || rawText,
        issues: Array.isArray(data.issues) ? data.issues : []
      });
    } catch {
      if (request !== assistRequest.current || latestAssistTextRef.current !== rawText) return;
      setTextAssistState((prev) => ({
        ...prev,
        isChecking: false,
        hasMistakes: false,
        unavailable: true,
        overflowsBox: layoutInfo.overflowsBox,
        outOfCanvas: layoutInfo.outOfCanvas,
        overflowDetail: layoutInfo.overflowDetail,
        correctedText: rawText,
        conciseText: rawText,
        issues: ["AI connection unavailable. Local checks are still active."]
      }));
    }
  };

  const evaluateFabricTextboxAssist = (tb, runGrammarApi = false) => {
    if (!tb) return;
    const txt = tb.text || "";
    latestAssistTextRef.current = txt;
    const layoutInfo = evaluateFabricTextboxFit(tb);

    setTextAssistState((prev) => ({
      ...prev,
      text: txt,
      correctedText: prev.text === txt ? prev.correctedText : "",
      conciseText: prev.text === txt ? prev.conciseText : "",
      overflowsBox: layoutInfo.overflowsBox,
      outOfCanvas: layoutInfo.outOfCanvas,
      overflowDetail: layoutInfo.overflowDetail,
      hasMistakes:
        (prev.text === txt && prev.hasMistakes) ||
        layoutInfo.overflowsBox ||
        layoutInfo.outOfCanvas
    }));

    if (runGrammarApi && (layoutInfo.overflowsBox || layoutInfo.outOfCanvas)) {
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
    if (bounds) {
      applyFontFitAfterSave(tb, bounds);
      canvas.requestRenderAll();
      pushHistory();
      setSaveStatus("unsaved");
      return;
    }
    const curDims = dimensionsRef.current || { width: 882, height: 556 };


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

  const applyFontFitAfterSave = (tb, bounds) => {
    fitTextBox(tb, bounds, dimensionsRef.current);
  };

  useEffect(() => {
    if (!editingTextModal || editingTextModal.text===draftRef.current?.originalWord) return;
    latestAssistTextRef.current = editingTextModal.text;
    const layoutInfo = measureModalTextFit(
      editingTextModal.text,
      editingTextModal.block,
      editingTextModal.existingTextbox
    );
    if (textAssistDebounceRef.current) clearTimeout(textAssistDebounceRef.current);
    setTextAssistState((prev) => ({
      ...prev,
      text: editingTextModal.text,
      correctedText: prev.text===editingTextModal.text ? prev.correctedText : "",
      wordSuggestions: undefined, conciseText: "", issues: [], isChecking: true,
      overflowsBox: layoutInfo.overflowsBox,
      outOfCanvas: layoutInfo.outOfCanvas,
      overflowDetail: layoutInfo.overflowDetail,
      hasMistakes: layoutInfo.overflowsBox || layoutInfo.outOfCanvas || (prev.text === editingTextModal.text && prev.hasMistakes)
    }));
    textAssistDebounceRef.current = setTimeout(() => {
      requestBackendTextAssist(
        editingTextModal.text,
        layoutInfo,
        editingTextModal.word ? "" : editingTextModal.block?.text || "", focusWord
      );
    }, 1500);
    return () => {
      assistRequest.current++;
      if (textAssistDebounceRef.current) clearTimeout(textAssistDebounceRef.current);
    };
  }, [editingTextModal?.text, editingTextModal?.block?.id, focusWord?.start]);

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
  const detectInkColor = (imgObject, block, sharedContext) => {
    try {
      const natW = imgObject._element?.naturalWidth || imgObject.width || 800;
      const natH = imgObject._element?.naturalHeight || imgObject.height || 600;
      let ctx = sharedContext;
      if (!ctx) {
        const off = document.createElement("canvas");
        off.width = natW;
        off.height = natH;
        ctx = off.getContext("2d");
        ctx.drawImage(imgObject._element, 0, 0, natW, natH);
      }

      const rx = Math.max(0, Math.round(block.left || 0));
      const ry = Math.max(0, Math.round(block.top || 0));
      const rw = Math.max(1, Math.min(natW - rx, Math.round(block.width || 80)));
      const rh = Math.max(1, Math.min(natH - ry, Math.round(block.height || 20)));

      // Sample perimeter ring around box to estimate background color
      const sx = Math.max(0, rx - 3);
      const sy = Math.max(0, ry - 3);
      const sw = Math.min(natW - sx, rx + rw + 3 - sx);
      const sh = Math.min(natH - sy, ry + rh + 3 - sy);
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
      // Sparse headings can occupy much less than 14% of the box. Exclude
      // background and anti-aliased edge pixels from the stroke color.
      const peak = innerPixels[Math.floor(innerPixels.length * 0.005)].dist;
      const strokeCount = innerPixels.findIndex(pixel=>pixel.dist < peak * 0.83);
      const topN = Math.max(1,Math.min(Math.floor(innerPixels.length * 0.14),
        strokeCount < 0 ? innerPixels.length : strokeCount));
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
  const isValidEditableTextRegion = reg =>
    !!reg?.text?.trim() && reg.width > 0 && reg.height > 0;

  // Normalize OCR mixed-case artifacts only on true all-caps display text
  const normalizeDetectedText = (txt) => normalizeBlockText(txt);

  // Client-side fallback stroke-aware inpainting if offline
  const fallbackClientInpaint = (imgObject, regions, returnCanvas = false) => {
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
              borderPixels.push({ alpha:d[i+3], r: d[i], g: d[i + 1], b: d[i + 2], lum });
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
        const transparentBorder = borderPixels.filter(p=>p.alpha === 0).length > borderPixels.length/2;
        const bgR = bgSample.r, bgG = bgSample.g, bgB = bgSample.b;

        // A clipped patch has no clean sample beyond the page. Never use edge ink
        // as a neighbor when reconstructing the background behind a replacement.
        const x0=Math.min(2,rx-sx), y0=Math.min(2,ry-sy);
        const x1=Math.max(sw-2,rx+rw-sx), y1=Math.max(sh-2,ry+rh-sy);
        const out = new Uint8ClampedArray(d);
        const isMask = new Uint8Array(sw * sh);
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const i = (y * sw + x) * 4;
            const dist = Math.hypot(d[i] - bgR, d[i + 1] - bgG, d[i + 2] - bgB);
            if (transparentBorder) {
              if (x+sx < rx || x+sx >= rx+rw || y+sy < ry || y+sy >= ry+rh) continue;
              out[i+3] = 0;
            } else if (dist > 10) isMask[y * sw + x] = 1;
          }
        }

        for (let pass = 0; pass < 10; pass++) {
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const pos = y * sw + x;
              if (!isMask[pos]) continue;
              let rSum = 0, gSum = 0, bSum = 0, cnt = 0;
              const nbs = [pos - 1, pos + 1, pos - sw, pos + sw];
              for (const nb of nbs) {
                if (nb<0 || nb>=sw*sh || (x===0 && nb===pos-1) || (x===sw-1 && nb===pos+1)) continue;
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
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const pos = y * sw + x;
            if (isMask[pos]) {
              const i = pos * 4;
              out[i] = bgR; out[i + 1] = bgG; out[i + 2] = bgB;
            }
          }
        }

        patch.data.set(out);
        // Do not repaint neighboring original pixels when editing a single word.
        if (reg.parentBlockId) {
          const x = Math.max(0,Math.floor(reg.left)-sx);
          const y = Math.max(0,Math.floor(reg.top)-sy);
          ctx.putImageData(patch,sx,sy,x,y,Math.ceil(reg.width),Math.ceil(reg.height));
        } else ctx.putImageData(patch, sx, sy);
      }

      return returnCanvas ? offCanvas : offCanvas.toDataURL("image/png");
    } catch (e) {
      console.error("Fallback client inpaint error:", e);
      return returnCanvas ? null : imgObject._element?.src || "";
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
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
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
  const handleGrabImageText = async (targetObj = null, separate = false) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const imgObj = targetObj || getActiveOrPrimaryImage();
    if (!imgObj || (imgObj.type !== "image" && imgObj.type !== "fabricImage")) {
      alert("Please place or select an image on the canvas first to edit its text.");
      return;
    }

    // The base image no longer contains the letters once OCR layers exist.
    const existing = scannedBlocksRef.current;
    if (imgObj === scannedImageRef.current && existing.some(b=>b.isEdited)) {
      if (separate) return handleDecomposeDesign(imgObj,existing);
      setIsTextEditMode(true);
      setIsOutlineOpen(true);
      setMovingLayer(false);
      return;
    }

    const token = localStorage.getItem("aieditoToken");
    setIsProcessingAI(true);
    setAiStatusMessage("Scanning image for text...");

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
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ imageBase64: await prepareTextScan(dataUrl) })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to extract text from image.");
      }

      const regions = data.regions || [];
      const objectsList = Array.isArray(data.objects) ? data.objects : [];
      if (!regions.length) {
        await handleDecomposeDesign(imgObj, [], false);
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

      scannedImageRef.current = imgObj;
      if(original.current && !original.current.ocr?.regions?.length)
        original.current.ocr=structuredClone({regions:blocks,objects:finalObjectsList,ocrEngineV2:true});
      setDetectedTextBlocks(blocks);
      setEditedWordIds([]);
      setDetectedObjects(mergeBoxes(mappedObjects,detectBoxes(imgObj)));
      setIsTextEditMode(true);
      setIsOutlineOpen(true);

      // Persist upgraded OCR blocks/objects back to DB so re-opening later stays complete
      if (!project && documentId && data.ocrEngineV2) {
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

      const scan = handleDecomposeDesign(imgObj, blocks, !separate || imgObj.aieditoType==="pdf-scan");
      await scan;
    } catch (err) {
      console.error("Grab text error:", err);
      if (separate) await handleDecomposeDesign(imgObj, []);
      else setAiStatusMessage("Text scan unavailable. Use Scan & Separate Layers to detect graphics.");
    } finally {
      setIsProcessingAI(false);
    }
  };

  const [correction, setCorrection] = useState(null);
  const renderEditMarks = () => {
    const draft = draftRef.current;
    const tb = draft?.tb || selectedObject;
    if (!tb || !tb.visible || !tb.canvas) return null;
    const {left,top,width,height} = tb.getBoundingRect();
    const text = draft?.word ?? tb.text ?? "";
    const fixed = textAssistState.text === text ? textAssistState.correctedText : "";
    const marks = tb.type === "textbox" ? spellingMarks(text,fixed) : [];
    if (draft && editingTextModal?.text===text && activeTypo) {
      const index = marks.findIndex(mark=>mark.start===activeTypo.start);
      if (index<0) marks.push(activeTypo);
      else marks[index]=activeTypo;
    }
    if (draft && editingTextModal?.text===text) {
      for (const issue of grammarIssues) {
        if (!marks.some(mark=>mark.start===issue.start)) {
          marks.push({...issue,value:issue.choices[0]});
        }
      }
    }
    const limits = pageOverflow(tb,dimensions);
    const overflow = limits.outOfCanvas || limits.overflowsBox;
    if (!marks.length && !overflow) return null;
    const matrix = tb.calcTransformMatrix();
    return <div className="edit-marks" style={{width:tb.width,height:tb.height,
      left:-tb.width/2,top:-tb.height/2,transform:"matrix("+matrix.join(",")+")"}}>
      {overflow && <div className="overflow-edge" role="status">
        <span style={{transform:"scale("+(1/zoom)+")",top:top*zoom>25?-22/zoom:0}}>Out of box</span>
      </div>}
      {marks.map(mark=>{
        const [a,b] = textRange({text,graphemeSplit:s=>tb.graphemeSplit(s)},mark.start,mark.end);
        const loc = tb.get2DCursorLocation((draft?.start || 0)+a);
        const row = tb.__charBounds?.[loc.lineIndex];
        const first = row?.[loc.charIndex];
        if (!first) return null;
        const last = row[Math.min(row.length-1,loc.charIndex+b-a)];
        let y=0;
        for (let i=0;i<loc.lineIndex;i++) y+=tb.getHeightOfLine(i);
        y+=tb.getHeightOfLine(loc.lineIndex)/tb.lineHeight;
        const x=first.left+tb._getLineLeftOffset(loc.lineIndex);
        const key=mark.start+"-"+text;
        return <React.Fragment key={key}>
          <button type="button" className="spelling-line" title={mark.message || "Suggested spelling: "+mark.value}
            aria-label={"Check spelling of "+mark.word}
            style={{left:x,top:y-4/zoom,width:Math.max(4,last.left-first.left),height:8/zoom}}
            onMouseDown={e=>e.preventDefault()} onClick={()=>{
              if (draft) {
                modalInput.current?.focus();
                modalInput.current?.setSelectionRange(mark.start,mark.end);
                setCaret(mark.end);
                return;
              }
              const block = scannedBlocksRef.current.find(b=>b.id===tb.sourceRegionId);
              if (block) startWordDraft(block,[mark.start,mark.end],tb);
              else setCorrection(key);
            }}/>
          {correction===key && <button type="button" className="spelling-choice"
            style={{left:Math.max(-left,Math.min(x,dimensions.width-left-105/zoom)),top:y+(top+y+34/zoom>dimensions.height?-30:5)/zoom,transform:"scale("+(1/zoom)+")"}}
            onClick={()=>{
              const next=text.slice(0,mark.start)+mark.value+text.slice(mark.end);
              if (tb.isEditing) tb.exitEditing();
              if (draft) setEditingTextModal(prev=>({...prev,text:next}));
              else {
                updateSpan(tb,0,tb.graphemeSplit(text).length,next);
                tb.canvas.fire("text:changed",{target:tb});
                tb.canvas.requestRenderAll();
                pushHistory();
                setSaveStatus("unsaved");
              }
              setCorrection(null);
            }}>{mark.value}</button>}
        </React.Fragment>;
      })}
    </div>;
  };

  const renderSuggestions = (text, position, tb = null) => {
    const context = detectedTextBlocks.map(b=>b.text).join(" ");
    const current = textAssistState.text===text;
    const groups = tb ? [{label:"",items:suggestions(text,position,context)}] :
      wordChoices(text,position,context,current ? textAssistState.correctedText : "",
        aiChoices,dictionaryChoices);
    if (!groups.some(g=>g.items.length)) return null;
    return <div className={tb ? "word-options inline-options" : "word-options"} aria-label="Word suggestions">
      {groups.map(({label,items})=><div key={label} className={tb ? "inline-word-row" : "ftc-word-row"}>
        {label && <span>{label}</span>}
        {items.map(({value,start,end,insertText=value}) => (
        <button key={value} type="button" onMouseDown={e => e.preventDefault()} onClick={() => {
          const next = text.slice(0,start) + insertText + text.slice(end);
          const cursor = start + insertText.length;
          if (tb?.isEditing) {
            const input = tb.hiddenTextarea;
            input.value = next;
            input.setSelectionRange(cursor,cursor);
            input.dispatchEvent(new Event("input", {bubbles:true}));
          } else {
            setEditingTextModal(prev => prev && {...prev,text:next});
            setCaret(cursor);
            requestAnimationFrame(() => {
              modalInput.current?.focus();
              modalInput.current?.setSelectionRange(cursor,cursor);
            });
          }
        }}>{value}</button>
        ))}
      </div>)}
    </div>;
  };

  // A word draft owns one range. Keep the full paragraph on the canvas and in the outline.
  const isBody = b => b && b.role !== "heading" && b.role !== "subheading";
  const createScanTextbox = (image,block,target,full,objects,inkContext) => {
      const box = target || block;
      const paragraph = !target && isBody(block);
      const {left,top} = getObjectTopLeft(image);
      const sx = image.scaleX || 1, sy = image.scaleY || 1;
      const props = computeMatchedBoxProps(box,null,box.scanInk || detectInkColor(image,box,inkContext),sx,sy,left,top);
      const panel = objects.filter(o=>o.type==="rect" && o.left<=box.left && o.top<=box.top &&
        o.left+o.width>=box.left+box.width && o.top+o.height>=box.top+box.height)
        .sort((a,b)=>a.width*a.height-b.width*b.height)[0];
      const frame = panel && {left:left+panel.left*sx,top:top+panel.top*sy,
        right:left+(panel.left+panel.width)*sx,bottom:top+(panel.top+panel.height)*sy};
      const tb = new fabric.Textbox(full,{
        left:props.tbLeft,top:props.tbTop,width:props.tbWidth,originX:"left",originY:"top",
        fontSize:props.tbFontSize,fontFamily:box.bandId ? "Arial" : props.tbFontFamily,fontWeight:box.bandId ? "400" : props.tbFontWeight,
        fill:props.fillColor,lineHeight:1.12,strokeWidth:0,padding:2,objectCaching:false,
        cornerSize:6,transparentCorners:false,aieditoBoxBounds:{paragraph:!target,panel:frame,left:props.tbLeft,top:props.tbTop,width:props.tbWidth,height:box.height*sy},
        aieditoId:"tb-"+box.id,sourceRegionId:box.id,isReplacementText:true,aieditoIsWord:!!target,
        aieditoType:"replacement-text",aieditoName:block.roleLabel || "Text"
      });
      applyFontFitAfterSave(tb,tb.aieditoBoxBounds);
      return tb;
  };

  const startWordDraft = (block, offsets, existing = null, target = null, section = false) => {
    setTextBackdrop(null);
    const canvas = fabricCanvasRef.current;
    const image = canvas?.getObjects().includes(scannedImageRef.current) ? scannedImageRef.current : getActiveOrPrimaryImage();
    if (!canvas || (!existing && !image)) return;
    const box = target || block;
    const paragraph = !target && isBody(block);
    const full = existing?.text ?? (target ? (block.originalText ?? block.text).slice(...offsets) :
      block.text);
    if (paragraph && existing?.aieditoBoxBounds) existing.aieditoBoxBounds.paragraph=true;
    const [from,to] = target ? [0,full.length] : offsets;
    const word = full.slice(from,to);
    if (!word && !existing) return;
    const tb = existing || createScanTextbox(image,block,target,full,detectedObjects);
    const [start,end] = textRange(tb,from,to);
    const draft = {
      tb, block, target, image, existing, section, originalWord:word, scanStart:offsets[0], original:full, originalStyles:structuredClone(tb.styles),
      originalFit:tb.aieditoBoxBounds?.fitScale, originalTransform:{left:tb.left,top:tb.top,scaleX:tb.scaleX,scaleY:tb.scaleY,angle:tb.angle},
      originalSize:tb.fontSize, originalStart:start, originalEnd:end, start, end, word, changed:false,
      steps:[],step:-1,commit:()=>finishDraft(true),cancel:()=>finishDraft(false)
    };
    const current = historyStackRef.current[historyPtrRef.current];
    if (current) current.scannedBlocks = detectedTextBlocks;
    draftRef.current = draft;
    recordDraft(draft);
    draft.initialStep=draft.steps[0];
    styleRange.current = draft;
    if (!existing) {
      draft.parts = !target ? canvas.getObjects().filter(o=>o.sourceRegionId in (block.wordEdits || {})) : [];
      draft.originalElement = image.getElement();
      // Stage the cleaned image without modifying the uploaded file or its export resolution.
      // Install the cleaned pixels and the textbox together before Fabric hit-tests a drag.
      draft.show = () => {
        if (!draft.changed || tb.visible || draftRef.current !== draft) return;
        const flat = draft.highlight || target ? null : prepareFlatEdit(image,box);
        const clean = draft.highlight ? clearHighlightInk(image,draft.highlight) :
          flat?.surface ?? fallbackClientInpaint(image,[box],true);
        if (flat && scanBands.some(b=>isTextBackdrop(b,[box]))) {
          draft.inkPixels=flat.pixels;
          matchScanInk(tb,image,flat.pixels);
        }
        if (!clean) {
          draft.changed = false;
          setAiStatusMessage("Could not separate this text from the image.");
          return;
        }
        image.setElement(clean);
        draft.parts.forEach(o=>o.set("visible",false));
        tb.set("visible",true);
        setOverlaySyncTick(t=>t+1);
        canvas.requestRenderAll();
      };
      tb.set("visible",false);
      canvas.add(tb);
    }
    canvas.setActiveObject(tb);
    setSelectedObject(tb);
    setEditingTextModal({block:box, text:word, word:!section, selection:[0,word.length]});
    canvas.requestRenderAll();
  };

  const draftBlock = ({block,target,tb}) => {
    if (!target) return {...block,wordEdits:undefined,originalText:undefined,text:tb.text,isEdited:true,replacementTextboxId:tb.aieditoId};
    const originalText = block.originalText ?? block.text;
    const edits = {...block.wordEdits,[target.id]:tb.text};
    const targets = buildCanvasWordTargets([block]);
    let text = originalText;
    for (const word of [...targets].reverse()) {
      if (!(word.id in edits)) continue;
      const [start,end] = wordSelection(originalText, targets, word.id);
      if (end > start) text = text.slice(0,start) + edits[word.id] + text.slice(end);
    }
    return {...block,text,originalText,wordEdits:edits};
  };

  const finishDraft = save => {
    const draft = draftRef.current;
    setEditingTextModal(null);
    if (!draft) return;
    draft.closing=true;
    const {tb,block,image,existing} = draft;
    const canvas = fabricCanvasRef.current;
    if (tb.isEditing) tb.exitEditing();
    const moved = Object.entries(draft.originalTransform).some(([key,value])=>tb[key] !== value);
    const commit = save && (draft.changed || (tb.visible && moved));
    if (!commit) {
      if (!existing) {
        canvas.remove(tb);
        if (tb.visible) image.setElement(draft.originalElement);
        draft.parts.forEach(o=>o.set("visible",true));
        if (!canvas.getActiveObject()) canvas.setActiveObject(image);
      } else {
        if (tb.aieditoBoxBounds) tb.aieditoBoxBounds.fitScale=draft.originalFit;
        tb.set({...draft.originalTransform,text:draft.original,styles:draft.originalStyles,fontSize:draft.originalSize,dirty:true});
        applyFontFitAfterSave(tb,tb.aieditoBoxBounds);
      }
    }

    draftRef.current = null;
    updateHistoryFlags();
    styleRange.current = save && (commit || existing) ? {tb,start:draft.start,end:draft.end} : null;
    if (commit) {
      if (!existing && !draft.target) mergeWordLayers(block,tb);
      if(tb.visible) setMovingLayer(true);
      if (!existing && tb.visible) latestInpaintedUrlRef.current = image.getSrc();
      const updated = scannedBlocksRef.current.filter(b=>!draft.merged?.includes(b.id))
        .flatMap(b=>b.id === block.id
          ? [draft.highlight?.before,draftBlock(draft),draft.highlight?.after].filter(Boolean) : [b]);
      scannedBlocksRef.current = updated;
      setDetectedTextBlocks(updated);
      setHasTextEdits(true);
      setSaveStatus("unsaved");
      pushHistory();
    }
    syncLayers();
    canvas.requestRenderAll();
  };

  useEffect(() => {
    const draft = draftRef.current;
    if (!editingTextModal || !draft || editingTextModal.text === draft.word) return;
    if (draft.tb.isEditing) draft.tb.exitEditing();
    const {tb,start,end} = draft;
    draft.word = editingTextModal.text;
    draft.changed = true;
    draft.show?.();
    const nextEnd = updateSpan(tb,start,end,draft.word);
    draft.end = nextEnd;
    styleRange.current = draft;
    const input = document.activeElement;
    if (input?.matches(".ftc-textarea,.outline-active-edit") && input.selectionStart === input.selectionEnd && draft.section) {
      const span = wordAt(draft.word,input.selectionStart) || [input.selectionStart,input.selectionStart];
      const [a,b] = textRange(tb,...span);
      styleRange.current = {tb,start:a,end:b};
    }
    applyFontFitAfterSave(tb,tb.aieditoBoxBounds);
    if (draft.inkPixels) matchScanInk(tb,draft.image,draft.inkPixels);
    recordDraft(draft);
    fabricCanvasRef.current?.requestRenderAll();
    setOverlaySyncTick(t=>t+1);
  }, [editingTextModal?.text]);

  const openGapWord = (tb,event) => {
    const draft = draftRef.current;
    if (canvasSelectionMode !== "words" || draft?.section || draft?.target || !tb.canvas) return false;
    const point = tb.canvas.getScenePoint(event).transform(fabric.util.invertTransform(tb.calcTransformMatrix()));
    const range = gapWordRange(tb,tb.getSelectionStartFromPointer(event),{
      x:point.x-tb._getLeftOffset(),y:point.y-tb._getTopOffset()
    });
    if (!range || !scannedBlocksRef.current.some(b=>b.id===tb.sourceRegionId)) return false;
    if (draft) finishDraft(true);
    const block = scannedBlocksRef.current.find(b=>b.id===tb.sourceRegionId);
    startWordDraft(block,range,tb);
    const current = draftRef.current;
    const end = range[1]-range[0];
    setEditingTextModal(prev=>prev && {...prev,selection:[end,end]});
    // A second click can also activate Fabric's hidden textarea on mouseup.
    requestAnimationFrame(()=>{
      if (draftRef.current!==current) return;
      if (tb.isEditing) tb.exitEditing();
      modalInput.current?.focus();
      modalInput.current?.setSelectionRange(end,end);
    });
    return true;
  };

  openCanvasWord.current = (tb,event) => {
    if (movingLayer && isTextEditMode) return;
    if (tb.isEditing) return;
    if (draftRef.current?.tb===tb) {
      modalInput.current?.focus({preventScroll:true});
      modalInput.current?.select();
      return;
    }
    if (openGapWord(tb,event)) return;
    if (draftRef.current) finishDraft(true);
    const owner = scannedBlocksRef.current.find(b=>tb.sourceRegionId in (b.wordEdits || {}));
    if (owner) {
      startWordDraft(owner,[0,tb.text.length],tb,{id:tb.sourceRegionId});
      return;
    }
    const block = scannedBlocksRef.current.find(b=>b.id===tb.sourceRegionId);
    if (!block) return;
    if (block.bandId || canvasSelectionMode === "sections") return startWordDraft(block,[0,tb.text.length],tb,null,true);
    const index = tb.getSelectionStartFromPointer(event);
    const offsets = wordAt(tb.text,tb.graphemeSplit(tb.text).slice(0,index).join("").length);
    if (offsets) startWordDraft(block,offsets,tb);
  };

  const selectDraftText = e => {
    const {value,selectionStart,selectionEnd} = e.currentTarget;
    setCaret(selectionStart);
    const draft = draftRef.current;
    if (!draft) return;
    const offsets = selectionEnd > selectionStart ? [selectionStart,selectionEnd]
      : wordAt(value,selectionStart) || [selectionStart,selectionStart];
    const [a,b] = textRange({text:value,graphemeSplit:s=>draft.tb.graphemeSplit(s)}, ...offsets);
    styleRange.current = {tb:draft.tb,start:draft.start+a,end:draft.start+b};
    setOverlaySyncTick(t=>t+1);
  };

  const editOnImage = event => {
    const draft = draftRef.current;
    if (!draft) return;
    if (event?.currentTarget?.classList.contains("direct-text-target") && event.detail !== 0 && draft.tb.visible && !draft.target && !draft.section) {
      const tb=draft.tb;
      if (openGapWord(tb,event.nativeEvent)) return;
      const index=tb.getSelectionStartFromPointer(event.nativeEvent);
      const offsets=wordAt(tb.text,tb.graphemeSplit(tb.text).slice(0,index).join("").length);
      if (offsets && (index<draft.start || index>draft.end)) {
        finishDraft(true);
        const current=scannedBlocksRef.current.find(b=>b.id===draft.block.id);
        startWordDraft(current,offsets,tb);
        return;
      }
    }
    draft.changed = true;
    draft.show?.();
    const tb = draft.tb;
    tb.enterEditing();
    tb.setSelectionStart(draft.start);
    tb.setSelectionEnd(draft.end);
    tb.hiddenTextarea?.focus();
    tb.canvas?.requestRenderAll();
  };

  // A scan still contains pixels for untouched paragraphs. Lift only the one
  // under the pointer so the same gesture can start a native Fabric drag.
  const prepareParagraphDrag = event => {
    const canvas = fabricCanvasRef.current;
    const image = scannedImageRef.current;
    if (!isTextEditMode || !image?.visible || !image.evented ||
        isComparingOriginal || isMaskingMode || activeTab === "inpaint" ||
        event.target !== canvas?.upperCanvasEl || event.button > 0 || event.touches?.length > 1) return;
    const native = event.nativeEvent;
    const hit=canvas.findTarget(native).target;
    if (hit && hit!==image) return;
    const point = canvas.getScenePoint(native);
    const {left,top} = getObjectTopLeft(image);
    const x = (point.x-left)/image.scaleX, y = (point.y-top)/image.scaleY;
    const block = scannedBlocksRef.current.filter(b=>!b.isEdited && b.text?.trim() &&
      x>=b.left && x<=b.left+b.width && y>=b.top && y<=b.top+b.height)
      .sort((a,b)=>a.width*a.height-b.width*b.height)[0];
    if(draftRef.current) return;
    if(!block) {
      // Moving an extracted layer hides the DOM preview. Keep the remaining
      // regions selectable without giving any selected layer hit priority.
      const target=scanObjectsRef.current.filter(o=>!o.isExtracted &&
        x>=o.left && x<=o.left+o.width && y>=o.top && y<=o.top+o.height)
        .sort((a,b)=>a.width*a.height-b.width*b.height)[0];
      if(target) handleEditDetectedObject(target);
      return;
    }
    const words=scanWords.filter(w=>w.parentBlockId===block.id);
    const word=words.find(w=>x>=w.left && x<=w.left+w.width && y>=w.top && y<=w.top+w.height);
    if(word && canvasSelectionMode==="words") {
      if(Object.hasOwn(block.wordEdits || {},word.id)) return;
      const offsets=wordSelection(block.originalText ?? block.text,words,word.id);
      startWordDraft(block,offsets,null,word);
    } else if(!block.wordEdits) startWordDraft(block,[0,block.text.length],null,null,true);
    if (draftRef.current) commitMovableLayer();
  };

  const commitMovableLayer = () => {
    const draft = draftRef.current;
    if (draft) {
      draft.changed = true;
      draft.show?.();
      finishDraft(true);
      if (draft.tb.visible) fabricCanvasRef.current.setActiveObject(draft.tb);
    }
  };

  const toggleMove = () => {
    setTextBackdrop(null);
    commitMovableLayer();
    if (!movingLayer) {
      const canvas = fabricCanvasRef.current;
      canvas?.getActiveObject()?.exitEditing?.();
      canvas?.getObjects().forEach(obj => obj.setCoords());
    }
    setIsTextEditMode(true);
    setMovingLayer(!movingLayer);
  };

  const saveTextModal = () => {
    if (draftRef.current) return finishDraft(true);
    const {block,text,existingTextbox:tb} = editingTextModal;
    setEditingTextModal(null);
    if (!tb) return handleEditSingleTextBlock(block,text);
    // Change only the differing span so styles following a length change stay on their words.
    const original = tb.graphemeSplit(tb.text);
    const next = tb.graphemeSplit(text);
    let first = 0, tail = 0;
    while (first < Math.min(original.length,next.length) && original[first] === next[first]) first++;
    while (tail < Math.min(original.length,next.length)-first &&
        original[original.length-tail-1] === next[next.length-tail-1]) tail++;
    if (tb.text !== text) replaceRange(tb, first, original.length-tail, next.slice(first,next.length-tail).join(""));
    applyFontFitAfterSave(tb,tb.aieditoBoxBounds);
    scannedBlocksRef.current = detectedTextBlocks.map(b=>b.id===tb.sourceRegionId ? {...b,text,isEdited:true} : b);
    setDetectedTextBlocks(scannedBlocksRef.current);
    fabricCanvasRef.current?.renderAll();
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
    evaluateFabricTextboxAssist(tb,false);
  };

  // Select text on an already lifted layer without starting a Fabric move.
  const layerDrag = useRef(null);
  const selectionPointer = useRef(null);
  const beginLayerSelection = event => {
    selectionPointer.current=null;
    const canvas = fabricCanvasRef.current;
    if (!event.shiftKey || !isTextEditMode || movingLayer || canvasSelectionMode !== "words" || isComparingOriginal ||
        isMaskingMode || activeTab === "inpaint" || event.button !== 0 || !event.isPrimary ||
        event.target !== canvas?.upperCanvasEl) return;
    const tb = canvas.findTarget(event.nativeEvent).target;
    if (tb?.type !== "textbox" || !tb.selectable || tb.isEditing || !tb.sourceRegionId ||
        !scannedBlocksRef.current.some(b=>b.id===tb.sourceRegionId)) return;
    event.preventDefault();
    event.target.setPointerCapture(event.pointerId);
    layerDrag.current = {tb, index:tb.getSelectionStartFromPointer(event.nativeEvent),
      x:event.clientX,y:event.clientY};
  };
  const endLayerSelection = event => {
    const drag = layerDrag.current;
    layerDrag.current = null;
    if (!drag || event.type === "pointercancel") return;
    selectionPointer.current=event.pointerId;
    const {tb,index} = drag;
    const end = tb.getSelectionStartFromPointer(event.nativeEvent);
    if (end === index || Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<5) {
      openCanvasWord.current(tb,event.nativeEvent);
      return;
    }
    if (draftRef.current) finishDraft(true);
    const block = scannedBlocksRef.current.find(b=>b.id===tb.sourceRegionId);
    const chars = tb.graphemeSplit(tb.text);
    const offsets = [Math.min(index,end),Math.max(index,end)].map(i=>chars.slice(0,i).join("").length);
    startWordDraft(block,offsets,tb);
    setEditingTextModal(prev=>({...prev,word:false,range:true}));
  };

  const clearHighlightInk = (image,{area,color,run}) => {
    const layer=document.createElement("canvas");
    layer.width=image.width;
    layer.height=image.height;
    const ctx=layer.getContext("2d");
    ctx.drawImage(image.getElement(),0,0);
    ctx.fillStyle=color;
    // Never erase the adjacent unhighlighted text on a split line.
    const left=Math.max(area.x,Math.floor(run.left-Math.max(3,run.height*.45)));
    const right=Math.min(area.x+area.width,Math.ceil(run.left+run.width+Math.max(3,run.height*.45)));
    ctx.fillRect(left,area.y,right-left,area.height);
    return layer;
  };

  const openHighlight = (first,last=first) => {
    const image=scannedImageRef.current;
    const parent=scannedBlocksRef.current.find(b=>b.id===first.parentBlockId);
    const split=highlightedRun(parent,scanBands,first.id,last.id);
    if (!image || !split) return false;
    const sample=readTextBackdrop(split.band,image);
    if (!sample) return false;
    const {run,offsets}=split;
    run.scanInk=inkFor(sample.color);
    startWordDraft(run,offsets);
    const draft=draftRef.current;
    if (!draft) return false;
    draft.highlight={...split,...sample};
    draft.scanStart+=split.sourceStart;
    setEditingTextModal(prev=>({...prev,word:false,range:true}));
    return true;
  };

  const openScanCorrection = (block,issue) => {
    if(draftRef.current) finishDraft(true);
    const current=scannedBlocksRef.current.find(b=>b.id===block.id);
    if(!current || current.text.slice(issue.start,issue.end)!==issue.word) return;
    const existing=fabricCanvasRef.current.getObjects().find(o=>o.sourceRegionId===block.id && o.type==="textbox");
    if(!existing) {
      const targets=buildCanvasWordTargets([current]);
      const target=targets.find(w=>{
        const [start,end]=wordSelection(current.text,targets,w.id);
        return start<=issue.start && end>=issue.end;
      });
      if(target && openHighlight(target)) return;
    }
    startWordDraft(current,[issue.start,issue.end],existing);
    if(draftRef.current) setEditingTextModal(prev=>({...prev,word:false,range:true}));
  };

  const copySelectedText = async () => {
    const input=modalInput.current;
    if (!input) return;
    const {selectionStart,selectionEnd,value}=input;
    const text=value.slice(selectionStart,selectionEnd) || value;
    input.focus({preventScroll:true});
    if(selectionStart===selectionEnd) input.select();
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus("Copied");
    } catch {
      setCopyStatus(document.execCommand("copy") ? "Copied" : "Use Ctrl+C");
    }
  };

  const scanDrag = useRef(null);
  const beginScanSelection = (event, word) => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    const node = event.currentTarget;
    node.setPointerCapture(event.pointerId);
    const nodes = word.parentBlockId ? [...node.parentElement.querySelectorAll("[data-scan-word]")] : [];
    const first=nodes.indexOf(node);
    scanDrag.current = {range:event.shiftKey,word,nodes,first,last:first,x:event.clientX,y:event.clientY};
  };
  const extendScanSelection = event => {
    const drag = scanDrag.current;
    if(!drag) return;
    if(!drag.range && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>6){
      drag.moving=true;
      event.currentTarget.style.transform="translate("+(event.clientX-drag.x)/zoom+"px,"+(event.clientY-drag.y)/zoom+"px)";
      event.currentTarget.style.outline="2px solid #9333ea";
      return;
    }
    if (!drag.range || drag.first<0 || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    if (Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<5) return;
    drag.boxes ??= drag.nodes.map(node=>node.getBoundingClientRect());
    let distance = Infinity, last = drag.last;
    drag.nodes.forEach((node,i) => {
      const box = drag.boxes[i];
      const dx = Math.max(0,box.left-event.clientX,event.clientX-box.right);
      const dy = Math.max(0,box.top-event.clientY,event.clientY-box.bottom);
      const d = dx*dx + 4*dy*dy;
      if (d < distance) { distance = d; last = i; }
    });
    if (last === drag.last) return;
    drag.last = last;
    drag.nodes.forEach((node,i) => node.classList.toggle("range-selected",
      i >= Math.min(drag.first,last) && i <= Math.max(drag.first,last)));
  };
  const endScanSelection = event => {
    const drag = scanDrag.current;
    scanDrag.current = null;
    if (!drag) return;
    if(drag.moving) {
      event.currentTarget.style.transform="";
      event.currentTarget.style.outline="";
      if(event.type==="pointercancel") return;
      if(draftRef.current) finishDraft(true);
      const block=scannedBlocksRef.current.find(b=>b.id===(drag.word.parentBlockId || drag.word.id));
      if(!block) return;
      const target=drag.word.parentBlockId ? drag.word : null;
      const offsets=target ? wordSelection(block.originalText ?? block.text,buildCanvasWordTargets([block]),target.id) : [0,block.text.length];
      startWordDraft(block,offsets,null,target,!target);
      const draft=draftRef.current;
      if(!draft) return;
      draft.changed=true;
      draft.show();
      if(!draft.tb.visible) return finishDraft(false);
      const tb=draft.tb;
      tb.set({left:tb.left+(event.clientX-drag.x)/zoom,top:tb.top+(event.clientY-drag.y)/zoom});
      tb.setCoords();
      finishDraft(true);
      selectionPointer.current=event.pointerId;
      return;
    }
    if (drag.boxes) drag.nodes.forEach(node => node.classList.remove("range-selected"));
    if (event.type === "pointercancel") return;
    selectionPointer.current=event.pointerId;
    if (drag.first===drag.last) {
      handleSelectOrEditBlock(drag.word);
      return;
    }
    if (draftRef.current) finishDraft(true);
    const last=scanWords.find(w=>w.id===drag.nodes[drag.last].dataset.scanWord);
    if (last && openHighlight(drag.word,last)) return;
    const range = selectedScanRange(scannedBlocksRef.current,
      drag.nodes[drag.first].dataset.scanWord, drag.nodes[drag.last].dataset.scanWord);
    if (!range) {
      setAiStatusMessage("Select text within one editable region or use Sections.");
      return;
    }
    startWordDraft(range.block,range.offsets);
    if (draftRef.current) {
      draftRef.current.merged = range.merged;
      setEditingTextModal(prev=>({...prev,word:false,range:true}));
    }
  };

  const handleSelectOrEditBlock = async (block) => {
    const canvas = fabricCanvasRef.current;
    if (draftRef.current) finishDraft(true);
    setMovingLayer(false);
    block = scannedBlocksRef.current.find(b=>b.id===block.id) || block;
    if (block.parentBlockId) {
      if (canvasSelectionMode !== "words" && openHighlight(block)) return;
      const parent = scannedBlocksRef.current.find(b => b.id === block.parentBlockId);
      if (parent) {
        const text = parent.originalText ?? parent.text;
        const offsets = wordSelection(text, buildCanvasWordTargets([parent]), block.id);
        const existing = canvas?.getObjects().find(o=>o.sourceRegionId === block.id);
        if ((isBody(parent) || parent.left < dimensionsRef.current.width*.028) && offsets[1]>offsets[0]) {
          let shift=0;
          for (const item of buildCanvasWordTargets([parent])) {
            if (item.id===block.id) break;
            if (item.id in (parent.wordEdits || {})) shift+=parent.wordEdits[item.id].length-item.text.length;
          }
          const start=offsets[0]+shift;
          const length=parent.wordEdits?.[block.id]?.length ?? offsets[1]-offsets[0];
          startWordDraft(parent,[start,start+length]);
        } else if (offsets[1] > offsets[0]) startWordDraft(parent, offsets, existing, parent.words?.length ? block : null);
        else startWordDraft(parent,[0,parent.text.length],null,null,true);
        return;
      }
    }
    const existing = canvas?.getObjects().find(o=>o.sourceRegionId === block.id || (block.replacementTextboxId && o.aieditoId === block.replacementTextboxId));
    startWordDraft(block,[0,(existing?.text ?? block.text).length],existing,null,true);
  };

  const computeMatchedBoxProps = (block, matchedStyle, fallbackColor, scaleX, scaleY, imgLeft, imgTop) => {
    const curDims = dimensionsRef.current || { width: 1080, height: 720 };
    const lineCount = Array.isArray(block.lines) && block.lines.length > 0 ? block.lines.length : 1;
    const baseLineH = block.lineHeightPx || block.height / lineCount;
    const isWordTarget = Boolean(block.parentBlockId);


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

    const rawLeft = Math.max(0, Math.min(curDims.width - 1, imgLeft + block.left * scaleX));
    const rawWidth = Math.min(curDims.width - rawLeft, block.width * scaleX);
    const {left:tbLeft,width:tbWidth} = isWordTarget ? {left:rawLeft,width:rawWidth}
      : scanBounds(rawLeft,rawWidth,curDims.width);
    const tbTop = Math.max(0, Math.min(curDims.height - 1, imgTop + block.top * scaleY));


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

  // When a whole paragraph becomes editable, transfer word styles and retire its overlays.
  const mergeWordLayers = (block,tb) => {
    if (!block?.wordEdits) return;
    const targets = buildCanvasWordTargets([block]);
    const canvas = fabricCanvasRef.current;
    let offset = 0;
    for (const word of targets) {
      if (!(word.id in block.wordEdits)) continue;
      const part = canvas.getObjects().find(o=>o.sourceRegionId===word.id);
      const [start,end] = wordSelection(block.originalText,targets,word.id);
      const replacement = block.wordEdits[word.id];
      const pos = start + offset;
      if (part && tb.text.slice(pos,pos+replacement.length) === replacement) {
        const [a,b] = textRange(tb,pos,pos+replacement.length);
        tb.setSelectionStyles(part.getSelectionStyles(0,1)[0] || {},a,b);
      }
      if (part) canvas.remove(part);
      offset += replacement.length - (end-start);
    }
  };

  // Interactive Click-to-Edit: Inpaint a single selected text region & overlay matched editable Fabric Textbox
  const handleEditSingleTextBlock = async (block, overrideText = null) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const imgObj = canvas.getObjects().includes(scannedImageRef.current) ? scannedImageRef.current : getActiveOrPrimaryImage();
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
        typeof overrideText === "string"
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
        imgTop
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
          paragraph:!isWordTarget,
          left: tbLeft,
          top: tbTop,
          width: tbWidth,
          height: block.height * savedScaleY
        },
        isReplacementText: true,
        sourceRegionId: block.id
      });

      mergeWordLayers(block,tb);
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
  const [lineReview,setLineReview] = useState(null);
  const reviewDialog = useRef(null);
  const startLineReview = () => {
    setTextBackdrop(null);
    if (draftRef.current) finishDraft(true);
    const lines = reviewLines(scannedBlocksRef.current);
    if (!lines.length) return;
    setLineReview(lines);
    reviewDialog.current.showModal();
  };

  const rebuildReviewedLines = () => {
    const canvas = fabricCanvasRef.current;
    const image = scannedImageRef.current;
    if (!canvas || !image?.visible || !canvas.getObjects().includes(image)) return;
    if (image.angle || image.flipX || image.flipY || image.cropX || image.cropY || image.filters?.length) {
      setAiStatusMessage("Use a flat, unfiltered scan to rebuild text.");
      reviewDialog.current.close();
      return;
    }
    const clean = document.createElement("canvas");
    clean.width = image.width;
    clean.height = image.height;
    const ctx = clean.getContext("2d");
    ctx.drawImage(image.getElement(),0,0);
    const pixels = ctx.getImageData(0,0,clean.width,clean.height);
    const {left,top} = getObjectTopLeft(image);
    const sx=image.scaleX, sy=image.scaleY;
    const layers=lineReview.map(line=>layoutScanLine(line,pixels,image,canvas,left,top,sx,sy));
    ctx.putImageData(pixels,0,0);
    const updated = scannedBlocksRef.current.flatMap(block=>{
      const lines=lineReview.filter(line=>line.parentId===block.id);
      return lines.length ? lines.map(line=>({...line,text:line.text.trim(),isEdited:true,
        replacementTextboxId:"tb-"+line.id})) : [block];
    });
    const prior=isHistoryActionRef.current;
    isHistoryActionRef.current=true;
    try {
      canvas.discardActiveObject();
      image.setElement(clean);
      latestInpaintedUrlRef.current=clean.toDataURL();
      canvas.add(...layers);
      scannedBlocksRef.current=updated;
      setDetectedTextBlocks(updated);
      preparedLayersRef.current=null;
      setHasTextEdits(true);
      setMovingLayer(false);
      setSaveStatus("unsaved");
    } finally {
      isHistoryActionRef.current=prior;
    }
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
    reviewDialog.current.close();
  };

  const handleEditAllBlocks = async () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const imgObj = scanBase();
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
      const previousHistory=isHistoryActionRef.current;
      isHistoryActionRef.current=true;
      try {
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
          imgTop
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
            paragraph:true,
            left: tbLeft,
            top: tbTop,
            width: tbWidth,
            height: block.height * savedScaleY
          },
          isReplacementText: true,
          sourceRegionId: block.id
        });

        mergeWordLayers(block,tb);
        applyFontFitAfterSave(tb, tb.aieditoBoxBounds);
        canvas.add(tb);
        createdBoxes.push(tb);
      }

      } finally { isHistoryActionRef.current=previousHistory; }
      scannedBlocksRef.current=scannedBlocksRef.current.map(b=>b.isEdited ? b :
        {...b,isEdited:true,replacementTextboxId:"tb-"+b.id});
      setDetectedTextBlocks(scannedBlocksRef.current);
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
  const compareState = useRef(null);
  useEffect(()=>installScanRendering(scannedImageRef.current,detectedTextBlocks,
    ()=>draftRef.current,()=>Boolean(compareState.current)),[detectedTextBlocks]);
  const handleStartCompare = async () => {
    const canvas = fabricCanvasRef.current;
    const base = scanBase();
    if (!canvas || !base || !pristineImageRef.current || compareState.current) return;
    const state = {base,source:base.getElement(),visible:base.visible,hidden:[]};
    compareState.current = state;
    try {
      const original = await fabric.FabricImage.fromURL(pristineImageRef.current.url,{crossOrigin:"anonymous"});
      if (compareState.current !== state || !canvas.getObjects().includes(base)) return;
      const ids = new Set(scanObjectsRef.current.map(o=>o.extractedLayerId).filter(Boolean));
      state.hidden = canvas.getObjects().filter(o=>o.visible &&
        (o.isReplacementText || o.aieditoType==="replacement-text" || ids.has(o.aieditoId)));
      state.hidden.forEach(o=>o.set("visible",false));
      base.setElement(original.getElement());
      base.set("visible",true);
      canvas.requestRenderAll();
      setIsComparingOriginal(true);
    } catch {
      compareState.current = null;
      setAiStatusMessage("Original image unavailable.");
    }
  };

  const handleEndCompare = () => {
    const state = compareState.current;
    compareState.current = null;
    if (!state) return;
    state.base.setElement(state.source);
    state.base.set("visible",state.visible);
    state.hidden.forEach(o=>o.set("visible",true));
    fabricCanvasRef.current?.requestRenderAll();
    setIsComparingOriginal(false);
  };

  // Reset to Pristine Original Image: Discards inpainting and text replacement
  const handleResetToOriginalImage = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !pristineImageRef.current) return;

    const confirmed = window.confirm(
      "Reset to the original image? This will discard text edits and changes to the separated graphics."
    );
    if (!confirmed) return;

    const imgObj = scanBase();
    if (!imgObj) return;

    const ids = new Set(scanObjectsRef.current.map(o=>o.extractedLayerId).filter(Boolean));
    // Remove all replacement textboxes and graphics supplied by the same scan.
    const toRemove = canvas.getObjects().filter((obj) => ids.has(obj.aieditoId) || obj.isReplacementText || obj.aieditoType === "replacement-text");
    toRemove.forEach((tb) => canvas.remove(tb));

    // Restore pristine image source safely
    imgObj.setSrc(pristineImageRef.current.url, { crossOrigin: "anonymous" }).then(() => {
      latestInpaintedUrlRef.current = pristineImageRef.current.url;
      if (imgObj.aieditoType==="scan-background") {
        imgObj.set({visible:true,aieditoRole:"element",aieditoType:"image",aieditoName:"Original image"});
        scanObjectsRef.current = [];
        setDetectedObjects([]);
      }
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
  const handleDecomposeDesign = async (targetObj = null, freshBlocks = null, preview = false, selectedId = null) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const imgObj = targetObj || getActiveOrPrimaryImage();
    if (imgObj?.aieditoType === "scan-background" || (imgObj?.aieditoRole === "object" && scannedImageRef.current?.aieditoType === "scan-background")) {
      setIsOutlineOpen(true);
      setActiveTab("layers");
      setIsTextEditMode(true);
      return;
    }
    if (!imgObj || (imgObj.type !== "image" && imgObj.type !== "fabricImage")) {
      alert("Please select the poster or design image on the canvas first.");
      return;
    }

    const token = localStorage.getItem("aieditoToken");
    setIsProcessingAI(true);
    setAiStatusMessage("🔍 Finding shapes, symbols and images...");

    try {
      const natW = imgObj._element?.naturalWidth || imgObj.width || 800;
      const natH = imgObj._element?.naturalHeight || imgObj.height || 600;
      const dataUrl = await imageObjectToDataUrl(imgObj);

      // Preserve pristine original before decomposition
      if (!pristineImageRef.current) {
        pristineImageRef.current = { url: dataUrl, width: natW, height: natH };
        setPristineImageState({ url: dataUrl, width: natW, height: natH });
      }

      const sourceBlocks = freshBlocks ?? (scannedImageRef.current === imgObj && !editedWordIds.length
        ? detectedTextBlocks : []);
      const lines = sourceBlocks.filter(b => !b.isEdited).flatMap(b => b.lines?.length ? b.lines : [b])
          .map(({ text, left, top, width, height }) => ({ text, left, top, width, height }));
      const cached = preparedLayersRef.current;
      let data = cached?.image === imgObj && cached.url === dataUrl && (cached.blocks === sourceBlocks || (!cached.blocks?.length && !sourceBlocks.length))
        ? cached.data : null;
      if(selectedId && !data) {
        setAiStatusMessage("This preview has changed. Use Scan & Separate Layers to update it.");
        return;
      }
      const initial = preview && !cached && canvas.getObjects().includes(imgObj) ? takeGraphics(initialImageUrl) : null;
      if (initial?.lines === JSON.stringify(lines)) data = await initial.result;
      if (!data) {
        const res = await fetch(`${API_BASE_URL}/api/image-ai/decompose-design`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({ imageBase64: dataUrl, lines })
        });
        data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || "Layer detection failed.");
      }
      if (!canvas.getObjects().includes(imgObj)) return;
      const { canvas: canvasMeta } = data;
      const elements = groupTextLayers(data.elements || [], sourceBlocks.filter(b => !b.isEdited));
      // Preview only records hit regions. Keep uploaded pixels until an explicit edit.
      if (preview) {
        if (scannedImageRef.current !== imgObj) return;
        const objects = elements.filter(el => el.type !== "textbox" && el.id !== "elem-base-background")
          .map(({ id, name, type, left, top, width, height, src, fill }) =>
            ({ id, name, type, left, top, width, height, fill, previewSrc: src, prepared: true }));
        if (objects.length) {
          if (!initial || initial.lines === JSON.stringify(lines)) {
            preparedLayersRef.current = { image: imgObj, url: dataUrl, blocks: sourceBlocks, data };
          }
          setDetectedObjects(prev => {
            if (prev.some(o => o.isExtracted)) return prev;
            // Some servers return a flattened card without its nested badge.
            const local = prev.filter(o => o.backdrop || o.id?.startsWith?.("badge-"));
            const combined = local.length && !objects.some(o => o.name === "Icon")
              ? [...objects.filter(o => !local.some(b => b.left >= o.left && b.top >= o.top &&
                  b.left+b.width <= o.left+o.width && b.top+b.height <= o.top+o.height && o.previewSrc)), ...local]
              : objects;
            return mergeBoxes(combined,prev.filter(o=>o.flatBox));
          });
        }
        setAiStatusMessage(objects.length || scanObjectsRef.current.length ? "Select an object to edit." : "No separate graphics found. Use Object Edit to select a region.");
        setTimeout(() => setAiStatusMessage(""), 3500);
        return;
      }
      if (elements.length === 0) {
        setAiStatusMessage("ℹ️ No individual elements could be separated.");
        setTimeout(() => setAiStatusMessage(""), 3500);
        return;
      }

      setAiStatusMessage(`✨ Creating ${elements.length} editable canvas layers...`);

      const finalW = canvasMeta?.width || natW;
      const finalH = canvasMeta?.height || natH;
      const layers = [];
      let primarySelected = null;

      // 3. Reconstruct multi-layer canvas elements in proper z-order
      const originalIds = new Map(elements.map(el=>[el.id,el]));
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
            perPixelTargetFind: false,
            selectable: !isBaseBg,
            evented: !isBaseBg,
            cornerColor: "#ffffff",
            cornerStrokeColor: "#6366f1",
            borderColor: "#6366f1",
            cornerSize: 10,
            cornerStyle: "circle",
            borderScaleFactor: 2,
            padding: 4
          });
          layers.push(fabricImg);
        } else if (el.type === "circle") {
          layers.push(new fabric.Circle({
            originX: "left", originY: "top", left: el.left, top: el.top,
            radius: el.width / 2, scaleY: el.height / el.width, fill: el.fill,
            strokeWidth: 0, aieditoId: el.id, aieditoName: el.name
          }));
        } else if (el.type === "rect") {
          layers.push(new fabric.Rect({
            originX: "left", originY: "top", left: el.left, top: el.top,
            width: el.width, height: el.height, fill: el.fill, stroke: el.stroke, strokeWidth: el.stroke ? 1 : 0,
            rx: el.radius, ry: el.radius, aieditoId: el.id, aieditoName: el.name
          }));
        } else if (el.type === "textbox") {
          const {left:safeTbLeft,width:columnWidth} = scanBounds(Math.max(0,el.left || 0),el.width || 120,finalW);
          const safeTbTop = Math.max(0, el.top || 0);
          const safeTbW = Math.min(Math.max(24, finalW - safeTbLeft - 4), columnWidth);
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
              left: safeTbLeft,
              top: safeTbTop,
              width: safeTbW,
              height: el.height || el.fontSize * 1.2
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
          tb.sourceRegionId = el.sourceRegionId;
          tb.aieditoBoxBounds.paragraph=true;
          fitTextBox(tb, tb.aieditoBoxBounds, {width: finalW, height: finalH});
          layers.push(tb);
          primarySelected ??= tb;
        }
      }

      const index = canvas.getObjects().indexOf(imgObj);
      if (index < 0 || layers.length < 2) throw new Error("No separate layers found. Original kept.");
      // Map image pixels into the existing artboard, retaining all surrounding layers.
      const transform = fabric.util.multiplyTransformMatrices(imgObj.calcTransformMatrix(),
        [imgObj.width / finalW, 0, 0, imgObj.height / finalH, -imgObj.width / 2, -imgObj.height / 2]);
      const requestedLayer = layers.find(layer => layer.aieditoId === selectedId);
      const batch = Date.now();
      const graphics = [];
      for (const layer of layers) {
        const source = originalIds.get(layer.aieditoId);
        if (layer.type !== "textbox" && layer.aieditoRole !== "background") {
          const {id,name,type,left,top,width,height,fill,src} = source;
          layer.set({aieditoRole:"object",padding:1,cornerSize:6,transparentCorners:false});
          graphics.push({id,name,type,left,top,width,height,fill,previewSrc:src,
            isExtracted:true,extractedLayerId:batch+"-"+id});
        }
        layer.aieditoId = batch + "-" + layer.aieditoId;
        fabric.util.addTransformToObject(layer, transform);
        layer.setCoords();
      }
      for (const layer of layers) {
        if (layer.sourceRegionId) mergeWordLayers(sourceBlocks.find(b=>b.id===layer.sourceRegionId),layer);
      }
      const restoringHistory=isHistoryActionRef.current;
      isHistoryActionRef.current=true;
      try {
        canvas.remove(imgObj);
        canvas.insertAt(index,...layers);
      } finally { isHistoryActionRef.current=restoringHistory; }
      setSaveStatus("unsaved");
      // Close the DOM text edit overlay since all layers are now real Fabric objects
      setIsTextEditMode(false);
      const textLayers = layers.filter(layer => layer.type === "textbox");
      const linked = textLayers.map((tb,i) => {
        const source = sourceBlocks.find(b => b.id === tb.sourceRegionId);
        tb.sourceRegionId ||= tb.aieditoId;
        return {...source, id:tb.sourceRegionId, text:tb.text, isEdited:true,
          roleLabel:source?.roleLabel || "Text " + (i+1), replacementTextboxId:tb.aieditoId};
      });
      scannedBlocksRef.current=[...scannedBlocksRef.current.filter(b=>b.isEdited && !linked.some(l=>l.id===b.id)),...linked];
      setDetectedTextBlocks(scannedBlocksRef.current);
      scanObjectsRef.current = graphics;
      setDetectedObjects(graphics);
      setHasTextEdits(true);

      setIsOutlineOpen(true);
      if (!selectedId) setActiveTab("layers");
      preparedLayersRef.current = null;
      canvas.setActiveObject(requestedLayer || primarySelected || layers[1]);

      canvas.renderAll();
      syncLayers();
      pushHistory();
      fitCanvasToScreen();

      setAiStatusMessage(
        `🎉 Created ${layers.length} layers. Select a layer to edit its color or position.`
      );
      setTimeout(() => setAiStatusMessage(""), 5000);
    } catch (err) {
      console.error("Decomposition error:", err);
      if (!preview) alert("Unable to decompose design: " + (err.message || "Server error"));
      setAiStatusMessage(preview ? "Object detection failed. Retry with Scan & Separate Layers." : "");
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
      setBgGradient(savedDesign.bgGradient || null);
      if (savedDesign.backgroundColor) setBackgroundColor(savedDesign.backgroundColor);
      if (typeof savedDesign.isTransparent === "boolean") setIsTransparent(savedDesign.isTransparent);
      if (savedDesign.brandKit) setBrandKit(savedDesign.brandKit);

      dimensionsRef.current = savedDims;
      setDimensions(savedDims);
      canvas.setDimensions(savedDims);

      // Loading a page emits object:added for every layer. Build one snapshot
      // after loading instead of serializing a growing canvas for each object.
      isHistoryActionRef.current=true;
      try { await canvas.loadFromJSON(savedDesign.canvasData); }
      finally { isHistoryActionRef.current=false; }
      if (fabricCanvasRef.current !== canvas) return;
      setReady(true);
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
      if (Array.isArray(ocrState?.regions) && (ocrState.regions.length || ocrState.objects?.length)) {
        scannedImageRef.current = canvas.getObjects().find(o=>o.type==="image") || null;
        setDetectedTextBlocks(ocrState.regions);
        setEditedWordIds(Array.isArray(ocrState.editedWordIds) ? ocrState.editedWordIds : []);
        const savedObjects = Array.isArray(ocrState.objects) ? ocrState.objects : [];
        setDetectedObjects(savedObjects.length || !scannedImageRef.current || !ocrState.regions.some(r=>!r.isEdited)
          ? savedObjects : detectClientVisualObjects(scannedImageRef.current.getElement(), ocrState.regions));
        setIsOutlineOpen(true);
        setIsTextEditMode(scannedImageRef.current?.aieditoType==="scan-background" || ocrState.regions.some(r=>!r.isEdited));
      }

      canvas.renderAll();
      syncLayers();
      pushHistory();
      fitCanvasToScreen(savedDims.width, savedDims.height);
    } catch (err) {
      console.error("Error loading saved design:", err);
      if (page) {
        alert("Unable to load this PDF page. Reopen the saved project.");
        return;
      }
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
      if(fabricCanvasRef.current!==canvas) return;
      const imgW = img.width || 1080;
      const imgH = img.height || 1080;

      const canvasW = imgW;
      const canvasH = imgH;

      dimensionsRef.current = {width:canvasW,height:canvasH};
      setDimensions(dimensionsRef.current);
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
      canvas.discardActiveObject();

      // Save pristine original image as same-origin data URL so Compare / Reset / Export never taint canvas
      pristineImageRef.current = { url: safeUrl, width: imgW, height: imgH };
      setPristineImageState({ url: safeUrl, width: imgW, height: imgH });
      latestInpaintedUrlRef.current = safeUrl;

      // If OCR text regions exist, populate detectedTextBlocks & detectedObjects
      original.current ??= {url:safeUrl,ocr:structuredClone(ocrData)};
      if (!location.state?.skipImageScan && !ocrData?.regions?.length && canvas.getObjects().includes(img)) {
        scannedImageRef.current = img;
        const graphics=Array.isArray(ocrData?.objects) ? ocrData.objects.map((obj,index)=>({
          ...obj,id:obj.id || "graphic-"+index,isExtracted:false,extractedLayerId:null
        })) : [];
        setDetectedObjects(mergeBoxes(graphics,detectBoxes(img)));
        setIsTextEditMode(true);
        setIsOutlineOpen(true);
        handleDecomposeDesign(img, [], true);
      } else if (Array.isArray(ocrData?.regions) && ocrData.regions.length) {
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
        scannedImageRef.current = img;
        setDetectedTextBlocks(blocks);
        setEditedWordIds([]);
        setDetectedObjects(mergeBoxes(mappedObjects,detectBoxes(img)));
        setIsTextEditMode(true);
        setIsOutlineOpen(true);
        // Auto-upgrade legacy/fragmented DB OCR scans when image is opened so all paragraphs & words load
        const isLegacyFragmented =
          !ocrData.ocrEngineV2 &&
          !ocrData.regions.some((r) => r.roleLabel && Array.isArray(r.words) && r.words.length > 0);
        if (isLegacyFragmented) {
          setAiStatusMessage("🔄 Upgrading scan to extract all paragraphs, words & objects...");
          setTimeout(() => handleGrabImageText(img), 250);
        } else if (canvas.getObjects().includes(img)) {
          handleDecomposeDesign(img, blocks, true);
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

  const scanBase = () => {
    const original = scannedImageRef.current;
    return fabricCanvasRef.current?.getObjects().includes(original) ? original : getActiveOrPrimaryImage();
  };

  // Lift just the badge and its symbol. The rest of the flattened image and edited text stay intact.
  const liftBadge = async (obj, badge) => {
    const canvas = fabricCanvasRef.current;
    const base = scanBase();
    if (!base || !canvas) return;
    const source = base.getElement();
    const children = detectedObjects.filter(item => !item.isExtracted && item.previewSrc &&
      item.left >= badge.left && item.top >= badge.top &&
      item.left+item.width <= badge.left+badge.width && item.top+item.height <= badge.top+badge.height);
    const icons = await Promise.all(children.map(item=>fabric.FabricImage.fromURL(item.previewSrc)));
    if (base.getElement() !== source || !canvas.getObjects().includes(base)) return;
    const patch = document.createElement("canvas");
    patch.width = source.naturalWidth || source.width;
    patch.height = source.naturalHeight || source.height;
    const ctx = patch.getContext("2d");
    ctx.drawImage(source,0,0);
    const cx=badge.left+badge.width/2, cy=badge.top+badge.height/2;
    const parent = detectedObjects.find(item=>item.type==="rect" && item.fill &&
      cx>=item.left && cy>=item.top && cx<item.left+item.width && cy<item.top+item.height);
    ctx.fillStyle = badge.backdrop || parent?.fill || "#" + Array.from(ctx.getImageData(
      Math.max(0,badge.left-2),cy,1,1).data.slice(0,3),v=>v.toString(16).padStart(2,"0")).join("");
    ctx.beginPath();
    ctx.ellipse(cx,cy,badge.width/2+.5,badge.height/2+.5,0,0,Math.PI*2);
    ctx.fill();
    const clean = new Image();
    clean.src = patch.toDataURL();
    await clean.decode();
    if (base.getElement() !== source || !canvas.getObjects().includes(base)) return;
    const circle = new fabric.Circle({radius:badge.width/2,fill:badge.fill,strokeWidth:0});
    const layers = [circle,...icons], items = [badge,...children];
    const matrix = fabric.util.multiplyTransformMatrices(base.calcTransformMatrix(),
      [base.width/patch.width,0,0,base.height/patch.height,-base.width/2,-base.height/2]);
    const ids = new Map();
    layers.forEach((layer,i)=>{
      const item = items[i];
      const id = "lift-"+Date.now()+"-"+item.id;
      ids.set(item.id,id);
      layer.set({originX:"left",originY:"top",left:item.left,top:item.top,
        scaleX:item.width/layer.width,scaleY:item.height/layer.height,
        aieditoRole:"object",aieditoName:item.name,aieditoId:id,
        padding:1,cornerSize:5,cornerStyle:"circle",transparentCorners:false});
      fabric.util.addTransformToObject(layer,matrix);
      layer.setCoords();
    });
    const prior = historyStackRef.current[historyPtrRef.current];
    if (prior) prior.detectedObjects = detectedObjects;
    const nextObjects = detectedObjects.map(item=>ids.has(item.id)
      ? {...item,isExtracted:true,extractedLayerId:ids.get(item.id)} : item);
    // Both layers and the cleaned base form one undo step.
    isHistoryActionRef.current = true;
    try {
      base.setElement(clean);
      latestInpaintedUrlRef.current = clean.src;
      canvas.insertAt(canvas.getObjects().indexOf(base)+1,...layers);
    } finally {
      isHistoryActionRef.current = false;
    }
    const chosen = layers[items.indexOf(obj)] || circle;
    canvas.setActiveObject(chosen);
    setSelectedObject(chosen);
    setDetectedObjects(nextObjects);
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
    historyStackRef.current[historyPtrRef.current].detectedObjects = nextObjects;
    setSaveStatus("unsaved");
    setAiStatusMessage(chosen.aieditoName + " selected. Change its color, move or resize it.");
    setTimeout(()=>setAiStatusMessage(""),2800);
  };

  // Extract a detected visual object into an independent editable canvas layer
  // A deconstructed graphic preview omits the letters printed on the original.
  // Select the colour region without removing or covering any canvas pixels.
  const readTextBackdrop = (obj,image) => {
    const canvas=fabricCanvasRef.current;
    if (!image?.visible || !canvas.getObjects().includes(image)) return false;
    const x=Math.max(0,Math.round(obj.left)), y=Math.max(0,Math.round(obj.top));
    const width=Math.min(image.width-x,Math.round(obj.width));
    const height=Math.min(image.height-y,Math.round(obj.height));
    if (width<=0 || height<=0) return false;
    const patch=document.createElement("canvas");
    const pad=7;
    const left=Math.max(0,x-pad), top=Math.max(0,y-pad);
    patch.width=Math.min(image.width-left,width+pad*2);
    patch.height=Math.min(image.height-top,height+pad*2);
    const ctx=patch.getContext("2d",{willReadFrequently:true});
    const source=image.getElement();
    ctx.drawImage(source,-left,-top);
    const box={x:x-left,y:y-top,width,height};
    const color=obj.backdropColor || backdropColor(ctx.getImageData(box.x,box.y,width,height));
    if (!color) return false;
    const area=fitBackdrop(ctx.getImageData(0,0,patch.width,patch.height),box,color);
    const pixels=ctx.getImageData(area.x,area.y,area.width,area.height);
    return {pixels,color,source,area:{...area,x:left+area.x,y:top+area.y}};
  };

  const selectTextBackdrop = (obj,canvas) => {
    const image=scannedImageRef.current;
    const sample=readTextBackdrop(obj,image);
    if (!sample) return false;
    const {pixels,color,source,area}=sample;
    canvas.discardActiveObject();
    canvas.requestRenderAll();
    setTextBackdrop({id:obj.id,image,source,pixels,x:area.x,y:area.y,
      width:area.width,height:area.height,original:color,color,current:source});
    setIsTextEditMode(true);
    return true;
  };

  const bandColors=React.useMemo(()=>{
    const colors=new Map();
    for (const obj of scanBands) {
      const color=obj.backdropColor || readTextBackdrop(obj,scannedImageRef.current)?.color;
      if (color) colors.set(obj.id,color);
    }
    return colors;
  },[scanBands]);

  const changeBandColor = (obj,color) => {
    if(draftRef.current) finishDraft(true);
    const image=scannedImageRef.current;
    if(textBackdrop?.id===obj.id && textBackdrop.current===image?.getElement()) {
      changeTextBackdrop(color);
      return;
    }
    const sample=readTextBackdrop(obj,image);
    if (!sample) return;
    const {pixels,source,area}=sample;
    changeTextBackdrop(color,{...area,id:obj.id,image,pixels,source,current:source,original:sample.color});
  };

  const changeTextBackdrop = (color,selection=textBackdrop) => {
    const canvas=fabricCanvasRef.current;
    const {id,image,source,x,y,width,height,pixels,original}=selection;
    if (image!==scannedImageRef.current || !canvas?.getObjects().includes(image)) return;
    if (image.getElement()!==selection.current) { setTextBackdrop(null); return; }
    const layer=document.createElement("canvas");
    layer.width=image.width;
    layer.height=image.height;
    const ctx=layer.getContext("2d");
    ctx.drawImage(source,0,0);
    if (color!==original) {
      const result=ctx.createImageData(width,height);
      paintBackdrop(pixels.data,result.data,original,color);
      ctx.putImageData(result,x,y);
    }
    // Rebuilt lines already have real glyphs. Only update the glyphs inside
    // this band when a light colour needs dark ink (or vice versa).
    const inverse=fabric.util.invertTransform(image.calcTransformMatrix());
    for (const tb of canvas.getObjects()) {
      if (!tb.isReplacementText || tb.type!=="textbox" || !tb.visible) continue;
      const transform=tb.calcTransformMatrix();
      let top=-tb.height/2, index=0;
      for (let row=0;row<tb.textLines.length;row++) {
        const lineHeight=tb.getHeightOfLine(row);
        tb.getLineWidth(row);
        const glyphs=tb.__charBounds[row];
        const start=-tb.width/2+tb._getLineLeftOffset(row);
        for (let i=0;i<tb._textLines[row].length;i++) {
          const glyph=glyphs[i];
          const point=new fabric.Point(start+glyph.left+glyph.width/2,top+lineHeight/2)
            .transform(transform).transform(inverse);
          const px=point.x+image.width/2, py=point.y+image.height/2;
          if(px>=x && px<x+width && py>=y && py<y+height)
            tb.setSelectionStyles({fill:inkFor(color)},index+i,index+i+1);
        }
        top+=lineHeight;
        index+=tb._textLines[row].length+tb.missingNewlineOffset(row);
      }
    }
    image.setElement(layer);
    latestInpaintedUrlRef.current=layer.toDataURL();
    preparedLayersRef.current=null;
    const updated=scanObjectsRef.current.map(o=>o.id===id ? {...o,backdropColor:color} : o);
    scanObjectsRef.current=updated;
    setDetectedObjects(updated);
    setTextBackdrop({...selection,color,current:layer});
    canvas.requestRenderAll();
    pushHistory();
    setSaveStatus("unsaved");
  };

  // Sample the page plus the movable boxes, without sampling the letters.
  const refreshBoxContrast = canvas => {
    const image=scannedImageRef.current;
    if(!image || !canvas?.getObjects().includes(image)) return;
    const layers=canvas.getObjects();
    const text=layers.filter(tb=>tb.type==="textbox" && tb.aieditoBoxBounds?.autoContrast);
    if(!text.length) return;
    const page=document.createElement("canvas");
    page.width=image.width;
    page.height=image.height;
    const ctx=page.getContext("2d");
    ctx.drawImage(image.getElement(),0,0);
    ctx.translate(image.width/2,image.height/2);
    ctx.transform(...fabric.util.invertTransform(image.calcTransformMatrix()));
    for(const shape of layers) {
      if(shape.aieditoType!=="background-box" || !shape.visible) continue;
      ctx.save();
      ctx.transform(...shape.calcTransformMatrix());
      ctx.fillStyle=shape.fill;
      ctx.globalAlpha=shape.opacity;
      ctx.fillRect(-shape.width/2,-shape.height/2,shape.width,shape.height);
      ctx.restore();
    }
    const pixels=ctx.getImageData(0,0,page.width,page.height);
    for(const tb of text) matchScanInk(tb,image,pixels);
  };

  const separateBox = (obj,canvas) => {
    const image=scannedImageRef.current;
    if(!image?.visible || image.angle || image.flipX || image.flipY || image.hasCrop() ||
        image.filters?.length || !canvas.getObjects().includes(image)) return false;
    const sample=readTextBackdrop(obj,image);
    if(!sample) return false;
    const {area,color,source}=sample;
    const {left,top}=getObjectTopLeft(image);
    const sx=image.scaleX,sy=image.scaleY;
    const clean=document.createElement("canvas");
    clean.width=image.width;
    clean.height=image.height;
    const ctx=clean.getContext("2d");
    ctx.drawImage(source,0,0);
    const pixels=ctx.getImageData(0,0,clean.width,clean.height);
    const blocks=scannedBlocksRef.current;
    const touched=blocks.filter(b=>(b.lines?.length ? b.lines : [b]).some(line=>intersectsBox(line,obj)));
    if(touched.some(b=>!b.isEdited && b.wordEdits)) return false;
    // Remove the fill before sampling line margins so they cannot spread the old colour.
    eraseBox(pixels,area);
    const rowsByBlock=new Map(touched.map(block=>[block.id,reviewLines([block])]));
    const lines=[...rowsByBlock.values()].flat().filter(line=>intersectsBox(line,obj));
    const textLayers=lines.map(line=>layoutScanLine(line,pixels,image,canvas,left,top,sx,sy));
    const updated=blocks.flatMap(block=>{
      const rows=rowsByBlock.get(block.id);
      if(!rows?.length) return [block];
      return rows.map(line=>lines.includes(line)
        ? {...line,isEdited:true,replacementTextboxId:"tb-"+line.id}
        : {...line,isEdited:false});
    });
    ctx.putImageData(pixels,0,0);
    const id="box-layer-"+Date.now();
    const shape=new fabric.Rect({
      left:left+area.x*sx,top:top+area.y*sy,originX:"left",originY:"top",
      width:area.width*sx,height:area.height*sy,strokeWidth:0,fill:color,
      aieditoRole:"object",aieditoType:"background-box",aieditoName:obj.name || "Rectangle",
      aieditoId:id,cornerSize:8,transparentCorners:false
    });
    const objects=scanObjectsRef.current.map(item=>item.id===obj.id
      ? {...item,type:"rect",fill:color,previewSrc:null,isExtracted:true,extractedLayerId:id} : item);
    const previous=isHistoryActionRef.current;
    pushHistory();
    isHistoryActionRef.current=true;
    try {
      canvas.discardActiveObject();
      image.setElement(clean);
      latestInpaintedUrlRef.current=clean.toDataURL();
      preparedLayersRef.current=null;
      canvas.insertAt(canvas.getObjects().indexOf(image)+1,shape);
      if(textLayers.length) canvas.add(...textLayers);
      for(const tb of canvas.getObjects()) {
        if(tb.aieditoBoxBounds && (textLayers.includes(tb) || touched.some(b=>b.id===tb.sourceRegionId)))
          tb.aieditoBoxBounds.autoContrast=true;
      }
      scannedBlocksRef.current=updated;
      setDetectedTextBlocks(updated);
      scanObjectsRef.current=objects;
      setDetectedObjects(objects);
      if(textLayers.length) setHasTextEdits(true);
      canvas.setActiveObject(shape);
      setSelectedObject(shape);
      setMovingLayer(true);
      setIsTextEditMode(true);
      setSaveStatus("unsaved");
    } finally { isHistoryActionRef.current=previous; }
    refreshBoxContrast(canvas);
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
    return true;
  };

  const handleEditDetectedObject = async (obj, separate=false) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !obj) return;

    setMovingLayer(false);
    if (draftRef.current) finishDraft(true);
    if (!separate && textBackdrop?.id===obj.id && textBackdrop.image===scannedImageRef.current &&
        textBackdrop.current===textBackdrop.image.getElement()) return;
    setTextBackdrop(null);
    if (!obj.isExtracted) {
      const band=obj.backdropColor || isTextBackdrop(obj,scannedBlocksRef.current);
      if ((band || obj.flatBox || (obj.type==="rect" && !obj.radius && !obj.stroke)) &&
          separateBox(obj,canvas)) return;
      if (!separate && band && selectTextBackdrop(obj,canvas)) return;
    }
    if (obj.isExtracted && obj.extractedLayerId) {
      const existingLayer = canvas
        .getObjects()
        .find((o) => o.aieditoId === obj.extractedLayerId || o.id === obj.extractedLayerId);
      if (existingLayer) {
        if (isTextEditMode) setMovingLayer(true);
        canvas.setActiveObject(existingLayer);
        canvas.renderAll();
        setSelectedObject(existingLayer);
        return;
      }
    }

    const badge = detectedObjects.find(item=>item.type==="circle" && item.fill && !item.isExtracted &&
      (item.id===obj.id || (obj.previewSrc && obj.left>=item.left && obj.top>=item.top &&
        obj.left+obj.width<=item.left+item.width && obj.top+obj.height<=item.top+item.height)));
    if (badge) {
      setAiStatusMessage("Selecting " + obj.name + "...");
      try { await liftBadge(obj,badge); }
      catch { setAiStatusMessage("Could not select this icon. Try scanning again."); }
      return;
    }
    if (obj.prepared && preparedLayersRef.current?.image===scanBase()) {
      return handleDecomposeDesign(scanBase(), null, false, obj.id);
    }
    const imgObj = scanBase();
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
      if (obj.prepared && obj.previewSrc) {
        // Mask the symbol silhouette only, leaving text in transparent corners intact.
        const symbol = new Image();
        symbol.src = obj.previewSrc;
        await symbol.decode();
        mctx.clearRect(0,0,natW,natH);
        mctx.drawImage(symbol,obj.left,obj.top,obj.width,obj.height);
        mctx.globalCompositeOperation = "source-in";
        mctx.fillRect(0,0,natW,natH);
        mctx.globalCompositeOperation = "destination-over";
        mctx.fillStyle = "#000";
        mctx.fillRect(0,0,natW,natH);
      }
      const maskDataUrl = maskCanvas.toDataURL("image/png");

      const token = localStorage.getItem("aieditoToken");
      const res = await fetch(`${API_BASE_URL}/api/image-ai/extract-layer`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? {Authorization: "Bearer " + token} : {})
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

      const layerSrc = obj.previewSrc || json.layerImageUrl;
      const layerImg = await fabric.FabricImage.fromURL(layerSrc, { crossOrigin: "anonymous" });
      if (json.cleanedBaseImageUrl) {
        const savedFilters = imgObj.aieditoFilterValues;
        await imgObj.setSrc(json.cleanedBaseImageUrl, { crossOrigin: "anonymous" });
        if (savedFilters) applyFilterValuesToImage(imgObj, savedFilters);
        latestInpaintedUrlRef.current = json.cleanedBaseImageUrl;
      }

      const scaleX = imgObj.scaleX || 1;
      const scaleY = imgObj.scaleY || 1;
      const { left: imgLeft, top: imgTop } = getObjectTopLeft(imgObj);
      const layerId = `extracted-obj-${Date.now()}`;
      const bounds = obj.previewSrc ? obj : json.bounds || obj;
      const natLW = layerImg.width || obj.width || 60;
      const natLH = layerImg.height || obj.height || 60;

      layerImg.set({
        originX: "left",
        originY: "top",
        left: Math.max(0, Math.min(dimensions.width - 8, imgLeft + bounds.left * scaleX)),
        top: Math.max(0, Math.min(dimensions.height - 8, imgTop + bounds.top * scaleY)),
        scaleX: (bounds.width * scaleX) / natLW,
        scaleY: (bounds.height * scaleY) / natLH,
        selectable: true,
        cornerColor: "#ffffff",
        cornerStrokeColor: "#10b981",
        borderColor: "#10b981",
        cornerSize: 10,
        cornerStyle: "circle",
        borderScaleFactor: 2,
        transparentCorners: false,
        aieditoId: layerId,
        aieditoRole: "object",
        aieditoName: obj.name || "Extracted Object"
      });
      layerImg.setCoords();
      const updated=scanObjectsRef.current.map(o=>o.id===obj.id
        ? {...o,isExtracted:true,extractedLayerId:layerId} : o);
      scanObjectsRef.current=updated;
      setDetectedObjects(updated);
      canvas.add(layerImg);
      canvas.setActiveObject(layerImg);
      if(isTextEditMode) setMovingLayer(true);
      canvas.renderAll();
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

      if (mode === "upload" && !canvas.getObjects().length) {
        const size = { width: img.width, height: img.height };
        dimensionsRef.current = size;
        setDimensions(size);
        canvas.setDimensions(size);
        img.set({ originX: "left", originY: "top", left: 0, top: 0, aieditoName: name });
        canvas.add(img);
        fitCanvasToScreen(size.width, size.height);
      } else if (mode === "background") {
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

        const previous=isHistoryActionRef.current;
        isHistoryActionRef.current=true;
        try {
          img.aieditoId=targetToReplace.aieditoId;
          canvas.remove(targetToReplace);
          canvas.insertAt(Math.max(0,idx),img);
        } finally { isHistoryActionRef.current=previous; }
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

      if(!project && !original.current && !initialImageUrl && mode!=="replace") {
        original.current={layout:JSON.stringify({
          dimensions:{width:canvas.width,height:canvas.height},
          canvasData:canvas.toObject(["aieditoId","aieditoRole","aieditoName","selectable","evented"])
        })};
      }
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
        mode: "upload"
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
          { id: Date.now(), name: file.name, size:file.size, url: dataUrl },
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
  const swapShape = () => {
    const canvas = fabricCanvasRef.current;
    const current = canvas?.getActiveObject();
    if (!current || !["circle","rect"].includes(current.type)) return;
    const index = canvas.getObjects().indexOf(current);
    const {width,height} = current;
    const props = {
      originX:current.originX,originY:current.originY,left:current.left,top:current.top,
      fill:current.fill,stroke:current.stroke,strokeWidth:current.strokeWidth,
      opacity:current.opacity,angle:current.angle,scaleX:current.scaleX,scaleY:current.scaleY,
      aieditoId:current.aieditoId,aieditoRole:current.aieditoRole
    };
    const next = current.type === "circle"
      ? new fabric.Rect({...props,width,height,aieditoName:"Rectangle"})
      : new fabric.Circle({...props,radius:width/2,scaleY:current.scaleY*height/width,aieditoName:"Circle"});
    isHistoryActionRef.current=true;
    try { canvas.remove(current); canvas.insertAt(index,next); }
    finally { isHistoryActionRef.current=false; }
    canvas.setActiveObject(next);
    next.setCoords();
    setDetectedObjects(prev=>prev.map(o=>o.extractedLayerId && o.extractedLayerId===next.aieditoId
      ? {...o,type:next.type,name:next.aieditoName} : o));
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
  };

  const handleUpdateProperty = (propName, value) => {
    const canvas = fabricCanvasRef.current;
    const active = canvas?.getActiveObject();
    if (!active) return;
    if (draftRef.current && draftRef.current.tb!==active) draftRef.current.commit();

    if (draftRef.current && ["left","top","scaledWidth","scaledHeight","angle"].includes(propName)) {
      draftRef.current.changed=true;
      draftRef.current.show?.();
    }
    const range = styleRange.current;
    if (range?.tb === active && ["fontWeight","fontFamily","fontStyle","underline","linethrough","fill","fontSize"].includes(propName)) {
      if (range.end <= range.start) return;
      active.setSelectionStyles({[propName]:value}, range.start, range.end);
      active.set("dirty",true);
      active.initDimensions();
      if (active.aieditoBoxBounds) applyFontFitAfterSave(active,active.aieditoBoxBounds);
      active.setCoords();
      if (draftRef.current) {
        draftRef.current.changed = true;
        draftRef.current.show?.();
        recordDraft(draftRef.current);
      }
      canvas.requestRenderAll();
      setOverlaySyncTick(t=>t+1);
      if (!draftRef.current) { pushHistory(); setSaveStatus("unsaved"); }
      return;
    }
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

    if (active.aieditoBoxBounds && ["fontSize","fontFamily","fontStyle","fontWeight","lineHeight","charSpacing","text"].includes(propName)) {
      if (propName === "fontSize") active.aieditoBoxBounds.preferredSize = Number(value);
      applyFontFitAfterSave(active, active.aieditoBoxBounds);
    }
    if (propName === "fill" && active.aieditoRole === "object") {
      if(active.aieditoType==="background-box") refreshBoxContrast(canvas);
      const updated = scanObjectsRef.current.map(item=>item.extractedLayerId===active.aieditoId
        ? {...item,fill:value} : item);
      scanObjectsRef.current = updated;
      setDetectedObjects(updated);
    }
    if (draftRef.current) {
      draftRef.current.changed=true;
      recordDraft(draftRef.current);
    } else pushHistory();
    active.setCoords();
    canvas.renderAll();
    setSelectedObject(active);
    setOverlaySyncTick((t) => t + 1);
    setSaveStatus("unsaved");
  };

  const textControls = () => {
    const r = styleRange.current;
    if (!selectedObject || r?.tb !== selectedObject || r.end <= r.start) return selectedObject;
    const style = selectedObject.getSelectionStyles(r.start,r.start+1)[0];
    return Object.assign(Object.create(selectedObject),style);
  };

  const handleDeleteSelected = (targetObj = null) => {
    const canvas = fabricCanvasRef.current;
    const target = targetObj && canvas?.getObjects().includes(targetObj) ? targetObj : canvas?.getActiveObject();
    if (!canvas || !target || !target.selectable) return;
    if(target.sourceRegionId) {
      scannedBlocksRef.current=scannedBlocksRef.current.filter(b=>b.id!==target.sourceRegionId);
      setDetectedTextBlocks(scannedBlocksRef.current);
    }
    if(target.aieditoId) {
      const updated=scanObjectsRef.current.filter(o=>o.extractedLayerId!==target.aieditoId);
      scanObjectsRef.current=updated;
      setDetectedObjects(updated);
    }
    const previous=isHistoryActionRef.current;
    isHistoryActionRef.current=true;
    try {
      canvas.remove(target);
      if(target.aieditoType==="background-box") refreshBoxContrast(canvas);
    } finally { isHistoryActionRef.current=previous; }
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
    const nextTint = filterValues?.tintAmount || (getActiveOrPrimaryImage()?.aieditoRole === "object" ? 1 : 0.7);
    const updated = { ...filterValues, tintColor: hex, tintAmount: nextTint };
    setFilterValues(updated);
    applyFiltersToActiveImage(updated);
    if (getActiveOrPrimaryImage()?.aieditoRole === "object") pushHistory();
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

  // Keep photo backgrounds available in Layers when switching to a solid or transparent canvas.
  const changePageColor = color => {
    setTextBackdrop(null);
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    if (draftRef.current) commitMovableLayer();
    const base = scannedImageRef.current;
    if (canvas.getObjects().includes(base) && base.visible && base.aieditoRole !== "background") {
      const source = base.getElement();
      if (source !== clearedSource.current) {
        try {
          const layer = document.createElement("canvas");
          layer.width = source.naturalWidth || source.width;
          layer.height = source.naturalHeight || source.height;
          const ctx = layer.getContext("2d");
          ctx.drawImage(source,0,0);
          const pixels = ctx.getImageData(0,0,layer.width,layer.height);
          if (clearEdgeColor(pixels)) {
            ctx.putImageData(pixels,0,0);
            base.setElement(layer);
            clearedSource.current = layer;
            latestInpaintedUrlRef.current = layer.toDataURL();
          }
        } catch {
          setAiStatusMessage("Unable to separate background. Try Remove BG.");
          return;
        }
      }
    }
    setBgGradient(null);
    setIsTransparent(false);
    setBackgroundColor(color);
    canvas.backgroundColor = color;
    hidePhotoBackground();
  };
  const clearedSource = useRef(null);

  const hidePhotoBackground = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    for (const obj of canvas.getObjects()) {
      if (obj.aieditoRole !== "background" || !obj.visible) continue;
      if (canvas.getActiveObject() === obj) canvas.discardActiveObject();
      obj.set("visible", false);
    }
    canvas.requestRenderAll();
    syncLayers();
    pushHistory();
    setSaveStatus("unsaved");
  };

  const handleToggleLayerVisibility = (obj) => {
    obj.set("visible", obj.visible === false);
    if(obj.aieditoType==="background-box") refreshBoxContrast(fabricCanvasRef.current);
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
        aieditoRole: "object",
        aieditoId: "manual-"+Date.now(),
        aieditoName: "Extracted Object"
      });

      const savedFilters = targetImg.aieditoFilterValues;
      const idx = canvas.getObjects().indexOf(targetImg);
      if(scannedImageRef.current===targetImg) {
        scannedImageRef.current=cleanedBase;
        preparedLayersRef.current=null;
        setDetectedTextBlocks(prev=>[...prev]);
      }
      const objects=[...scanObjectsRef.current,{id:extractedLayer.aieditoId,name:"Extracted Object",
        type:"image",left:data.bounds?.left || 0,top:data.bounds?.top || 0,
        width:extractedLayer.width,height:extractedLayer.height,previewSrc:data.layerImageUrl,
        isExtracted:true,extractedLayerId:extractedLayer.aieditoId}];
      scanObjectsRef.current=objects;
      setDetectedObjects(objects);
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
  const capturePage = () => {
    if (!project || !ready) return;
    if (draftRef.current) finishDraft(true);
    project.title = title;
    project.pdfPages[index] = snapshot(page,fabricCanvasRef.current);
  };

  const handleSaveDesign = async () => {
    if (!ready) return;
    if (draftRef.current) finishDraft(true);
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
        originalUpload: original.current?.layout ? original.current : undefined,
        originalOcr: original.current?.ocr,
        title: brandedName(title),
        dimensions: dimensions,
        backgroundColor: backgroundColor,
        bgGradient,
        isTransparent: isTransparent,
        brandKit: brandKit,
        canvasData: canvas.toObject([
          "aieditoId",
          "customType", "selectable", "evented",
          "aieditoType",
          "aieditoName",
          "aieditoRole",
          "aieditoBoxBounds",
          "aieditoFilterValues",
          "aieditoIsWord",
          "perPixelTargetFind",
          "isReplacementText",
          "sourceRegionId"
        ]),
        ocrState: {
          text: scannedBlocksRef.current.map((b) => b.text).join("\n\n"),
          regions: scannedBlocksRef.current,
          objects: scanObjectsRef.current,
          editedWordIds: editedWordIds,
          ocrEngineV2: true
        }
      };

      capturePage();
      const jsonString = JSON.stringify(project || designPayload);
      if (project && new Blob([jsonString]).size>20000000) throw Error("Project exceeds 20 MB. Reduce image sizes before saving.");

      if (documentId) {
        // Update existing document
        const res = await fetch(`${API_BASE_URL}/api/documents/${documentId}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...(token ? {Authorization: `Bearer ${token}`} : {})
          },
          credentials: "include",
          body: JSON.stringify({
            fileName: brandedName(title),
            content: jsonString,
            extractedText: project ? undefined : JSON.stringify(designPayload.ocrState)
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
            ...(token ? {Authorization: `Bearer ${token}`} : {})
          },
          credentials: "include",
          body: JSON.stringify({
            fileName: brandedName(title),
            content: jsonString
          })
        });
        const data = await res.json();
        if (!res.ok || !data.success || !data.document?.id) throw new Error(data.message || "Save failed");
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
      if (!checking && !draftRef.current && saveStatus === "unsaved") {
        handleSaveDesign();
      }
    }, 45000);
    return () => clearInterval(interval);
  }, [checking, saveStatus, title, dimensions, backgroundColor, bgGradient, isTransparent]);

  // ============================================================
  // 12. HIGH-RESOLUTION EXPORT ENGINE (PNG, JPG, SVG, PDF, DOCX)
  // ============================================================
  const handleExecuteExport = async ({ format, quality, transparent }) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const exportMultiplier = Number(quality) || 1;
    const sanitizedTitle = brandedName(title,true);

    if (format === "png" || format === "jpg") {
      const originalBg = canvas.backgroundColor;
      if (transparent && format === "png") {
        canvas.backgroundColor = "transparent";
      }

      let dataUrl;
      try {
        dataUrl = renderExport(canvas,exportMultiplier).toDataURL(format === "jpg" ? "image/jpeg" : "image/png", .95);
      } finally {
        canvas.backgroundColor = originalBg;
        canvas.requestRenderAll();
      }

      // Trigger browser download
      const link = document.createElement("a");
      link.download = `${sanitizedTitle}_${dimensions.width * exportMultiplier}x${dimensions.height * exportMultiplier}.${format}`;
      link.href = dataUrl;
      link.click();
    } else if (format === "svg" || format === "docx") {
      let blob;
      if (format === "svg") {
        blob = new Blob([brandedSvg(canvas.toSVG(),canvas.width,canvas.height)], {type:"image/svg+xml;charset=utf-8"});
      } else {
        const page = renderExport(canvas,2);
        const png = await new Promise(resolve=>page.toBlob(resolve,"image/png"));
        if (!png) throw new Error("Could not render Word page.");
        blob = new Blob([designDocx(new Uint8Array(await png.arrayBuffer()),page.width,page.height)],
          {type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.download = sanitizedTitle + "." + format;
      link.href = url;
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    } else if (format === "pdf") {
      if (project) {
        if (!ready) return;
        capturePage();
        try {
          const output = await exportPdf(project.pdfPages);
          await output.save(sanitizedTitle+".pdf",{returnPromise:true});
        } catch { alert("Unable to export every page. Check the project images and retry."); }
        return;
      }
      const {width,height} = canvas;
      const pdf = new jsPDF({unit:"pt",format:[width,height],orientation:width>height?"landscape":"portrait"});
      pdf.addImage(renderExport(canvas,2),"PNG",0,0,width,height);
      await pdf.save(sanitizedTitle+".pdf",{returnPromise:true});
    }
  };

  // ============================================================
  // 13. RENDER CANVA-STYLE SaaS LAYOUT
  // ============================================================
  return (
    <div className="canva-editor-workspace">
      {checking && <SaveProof canvas={fabricCanvasRef.current} project={project} index={index}
        onChange={tb=>{
          if(tb.sourceRegionId) {
            scannedBlocksRef.current=scannedBlocksRef.current.map(b=>b.id===tb.sourceRegionId ? {...b,text:tb.text}:b);
            setDetectedTextBlocks(scannedBlocksRef.current);
          }
          tb.canvas.fire("object:modified",{target:tb});
        }}
        onClose={()=>setChecking(false)} onSave={()=>{setChecking(false);handleSaveDesign();}}/>}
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
        onRefresh={refresh}
        onSave={()=>{
          if(!ready) return;
          if(draftRef.current) finishDraft(true);
          fabricCanvasRef.current?.getActiveObject()?.exitEditing?.();
          setChecking(true);
        }}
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
        {!project && <LeftContentOutline
          isOpen={isOutlineOpen}
          onToggleOpen={() => setIsOutlineOpen((v) => !v)}
          detectedTextBlocks={draftRef.current ? detectedTextBlocks.map(b=>b.id===draftRef.current.block.id
            ? draftBlock(draftRef.current) : b) : detectedTextBlocks}
          detectedObjects={detectedObjects}
          hoveredBlockId={hoveredBlockId}
          hoveredObjectId={hoveredObjectId}
          onHoverBlock={setHoveredBlockId}
          onHoverObject={setHoveredObjectId}
          onEditBlock={handleSelectOrEditBlock}
          editingSectionId={draftRef.current?.section ? draftRef.current.block.id : null}
          onSectionChange={text=>setEditingTextModal(prev=>prev && {...prev,text})}
          onSectionSelect={selectDraftText}
          onEditObject={handleEditDetectedObject}
          bandColors={bandColors}
          onBandColor={changeBandColor}
          onSeparateObject={obj=>handleEditDetectedObject(obj,true)}
          onRemoveObject={obj=>{
            const layer=fabricCanvasRef.current?.getObjects().find(o=>o.aieditoId===obj.extractedLayerId);
            if(layer) handleDeleteSelected(layer);
          }}
          onScanImage={() => handleGrabImageText(scanBase(), true)}
          isProcessingAI={isProcessingAI}
          hasCanvasImage={layersList.some((o) => o.type === "image" || o.type === "fabricImage")}
        />}

        {/* 3. MAIN WHITE CANVAS STAGE & CONTEXTUAL PROPERTIES */}
        <main className="canva-canvas-viewport">
          {/* Contextual Object Properties Bar */}
          <PropertiesBar
            selectedObject={textControls()}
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
            onChangeCanvasBg={changePageColor}
            onQuickAddText={handleAddText}
            onSwapShape={swapShape}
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

          {!editingTextModal && inlineEdit && renderSuggestions(inlineEdit.text, inlineEdit.caret, inlineEdit.tb)}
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
                        applyFontFitAfterSave(selectedObject, selectedObject.aieditoBoxBounds);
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
                <button type="button" className="action-pill-btn" onClick={toggleMove}>{movingLayer ? "Resume editing" : "Move / Resize"}</button>
                {textBackdrop && <>
                  <label className="scan-color">Text background<input type="color" value={textBackdrop.color}
                    onChange={e=>changeTextBackdrop(e.target.value)} /></label>
                  <button type="button" className="action-pill-btn" onClick={()=>setTextBackdrop(null)}>Close color</button>
                </>}
                <label className="scan-color">Background<input type="color" value={backgroundColor} onChange={e=>changePageColor(e.target.value)} /></label>
                {selectedObject?.aieditoRole==="object" && <label className="scan-color">Object color<input type="color"
                  value={selectedObject.type==="image" ? filterValues.tintColor : selectedObject.fill || "#000000"}
                  onChange={e=>selectedObject.type==="image" ? handleChangeSelectedImageColor(e.target.value) : handleUpdateProperty("fill",e.target.value)} /></label>}
                {detectedTextBlocks.some(b=>!b.isEdited && !b.wordEdits) &&
                  <button type="button" className="action-pill-btn primary" onClick={startLineReview}>Clear text &amp; fix edges</button>}
                <span className="detection-count">
                  {detectedTextBlocks.filter(b=>b.isEdited).length} of {detectedTextBlocks.length} text blocks ready
                </span>
              </div>
              <div className="detection-actions">
                <button type="button" className="action-pill-btn" disabled={isProcessingAI}
                  onClick={() => {
                    if (draftRef.current) finishDraft(true);
                    setMovingLayer(false);
                    setCanvasSelectionMode(canvasSelectionMode === "region" ? "words" : "region");
                  }}>
                  {canvasSelectionMode === "region" ? "Cancel selection" : "Select area"}
                </button>
                <div className="selection-mode-toggle" title="Switch canvas selection between individual Words and grouped Sections">
                  <button
                    type="button"
                    className={`mode-chip-btn ${canvasSelectionMode === "words" ? "active" : ""}`}
                    onClick={() => {setMovingLayer(false); setCanvasSelectionMode("words")}}
                  >
                    Words / drag to select
                  </button>
                  <button
                    type="button"
                    className={`mode-chip-btn ${canvasSelectionMode === "sections" ? "active" : ""}`}
                    onClick={() => {setMovingLayer(false); setCanvasSelectionMode("sections")}}
                  >
                    Sections
                  </button>
                </div>
                <button
                  type="button"
                  className="action-pill-btn primary"
                  onClick={() => handleDecomposeDesign(scanBase())}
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
                  onClick={() => {setMovingLayer(false); setIsTextEditMode(false)}}
                  title="Close Selection Mode"
                >
                  ✕ Done
                </button>
              </div>
            </div>
          )}

          {/* Interactive Fabric Canvas Stage */}
          <div className="canvas-centering-wrapper" ref={canvasContainerRef}>
            <div
              className="canvas-zoom-sizer"
              style={{
                width: `${dimensions.width * zoom}px`,
                height: `${dimensions.height * zoom}px`,
                margin: "auto",
                flexShrink: 0,
                position: "relative"
              }}
            >
            <div
              onClickCapture={event=>{
                // Touch browsers can retarget the trailing click to the new
                // edit button placed under the finger by pointerup.
                if (selectionPointer.current!==null && event.detail>0) {
                  event.preventDefault();
                  event.stopPropagation();
                  selectionPointer.current=null;
                }
              }}
              onPointerDownCapture={beginLayerSelection}
              onPointerUpCapture={endLayerSelection}
              onPointerCancelCapture={endLayerSelection}
              onMouseDownCapture={prepareParagraphDrag}
              onTouchStartCapture={event=>{
                // Fabric also listens to touchstart. A text pointer already
                // captured above must not start a second canvas gesture.
                if (layerDrag.current) event.stopPropagation();
                else prepareParagraphDrag(event);
              }}
              className={`canvas-paper-frame ${zoom > 1.15 && detectedTextBlocks.length ? "enlarged-scan" : ""} ${isTransparent ? "transparent-grid-bg" : ""}`}
              style={{
                width: `${dimensions.width}px`,
                height: `${dimensions.height}px`,
                transform: `scale(${zoom})`,
                transformOrigin: "top left",
                position: "absolute", left: 0, top: 0
              }}
            >
              <canvas ref={canvasElementRef} />
              {!editingTextModal && inlineEdit && <LiveProof {...inlineEdit} zoom={zoom}/>}
              {draftRef.current?.tb.visible && !draftRef.current.tb.isEditing && <button type="button" className="direct-text-target" title="Type on image" aria-label="Type on image" onClick={editOnImage} style={draftRef.current.tb.getBoundingRect()} />}
              {!isComparingOriginal && !(movingLayer && isTextEditMode) && renderEditMarks()}

              {isTextEditMode && !movingLayer && !isComparingOriginal && !isMaskingMode && activeTab!=="inpaint" &&
                <ScanProofMarks image={scannedImageRef.current} canvas={fabricCanvasRef.current}
                  blocks={detectedTextBlocks} words={scanWords} issues={scanIssues}
                  draft={draftRef.current} zoom={zoom} onSelect={openScanCorrection} />}

              {/* Interactive In-Image Text & Object Bounding Box Overlays (suppressed during Brush/Lasso painting) */}
              {!isComparingOriginal &&
                !isMaskingMode &&
                activeTab !== "inpaint" &&
                !(movingLayer && isTextEditMode) && (isTextEditMode || (isOutlineOpen && detectedObjects.some((o) => !o.isExtracted))) && (
                <div className="canvas-interactive-text-overlay" data-sync={overlaySyncTick}>
                  {isTextEditMode &&
                    (canvasSelectionMode === "words"
                      ? scanWords.filter((w) => !(draftRef.current?.tb.visible && !draftRef.current.target && (draftRef.current.block.id===w.parentBlockId || draftRef.current.merged?.includes(w.parentBlockId))) && !editedWordIds.includes(w.id) && !detectedTextBlocks.some(b=>w.id in (b.wordEdits || {})) && w.id!==draftRef.current?.target?.id)
                      : detectedTextBlocks.filter((block) => !block.isEdited && block.id!==draftRef.current?.block.id)
                    ).map((block) => {
                    const targetImg = scanBase();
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
                        data-scan-word={block.parentBlockId ? block.id : undefined}
                        onPointerDown={event=>beginScanSelection(event,block)}
                        onPointerMove={extendScanSelection}
                        onPointerUp={endScanSelection}
                        onPointerCancel={endScanSelection}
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

                        onClick={(e) => {
                          e.stopPropagation();
                          if (!e.detail && !block.isEdited) handleSelectOrEditBlock(block);
                        }}
                        title={`✏️ Click to edit "${block.text}" (auto-matches font & preserves background)`}
                      >
                        <div className="text-detection-badge">
                          <span className="badge-icon">✏️</span>
                          <span className="badge-text">
                            {canvasSelectionMode === "words" ? (detectedTextBlocks.find(b=>b.id===block.parentBlockId)?.wordEdits?.[block.id] ?? block.text) : (block.roleLabel || block.text)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  {canvasSelectionMode === "region" && <AreaPicker onPick={rect => {
                    const image = scanBase();
                    if (!image || image.angle || image.flipX || image.flipY || image.cropX || image.cropY) {
                      alert("Select an area before cropping, rotating or flipping the image.");
                      return;
                    }
                    const origin = getObjectTopLeft(image);
                    const left = Math.max(0, (rect.left - origin.left) / image.scaleX);
                    const top = Math.max(0, (rect.top - origin.top) / image.scaleY);
                    const width = Math.min(image.width, (rect.right - origin.left) / image.scaleX) - left;
                    const height = Math.min(image.height, (rect.bottom - origin.top) / image.scaleY) - top;
                    if (width < 3 || height < 3) return;
                    setCanvasSelectionMode("words");
                    handleEditDetectedObject({id:"area-"+Date.now(), type:"image", name:"Selected area",
                      left, top, width, height}, true);
                  }} />}
                  {detectedObjects
                    .filter((obj) => !obj.isExtracted)
                    .map((obj) => {
                      const targetImg = scanBase();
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
                          className={`object-detection-block ${obj.previewSrc ? "icon-target" : ""} ${obj.prepared ? "prepared" : ""} ${hoveredObjectId === obj.id ? "hovered" : ""}`}
                          style={{
                            left: `${oLeft}px`,
                            top: `${oTop}px`,
                            zIndex: scanBands.includes(obj) ? 1 : undefined,
                            outline: textBackdrop?.id===obj.id ? "1px solid #059669" : undefined,
                            pointerEvents: scanBands.includes(obj)
                              ? (detectedTextBlocks.some(b=>b.isEdited && isTextBackdrop(obj,[b])) ? "none" : "auto")
                              : "auto",
                            width: `${oWidth}px`,
                            height: `${oHeight}px`
                          }}

                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditDetectedObject(obj);
                          }}
                          title={isTextBackdrop(obj,detectedTextBlocks) ? "Edit text background" : `Click to extract & edit "${obj.name}"`}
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
                <span>{editingTextModal.range ? "Edit selection" : editingTextModal.word ? "Edit word" : editingTextModal.block?.roleLabel || "Text content"}</span>
                <small>{editingTextModal.word ? "Style only this word" : "Edit & match original style"}</small>
              </div>
              <textarea
                ref={modalInput}
                spellCheck
                onSelect={selectDraftText}
                aria-invalid={activeTypo ? "spelling" : grammarIssues.length ? "grammar" : undefined}
                className="ftc-textarea"
                rows={
                  editingTextModal.word ? 1 : editingTextModal.block?.lines?.length > 2 ||
                  (editingTextModal.text || "").length > 85
                    ? 5
                    : 3
                }
                autoFocus
                value={editingTextModal.text}
                onChange={(e) => {
                  const {value,selectionStart} = e.currentTarget;
                  setCaret(selectionStart);
                  setEditingTextModal(prev => prev && {...prev,text:value});
                }}
                onKeyDown={(e) => {
                  if (draftRef.current && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
                    e.preventDefault();
                    const bold = ["bold","700","800","900"].includes(String(textControls()?.fontWeight));
                    handleUpdateProperty("fontWeight",bold ? "400" : "700");
                    return;
                  }
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    saveTextModal();
                  } else if (e.key === "Escape") {
                    finishDraft(false);
                  }
                }}
              />

              <form key={editingTextModal.block?.id} onSubmit={event => {
                event.preventDefault();
                const instruction = event.currentTarget.elements.instruction.value.trim();
                if (!instruction || !editingTextModal.text.trim()) return;
                clearTimeout(textAssistDebounceRef.current);
                const {text, block, existingTextbox} = editingTextModal;
                requestBackendTextAssist(text, measureModalTextFit(text, block, existingTextbox),
                  block?.text || "", focusWord, instruction);
              }}>
                <input name="instruction" maxLength={500} aria-label="Grammar instructions"
                  placeholder="Fix grammar, continue the sentence..." style={{width:"75%"}} />
                <button type="submit" className="ftc-ai-fix-btn">Ask AI</button>
                {textAssistState.prompted && !textAssistState.isChecking &&
                  textAssistState.source !== "gemini" && <small>AI unavailable. Showing local checks.</small>}
              </form>
              {grammarIssues.map(issue=>(
                <div key={issue.start} className="scan-correction">
                  <div><small>Original</small><span>{issue.word}</span></div>
                  <div><small>Correction</small>
                    {issue.choices.map(value=>(
                      <button key={value} type="button" className="ftc-ai-fix-btn"
                        title={issue.message} onMouseDown={e=>e.preventDefault()}
                        onClick={()=>{
                          const text=editingTextModal.text;
                          const next=text.slice(0,issue.start)+value+text.slice(issue.end);
                          const pos=issue.start+value.length;
                          setEditingTextModal(prev=>prev && prev.text===text
                            ? {...prev,text:next,selection:[pos,pos]} : prev);
                          modalInput.current?.focus();
                        }}>{value || "Remove"}</button>
                    ))}
                  </div>
                </div>
              ))}
              {renderSuggestions(editingTextModal.text, caret)}
              {draftRef.current && <div className="draft-tools">
                <button type="button" onClick={editOnImage}>Edit on image</button>
                <button type="button" onClick={()=>{modalInput.current?.focus();modalInput.current?.select();}}>Select all</button>
                <button type="button" onMouseDown={e=>e.preventDefault()} onClick={copySelectedText}>{copyStatus || "Copy"}</button>
              </div>}
              {/* Live AI Grammar & Out-of-Box Assistant */}
              <div
                className={`ftc-ai-assist-box ${
                  textAssistState.overflowsBox || textAssistState.outOfCanvas
                    ? "warn-box"
                    : activeTypo || grammarIssues.length || textAssistState.hasMistakes
                    ? "warn-grammar"
                    : "clean"
                }`}
              >
                <div className="ftc-ai-assist-top">
                  <strong>
                    {!editingTextModal.text.trim()
                      ? "Type a word to check spelling"
                      : activeTypo && !textAssistState.overflowsBox && !textAssistState.outOfCanvas
                      ? <span role="status">Spelling: {activeTypo.word} &rarr; {activeTypo.value}</span>
                      : grammarIssues.length
                      ? "Check spelling and grammar"
                      : textAssistState.isChecking && !grammar
                      ? "🔍 Checking Grammar & Fit..."
                      : textAssistState.overflowsBox || textAssistState.outOfCanvas
                      ? "⚠️ Out of Box / Layout Alert"
                      : textAssistState.hasMistakes
                      ? "✨ Text issues found"
                      : grammar && !grammar.unavailable ? "Grammar checked"
                      : textAssistState.source==="gemini" ? "AI grammar checked"
                      : grammar?.unavailable ? "Sentence check unavailable" : "Checking grammar..."}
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
                        editingTextModal.word ? "" : editingTextModal.block?.text || "", focusWord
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
                  {currentAssist && (textAssistState.prompted || !activeTypo || /\s/.test(editingTextModal.text.trim())) && textAssistState.correctedText &&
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


              </div>

              <div className="ftc-actions">
                <button type="button" className="ftc-cancel-btn" onClick={toggleMove}>Move / Resize</button>
                <button
                  type="button"
                  className="ftc-cancel-btn"
                  onClick={() => finishDraft(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="ftc-save-btn"
                  onClick={saveTextModal}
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
                selectedObject={textControls()}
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
                    applyFontFitAfterSave(selectedObject, selectedObject.aieditoBoxBounds);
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
                hasPhotoBackground={layersList.some(o => o.aieditoRole === "background" && o.visible)}
                onSeparate={detectedTextBlocks.length || detectedObjects.length ? () => handleDecomposeDesign() : null}
                onChangeBgColor={changePageColor}
                onChangeBgGradient={(g) => {
                  hidePhotoBackground();
                  setIsTransparent(false);
                  setBgGradient(g);
                }}
                isTransparent={isTransparent}
                onToggleTransparent={value => {
                  if (value) hidePhotoBackground();
                  setIsTransparent(value);
                }}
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

      {project && <PdfStrip pages={project.pdfPages} index={index} ready={ready}
        onSelect={i=>{if(saveStatus!=="saved" || draftRef.current) capturePage();selectPage(i);}}/>}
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

function AreaPicker({onPick}) {
  const start = useRef(null);
  const [box, setBox] = useState(null);
  function point(event) {
    const node = event.currentTarget;
    const rect = node.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * node.offsetWidth / rect.width,
      y: (event.clientY - rect.top) * node.offsetHeight / rect.height
    };
  }
  function selection(event) {
    const {x,y} = point(event);
    const origin = start.current;
    return {left: Math.min(x,origin.x), top: Math.min(y,origin.y),
      right: Math.max(x,origin.x), bottom: Math.max(y,origin.y)};
  }
  function reset() { start.current = null; setBox(null); }
  return <div title="Drag around a logo, signature, code or texture"
    style={{position:"absolute", inset:0, zIndex:9999, touchAction:"none", pointerEvents:"auto", cursor:"crosshair"}}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return;
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      start.current = point(event);
    }}
    onPointerMove={event => { if (start.current && event.isPrimary) setBox(selection(event)); }}
    onPointerCancel={reset}
    onPointerUp={event => {
      if (!start.current || !event.isPrimary) return;
      const rect = selection(event);
      reset();
      onPick(rect);
    }}>
    {box && <div style={{position:"absolute", left:box.left, top:box.top,
      width:box.right-box.left, height:box.bottom-box.top, border:"2px dashed #06b6d4",
      background:"#06b6d422", pointerEvents:"none"}} />}
  </div>;
}
