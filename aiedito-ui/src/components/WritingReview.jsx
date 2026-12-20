import { useEffect, useRef, useState } from "react";
import { API_BASE_URL } from "../config/api";
import "./WritingReview.css";

const tasks = {
  analyze: "Analyze & identify names", "check-grammar": "Grammar",
  "check-spelling": "Spelling", "analyze-ocr": "OCR corrections",
  "suggest-words": "Vocabulary", "improve-writing": "Rewrite", summarize: "Summarize"
};

// Map the text sent for review back to live DOM text nodes, without replacing editor HTML.
function documentSource(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let text = "", previous;
  const spans = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.length || node.parentElement.closest('[contenteditable="false"],script,style')) continue;
    const block = node.parentElement.closest("p,li,div,td,h1,h2,h3,section");
    if (previous && previous !== block) text += "\n";
    previous = block;
    spans.push({ node, start: text.length, end: text.length + node.length });
    text += node.data;
  }
  return { text, spans };
}

export default function WritingReview({ editorRef, object, commit }) {
  const [open, show] = useState(false);
  const [task, choose] = useState("analyze");
  const [tone, setTone] = useState("");
  const [result, setResult] = useState(null);
  const [status, message] = useState("");
  const request = useRef(null);
  function reset() {
    request.current?.abort();
    setResult(null);
    message("");
  }
  useEffect(() => {
    const target = editorRef?.current;
    const invalidate = () => reset();
    target?.addEventListener("input", invalidate);
    object?.on?.("changed", invalidate);
    reset();
    return () => {
      request.current?.abort();
      target?.removeEventListener("input", invalidate);
      object?.off?.("changed", invalidate);
    };
  }, [object, editorRef, task, tone, open]);

  function source() {
    return editorRef ? documentSource(editorRef.current) : { text: object?.text || "" };
  }
  function review() {
    reset();
    const { text } = source();
    if (!text.trim()) return message("Select an editable text layer or enter document text.");
    if (text.length > 20000) return message("Review supports up to 20,000 characters.");
    const controller = new AbortController();
    request.current = controller;
    message("Reviewing…");
    const timer = setTimeout(async () => {
      try {
        const token = localStorage.getItem("aieditoToken");
        const response = await fetch(API_BASE_URL + "/api/nlp/" + task, {
          method: "POST", credentials: "include", signal: controller.signal,
          headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
          body: JSON.stringify({ text, tone: task === "improve-writing" && tone || undefined })
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw Error(response.status === 401 ? "Sign in again." : data.message);
        if (!controller.signal.aborted) {
          setResult(data.result);
          message("");
        }
      } catch (e) {
        if (!controller.signal.aborted) message(e.message || "Review failed. Retry.");
      }
    }, 450);
    controller.signal.addEventListener("abort", () => clearTimeout(timer));
  }
  function accept(item) {
    const { text, spans } = source();
    if (text !== result.originalText || text.slice(item.start,item.end) !== item.original)
      return message("Text changed. Run review again.");
    if (editorRef) {
      const nodes = spans.filter(s => s.end > item.start && s.start < item.end);
      if (!nodes.length || item.original.includes("\n")) return message("Edit across paragraphs manually.");
      const range = document.createRange();
      range.setStart(nodes[0].node, item.start - nodes[0].start);
      range.setEnd(nodes.at(-1).node, item.end - nodes.at(-1).start);
      editorRef.current.focus();
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      if (!document.execCommand(item.replacement ? "insertText" : "delete", false, item.replacement))
        return message("Editor could not apply this change.");
    } else commit(object, item);
    reset();
    message("Applied. Review again for updated positions.");
  }
  return <aside className="writing-review" onKeyDown={e=>e.stopPropagation()}>
    <button onClick={()=>show(!open)}>{open ? "Close review" : "Writing review"}</button>
    {open && <section>
      <select aria-label="Review task" value={task} onChange={e=>choose(e.target.value)}>
        {Object.entries(tasks).map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select>
      {task==="improve-writing" && <select aria-label="Writing tone" value={tone} onChange={e=>setTone(e.target.value)}>
        <option value="">Keep tone</option>
        {["professional","formal","creative","simple"].map(t=><option key={t}>{t}</option>)}
      </select>}
      <button onClick={review} disabled={status==="Reviewing…"}>Review</button>
      <div role="status">{status}</div>
      {result && <>
        {result.language && <p>{result.language} · {result.tone}</p>}
        {result.entities?.map((e,i)=><div key={i}>{e.type} · {e.original}</div>)}
        {result.summary && <p>{result.summary}</p>}
        {result.suggestions?.length===0 && <p>No remaining suggestions.</p>}
        {result.suggestions?.map((s,i)=><article key={i}>
          {result.originalText.slice(Math.max(0,s.start-24),s.start)}<mark>{s.original}</mark>{result.originalText.slice(s.end,s.end+24)}
          <p>{s.reason}</p>
          {s.replacement!==null && <><strong>{s.replacement || "Delete"}</strong>
            <button onClick={()=>accept(s)}>Accept</button></>}
          <button onClick={()=>setResult({...result,suggestions:result.suggestions.filter(x=>x!==s)})}>Reject</button>
        </article>)}
      </>}
    </section>}
  </aside>;
}
