import {LocalLinter} from "harper.js";
import {binary} from "harper.js/binary";
import {checkGrammar} from "./grammarCheck.js";

const linter=new LocalLinter({binary});
self.onmessage=async ({data})=>{
  const {id,input}=data;
  try {
    self.postMessage({id,issues:await checkGrammar(linter,input)});
  } catch {
    self.postMessage({id,issues:[],unavailable:true});
  }
};
