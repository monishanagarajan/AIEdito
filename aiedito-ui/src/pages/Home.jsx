import ServiceStatus from "../components/ServiceStatus";
import Navbar from "../components/Navbar";
import { Link } from "react-router-dom";

function Home() {
  return (
    <div className="home">

      {/* NAVBAR */}
      <Navbar />
      <ServiceStatus />


      {/* HERO SECTION */}
      <section className="hero">

        <div className="hero-content">

          <div className="badge">
            ✨ AI-Powered Document Editor
          </div>

          <h1>
            Transform Your Documents
            <span>With AI</span>
          </h1>

          <p>
            Edit, extract, reconstruct and export your documents
            effortlessly with AIEdito.
          </p>

          <div className="hero-buttons">

            <Link to="/signup" className="primary-btn">
  Get Started →
</Link>

            <a href="#features" className="secondary-btn">
  Explore Features
</a>

          </div>

        </div>


        {/* DOCUMENT PREVIEW */}

        <div className="hero-preview">

          <div className="document-window">

            <div className="window-header">

              <div className="window-dots">
                <span></span>
                <span></span>
                <span></span>
              </div>

              <p>document.pdf</p>

            </div>


            <div className="document-content">

              <div className="document-icon">
                📄
              </div>

              <h3>
                Intelligent Document Processing
              </h3>

              <p>
                Edit your document using AI-powered tools.
              </p>

              <div className="document-line"></div>

              <div className="document-line short"></div>

              <div className="document-line"></div>

            </div>

          </div>

        </div>

      </section>


      {/* FEATURES SECTION */}

      <section className="features" id="features">

        <div className="section-heading">

          <div className="section-badge">
            Powerful Tools
          </div>

          <h2>
            Everything You Need to
            <span>Work With Documents</span>
          </h2>

          <p>
            AIEdito provides intelligent tools to edit,
            extract, reconstruct and manage your documents.
          </p>

        </div>


        <div className="features-grid">


          {/* FEATURE 1 */}

          <div className="feature-card">

            <div className="feature-icon">
              📄
            </div>

            <h3>
              Smart OCR
            </h3>

            <p>
              Extract text from scanned documents
              using AI-powered OCR technology.
            </p>

          </div>


          {/* FEATURE 2 */}

          <div className="feature-card">

            <div className="feature-icon">
              ✏️
            </div>

            <h3>
              Text Editing
            </h3>

            <p>
              Edit extracted text while maintaining
              the original document structure.
            </p>

          </div>


          {/* FEATURE 3 */}

          <div className="feature-card">

            <div className="feature-icon">
              ✨
            </div>

            <h3>
              AI Reconstruction
            </h3>

            <p>
              Reconstruct document backgrounds and
              preserve the original visual appearance.
            </p>

          </div>


          {/* FEATURE 4 */}

          <div className="feature-card">

            <div className="feature-icon">
              📤
            </div>

            <h3>
              Easy Upload
            </h3>

            <p>
              Upload your PDF or supported document
              quickly and start editing.
            </p>

          </div>


          {/* FEATURE 5 */}

          <div className="feature-card">

            <div className="feature-icon">
              👁️
            </div>

            <h3>
              Live Preview
            </h3>

            <p>
              Preview your document and see changes
              before exporting.
            </p>

          </div>


          {/* FEATURE 6 */}

          <div className="feature-card">

            <div className="feature-icon">
              ⬇️
            </div>

            <h3>
              Export Documents
            </h3>

            <p>
              Download your completed document
              in a convenient format.
            </p>

          </div>

        </div>

      </section>

            {/* HOW IT WORKS */}

      <section className="how-it-works" id="how-it-works">

        <div className="section-heading">

          <div className="section-badge">
            Simple Workflow
          </div>

          <h2>
            Edit Your Documents
            <span>In Just a Few Steps</span>
          </h2>

          <p>
            From uploading your document to exporting the
            final result, AIEdito keeps the process simple.
          </p>

        </div>


        <div className="steps-container">


          {/* STEP 1 */}

          <div className="step-card">

            <div className="step-number">
              01
            </div>

            <div className="step-icon">
              📤
            </div>

            <h3>
              Upload
            </h3>

            <p>
              Upload your PDF or supported document
              to begin the editing process.
            </p>

          </div>


          <div className="step-arrow">
            →
          </div>


          {/* STEP 2 */}

          <div className="step-card">

            <div className="step-number">
              02
            </div>

            <div className="step-icon">
              🤖
            </div>

            <h3>
              AI Processing
            </h3>

            <p>
              AIEdito analyzes your document and
              identifies text and document structure.
            </p>

          </div>


          <div className="step-arrow">
            →
          </div>


          {/* STEP 3 */}

          <div className="step-card">

            <div className="step-number">
              03
            </div>

            <div className="step-icon">
              ✏️
            </div>

            <h3>
              Edit
            </h3>

            <p>
              Modify text and document content
              using the editing tools.
            </p>

          </div>


          <div className="step-arrow">
            →
          </div>


          {/* STEP 4 */}

          <div className="step-card">

            <div className="step-number">
              04
            </div>

            <div className="step-icon">
              👁️
            </div>

            <h3>
              Preview
            </h3>

            <p>
              Review your changes and check the
              document before exporting.
            </p>

          </div>


          <div className="step-arrow">
            →
          </div>


          {/* STEP 5 */}

          <div className="step-card">

            <div className="step-number">
              05
            </div>

            <div className="step-icon">
              ⬇️
            </div>

            <h3>
              Export
            </h3>

            <p>
              Download your edited document
              when everything is ready.
            </p>

          </div>

        </div>

      </section>

        {/* PRICING SECTION */}

      <section
  className="pricing"
  id="pricing"
  style={{ minHeight: "800px" }}
>
        

        <div className="section-heading">

          <div className="section-badge">
            Simple Pricing
          </div>

          <h2>
            Choose the Plan
            <span>That Works For You</span>
          </h2>

          <p>
            Start editing your documents with AIEdito
            and choose a plan that fits your needs.
          </p>

        </div>


        <div className="pricing-grid">


          {/* FREE PLAN */}

          <div className="pricing-card">

            <h3>
              Free
            </h3>

            <p className="plan-description">
              For basic document editing
            </p>

            <div className="price">
              ₹0
              <span>/month</span>
            </div>

            <ul>

              <li>✓ Basic OCR</li>

              <li>✓ PDF Editing</li>

              <li>✓ Document Preview</li>

              <li>✓ Basic Export</li>

            </ul>

            <Link to="/signup" className="pricing-btn" style={{ textDecoration: "none", textAlign: "center", display: "block" }}>
              Get Started
            </Link>

          </div>


          {/* PRO PLAN */}

          <div className="pricing-card popular">

            <div className="popular-badge">
              Most Popular
            </div>

            <h3>
              Pro
            </h3>

            <p className="plan-description">
              For advanced document editing
            </p>

            <div className="price">
              ₹499
              <span>/month</span>
            </div>

            <ul>

              <li>✓ Advanced OCR</li>

              <li>✓ AI Text Editing</li>

              <li>✓ Background Reconstruction</li>

              <li>✓ Live Preview</li>

              <li>✓ Advanced Export</li>

            </ul>

            <Link to="/signup" className="pricing-btn primary" style={{ textDecoration: "none", textAlign: "center", display: "block" }}>
              Get Pro
            </Link>

          </div>


          {/* BUSINESS PLAN */}

          <div className="pricing-card">

            <h3>
              Business
            </h3>

            <p className="plan-description">
              For teams and organizations
            </p>

            <div className="price">
              Custom
            </div>

            <ul>

              <li>✓ Everything in Pro</li>

              <li>✓ Team Access</li>

              <li>✓ More Storage</li>

              <li>✓ Priority Support</li>

            </ul>

            <Link to="/help" className="pricing-btn" style={{ textDecoration: "none", textAlign: "center", display: "block" }}>
              Contact Us
            </Link>

          </div>

        </div>

      </section>

      {/* CTA SECTION */}

<section className="cta-section">

  <div className="cta-content">

    <div className="section-badge">
      Start Editing Smarter
    </div>

    <h2>
      Ready to Transform
      <span>Your Documents?</span>
    </h2>

    <p>
      Upload your document and experience
      AI-powered editing with AIEdito.
    </p>

    <div className="cta-buttons">

      <Link to="/signup" className="cta-primary" style={{ textDecoration: "none", display: "inline-block" }}>
        Get Started →
      </Link>

      <a href="#features" className="cta-secondary" style={{ textDecoration: "none", display: "inline-block" }}>
        Explore Features
      </a>

    </div>

  </div>

</section>

{/* FOOTER */}

<footer className="footer">

  <div className="footer-content">

    {/* Brand */}
    <div className="footer-brand">

      <div className="logo">
        AI<span>Edito</span>
      </div>

      <p>
        AI-powered document editing made simple,
        fast and intelligent.
      </p>

    </div>


    {/* Product */}
    <div className="footer-column">

      <h3>Product</h3>

      <a href="#features">Features</a>

      <a href="#how-it-works">
        How It Works
      </a>

      <a href="#pricing">
        Pricing
      </a>

    </div>


    {/* Company */}
    <div className="footer-column">

      <h3>Company</h3>

      <a href="#">
        About Us
      </a>

      <a href="#">
        Contact
      </a>

      <a href="#">
        Privacy Policy
      </a>

    </div>


    {/* Support */}
    <div className="footer-column">

      <h3>Support</h3>

      <a href="#">
        Help Center
      </a>

      <a href="#">
        Documentation
      </a>

      <a href="#">
        FAQs
      </a>

    </div>

  </div>


  {/* Bottom Footer */}

  <div className="footer-bottom">

    <p>
      © 2026 AIEdito. All rights reserved.
    </p>

    <p>
      AI-powered document editing platform
    </p>

  </div>

</footer>

    </div>
  );
}

export default Home;