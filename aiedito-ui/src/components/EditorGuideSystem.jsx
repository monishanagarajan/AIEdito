import React, { useEffect, useMemo, useRef, useState } from "react";
import "./EditorGuideSystem.css";

const getGuideKey = (editorType) => {
  try {
    const raw = localStorage.getItem("aieditoCurrentUser");
    const user = raw ? JSON.parse(raw) : null;
    return `aiedito_editor_guide_v2_${user?.id || "guest"}_${editorType}`;
  } catch {
    return `aiedito_editor_guide_v2_guest_${editorType}`;
  }
};

export function getEditorGuidePrefs(editorType) {
  try {
    const raw = localStorage.getItem(getGuideKey(editorType));
    if (!raw) {
      return { experienceLevel: null, completed: false, skipped: false };
    }
    return {
      experienceLevel: null,
      completed: false,
      skipped: false,
      ...JSON.parse(raw)
    };
  } catch {
    return { experienceLevel: null, completed: false, skipped: false };
  }
}

export function saveEditorGuidePrefs(editorType, prefs) {
  try {
    localStorage.setItem(getGuideKey(editorType), JSON.stringify(prefs));
  } catch (err) {
    console.warn("Unable to store editor guide preference:", err);
  }
}

/**
 * OCR Scan Selection Popup shown right after 100% image upload progress,
 * before Experience-Level Selection Popup.
 */
export function OcrScanChoicePopup({
  isOpen,
  fileName = "",
  isScanning = false,
  errorMessage = "",
  onChooseOcr,
  onSkipOcr,
  onCancel
}) {
  const [selectedChoice, setSelectedChoice] = useState("yes");

  useEffect(() => {
    if (isOpen) {
      setSelectedChoice("yes");
    }
  }, [isOpen, fileName]);

  if (!isOpen) return null;

  const handleContinue = () => {
    if (isScanning) return;
    if (selectedChoice === "yes") {
      onChooseOcr();
    } else {
      onSkipOcr();
    }
  };

  return (
    <div className="eg-backdrop" role="dialog" aria-modal="true">
      <div className="eg-modal-card">
        <div className="eg-chip-row">
          <span className="eg-mode-badge">🔍 OCR Text Detection</span>
          {fileName && <span className="eg-file-pill" title={fileName}>{fileName}</span>}
        </div>

        <h2>Need OCR Scanning for This Image?</h2>
        <p className="eg-subtext">
          Choose whether AIEdito should scan and extract editable text inside your image with OCR before opening the editor.
        </p>

        <div className="eg-level-grid">
          <button
            type="button"
            disabled={isScanning}
            className={`eg-level-card ${selectedChoice === "yes" ? "selected" : ""}`}
            onClick={() => setSelectedChoice("yes")}
          >
            <div className="eg-level-icon cyan">🔤</div>
            <strong>Yes, Scan Text (OCR)</strong>
            <span>
              Detect text blocks inside the image so you can click and edit words directly in Image Studio.
            </span>
            <em className="eg-tag green">Enable Click-to-Edit Text</em>
          </button>

          <button
            type="button"
            disabled={isScanning}
            className={`eg-level-card ${selectedChoice === "no" ? "selected" : ""}`}
            onClick={() => setSelectedChoice("no")}
          >
            <div className="eg-level-icon violet">🖼️</div>
            <strong>No, Skip OCR Scan</strong>
            <span>
              Open the image immediately without scanning text. You can still run Smart Text OCR anytime inside the editor.
            </span>
            <em className="eg-tag pink">Fast Direct Open</em>
          </button>
        </div>

        {errorMessage && (
          <p className="eg-subtext" style={{ color: "#fda4af", marginBottom: 10 }}>
            {errorMessage}
          </p>
        )}

        <div className="eg-modal-actions">
          {onCancel && (
            <button
              type="button"
              className="eg-btn subtle"
              disabled={isScanning}
              onClick={onCancel}
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            className="eg-btn ghost"
            disabled={isScanning}
            onClick={onSkipOcr}
          >
            Skip OCR
          </button>
          <button
            type="button"
            className="eg-btn neon"
            disabled={isScanning}
            onClick={handleContinue}
          >
            {isScanning
              ? "Scanning OCR..."
              : selectedChoice === "yes"
              ? "Scan & Continue →"
              : "Continue Without OCR →"}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Experience-Level Selection Popup shown right before entering Image Editor or Document Editor on upload.
 */
export function ExperienceLevelPopup({
  isOpen,
  editorType = "document", // "image" | "document"
  fileName = "",
  onChooseBeginner,
  onChooseExperienced,
  onCancel
}) {
  const [selectedLevel, setSelectedLevel] = useState("beginner");
  const [rememberChoice, setRememberChoice] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedLevel("beginner");
    }
  }, [isOpen, editorType]);

  if (!isOpen) return null;

  const isImage = editorType === "image";
  const editorTitle = isImage ? "Image Editor" : "Document Editor";

  const handleConfirm = () => {
    if (selectedLevel === "experienced") {
      onChooseExperienced(rememberChoice);
    } else {
      onChooseBeginner(rememberChoice);
    }
  };

  return (
    <div className="eg-backdrop" role="dialog" aria-modal="true">
      <div className="eg-modal-card">
        <div className="eg-chip-row">
          <span className="eg-mode-badge">
            {isImage ? "🎨 Image Editor Guide" : "📝 Document Editor Guide"}
          </span>
          {fileName && <span className="eg-file-pill" title={fileName}>{fileName}</span>}
        </div>

        <h2>Choose Your {editorTitle} Experience</h2>
        <p className="eg-subtext">
          Select whether you would like an interactive walkthrough of {editorTitle} tools before starting.
        </p>

        <div className="eg-level-grid">
          <button
            type="button"
            className={`eg-level-card ${selectedLevel === "beginner" ? "selected" : ""}`}
            onClick={() => setSelectedLevel("beginner")}
          >
            <div className="eg-level-icon cyan">{isImage ? "🖌️" : "📄"}</div>
            <strong>Beginner</strong>
            <span>
              Open {editorTitle} and automatically start its step-by-step upload, tools, saving &amp; export guide.
            </span>
            <em className="eg-tag green">Start Guided Tutorial</em>
          </button>

          <button
            type="button"
            className={`eg-level-card ${selectedLevel === "experienced" ? "selected" : ""}`}
            onClick={() => setSelectedLevel("experienced")}
          >
            <div className="eg-level-icon violet">⚡</div>
            <strong>Experienced User</strong>
            <span>
              Skip the tutorial and open {editorTitle} directly right away.
            </span>
            <em className="eg-tag pink">Direct Workspace</em>
          </button>
        </div>

        <label className="eg-remember-row">
          <input
            type="checkbox"
            checked={rememberChoice}
            onChange={(e) => setRememberChoice(e.target.checked)}
          />
          <span>Don't show this popup again for {editorTitle} (Guide stays available inside the editor)</span>
        </label>

        <div className="eg-modal-actions">
          {onCancel && (
            <button type="button" className="eg-btn subtle" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button
            type="button"
            className="eg-btn ghost"
            onClick={() => onChooseExperienced(rememberChoice)}
          >
            Skip
          </button>
          <button type="button" className="eg-btn neon" onClick={handleConfirm}>
            {selectedLevel === "beginner"
              ? `Start ${editorTitle} Tour →`
              : `Open ${editorTitle} →`}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Editor-Specific Interactive Sliding Tutorial Overlay with live spotlight highlights & custom illustrations.
 */
export function EditorGuideOverlay({
  isOpen,
  editorType = "image",
  editorLabel = "Image Editor",
  steps = [],
  onClose,
  onRestart,
  completionTitle = "Congratulations! You have completed the editor guide.",
  completionSubtitle = ""
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [showComplete, setShowComplete] = useState(false);
  const [spotlightRect, setSpotlightRect] = useState(null);
  const resizeObsRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setStepIdx(0);
      setShowComplete(false);
    } else {
      setSpotlightRect(null);
    }
  }, [isOpen]);

  const currentStep = isOpen && !showComplete ? steps[stepIdx] : null;

  useEffect(() => {
    if (!currentStep) return;

    if (typeof currentStep.onEnter === "function") {
      currentStep.onEnter();
    }

    let cancelled = false;
    let timerId = null;

    const findVisibleTarget = () => {
      if (!currentStep.selector) return null;
      const el = document.querySelector(currentStep.selector);
      if (!el) return null;
      const style = window.getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (style.display === "none" || style.visibility === "hidden" || r.width === 0 || r.height === 0) {
        return null;
      }
      return el;
    };

    const measure = () => {
      if (cancelled) return;
      const el = findVisibleTarget();
      if (!el) {
        setSpotlightRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      const pad = 7;
      setSpotlightRect({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: Math.min(window.innerWidth - 8, r.width + pad * 2),
        height: r.height + pad * 2,
        viewportW: window.innerWidth,
        viewportH: window.innerHeight
      });
    };

    const runLocate = () => {
      const el = findVisibleTarget();
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
        measure();
        timerId = setTimeout(measure, 240);
        if (resizeObsRef.current) resizeObsRef.current.disconnect();
        resizeObsRef.current = new ResizeObserver(measure);
        resizeObsRef.current.observe(el);
      } else {
        timerId = setTimeout(measure, 200);
      }
    };

    const startTimer = setTimeout(runLocate, 110);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);

    return () => {
      cancelled = true;
      clearTimeout(startTimer);
      if (timerId) clearTimeout(timerId);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      if (resizeObsRef.current) resizeObsRef.current.disconnect();
    };
  }, [currentStep, stepIdx]);

  const cardPositionStyle = useMemo(() => {
    if (!spotlightRect || spotlightRect.viewportW <= 760) return {};
    const cardW = 420;
    const cardH = 380;
    const margin = 16;
    const { top, left, width, height, viewportW, viewportH } = spotlightRect;

    // Place card cleanly below or above spotlight, or left/right for right sidebar tabs
    let calcTop = top + height + margin;
    let calcLeft = left;

    if (left > viewportW * 0.62) {
      // Right sidebar target -> show card to the left of the panel
      calcLeft = Math.max(16, left - cardW - margin);
      calcTop = Math.max(16, Math.min(top, viewportH - cardH - 16));
    } else {
      if (calcTop + cardH > viewportH - 12) {
        calcTop = Math.max(16, top - cardH - margin);
      }
      if (calcLeft + cardW > viewportW - 16) {
        calcLeft = Math.max(16, viewportW - cardW - 16);
      }
      if (calcLeft < 16) calcLeft = 16;
    }

    return {
      top: `${Math.round(calcTop)}px`,
      left: `${Math.round(calcLeft)}px`
    };
  }, [spotlightRect]);

  if (!isOpen) return null;

  const handleFinish = () => {
    saveEditorGuidePrefs(editorType, {
      experienceLevel: "beginner",
      completed: true,
      skipped: false
    });
    setShowComplete(true);
    setSpotlightRect(null);
  };

  const handleSkipAll = () => {
    saveEditorGuidePrefs(editorType, {
      experienceLevel: getEditorGuidePrefs(editorType).experienceLevel || "experienced",
      completed: getEditorGuidePrefs(editorType).completed,
      skipped: true
    });
    onClose && onClose();
  };

  const handleSkipStep = () => {
    if (stepIdx >= steps.length - 1) {
      handleFinish();
    } else {
      setStepIdx((prev) => prev + 1);
    }
  };

  if (showComplete) {
    return (
      <div className="eg-backdrop" role="dialog" aria-modal="true">
        <div className="eg-complete-card">
          <div className="eg-complete-icon">🏆</div>
          <span className="eg-mode-badge">{editorLabel} Guide Complete</span>
          <h2>{completionTitle}</h2>
          <p>{completionSubtitle}</p>
          <div className="eg-complete-actions">
            <button
              type="button"
              className="eg-btn ghost"
              onClick={() => {
                setShowComplete(false);
                setStepIdx(0);
                onRestart && onRestart();
              }}
            >
              ↺ Restart Guide
            </button>
            <button
              type="button"
              className="eg-btn neon"
              onClick={() => onClose && onClose()}
            >
              Start Editing →
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentStep) return null;

  return (
    <div className="eg-tour-layer" role="dialog" aria-modal="true">
      {spotlightRect ? (
        <div
          className="eg-spotlight-frame"
          style={{
            top: `${spotlightRect.top}px`,
            left: `${spotlightRect.left}px`,
            width: `${spotlightRect.width}px`,
            height: `${spotlightRect.height}px`
          }}
        />
      ) : (
        <div className="eg-dim-backdrop" />
      )}

      <div
        key={currentStep.id}
        className={`eg-slide-card ${spotlightRect && spotlightRect.viewportW > 760 ? "floating" : "mobile-dock"}`}
        style={cardPositionStyle}
      >
        <div className="eg-card-top">
          <span className="eg-step-chip">
            {editorLabel} • Step {stepIdx + 1} of {steps.length}
          </span>
          <button type="button" className="eg-exit-link" onClick={handleSkipAll}>
            Close ✕
          </button>
        </div>

        {currentStep.illustration && (
          <div className="eg-visual-box">{currentStep.illustration}</div>
        )}

        <h3 className="eg-step-title">{currentStep.title}</h3>
        <p className="eg-step-purpose">{currentStep.purpose}</p>

        <div className="eg-how-box">
          <strong>How to use:</strong> {currentStep.howTo}
        </div>

        {currentStep.example && (
          <div className="eg-example-pill">
            <span>Visual Tip:</span> {currentStep.example}
          </div>
        )}

        <div className="eg-dots-row">
          {steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              className={`eg-dot ${idx === stepIdx ? "active" : idx < stepIdx ? "done" : ""}`}
              onClick={() => setStepIdx(idx)}
              title={`Step ${idx + 1}: ${s.title}`}
            />
          ))}
        </div>

        <div className="eg-nav-bar">
          <button
            type="button"
            className="eg-btn ghost"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((prev) => Math.max(0, prev - 1))}
          >
            ← Previous
          </button>

          <div className="eg-nav-right">
            <button type="button" className="eg-btn skip" onClick={handleSkipStep}>
              Skip
            </button>
            {stepIdx < steps.length - 1 ? (
              <button
                type="button"
                className="eg-btn neon"
                onClick={() => setStepIdx((prev) => prev + 1)}
              >
                Next →
              </button>
            ) : (
              <button type="button" className="eg-btn finish" onClick={handleFinish}>
                Finish ✓
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
