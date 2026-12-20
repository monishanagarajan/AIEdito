import test from "node:test";
import assert from "node:assert/strict";
import {blockCorrections,correctionSpans,draftCorrections,mergeCorrections} from "./scanGrammar.js";

test("a missing space is one correction, without consuming the next word",()=>{
  const issues=correctionSpans("my dear.thousand miles","my dear. Thousand miles","gemini");
  assert.deepEqual(issues.map(i=>[i.word,i.choices[0]]),[["dear.thousand","dear. Thousand"]]);
});
test("multiple corrections map to their own blocks and preserve repeated words",()=>{
  const blocks=[{id:"h",text:"They is here"},{id:"b",text:"They is readingg books."}];
  const issues=blockCorrections(blocks,correctionSpans(blocks.map(b=>b.text).join("\n"),
    "They are here\nThey are reading books.","gemini"));
  assert.deepEqual(issues.map(i=>[i.blockId,i.start,i.word,i.choices[0]]),
    [["h",5,"is","are"],["b",5,"is","are"],["b",8,"readingg","reading"]]);
  const draft={block:blocks[1],scanStart:5,originalWord:"is readingg"};
  assert.deepEqual(draftCorrections(issues,draft,draft.originalWord).map(i=>i.start),[0,3]);
  assert.deepEqual(draftCorrections(issues,draft,"are reading"),[]);
});
test("insertions, duplicate removal and Unicode keep the source positions",()=>{
  const text="\u{1F4D6} He reading the the book.";
  const issues=correctionSpans(text,"\u{1F4D6} He is reading the book.","gemini");
  assert.equal(issues.length,2);
  let result=text;
  for(const i of issues.reverse()) result=result.slice(0,i.start)+i.choices[0]+result.slice(i.end);
  assert.equal(result,"\u{1F4D6} He is reading the book.");
});
test("AI and offline checks share one underline, with the contextual AI correction",()=>{
  const ai=correctionSpans("wrod","word","gemini");
  const local=correctionSpans("wrod","rod","local");
  assert.deepEqual(mergeCorrections(ai,local,ai).map(i=>i.choices),[["word"]]);
  assert.deepEqual(correctionSpans("Correct.","Correct."),[]);
});
