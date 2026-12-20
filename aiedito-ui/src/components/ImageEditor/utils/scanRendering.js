import { Textbox } from "fabric";
import { scanBounds, reviewLines, cleanLine } from "./scanClarity.js";
import { editorMark } from "./designExport.js";

// Use the same fitted glyphs for display and for the explicit Rebuild text action.
export function layoutScanLine(line,pixels,image,canvas,left=0,top=0,sx=1,sy=1) {
  const mark=editorMark(canvas.width,canvas.height);
  const bands = cleanLine(pixels,line);
  // OCR returns tight ink bounds, while Fabric measures the entire em box.
  // Allow ascenders and descenders to extend equally into the line spacing.
  const bounds = scanBounds(line.left,line.width,image.width);
  const x = left+bounds.left*sx;
  const centerY=top+(line.top+line.height/2)*sy;
  const h=Math.max(1,Math.min(line.height*sy*1.32,2*(centerY-1),2*(canvas.height-centerY-1)));
  const y=centerY-h/2;
  const right = y+h > mark.y-mark.size && x < mark.x-4*mark.size
    ? mark.x-4*mark.size : canvas.width-2;
  const w = Math.max(1,Math.min(bounds.width*sx,right-x));
  const tb = new Textbox(line.text.trim(),{
    left:x,top:y,originX:"left",originY:"top",width:w,
    fontFamily:"Arial",fontSize:h*.94,lineHeight:1,fill:"#20242b",
    strokeWidth:0,objectCaching:false,minWidth:1,padding:1,cornerSize:6,
    aieditoId:"tb-"+line.id,sourceRegionId:line.id,isReplacementText:true,
    aieditoType:"replacement-text",aieditoName:line.roleLabel || "Text",
    aieditoBoxBounds:{paragraph:true,left:x,top:y,width:w,height:h}
  });
  // Measure the unwrapped line first so a correction cannot push the
  // last word into the next row. Keep the text as editable vector glyphs.
  tb.set("width",Math.max(w,tb.text.length*h*2));
  tb.initDimensions();
  const length=Math.max(1,tb.getLineWidth(0));
  const scale=Math.min(1,w/(length+1),h/tb.height);
  tb.set({width:w/scale,scaleX:scale,scaleY:scale,top:y+(h-tb.height*scale)/2});
  tb.initDimensions();
  tb.aieditoBoxBounds.fitScale=scale;
  tb.getLineWidth(0); // Populate glyph positions after resizing.
  for(let i=0;i<tb._textLines[0].length;i++) {
    const glyph = tb.__charBounds[0][i];
    const center = bounds.left+(glyph.left+glyph.width/2)*scale/sx;
    const band = bands.find(b=>b.x<=center && b.end>center);
    if (!band) continue;
    const radius=glyph.width*scale/(2*sx);
    const crossesEdge=bands.some(b=>b.dark!==band.dark && b.x<center+radius && b.end>center-radius);
    if (band.dark || crossesEdge) {
      const fill=band.dark ? "#ffffff" : "#20242b";
      const stroke=band.dark ? "#20242b" : "#ffffff";
      tb.setSelectionStyles(crossesEdge ? {fill,stroke,strokeWidth:1} : {fill},i,i+1);
    }
  }
  tb.setCoords();
  return tb;
}

// Only redraw low-resolution lines on uniform paper or a flat highlight.
// Never cover a photo, a rotated baseline or an already editable layer.
export function previewLines(blocks,draft) {
  const hidden=new Set();
  if(draft?.tb.visible) {
    hidden.add(draft.block.id);
    for(const id of draft.merged || []) hidden.add(id);
  }
  return reviewLines(blocks.filter(b=>!hidden.has(b.id))).filter(line=>{
    const p=line.polygon;
    if(p?.length>=2 && Math.abs(p[1].y-p[0].y)>line.height*.2) return false;
    return line.height>=6 && line.height<=64 && line.width>=line.height &&
      line.left>=0 && line.top>=0 && !line.text.includes("\n");
  });
}

function flatBackground(pixels,line) {
  const {width,height,data}=pixels;
  const x0=Math.floor(line.left), y0=Math.floor(line.top);
  const x1=Math.min(width,Math.ceil(line.left+line.width));
  const y1=Math.min(height,Math.ceil(line.top+line.height));
  const bins=new Map();
  let count=0;
  for(let y=y0;y<y1;y+=2) for(let x=x0;x<x1;x+=2) {
    const i=4*(y*width+x);
    if(data[i+3]<245) return false;
    const key=(data[i]>>5)*64+(data[i+1]>>5)*8+(data[i+2]>>5);
    bins.set(key,(bins.get(key)||0)+1);
    count++;
  }
  const [first=0,second=0]=[...bins.values()].sort((a,b)=>b-a);
  return count>0 && (first+second)/count>=.5;
}

// The first edit must remove the same ink the preview replaced. A single
// perimeter colour is unreliable for text spanning a highlight and paper.
export function prepareFlatEdit(image,block) {
  if(image.angle || image.flipX || image.flipY || block.parentBlockId || block.wordEdits || image.filters?.length || image.hasCrop() ||
      image.width*image.height>3000000) return null;
  const lines=previewLines([block]);
  if(!lines.length || lines.length!==(block.lines?.length || 1)) return null;
  const surface=document.createElement("canvas");
  surface.width=image.width;
  surface.height=image.height;
  const ctx=surface.getContext("2d");
  ctx.drawImage(image.getElement(),0,0);
  const pixels=ctx.getImageData(0,0,surface.width,surface.height);
  if(!lines.every(line=>flatBackground(pixels,line))) return null;
  for(const line of lines) cleanLine(pixels,line);
  ctx.putImageData(pixels,0,0);
  return {surface,pixels};
}

export function matchScanInk(tb,image,pixels) {
  const center=image.getCenterPoint();
  const left=center.x-image.width*image.scaleX/2;
  const top=center.y-image.height*image.scaleY/2;
  let offset=0,y=tb.top;
  for(let row=0;row<tb.textLines.length;row++) {
    tb.getLineWidth(row);
    const h=tb.getHeightOfLine(row)*tb.scaleY;
    const py=Math.floor((y+h/2-top)/image.scaleY);
    for(let i=0;i<tb._textLines[row].length;i++) {
      const glyph=tb.__charBounds[row][i];
      const px=Math.floor((tb.left+(glyph.left+glyph.width/2)*tb.scaleX-left)/image.scaleX);
      if(px<0 || px>=pixels.width || py<0 || py>=pixels.height) continue;
      const p=(py*pixels.width+px)*4;
      const data=pixels.data;
      const dark=.299*data[p]+.587*data[p+1]+.114*data[p+2]<145;
      if(dark || tb.getSelectionStyles(offset+i,offset+i+1)[0]?.fill==="#ffffff")
        tb.setSelectionStyles({fill:dark?"#ffffff":"#20242b"},offset+i,offset+i+1);
    }
    offset+=tb._textLines[row].length+tb.missingNewlineOffset(row);
    y+=h;
  }
}

// Keep measured line boxes available to the editor-only proofing overlay.
const measuredLines=new WeakMap();
export const getScanLines=image=>measuredLines.get(image) || [];

function buildPreview(image,source,blocks,draft) {
  const lines=previewLines(blocks,draft);
  if(!lines.length) return null;
  const background=document.createElement("canvas");
  background.width=image.width;
  background.height=image.height;
  const ctx=background.getContext("2d");
  ctx.drawImage(source,0,0);
  const pixels=ctx.getImageData(0,0,image.width,image.height);
  const offsets=new Map();
  const measured=[];
  for(const line of lines) {
    const text=blocks.find(block=>block.id===line.parentId)?.text || "";
    const start=text.indexOf(line.text.trim(),offsets.get(line.parentId) || 0);
    if(start>=0) offsets.set(line.parentId,start+line.text.trim().length);
    if(flatBackground(pixels,line)) measured.push({id:line.parentId,start,
      tb:layoutScanLine(line,pixels,image,image)});
  }
  measuredLines.set(image,measured);
  const layers=measured.map(item=>item.tb);
  if(!layers.length) return null;
  ctx.putImageData(pixels,0,0);
  return context=>{
    context.drawImage(background,0,0);
    for(const layer of layers) layer.render(context);
  };
}

// Keep original image pixels for OCR, selection, colour sampling, undo and save.
// Fabric renders the image in local coordinates on both the canvas and export.
export function installScanRendering(image,blocks,getDraft,isComparing) {
  if(!image || !blocks.length || image.width*image.height>3000000) return;
  const fill=image._renderFill;
  const getSrc=image.getSrc;
  let source,active,draw;
  function currentPreview() {
    if(isComparing() || image.filters?.length || image.hasCrop()) return null;
    const element=image.getElement();
    const draft=getDraft();
    const editing=draft?.tb.visible ? draft : null;
    if(element!==source || active!==editing) {
      source=element;
      active=editing;
      draw=null;
      measuredLines.delete(image);
      try {
        draw=buildPreview(image,source,blocks,editing);
      } catch (error) {
        console.warn("Using original scan pixels",error);
      }
    }
    return draw;
  }
  image._renderFill=function(ctx) {
    const render=currentPreview();
    if(!render) return fill.call(this,ctx);
    ctx.save();
    ctx.translate(-this.width/2,-this.height/2);
    render(ctx);
    ctx.restore();
  };
  // Fabric asks for the filtered source when embedding an image in SVG.
  image.getSrc=function(filtered) {
    const render=filtered && currentPreview();
    if(!render) return getSrc.call(this,filtered);
    const output=document.createElement("canvas");
    output.width=this.width*2;
    output.height=this.height*2;
    const ctx=output.getContext("2d");
    ctx.scale(2,2);
    render(ctx);
    return output.toDataURL();
  };
  image.dirty=true;
  image.canvas?.requestRenderAll();
  return ()=>{
    measuredLines.delete(image);
    image._renderFill=fill;
    image.getSrc=getSrc;
    image.dirty=true;
    image.canvas?.requestRenderAll();
  };
}
