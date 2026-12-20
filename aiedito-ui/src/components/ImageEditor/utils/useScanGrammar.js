import {useEffect,useMemo,useState} from "react";
import {proof} from "./proof";
import {useGrammarCheck} from "./useGrammarCheck";
import {blockCorrections,mergeCorrections} from "./scanGrammar.js";
import {spellingMarks} from "./textFlow.js";

export function useScanGrammar(blocks) {
  const text=blocks.map(b=>b.text).join("\n");
  const local=useGrammarCheck(null,text);
  const [remote,setRemote]=useState(null);
  useEffect(()=>{
    if(!text.trim() || text.length>20000) return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const issues=await proof(text);
        if(!controller.signal.aborted) setRemote({text,issues});
      } catch { /* Harper and the local dictionary remain available offline. */ }
    },1500);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[text]);
  return useMemo(()=>{
    const instant=spellingMarks(text).map(mark=>({...mark,kind:"Spelling",
      message:"Suggested spelling",choices:[mark.value]}));
    return blockCorrections(blocks,mergeCorrections(remote?.text===text ? remote.issues : [],
      local?.issues || [],instant));
  },[blocks,text,local,remote]);
}
