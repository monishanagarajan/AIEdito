import React, { useState } from "react";
import { Bot, Sparkles, Send, Loader2, Plus, Palette, Type } from "lucide-react";
import { API_BASE_URL } from "../../../config/api";

export default function AIAssistantPanel({
  onAddTextToCanvas,
  onApplyColorPalette,
  onApplyFontPairing
}) {
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Hello! I am your AI Design Copilot powered by Google Gemini. Tell me what you're designing (e.g., 'college tech symposium poster', 'luxury perfume Instagram ad', or 'modern bakery flyer') and I'll generate catchy copy, font pairings, and color palettes you can add to your canvas with one click!"
    }
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMsg = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMsg }]);
    setIsLoading(true);

    try {
      const token = localStorage.getItem("aieditoToken");
      const res = await fetch(`${API_BASE_URL}/api/image-ai/assistant`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ prompt: userMsg })
      });

      const data = await res.json();
      if (data.success && data.result) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.result.text,
            headlines: data.result.headlines,
            colors: data.result.colors,
            fonts: data.result.fonts
          }
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.message || "I had trouble generating advice. Please try again."
          }
        ]);
      }
    } catch (err) {
      console.error("AI Assistant error:", err);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Connection error: Unable to reach AI design assistant."
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="panel-container copilot-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <Bot size={18} className="panel-icon ai-gradient-icon" />
          <h3>AI Design Copilot</h3>
        </div>
        <p className="panel-description">
          Generate creative headlines, color schemes, and font recommendations using Gemini.
        </p>
      </div>

      <div className="copilot-messages-box">
        {messages.map((msg, idx) => (
          <div key={idx} className={`copilot-message ${msg.role}`}>
            <div className="message-content">
              <p>{msg.content}</p>

              {/* Actionable Headlines */}
              {msg.headlines && msg.headlines.length > 0 && (
                <div className="message-actionable-block">
                  <span className="block-title">💡 Click to add headline to canvas:</span>
                  <div className="headlines-stack">
                    {msg.headlines.map((hl, hIdx) => (
                      <button
                        key={hIdx}
                        type="button"
                        className="actionable-chip-btn"
                        onClick={() => onAddTextToCanvas(hl, "heading")}
                      >
                        <Plus size={13} />
                        <span>"{hl}"</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Actionable Colors */}
              {msg.colors && msg.colors.length > 0 && (
                <div className="message-actionable-block">
                  <span className="block-title">🎨 Suggested Color Palette:</span>
                  <div className="colors-stack-row">
                    {msg.colors.map((c, cIdx) => (
                      <span
                        key={cIdx}
                        className="color-dot-tag"
                        style={{ backgroundColor: c }}
                        title={c}
                      />
                    ))}
                    <button
                      type="button"
                      className="apply-palette-btn"
                      onClick={() => onApplyColorPalette(msg.colors)}
                    >
                      Apply Colors
                    </button>
                  </div>
                </div>
              )}

              {/* Actionable Font Pairing */}
              {msg.fonts && msg.fonts.length > 0 && onApplyFontPairing && (
                <div className="message-actionable-block">
                  <span className="block-title">🔤 Suggested Typography:</span>
                  <div className="colors-stack-row">
                    <span style={{ fontSize: "11.5px", fontWeight: 600 }}>
                      {msg.fonts.join(" + ")}
                    </span>
                    <button
                      type="button"
                      className="apply-palette-btn"
                      onClick={() => onApplyFontPairing(msg.fonts)}
                    >
                      Apply Fonts
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="copilot-message assistant loading">
            <Loader2 size={16} className="spinning-loader" />
            <span>Gemini is generating design ideas...</span>
          </div>
        )}
      </div>

      <form onSubmit={handleSendMessage} className="copilot-input-form">
        <input
          type="text"
          className="copilot-text-input"
          placeholder="Ask for headlines, ideas, fonts..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={isLoading}
        />
        <button
          type="submit"
          className="copilot-send-btn"
          disabled={!input.trim() || isLoading}
        >
          <Send size={15} />
        </button>
      </form>
    </div>
  );
}
