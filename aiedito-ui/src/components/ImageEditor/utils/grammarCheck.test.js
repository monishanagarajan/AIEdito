import test from "node:test";
import assert from "node:assert/strict";
import {LocalLinter} from "harper.js";
import {binaryInlined as binary} from "harper.js/binaryInlined";
import {grammarInput,checkGrammar} from "./grammarCheck.js";

const engine=new LocalLinter({binary});
const check=text=>checkGrammar(engine,grammarInput(null,text));
test("check the whole question without flagging a valid short question",async()=>{
  const [issue]=await check("What for the meaning of this?");
  assert.deepEqual([issue.start,issue.end,issue.choices[0]],[5,8,"is"]);
  assert.deepEqual(await check("What for?"),[]);
  assert.deepEqual(await check("What is the meaning of this?"),[]);
});
test("check the current word in context and keep changes within that word",async()=>{
  const draft={original:"She goes to school.",tb:{graphemeSplit:Array.from.bind(Array)},originalStart:4,originalEnd:8};
  const [issue]=await checkGrammar(engine,grammarInput(draft,"go"));
  assert.deepEqual([issue.start,issue.end,issue.choices[0]],[0,2,"goes"]);
  assert.deepEqual(await checkGrammar(engine,grammarInput(draft,"walks")),[]);
});
test("report spelling and agreement in the same sentence",async()=>{
  const issues=await check("They is readingg books.");
  assert.ok(issues.some(i=>i.word==="is" && i.choices.includes("are")));
  assert.ok(issues.some(i=>i.word==="readingg" && i.choices.includes("reading")));
});
