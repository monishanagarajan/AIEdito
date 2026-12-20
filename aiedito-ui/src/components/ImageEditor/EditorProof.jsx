import {useEffect,useRef,useState} from "react";
import {Textbox} from "fabric";
import {glyphBoxes} from "./ScanProofMarks";
import {useScanGrammar} from "./utils/useScanGrammar";
import {blockCorrections} from "./utils/scanGrammar";
import {applyCorrection,proof} from "./utils/proof";

export function LiveProof({tb,text,zoom}) {
  const issues=useScanGrammar([{id:1,text}]);
  const [ignored,ignore]=useState([]);
  const [focus,setFocus]=useState(null);
  useEffect(()=>{ignore([]);setFocus(null);},[text,tb]);
  if(tb.text!==text || !tb.canvas) return null;
  const hits=issues.filter(i=>!ignored.includes(i.start)).flatMap(issue=>
    glyphBoxes(tb,issue.start,issue.end,tb.calcTransformMatrix()).map(box=>({...box,issue})));
  const current=hits.find(h=>h.issue.start===focus) || hits[0];
  if(!current) return null;
  const {issue,x,y,matrix:[a,b,c,d,e,f]}=current;
  const replace=value=>{
    const input=tb.hiddenTextarea;
    if(!input || tb.text!==text) return;
    input.setRangeText(value,issue.start,issue.end,"end");
    input.dispatchEvent(new Event("input",{bubbles:true}));
  };
  return <>
    {hits.map(({issue,x,y,width,matrix:[a,b,c,d,e,f]},i)=>
      <button key={i} type="button" className="scan-proof-line" aria-label={issue.word}
        onMouseDown={ev=>ev.preventDefault()} onClick={()=>setFocus(issue.start)}
        style={{width,height:5/zoom,borderBottomWidth:2/zoom,
          transform:"matrix("+[a,b,c,d,e+a*x+c*y,f+b*x+d*y].join(",")+")"}}/>)}
    <div className="live-proof" onMouseDown={ev=>ev.preventDefault()}
      style={{left:Math.max(0,Math.min(tb.canvas.width-230/zoom,e+a*x+c*y)),
        top:Math.max(0,Math.min(tb.canvas.height-48/zoom,f+b*x+d*y+8/zoom)),transform:"scale("+1/zoom+")"}}>
      <span>{issue.word}</span>
      {issue.choices.map(choice=><button key={choice} onClick={()=>replace(choice)}>{choice || "Delete"}</button>)}
      <button onClick={()=>ignore([...ignored,issue.start])}>Reject</button>
    </div>
  </>;
}

export function SaveProof({canvas,project,index,onSave,onClose,onChange}) {
  const dialog=useRef(null);
  const [checked,toggle]=useState(false);
  const [message,status]=useState("");
  const [items,setItems]=useState([]);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{dialog.current.showModal();},[]);
  async function check() {
    setBusy(true);
    status("Checking editable text…");
    try {
      const blocks=[];
      for(const [page,data] of (project?.pdfPages || [{}]).entries()) {
        const objects=page===index ? canvas.getObjects() : data.canvasData.objects;
        for(const object of objects) {
          if(object.editable===false || !object.text?.trim() || object.visible===false || object.type.toLowerCase()!=="textbox") continue;
          const tb=page===index ? object : await Textbox.fromObject(object);
          blocks.push({id:blocks.length,text:object.text,tb,object,page});
        }
      }
      const results=[];
      let chunk=[],size=0;
      const verify=async()=>{
        if(!chunk.length) return;
        const suggestions=await proof(chunk.map(b=>b.text).join("\n"));
        for(const item of blockCorrections(chunk,suggestions))
          results.push({...item,block:blocks[item.blockId]});
      };
      for(const block of blocks) {
        if(block.text.length>20000) throw Error("Text too long");
        if(size+block.text.length+1>20000) {await verify();chunk=[];size=0;}
        chunk.push(block);
        size+=block.text.length+1;
      }
      await verify();
      setItems(results);
      status(!blocks.length ? "No editable text layers." : results.length ? "Only accepted changes will be applied." : "No suggestions.");
    } catch {status("Could not complete the check. You can still save without it.");}
    finally {setBusy(false);}
  }
  function finish() {
    const changes=new Set();
    for(const item of items.filter(i=>i.accepted).sort((a,b)=>b.start-a.start)) {
      const {block}=item;
      applyCorrection(block.tb,item);
      changes.add(block);
    }
    for(const {object,tb} of changes) {
      if(object!==tb) Object.assign(object,tb.toObject());
      else onChange(tb);
    }
    onSave();
  }
  return <dialog className="editor-save" ref={dialog} onCancel={onClose}>
    <h3>Save project</h3>
    <label><input type="checkbox" checked={checked} disabled={busy || !!message}
      onChange={e=>toggle(e.target.checked)}/> Check Grammar &amp; Vocabulary Before Saving</label>
    <p role="status">{message}</p>
    {items.map((item,i)=><article key={i}>
      {project && "Page "+(item.block.page+1)+" · "}{item.kind} · <b>{item.word}</b> → {item.choices[0] || "Delete"}
      <p>{item.message}</p>
      {[true,false].map(accept=><button key={String(accept)} aria-pressed={item.accepted===accept}
        onClick={()=>setItems(items.map(o=>o===item?{...o,accepted:accept}:o))}>{accept?"Accept":"Reject"}</button>)}
    </article>)}
    <footer><button onClick={onClose}>Cancel</button>
      {checked && !message ? <button onClick={check}>Check writing</button> :
        <button onClick={finish}>{busy ? "Save without waiting" : "Save"}</button>}
    </footer>
  </dialog>;
}
