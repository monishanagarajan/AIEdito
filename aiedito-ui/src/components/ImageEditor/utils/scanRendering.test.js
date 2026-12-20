import test from "node:test";
import assert from "node:assert/strict";
import { previewLines, installScanRendering } from "./scanRendering.js";
import { cleanLine } from "./scanClarity.js";

const row={left:0,top:8,width:120,height:22,text:"upper line"};
const blocks=[{...row,id:"heading"},{...row,top:48,id:"band"},{...row,top:90,id:"lower",isEdited:true}];

test("only the two unedited rows render over a partially edited scan",()=>{
  const draft={block:blocks[0],tb:{visible:false}};
  assert.deepEqual(previewLines(blocks,draft).map(l=>l.parentId),["heading","band"]);
  draft.tb.visible=true;
  assert.deepEqual(previewLines(blocks,draft).map(l=>l.parentId),["band"]);
  draft.merged=["band"];
  assert.deepEqual(previewLines(blocks,draft),[]);
});

test("Compare and design serialization always retain source pixels",()=>{
  const fill=()=>42,src=()=>"original";
  const image={width:430,height:255,_renderFill:fill,getSrc:src};
  const dispose=installScanRendering(image,blocks,()=>null,()=>true);
  assert.equal(image._renderFill(),42);
  assert.equal(image.getSrc(true),"original");
  assert.equal(image.getSrc(),"original");
  dispose();
  assert.equal(image._renderFill,fill);
  assert.equal(image.getSrc,src);
});

test("tight OCR bounds clear descenders without extending the blue strip",()=>{
  const width=120,height=40;
  const data=new Uint8ClampedArray(width*height*4).fill(255);
  const pos=(x,y)=>4*(y*width+x);
  for(let y=5;y<33;y++) for(let x=0;x<53;x++) data.set([70,75,120,255],pos(x,y));
  data.set([10,10,10,255],pos(80,32));
  const bands=cleanLine({width,height,data},row);
  assert.equal(data[pos(80,32)],255);
  assert.equal(data[pos(12,4)],255);
  assert.equal(data[pos(52,20)],70);
  assert.equal(data[pos(53,20)],255);
  assert.equal(bands.find(b=>!b.dark).x,53);
});
