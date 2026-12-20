import {API_BASE_URL} from "../../../config/api";

const cache=new Map();
let retryAt=0;

// Share in-flight and completed checks between typing, scans and explicit saves.
export function proof(text) {
  if(cache.has(text)) return cache.get(text);
  if(Date.now()<retryAt) return Promise.reject(Error("AI quota unavailable."));
  const pending=(async()=>{
    const response=await fetch(API_BASE_URL+"/api/nlp/analyze",{
      method:"POST", credentials:"include",headers:{"Content-Type":"application/json"},
      signal:AbortSignal.timeout(120000),body:JSON.stringify({text})
    });
    if(response.status===429) retryAt=Date.now()+300000;
    if(!response.ok) throw Error("Writing check unavailable.");
    const {result}=await response.json();
    if(result.originalText!==text) throw Error("Text changed.");
    return result.suggestions.filter(s=>s.replacement!==null && text.slice(s.start,s.end)===s.original)
      .map(s=>({start:s.start,end:s.end,word:s.original,choices:[s.replacement],kind:s.kind,message:s.reason}));
  })();
  cache.set(text,pending);
  if(cache.size>20) cache.delete(cache.keys().next().value);
  pending.catch(()=>cache.delete(text));
  return pending;
}

export function applyCorrection(tb,issue) {
  if(tb.text.slice(issue.start,issue.end)!==issue.word) return;
  const start=tb.graphemeSplit(tb.text.slice(0,issue.start)).length;
  const end=start+tb.graphemeSplit(issue.word).length;
  if(issue.choices[0]) tb.insertChars(issue.choices[0],undefined,start,end);
  else tb.removeChars(start,end);
  tb.setCoords();
  tb.canvas?.requestRenderAll();
}
