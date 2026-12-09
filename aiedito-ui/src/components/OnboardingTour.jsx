import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "./OnboardingTour.css";

const OnboardingTourContext = createContext(null);

export function useOnboardingTour() {
  return useContext(OnboardingTourContext);
}

const getStorageKey = () => {
  try {
    const raw = localStorage.getItem("aieditoCurrentUser");
    const user = raw ? JSON.parse(raw) : null;
    return `aiedito_onboarding_v1_${user?.id || "guest"}`;
  } catch {
    return "aiedito_onboarding_v1_guest";
  }
};

export function readOnboardingPrefs() {
  try {
    const raw = localStorage.getItem(getStorageKey());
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

export function writeOnboardingPrefs(prefs) {
  try {
    localStorage.setItem(getStorageKey(), JSON.stringify(prefs));
  } catch (err) {
    console.warn("Could not save onboarding preferences:", err);
  }
}

/* Custom Crisp SVG Illustrations (1 per step + welcome/completion) */
function StepIllustration({ kind }) {
  switch (kind) {
    case "nav":
      return (
        <svg viewBox="0 0 120 72" className="tour-svg-art" aria-hidden="true">
          <defs>
            <linearGradient id="gNav" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#06b6d4" />
              <stop offset="100%" stopColor="#6366f1" />
            </linearGradient>
          </defs>
          <rect x="8" y="8" width="104" height="56" rx="12" fill="#0f172a" stroke="#334155" />
          <rect x="14" y="14" width="28" height="44" rx="7" fill="url(#gNav)" opacity="0.9" />
          <rect x="18" y="20" width="20" height="5" rx="2.5" fill="#fff" />
          <rect x="18" y="29" width="16" height="4" rx="2" fill="#cbd5e1" />
          <rect x="18" y="37" width="18" height="4" rx="2" fill="#cbd5e1" />
          <rect x="48" y="16" width="56" height="16" rx="6" fill="#1e293b" stroke="#06b6d4" strokeOpacity="0.6" />
          <circle cx="57" cy="24" r="4" fill="#ec4899" />
          <rect x="65" y="22" width="32" height="4" rx="2" fill="#e2e8f0" />
          <rect x="48" y="37" width="26" height="19" rx="5" fill="#1e293b" />
          <rect x="78" y="37" width="26" height="19" rx="5" fill="#1e293b" />
        </svg>
      );
    case "profile":
      return (
        <svg viewBox="0 0 120 72" className="tour-svg-art" aria-hidden="true">
          <defs>
            <linearGradient id="gProf" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ec4899" />
              <stop offset="100%" stopColor="#8b5cf6" />
            </linearGradient>
          </defs>
          <rect x="12" y="10" width="96" height="52" rx="14" fill="#0f172a" stroke="#6366f1" strokeOpacity="0.6" />
          <circle cx="38" cy="36" r="16" fill="url(#gProf)" />
          <circle cx="38" cy="31" r="5" fill="#fff" />
          <path d="M28 45c2.5-5 17.5-5 20 0" fill="#fff" />
          <rect x="61" y="24" width="36" height="6" rx="3" fill="#f8fafc" />
          <rect x="61" y="34" width="24" height="5" rx="2.5" fill="#38bdf8" />
          <rect x="61" y="43" width="29" height="4" rx="2" fill="#64748b" />
          <circle cx="96" cy="18" r="6" fill="#10b981" />
        </svg>
      );
    case "stats":
      return (
        <svg viewBox="0 0 120 72" className="tour-svg-art" aria-hidden="true">
          <rect x="10" y="10" width="100" height="52" rx="12" fill="#0f172a" stroke="#1e293b" />
          <rect x="18" y="18" width="24" height="36" rx="6" fill="#1e293b" stroke="#06b6d4" />
          <rect x="48" y="18" width="24" height="36" rx="6" fill="#1e293b" stroke="#a855f7" />
          <rect x="78" y="18" width="24" height="36" rx="6" fill="#1e293b" stroke="#ec4899" />
          <rect x="24" y="35" width="12" height="13" rx="3" fill="#06b6d4" />
          <rect x="54" y="28" width="12" height="20" rx="3" fill="#a855f7" />
          <rect x="84" y="23" width="12" height="25" rx="3" fill="#ec4899" />
        </svg>
      );
    case "upload":
      return (
        <svg viewBox="0 0 120 72" className="tour-svg-art" aria-hidden="true">
          <defs>
            <linearGradient id="gUp" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#06b6d4" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
          </defs>
          <rect x="12" y="10" width="96" height="52" rx="12" fill="#0f172a" stroke="#06b6d4" strokeDasharray="4 3" />
          <circle cx="60" cy="34" r="17" fill="url(#gUp)" opacity="0.22" />
          <path d="M60 22v22M52 30l8-8 8 8" stroke="#22d3ee" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <rect x="38" y="49" width="44" height="5" rx="2.5" fill="#38bdf8" />
        </svg>
      );
    case "studio":
      return (
        <svg viewBox="0 0 120 72" className="tour-svg-art" aria-hidden="true">
          <rect x="10" y="10" width="100" height="52" rx="12" fill="#0f172a" stroke="#8b5cf6" strokeOpacity="0.6" />
          <rect x="16" y="17" width="20" height="38" rx="6" fill="#1e293b" />
          <rect x="40" y="17" width="20" height="38" rx="6" fill="#1e293b" />
          <rect x="64" y="17" width="20" height="38" rx="6" fill="#1e293b" />
          <rect x="88" y="17" width="16" height="38" rx="6" fill="#6366f1" />
          <circle cx="26" cy="28" r="5" fill="#38bdf8" />
          <circle cx="50" cy="28" r="5" fill="#ec4899" />
          <circle cx="74" cy="28" r="5" fill="#f59e0b" />
          <circle cx="96" cy="28" r="4" fill="#fff" />
          <rect x="19" y="38" width="14" height="4" rx="2" fill="#94a3b8" />
          <rect x="43" y="38" width="14" height="4" rx="2" fill="#94a3b8" />
          <rect x="67" y="38" width="14" height="4" rx="2" fill="#94a3b8" />
        </svg>
      );
    case "recent":
      return (
        <svg viewBox="0 0 120 72" className="tour-svg-art" aria-hidden="true">
          <rect x="12" y="10" width="96" height="52" rx="12" fill="#0f172a" stroke="#334155" />
          <rect x="18" y="17" width="84" height="16" rx="5" fill="#1e293b" />
          <rect x="22" y="21" width="8" height="8" rx="2" fill="#6366f1" />
          <rect x="34" y="22" width="40" height="5" rx="2.5" fill="#e2e8f0" />
          <rect x="82" y="20" width="15" height="9" rx="3" fill="#06b6d4" />
          <rect x="18" y="38" width="84" height="16" rx="5" fill="#1e293b" />
          <rect x="22" y="42" width="8" height="8" rx="2" fill="#ec4899" />
          <rect x="34" y="43" width="34" height="5" rx="2.5" fill="#cbd5e1" />
          <rect x="82" y="41" width="15" height="9" rx="3" fill="#a855f7" />
        </svg>
      );
    case "library":
      return (
        <svg viewBox="0 0 120 72" className="tour-svg-art" aria-hidden="true">
          <rect x="10" y="10" width="100" height="52" rx="12" fill="#0f172a" stroke="#334155" />
          <rect x="16" y="16" width="60" height="11" rx="5" fill="#1e293b" stroke="#06b6d4" />
          <rect x="80" y="16" width="24" height="11" rx="5" fill="#6366f1" />
          <rect x="16" y="32" width="27" height="23" rx="5" fill="#1e293b" />
          <rect x="46" y="32" width="27" height="23" rx="5" fill="#1e293b" />
          <rect x="76" y="32" width="28" height="23" rx="5" fill="#1e293b" />
          <circle cx="29" cy="40" r="4" fill="#22d3ee" />
          <circle cx="59" cy="40" r="4" fill="#ec4899" />
          <circle cx="90" cy="40" r="4" fill="#10b981" />
        </svg>
      );
    case "settings":
      return (
        <svg viewBox="0 0 120 72" className="tour-svg-art" aria-hidden="true">
          <rect x="12" y="10" width="96" height="52" rx="12" fill="#0f172a" stroke="#6366f1" />
          <circle cx="38" cy="36" r="14" fill="#1e293b" stroke="#06b6d4" strokeWidth="2.5" />
          <circle cx="38" cy="36" r="5" fill="#06b6d4" />
          <rect x="59" y="23" width="38" height="7" rx="3.5" fill="#f8fafc" />
          <rect x="59" y="34" width="28" height="5" rx="2.5" fill="#a855f7" />
          <rect x="59" y="44" width="34" height="8" rx="4" fill="#10b981" />
        </svg>
      );
    case "celebrate":
    default:
      return (
        <svg viewBox="0 0 120 80" className="tour-svg-art large" aria-hidden="true">
          <defs>
            <linearGradient id="gWin" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="50%" stopColor="#ec4899" />
              <stop offset="100%" stopColor="#6366f1" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="40" r="30" fill="url(#gWin)" opacity="0.18" />
          <path d="M44 22h32v14c0 9-7 16-16 16s-16-7-16-16V22z" fill="url(#gWin)" />
          <rect x="56" y="51" width="8" height="10" rx="2" fill="#f59e0b" />
          <rect x="46" y="61" width="28" height="6" rx="3" fill="#eab308" />
          <circle cx="24" cy="24" r="3" fill="#06b6d4" />
          <circle cx="96" cy="22" r="3.5" fill="#ec4899" />
          <circle cx="92" cy="56" r="3" fill="#10b981" />
          <circle cx="28" cy="54" r="2.5" fill="#a855f7" />
        </svg>
      );
  }
}

export const TOUR_STEPS = [
  {
    id: "sidebar-nav",
    route: "/dashboard",
    selector: '[data-tour="sidebar-nav"]',
    mobileSelector: '[data-tour="mobile-nav"]',
    badge: "Step 1 • Navigation",
    title: "Your Main Navigation Hub",
    description:
      "Use this menu to jump between your Dashboard, all Documents, Recent Files, Settings, and Help & Support anytime.",
    tip: "On mobile devices, quick navigation pills appear right at the top.",
    illustration: "nav"
  },
  {
    id: "profile-corner",
    route: "/dashboard",
    selector: '[data-tour="profile-corner"]',
    badge: "Step 2 • Profile & Account",
    title: "Quick Profile & Settings Access",
    description:
      "Click your profile badge in the top-right corner whenever you want to open your Profile & Settings page, update your name, or change preferences.",
    tip: "Your current experience mode badge is also visible right here.",
    illustration: "profile"
  },
  {
    id: "doc-stats",
    route: "/dashboard",
    selector: '[data-tour="doc-stats"]',
    badge: "Step 3 • Workspace Stats",
    title: "Live Document & Design Overview",
    description:
      "See your total saved documents, recently edited projects, and PDF file count at a quick glance.",
    tip: "Every upload and AI design you save updates these counters automatically.",
    illustration: "stats"
  },
  {
    id: "upload-zone",
    route: "/dashboard",
    selector: '[data-tour="upload-zone"]',
    badge: "Step 4 • Smart Upload",
    title: "Upload Documents & Images",
    description:
      "Click '+ Upload Document' to import PDF, Word (DOCX), TXT, or image files into AIEdito so AI can extract and help you edit them.",
    tip: "You can edit text inside scanned documents and photos right in the browser.",
    illustration: "upload"
  },
  {
    id: "quick-actions",
    route: "/dashboard",
    selector: '[data-tour="quick-actions"]',
    badge: "Step 5 • AI Creative Tools",
    title: "Quick Actions & Design Studio",
    description:
      "Launch a blank document, run AI writing tools, preview finished pages, or open Canva Design Studio for layered image editing & background removal.",
    tip: "Try Canva Design Studio to separate image layers, recolor objects, or edit text inline!",
    illustration: "studio"
  },
  {
    id: "recent-docs",
    route: "/dashboard",
    selector: '[data-tour="recent-docs"]',
    badge: "Step 6 • Recent Work",
    title: "Continue Where You Left Off",
    description:
      "Your 3 most recently updated documents appear here. Click 'Open →' on any project card to jump straight back into editing.",
    tip: "Need older projects? Click 'View All' to open your full library.",
    illustration: "recent"
  },
  {
    id: "documents-library",
    route: "/documents",
    selector: '[data-tour="documents-tools"]',
    badge: "Step 7 • Full Library",
    title: "Search, Filter & Organize Files",
    description:
      "Inside My Documents you can search by file name, filter by file type (PDF, DOCX, TXT, Image), open items, or start a brand-new design.",
    tip: "Look! The tour automatically navigated here for you.",
    illustration: "library"
  },
  {
    id: "settings-tour",
    route: "/settings",
    selector: '[data-tour="settings-tour-card"]',
    badge: "Step 8 • Preferences & Replay",
    title: "Profile, Preferences & Tour Controls",
    description:
      "Here in Settings you can edit your account details, change your Beginner / Experienced level, or click 'Restart Guided Tour' anytime you want a refresher.",
    tip: "You are ready to finish the tour and start creating!",
    illustration: "settings"
  }
];

export function OnboardingTourProvider({ children }) {
  const navigate = useNavigate();
  const location = useLocation();

  const [prefs, setPrefs] = useState(() => readOnboardingPrefs());
  const [showWelcomeModal, setShowWelcomeModal] = useState(false);
  const [selectedLevelDraft, setSelectedLevelDraft] = useState("beginner");
  const [isTourActive, setIsTourActive] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  const [spotlightRect, setSpotlightRect] = useState(null);
  const resizeObserverRef = useRef(null);

  const syncPrefsFromStorage = useCallback(() => {
    const latest = readOnboardingPrefs();
    setPrefs(latest);
    return latest;
  }, []);

  // Open welcome modal only after login when landing on workspace & not yet answered
  const maybeShowWelcomeAfterLogin = useCallback(() => {
    const token = localStorage.getItem("aieditoToken");
    const userRaw = localStorage.getItem("aieditoCurrentUser");
    if (!token || !userRaw) return;
    const latest = syncPrefsFromStorage();
    if (!latest.completed && !latest.skipped) {
      setSelectedLevelDraft(latest.experienceLevel || "beginner");
      setShowWelcomeModal(true);
    }
  }, [syncPrefsFromStorage]);

  const startTour = useCallback(
    (level = "beginner") => {
      const updated = {
        ...readOnboardingPrefs(),
        experienceLevel: level,
        skipped: false
      };
      writeOnboardingPrefs(updated);
      setPrefs(updated);
      setShowWelcomeModal(false);
      setShowCompletionModal(false);
      setCurrentStepIndex(0);
      setIsTourActive(true);
      if (location.pathname !== "/dashboard") {
        navigate("/dashboard");
      }
    },
    [location.pathname, navigate]
  );

  const skipWelcomeToDashboard = useCallback(
    (level = "experienced") => {
      const updated = {
        ...readOnboardingPrefs(),
        experienceLevel: level,
        skipped: true
      };
      writeOnboardingPrefs(updated);
      setPrefs(updated);
      setShowWelcomeModal(false);
      setIsTourActive(false);
      if (location.pathname !== "/dashboard") {
        navigate("/dashboard");
      }
    },
    [location.pathname, navigate]
  );

  const handleWelcomeStartClick = () => {
    if (selectedLevelDraft === "experienced") {
      // Spec: If user selects "Skip" or "Experienced User", go straight to dashboard without tour
      skipWelcomeToDashboard("experienced");
    } else {
      startTour("beginner");
    }
  };

  const finishTour = useCallback(() => {
    const updated = {
      ...readOnboardingPrefs(),
      experienceLevel: readOnboardingPrefs().experienceLevel || "beginner",
      completed: true,
      skipped: false
    };
    writeOnboardingPrefs(updated);
    setPrefs(updated);
    setIsTourActive(false);
    setSpotlightRect(null);
    setShowCompletionModal(true);
  }, []);

  const skipTour = useCallback(() => {
    const updated = {
      ...readOnboardingPrefs(),
      experienceLevel: readOnboardingPrefs().experienceLevel || "beginner",
      skipped: true
    };
    writeOnboardingPrefs(updated);
    setPrefs(updated);
    setIsTourActive(false);
    setSpotlightRect(null);
    if (location.pathname !== "/dashboard") {
      navigate("/dashboard");
    }
  }, [location.pathname, navigate]);

  const nextStep = useCallback(() => {
    if (currentStepIndex >= TOUR_STEPS.length - 1) {
      finishTour();
    } else {
      setCurrentStepIndex((idx) => idx + 1);
    }
  }, [currentStepIndex, finishTour]);

  const prevStep = useCallback(() => {
    setCurrentStepIndex((idx) => Math.max(0, idx - 1));
  }, []);

  const skipStep = useCallback(() => {
    if (currentStepIndex >= TOUR_STEPS.length - 1) {
      finishTour();
    } else {
      setCurrentStepIndex((idx) => idx + 1);
    }
  }, [currentStepIndex, finishTour]);

  const restartTour = useCallback(() => {
    startTour("beginner");
  }, [startTour]);

  const setExperienceLevelPref = useCallback((level) => {
    const updated = {
      ...readOnboardingPrefs(),
      experienceLevel: level
    };
    writeOnboardingPrefs(updated);
    setPrefs(updated);
  }, []);

  // Auto-navigate & continuously measure the highlighted target element
  const currentStep = isTourActive ? TOUR_STEPS[currentStepIndex] : null;

  useEffect(() => {
    if (!isTourActive || !currentStep) {
      setSpotlightRect(null);
      return;
    }

    if (location.pathname !== currentStep.route) {
      navigate(currentStep.route);
    }
  }, [isTourActive, currentStep, location.pathname, navigate]);

  useEffect(() => {
    if (!isTourActive || !currentStep) return;
    if (location.pathname !== currentStep.route) return;

    let cancelled = false;
    let timerId = null;

    const findTargetEl = () => {
      const primary = currentStep.selector ? document.querySelector(currentStep.selector) : null;
      if (primary) {
        const style = window.getComputedStyle(primary);
        const r = primary.getBoundingClientRect();
        if (style.display !== "none" && style.visibility !== "hidden" && r.width > 0 && r.height > 0) {
          return primary;
        }
      }
      if (currentStep.mobileSelector) {
        const mob = document.querySelector(currentStep.mobileSelector);
        if (mob) {
          const r = mob.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) return mob;
        }
      }
      return null;
    };

    const updateRect = () => {
      if (cancelled) return;
      const el = findTargetEl();
      if (!el) {
        setSpotlightRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      const pad = 8;
      setSpotlightRect({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: Math.min(window.innerWidth - 8, r.width + pad * 2),
        height: r.height + pad * 2,
        viewportH: window.innerHeight,
        viewportW: window.innerWidth
      });
    };

    const locateAndScroll = () => {
      const el = findTargetEl();
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
        updateRect();
        timerId = setTimeout(updateRect, 340);

        if (resizeObserverRef.current) {
          resizeObserverRef.current.disconnect();
        }
        resizeObserverRef.current = new ResizeObserver(updateRect);
        resizeObserverRef.current.observe(el);
      } else {
        // Retry slightly after route transition render
        timerId = setTimeout(() => {
          const elRetry = findTargetEl();
          if (elRetry) {
            elRetry.scrollIntoView({ behavior: "smooth", block: "center" });
            setTimeout(updateRect, 260);
          } else {
            updateRect();
          }
        }, 180);
      }
    };

    const mountTimer = setTimeout(locateAndScroll, 120);
    window.addEventListener("resize", updateRect);
    window.addEventListener("scroll", updateRect, true);

    return () => {
      cancelled = true;
      clearTimeout(mountTimer);
      if (timerId) clearTimeout(timerId);
      window.removeEventListener("resize", updateRect);
      window.removeEventListener("scroll", updateRect, true);
      if (resizeObserverRef.current) {
        resizeObserverRef.current.disconnect();
      }
    };
  }, [isTourActive, currentStep, location.pathname]);

  // Compute responsive tooltip position near spotlight (or centered/bottom on mobile)
  const tooltipStyle = useMemo(() => {
    if (!spotlightRect || spotlightRect.viewportW <= 760) {
      return {};
    }
    const cardW = 390;
    const cardH = 310;
    const margin = 16;
    const { top, left, width, height, viewportH, viewportW } = spotlightRect;

    let calcTop = top + height + margin;
    if (calcTop + cardH > viewportH - 12) {
      calcTop = Math.max(16, top - cardH - margin);
    }
    let calcLeft = left;
    if (calcLeft + cardW > viewportW - 16) {
      calcLeft = Math.max(16, viewportW - cardW - 16);
    }
    if (calcLeft < 16) calcLeft = 16;

    return {
      top: `${Math.round(calcTop)}px`,
      left: `${Math.round(calcLeft)}px`
    };
  }, [spotlightRect]);

  const contextValue = useMemo(
    () => ({
      prefs,
      showWelcomeModal,
      isTourActive,
      currentStepIndex,
      maybeShowWelcomeAfterLogin,
      startTour,
      skipTour,
      finishTour,
      restartTour,
      setExperienceLevelPref,
      syncPrefsFromStorage
    }),
    [
      prefs,
      showWelcomeModal,
      isTourActive,
      currentStepIndex,
      maybeShowWelcomeAfterLogin,
      startTour,
      skipTour,
      finishTour,
      restartTour,
      setExperienceLevelPref,
      syncPrefsFromStorage
    ]
  );

  return (
    <OnboardingTourContext.Provider value={contextValue}>
      {children}

      {/* 1. USER LEVEL SELECTION WELCOME MODAL */}
      {showWelcomeModal && (
        <div className="tour-overlay-backdrop" role="dialog" aria-modal="true">
          <div className="tour-welcome-card">
            <div className="tour-welcome-badge">✨ Welcome to AIEdito Arena</div>
            <h2>Choose Your Experience Level</h2>
            <p className="tour-welcome-sub">
              Pick how you would like to explore the workspace today. We will remember your choice.
            </p>

            <div className="tour-level-grid">
              <button
                type="button"
                className={`tour-level-card ${selectedLevelDraft === "beginner" ? "selected" : ""}`}
                onClick={() => setSelectedLevelDraft("beginner")}
              >
                <div className="tlc-icon-wrap cyan">🚀</div>
                <div className="tlc-body">
                  <strong>Beginner</strong>
                  <span>Take a guided 8-step tour covering every main feature visually.</span>
                </div>
                <span className="tlc-pill">Recommended</span>
              </button>

              <button
                type="button"
                className={`tour-level-card ${selectedLevelDraft === "experienced" ? "selected" : ""}`}
                onClick={() => setSelectedLevelDraft("experienced")}
              >
                <div className="tlc-icon-wrap violet">⚡</div>
                <div className="tlc-body">
                  <strong>Experienced User</strong>
                  <span>Skip the walkthrough and dive straight into the Dashboard.</span>
                </div>
                <span className="tlc-pill alt">Fast Track</span>
              </button>
            </div>

            <div className="tour-welcome-actions">
              <button
                type="button"
                className="tour-btn ghost"
                onClick={() => skipWelcomeToDashboard(selectedLevelDraft || "experienced")}
              >
                Skip
              </button>
              <button
                type="button"
                className="tour-btn neon-primary"
                onClick={handleWelcomeStartClick}
              >
                {selectedLevelDraft === "experienced" ? "Start Tour / Enter Dashboard →" : "Start Tour →"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. INTERACTIVE GUIDED TOUR SPOTLIGHT + TOOLTIP */}
      {isTourActive && currentStep && (
        <div className="tour-stage-layer" role="dialog" aria-modal="true">
          {spotlightRect ? (
            <div
              className="tour-spotlight-box"
              style={{
                top: `${spotlightRect.top}px`,
                left: `${spotlightRect.left}px`,
                width: `${spotlightRect.width}px`,
                height: `${spotlightRect.height}px`
              }}
            />
          ) : (
            <div className="tour-dim-fallback" />
          )}

          <div
            className={`tour-tooltip-card ${spotlightRect && spotlightRect.viewportW > 760 ? "floating" : "centered-bottom"}`}
            style={tooltipStyle}
          >
            <div className="tour-tooltip-top">
              <span className="tour-step-badge">{currentStep.badge}</span>
              <button type="button" className="tour-skip-all-link" onClick={skipTour}>
                Skip Tour ✕
              </button>
            </div>

            <div className="tour-illustration-wrap">
              <StepIllustration kind={currentStep.illustration} />
            </div>

            <h3>{currentStep.title}</h3>
            <p className="tour-desc">{currentStep.description}</p>
            <div className="tour-tip-pill">💡 {currentStep.tip}</div>

            {/* Step Dots Progress */}
            <div className="tour-dots-row" aria-label="Tour Progress">
              {TOUR_STEPS.map((st, idx) => (
                <button
                  key={st.id}
                  type="button"
                  className={`tour-dot ${idx === currentStepIndex ? "active" : idx < currentStepIndex ? "done" : ""}`}
                  onClick={() => setCurrentStepIndex(idx)}
                  title={`Go to step ${idx + 1}: ${st.title}`}
                />
              ))}
              <span className="tour-counter">
                {currentStepIndex + 1} / {TOUR_STEPS.length}
              </span>
            </div>

            <div className="tour-nav-actions">
              <button
                type="button"
                className="tour-btn ghost"
                disabled={currentStepIndex === 0}
                onClick={prevStep}
              >
                ← Previous
              </button>

              <div className="tour-nav-right">
                {currentStepIndex < TOUR_STEPS.length - 1 && (
                  <button type="button" className="tour-btn skip-step" onClick={skipStep}>
                    Skip
                  </button>
                )}

                {currentStepIndex < TOUR_STEPS.length - 1 ? (
                  <button type="button" className="tour-btn neon-primary" onClick={nextStep}>
                    Next →
                  </button>
                ) : (
                  <button type="button" className="tour-btn finish-btn" onClick={finishTour}>
                    Finish ✓
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. TOUR COMPLETION CELEBRATION MODAL */}
      {showCompletionModal && (
        <div className="tour-overlay-backdrop" role="dialog" aria-modal="true">
          <div className="tour-complete-card">
            <div className="tour-illustration-wrap celebrate">
              <StepIllustration kind="celebrate" />
            </div>
            <span className="tour-complete-chip">🏆 Mission Complete</span>
            <h2>Congratulations! You have completed the website tour.</h2>
            <p>
              You now know how to upload files, edit documents &amp; designs with AI, manage your
              library, and customize your profile. You can restart this tour anytime from Settings
              or Help &amp; Support.
            </p>
            <div className="tour-complete-actions">
              <button
                type="button"
                className="tour-btn ghost"
                onClick={() => {
                  setShowCompletionModal(false);
                  navigate("/image-editor");
                }}
              >
                🎨 Open Image Studio
              </button>
              <button
                type="button"
                className="tour-btn neon-primary"
                onClick={() => {
                  setShowCompletionModal(false);
                  navigate("/dashboard");
                }}
              >
                Go to Dashboard →
              </button>
            </div>
          </div>
        </div>
      )}
    </OnboardingTourContext.Provider>
  );
}
