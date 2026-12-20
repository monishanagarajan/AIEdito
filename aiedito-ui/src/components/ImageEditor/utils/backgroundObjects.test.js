import test from "node:test";
import assert from "node:assert/strict";
import {findBoxes, eraseBox, mergeBoxes} from "./backgroundObjects.js";
import {brandedName} from "./designExport.js";

test("separate square and banner on a page without text",()=>{
  const data=new Uint8ClampedArray(120*100*4).fill(255);
  const pixels={width:120,height:100,data};
  for(const [x,y,w,h] of [[8,5,30,30],[0,60,110,24]])
    for(let j=y;j<y+h;j++) for(let i=x;i<x+w;i++) data.set([33,52,125,255],4*(120*j+i));
  const boxes=findBoxes(pixels);
  assert.deepEqual(boxes.map(b=>b.name),["Rectangle","Square"]);
  assert.equal(mergeBoxes(boxes,boxes).length,2);
  eraseBox(pixels,{x:0,y:60,width:110,height:24});
  assert.deepEqual(findBoxes(pixels).map(b=>b.name),["Square"]);
});

test("saving and re-exporting keeps a single brand prefix",()=>{
  assert.equal(brandedName(brandedName("photo.jpg"),true),"AIEdito.photo");
  assert.equal(brandedName("plan.v2"),"AIEdito.plan.v2");
});
