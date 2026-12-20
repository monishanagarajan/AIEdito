import test from "node:test";
import assert from "node:assert/strict";
import { highlightedRun, selectedScanRange } from "./scanSelection.js";

const blocks = ["first repeated repeated", "word on next line"].map((text,id)=>({
  id:String(id),text,left:5,top:20*id,width:100,height:16
}));
test("drag across two OCR lines in either direction keeps text outside the selection",()=>{
  const a="0-l-0-w-2", b="1-l-0-w-2";
  for (const [from,to] of [[a,b],[b,a]]) {
    const {block,offsets,merged} = selectedScanRange(blocks,from,to);
    assert.equal(block.text.slice(...offsets),"repeated word on next");
    assert.equal(block.text.slice(offsets[1])," line");
    assert.deepEqual(merged,["1"]);
    assert.equal(block.lines.length,2);
  }
});
test("a partial selection does not merge adjacent blocks",()=>{
  const {block,offsets,merged} = selectedScanRange(blocks,"1-l-0-w-1","1-l-0-w-2");
  assert.equal(block.text.slice(...offsets),"on next");
  assert.deepEqual(merged,[]);
});

const mixed={id:"para",text:"start pale white normal next",words:
  ["start","pale","white","normal","next"].map((text,i)=>({text,left:i*30,top:5,width:27,height:14}))};
const bands=[{id:"blue",left:30,top:0,width:60,height:24}];
test("one tap selects all highlighted words and leaves both neighbours alone",()=>{
  const selection=highlightedRun(mixed,bands,"para-w-1");
  assert.equal(selection.run.text,"pale white");
  assert.deepEqual(selection.offsets,[0,10]);
  assert.equal(selection.before.text,"start");
  assert.equal(selection.after.text,"normal next");
  assert.equal(highlightedRun(mixed,bands,"para-w-3"),null);
  assert.equal(mixed.words.length,5);
});
test("highlighted drag works in either direction and across the boundary",()=>{
  const band=[{...bands[0],width:90}];
  const selection=highlightedRun(mixed,band,"para-w-3","para-w-2");
  assert.equal(selection.run.text.slice(...selection.offsets),"white normal");
  assert.equal(highlightedRun(mixed,band,"para-w-1","para-w-4"),null);
  const full=selectedScanRange([mixed],"para-w-1","para-w-4");
  assert.equal(full.block.text.slice(...full.offsets),"pale white normal next");
});
