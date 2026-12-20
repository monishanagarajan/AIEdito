import test from "node:test";
import assert from "node:assert/strict";
import { clarifyColorRows, scanBounds, sharpenScan, reviewLines, cleanLine } from "./scanClarity.js";

test("both edges have room and interior columns keep their positions",()=>{
  const box=scanBounds(0,430,430);
  assert.ok(box.left>0 && box.left+box.width<430);
  assert.deepEqual(scanBounds(60,300,430),{left:60,width:300});
});

test("sharpening improves edge contrast without changing flat areas or alpha",()=>{
  const data=new Uint8ClampedArray([240,240,240,180,80,20,20,20].flatMap(v=>[v,v,v,255]));
  sharpenScan({data,width:8,height:1});
  assert.equal(data[0],240);
  assert.equal(data[28],20);
  assert.ok(data[12]-data[16]>100);
  assert.equal(data[15],255);
});

test("line review preserves OCR wording, line order and edits",()=>{
  const lines=[{text:"ourney",width:100,height:20},{text:"next",width:70,height:20}];
  const rows=reviewLines([{id:"a",lines},{id:"b",lines,isEdited:true}]);
  assert.deepEqual(rows.map(r=>r.text),["ourney","next"]);
  assert.equal(rows[0].parentId,"a");
});

test("repair removes edge remnants and keeps mixed highlights",()=>{
  const data=new Uint8ClampedArray(40*20*4).fill(255);
  for(let y=0;y<20;y++) for(let x=0;x<20;x++) data.set([68,78,118,255],4*(y*40+x));
  data.set([0,0,0,255],4*(10*40+39));
  const bands=cleanLine({data,width:40,height:20},{left:0,top:0,width:35,height:20});
  assert.equal(bands[0].dark,true);
  assert.equal(bands.at(-1).dark,false);
  assert.equal(data[4*(10*40+39)],255);
});

test("faint light ink becomes clearer without recolouring the strip or white paper",()=>{
  const data=new Uint8ClampedArray(40*4);
  for (let i=0;i<40;i++) data.set([70,75,120,255],4*i);
  data.set([180,182,201,255],4);
  data.set([255,255,255,255],8);
  assert.equal(clarifyColorRows({data,width:40,height:1}),true);
  assert.ok(data[4]>180 && data[5]>182 && data[6]>201);
  assert.deepEqual([...data.slice(0,4)],[70,75,120,255]);
  assert.deepEqual([...data.slice(8,12)],[255,255,255,255]);
});
