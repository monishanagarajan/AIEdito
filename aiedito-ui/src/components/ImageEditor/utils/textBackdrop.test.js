import test from "node:test";
import assert from "node:assert/strict";
import { backdropColor, fitBackdrop, inkFor, isTextBackdrop, paintBackdrop } from "./textBackdrop.js";

test("a partial highlight belongs to the scanned line, unrelated graphics do not",()=>{
  const band={type:"image",left:0,top:94,width:193,height:36};
  const blocks=[{lines:[{text:"end of the earth; the road",left:0,top:101,width:421,height:24}]}];
  assert.ok(isTextBackdrop(band,blocks));
  assert.ok(!isTextBackdrop({...band,top:52},blocks));
  assert.ok(!isTextBackdrop({...band,width:36},blocks));
  assert.ok(!isTextBackdrop({...band,isExtracted:true},blocks));
});

test("selection measures the original band without painting over lettering",()=>{
  const width=40,height=18;
  const data=new Uint8ClampedArray(width*height*4).fill(255);
  for(let y=3;y<15;y++) for(let x=0;x<36;x++)
    if(x!==18) data.set([70,75,120,255],4*(y*width+x));
  const old=data.slice();
  const patch={data,width,height};
  assert.equal(backdropColor(patch),"#464b78");
  assert.deepEqual(fitBackdrop(patch,{x:1,y:1,width:36,height:12},"#464b78"),
    {x:0,y:3,width:36,height:12});
  assert.deepEqual(data,old);
});

test("light and dark background changes preserve ink and antialiasing",()=>{
  const src=new Uint8ClampedArray([70,75,120,255,160,165,188,255,255,255,255,255]);
  const out=src.slice();
  paintBackdrop(src,out,"#464b78","#075b65");
  assert.deepEqual([...out.slice(0,4)],[7,91,101,255]);
  assert.ok(out[4]>out[0] && out[4]<out[8]);
  assert.equal(out[8],255);
  paintBackdrop(src,out,"#464b78","#ffe993");
  assert.equal(inkFor("#ffe993"),"#101827");
  assert.ok(out[4]<out[0] && out[4]>out[8]);
  assert.deepEqual([...out.slice(8)],[16,24,39,255]);
});
