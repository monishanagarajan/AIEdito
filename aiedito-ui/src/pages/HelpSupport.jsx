import { useState } from "react";
import { Link } from "react-router-dom";
import "./HelpSupport.css";

function HelpSupport() {
  const [searchQuery, setSearchQuery] = useState("");
  const [showContactMessage, setShowContactMessage] = useState(false);

  const faqs = [
    {
      q: "How do I upload a document?",
      a: "Go to the Dashboard and click the '+ Upload Document' button, or use the Upload page to drag and drop your file."
    },
    {
      q: "Which file formats are supported?",
      a: "AIEdito supports PDF, DOCX (Word), TXT (Plain text), and JPG/PNG image files for OCR editing."
    },
    {
      q: "How can I edit my document with AI?",
      a: "Open your document in the editor. You can either select specific text or ask the AI Assistant in the right panel to improve, fix grammar, rewrite, summarize, or generate ideas."
    },
    {
      q: "Can I export my edited documents?",
      a: "Yes! In the Document Editor, click 'Export' to generate an A4 PDF document, or use the Preview page to print or export."
    },
    {
      q: "How does the Image / OCR Editor work?",
      a: "When you upload an image, AIEdito runs EasyOCR to recognize text positions. The Image Editor overlays editable text boxes right over the image so you can update text directly."
    }
  ];

  const filteredFaqs = faqs.filter(
    (item) =>
      item.q.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.a.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="help-page">

      {/* Sidebar */}
      <aside className="help-sidebar">

        <div className="help-logo">
          AI<span>Edito</span>
        </div>

        <nav className="help-menu">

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

        </nav>

        <div className="help-sidebar-bottom">
          <Link to="/help" className="active">
            ❓ Help & Support
          </Link>
        </div>

      </aside>

      {/* Main Content */}
      <main className="help-main">

        <h1>Help & Support</h1>

        <p className="help-subtitle">
          Find answers to common questions and get help with AIEdito.
        </p>

        {/* Search */}
        <div className="help-search">
          🔍
          <input
            type="text"
            placeholder="Search for answers or topics..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Help Cards */}
        <section className="help-cards">

          <div className="help-card">
            <div className="help-card-icon">📄</div>
            <h2>Document Editing</h2>
            <p>
              Learn how to upload, format text, insert tables, and export documents.
            </p>
            <Link to="/editor" style={{ textDecoration: "none" }}>
              <button>Open Editor →</button>
            </Link>
          </div>

          <div className="help-card">
            <div className="help-card-icon">🤖</div>
            <h2>AI Assistant</h2>
            <p>
              Use real Gemini AI to rewrite, fix grammar, summarize, and draft content.
            </p>
            <Link to="/upload" style={{ textDecoration: "none" }}>
              <button>Try AI Editing →</button>
            </Link>
          </div>

          <div className="help-card">
            <div className="help-card-icon">🔐</div>
            <h2>Account & Security</h2>
            <p>
              Manage your profile, password, and security preferences.
            </p>
            <Link to="/settings" style={{ textDecoration: "none" }}>
              <button>Account Settings →</button>
            </Link>
          </div>

        </section>

        {/* Contact Support */}
        <section className="contact-support">

          <div>
            <h2>Still Need Help?</h2>

            <p>
              Our support team is here to help you with any questions.
            </p>

            {showContactMessage && (
              <p style={{ color: "#4f46e5", fontWeight: "600", marginTop: "8px" }}>
                ✓ Support request received! Our team will reach out to your registered email.
              </p>
            )}
          </div>

          <button
            className="contact-button"
            onClick={() => setShowContactMessage(true)}
          >
            Contact Support
          </button>

        </section>

        {/* FAQ */}
        <section className="faq-section">

          <h2>Frequently Asked Questions</h2>

          {filteredFaqs.length === 0 ? (
            <p style={{ color: "#6b7280", marginTop: "12px" }}>
              No matching answers found for "{searchQuery}". Try different keywords.
            </p>
          ) : (
            filteredFaqs.map((faq, idx) => (
              <div className="faq-item" key={idx}>
                <h3>{faq.q}</h3>
                <p>{faq.a}</p>
              </div>
            ))
          )}

        </section>

      </main>

    </div>
  );
}

export default HelpSupport;
