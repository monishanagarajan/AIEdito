import "./HelpSupport.css";

function HelpSupport() {
  return (
    <div className="help-page">

      {/* Sidebar */}
      <aside className="help-sidebar">

        <div className="help-logo">
          AI<span>Edito</span>
        </div>

        <nav className="help-menu">

          <a href="/dashboard">
            🏠 Dashboard
          </a>

          <a href="/documents">
            📄 My Documents
          </a>

          <a href="/recent">
            🕘 Recent Files
          </a>

          <a href="/settings">
            ⚙️ Settings
          </a>

        </nav>

        <div className="help-sidebar-bottom">
          <a href="/help">
            ❓ Help & Support
          </a>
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
            placeholder="Search for help..."
          />
        </div>

        {/* Help Cards */}
        <section className="help-cards">

          <div className="help-card">
            <div className="help-card-icon">📄</div>
            <h2>Document Editing</h2>
            <p>
              Learn how to upload, edit and manage your documents.
            </p>
            <button>Learn More →</button>
          </div>

          <div className="help-card">
            <div className="help-card-icon">🤖</div>
            <h2>AI Editing</h2>
            <p>
              Learn how AIEdito helps improve and edit your documents.
            </p>
            <button>Learn More →</button>
          </div>

          <div className="help-card">
            <div className="help-card-icon">🔐</div>
            <h2>Account & Security</h2>
            <p>
              Get help with your account, password and security settings.
            </p>
            <button>Learn More →</button>
          </div>

        </section>

        {/* Contact Support */}
        <section className="contact-support">

          <div>
            <h2>Still Need Help?</h2>

            <p>
              Our support team is here to help you with any questions.
            </p>
          </div>

          <button className="contact-button">
            Contact Support
          </button>

        </section>

        {/* FAQ */}
        <section className="faq-section">

          <h2>Frequently Asked Questions</h2>

          <div className="faq-item">
            <h3>How do I upload a document?</h3>
            <p>
              Go to the Dashboard and click the Upload Document button.
            </p>
          </div>

          <div className="faq-item">
            <h3>Which file formats are supported?</h3>
            <p>
              AIEdito supports PDF, DOCX and TXT documents.
            </p>
          </div>

          <div className="faq-item">
            <h3>How can I edit my document?</h3>
            <p>
              Upload your document and use the available AI editing tools.
            </p>
          </div>

        </section>

      </main>

    </div>
  );
}

export default HelpSupport;