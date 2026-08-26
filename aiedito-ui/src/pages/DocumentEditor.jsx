import { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import "./DocumentEditor.css";

function DocumentEditor() {
    const editorRef = useRef(null);
    const [aiMessage, setAiMessage] = useState("");

    const location = useLocation();
    const navigate = useNavigate();

const fileName = location.state?.fileName || "Project Report";
const fileContent = location.state?.fileContent || "";
  return (
    <div className="editor-page">

      {/* Top Bar */}
      <header className="editor-header">

        <div className="editor-logo">
          AI<span>Edito</span>
        </div>

        <div className="document-title">
  <input
    type="text"
    value={fileName}
    readOnly
  />
</div>

        <div className="editor-actions">

  <Link to="/upload" className="upload-editor-btn">
    + Upload
  </Link>

  <button>Save</button>

   <button
  onClick={() => {
    const content = editorRef.current?.innerText || "";

    navigate("/preview", {
      state: {
        fileName: fileName,
        fileContent: content,
      },
    });
  }}
>
  Preview
</button>

  <button className="export-btn">
    Export
  </button>

</div>

      </header>


      {/* Editor Body */}
      <div className="editor-body">

        {/* Left Sidebar */}
        <aside className="editor-sidebar">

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


        {/* Document Area */}
        <main className="document-editor-area">

          {/* Formatting Toolbar */}
          <div className="format-toolbar">

  <button onClick={() => document.execCommand("bold", false, null)}>
    B
  </button>

  <button onClick={() => document.execCommand("italic", false, null)}>
    I
  </button>

  <button onClick={() => document.execCommand("underline", false, null)}>
    U
  </button>

  <span className="toolbar-divider"></span>

  <button onClick={() => document.execCommand("formatBlock", false, "h1")}>
  H1
</button>

<button onClick={() => document.execCommand("formatBlock", false, "h2")}>
  H2
</button>

  <span className="toolbar-divider"></span>

  <button
  onClick={() => document.execCommand("justifyLeft", false, null)}
>
  ☰
</button>

<button
  onClick={() => document.execCommand("justifyCenter", false, null)}
>
  ☷
</button>

  <span className="toolbar-divider"></span>

  <button
  onClick={() => document.execCommand("undo", false, null)}
>
  ↶
</button>

<button
  onClick={() => document.execCommand("redo", false, null)}
>
  ↷
</button>

</div>


          {/* Document */}
          <div
  ref={editorRef}
  className="document-paper"
  contentEditable="true"
  suppressContentEditableWarning={true}
>
  {fileContent ? (
  <div className="imported-content">
  {fileContent.split(/\n+/).map((paragraph, index) => (
    <p key={index}>{paragraph}</p>
  ))}
</div>
) : (
  <>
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
  </>
)}
</div>

        </main>


        {/* AI Tools Panel */}
        <aside className="ai-tools-panel">

          <h2>✨ AI Tools</h2>

          <p>
            Improve your document with AI.
          </p>

          <button
  onClick={() =>
    setAiMessage(
      "AI suggestion: Your writing can be improved by making the sentences clearer and more concise."
    )
  }
>
  ✨ Improve Writing
</button>


          <button
  onClick={() =>
    setAiMessage(
      "AI suggestion: Grammar issues have been detected. Review the highlighted sentences and correct the grammatical errors."
    )
  }
>
  ✓ Fix Grammar
</button>

          <button
  onClick={() =>
    setAiMessage(
      "AI Summary: This document explains the main ideas, important information and key points in a concise format."
    )
  }
>
  📝 Summarize
</button>

          <button
  onClick={() =>
    setAiMessage(
      "AI Rewrite: Your selected content can be rewritten with clearer wording, better sentence structure and a more professional tone."
    )
  }
>
  🔄 Rewrite
</button>

          <button
  onClick={() =>
    setAiMessage(
      "AI Ideas: Add an executive summary, include real-world examples, create a conclusion section, and add key takeaways to make your document stronger."
    )
  }
>
  💡 Generate Ideas
</button>

          {aiMessage && (
  <div className="ai-response">
    <h3>✨ AI Suggestion</h3>
    <p>{aiMessage}</p>

    <button onClick={() => setAiMessage("")}>
      Clear
    </button>
  </div>
)}

        </aside>

      </div>

    </div>
  );
}

export default DocumentEditor;