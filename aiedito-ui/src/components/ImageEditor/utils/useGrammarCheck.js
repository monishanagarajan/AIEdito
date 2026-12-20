import {useEffect,useRef,useState} from "react";
import {grammarInput} from "./grammarCheck.js";

export function useGrammarCheck(draft,text) {
  const worker=useRef(null);
  const sequence=useRef(0);
  const [result,setResult]=useState(null);
  useEffect(()=>{
    if (!text?.trim()) return;
    const id=++sequence.current;
    const timer=setTimeout(()=>{
      const finish=data=>{
        if (id===sequence.current) setResult({draft,text,...data});
      };
      try {
        worker.current ??= new Worker(new URL("./grammar.worker.js",import.meta.url),{type:"module"});
        worker.current.onmessage=({data})=>{ if (data.id===id) finish(data); };
        worker.current.onerror=()=>finish({issues:[],unavailable:true});
        worker.current.postMessage({id,input:grammarInput(draft,text)});
      } catch {
        finish({issues:[],unavailable:true});
      }
    },300);
    return ()=>{clearTimeout(timer);sequence.current++;};
  },[draft,text]);
  useEffect(()=>()=>{worker.current?.terminate();worker.current=null;},[]);
  return result?.draft===draft && result?.text===text ? result : null;
}
