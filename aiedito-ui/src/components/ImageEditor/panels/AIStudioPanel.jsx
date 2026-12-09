import React, { useState } from "react";
import { Sparkles, Wand2, Scissors, ArrowUpRight, Loader2, Image as ImageIcon } from "lucide-react";

export default function AIStudioPanel({
  onGenerateImage,
  onRemoveBackground,
  onUpscaleImage,
  selectedObject,
  hasCanvasImage = false,
  isProcessingAI,
  aiStatusMessage
}) {
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState("1:1");

  const hasTargetImage =
    hasCanvasImage ||
    (selectedObject && (selectedObject.type === "image" || selectedObject.type === "fabricImage"));

  const handleGenerate = (e) => {
    e.preventDefault();
    if (!prompt.trim() || isProcessingAI) return;
    onGenerateImage(prompt, aspectRatio);
  };

  const PROMPT_SUGGESTIONS = [
    "Futuristic glowing cybernetic landscape, 8k resolution, cinematic lighting",
    "Modern minimal product podium with pastel studio lighting and soft shadows",
    "Abstract vibrant fluid gradient waves, 3D render, holographic colors",
    "Professional flat lay desk setup with coffee, laptop, and notebook"
  ];

  return (
    <div className="panel-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <Sparkles size={18} className="panel-icon ai-gradient-icon" />
          <h3>AI Creative Studio</h3>
        </div>
        <p className="panel-description">
          Generate realistic imagery, erase backgrounds, and upscale photos with cutting-edge neural models.
        </p>
      </div>

      {isProcessingAI && (
        <div className="ai-processing-banner">
          <Loader2 size={20} className="spinning-loader" />
          <div className="ai-processing-text">
            <span>AI Model Running...</span>
            <small>{aiStatusMessage || "Synthesizing pixels, please hold on..."}</small>
          </div>
        </div>
      )}

      {/* TEXT TO IMAGE GENERATION */}
      <div className="ai-tool-card">
        <div className="ai-tool-header">
          <Wand2 size={16} className="tool-icon" />
          <h4>Text-to-Image Generation</h4>
        </div>
        <p className="tool-help">Describe any image or scene and neural AI will render it onto your canvas.</p>

        <form onSubmit={handleGenerate}>
          <textarea
            className="ai-prompt-input"
            rows="3"
            placeholder="e.g. A sleek modern sneaker floating against a neon studio background..."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={isProcessingAI}
          />

          <div className="aspect-ratio-row">
            <span className="ratio-label">Aspect Ratio:</span>
            <div className="ratio-options">
              {["1:1", "16:9", "9:16", "4:3"].map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  className={`ratio-btn ${aspectRatio === ratio ? "active" : ""}`}
                  onClick={() => setAspectRatio(ratio)}
                  disabled={isProcessingAI}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="ai-primary-btn"
            disabled={!prompt.trim() || isProcessingAI}
          >
            {isProcessingAI ? (
              <>
                <Loader2 size={16} className="spinning-loader" />
                <span>Generating Image...</span>
              </>
            ) : (
              <>
                <Sparkles size={16} />
                <span>Generate & Add to Canvas</span>
              </>
            )}
          </button>
        </form>

        <div className="prompt-suggestions-box">
          <span className="suggestions-title">Ideas to try:</span>
          {PROMPT_SUGGESTIONS.map((sug, i) => (
            <button
              key={i}
              type="button"
              className="suggestion-chip"
              onClick={() => setPrompt(sug)}
              disabled={isProcessingAI}
            >
              "{sug.slice(0, 48)}..."
            </button>
          ))}
        </div>
      </div>

      <div className="panel-section-divider">
        <span>Image Enhancement & Tools</span>
      </div>

      {/* 1-CLICK BACKGROUND REMOVAL */}
      <div className="ai-action-card">
        <div className="action-card-header">
          <Scissors size={18} className="tool-icon" />
          <div className="action-card-meta">
            <h4>Background Cutout</h4>
            <small>Automatically isolates subjects and renders background transparent</small>
          </div>
        </div>

        <button
          type="button"
          className="ai-secondary-btn"
          disabled={!hasTargetImage || isProcessingAI}
          onClick={onRemoveBackground}
        >
          {isProcessingAI ? "Processing..." : "Cutout Background"}
        </button>

        {!hasTargetImage && (
          <span className="select-notice">Add an image to the canvas first</span>
        )}
      </div>

      {/* AI IMAGE UPSCALING */}
      <div className="ai-action-card">
        <div className="action-card-header">
          <ArrowUpRight size={18} className="tool-icon" />
          <div className="action-card-meta">
            <h4>Super-Resolution Upscaler</h4>
            <small>Enhances resolution and restores sharp details up to 4K</small>
          </div>
        </div>

        <button
          type="button"
          className="ai-secondary-btn"
          disabled={!hasTargetImage || isProcessingAI}
          onClick={onUpscaleImage}
        >
          {isProcessingAI ? "Processing..." : "Upscale 2x & Enhance"}
        </button>

        {!hasTargetImage && (
          <span className="select-notice">Add an image to the canvas first</span>
        )}
      </div>
    </div>
  );
}
