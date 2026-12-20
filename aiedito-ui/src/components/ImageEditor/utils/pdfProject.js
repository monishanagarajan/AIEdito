import * as fabric from "fabric";
import { OPS, getDocument } from "pdfjs-dist";
import { jsPDF } from "jspdf";
import { API_BASE_URL } from "../../../config/api";
import { paintPlan, nativeText, vectorLayer } from "./pdfPaint";
import { renderExport } from "./designExport";

const origin = { originX:"left", originY:"top", strokeWidth:0 };
const fields = ["aieditoId","aieditoName","aieditoType","selectable","evented","aieditoRole",
  "lockMovementX","lockMovementY","perPixelTargetFind","aieditoBoxBounds","aieditoFilterValues","isReplacementText","sourceRegionId","customType"];
const surface = (width,height) => Object.assign(document.createElement("canvas"), {width:Math.ceil(width),height:Math.ceil(height)});
const locked = {selectable:false,evented:false,aieditoName:"Page background",aieditoType:"pdf-background"};

function thumbnail(canvas) {
  const scale = 288/Math.max(canvas.width,canvas.height);
  const preview = surface(canvas.width*scale,canvas.height*scale);
  const ctx=preview.getContext("2d");
  ctx.imageSmoothingQuality="high";
  ctx.drawImage(canvas,0,0,preview.width,preview.height);
  return preview.toDataURL();
}

export function snapshot(page,canvas) {
  canvas.discardActiveObject?.();
  return {...page, dimensions:{width:canvas.width,height:canvas.height},
    canvasData:canvas.toObject(fields), thumbnail:thumbnail(canvas.toCanvasElement(1))};
}

async function vision(route, imageBase64, lines) {
  const token = localStorage.getItem("aieditoToken");
  const response = await fetch(API_BASE_URL+"/api/image-ai/"+route,{
    method:"POST", credentials:"include", signal:AbortSignal.timeout(120000),
    headers:{"Content-Type":"application/json", ...(token && {Authorization:"Bearer "+token})},
    body:JSON.stringify({imageBase64,lines})
  });
  const data = await response.json();
  if (!response.ok || !data.success) throw Error(data.message || "Scan unavailable");
  return data;
}

async function scan(canvas) {
  const image = canvas.toDataURL();
  const {regions} = await vision("extract-text",image);
  const lines = regions.flatMap(r=>r.lines?.length ? r.lines : [r])
    .map(({text,left,top,width,height})=>({text,left,top,width,height}));
  const {elements} = await vision("decompose-design",image,lines);
  const layers = [];
  const seen = new Set();
  for (const e of elements) {
    const options = {...origin,left:e.left,top:e.top,fill:e.fill,aieditoName:e.name};
    if (e.type==="image") {
      const obj = await fabric.FabricImage.fromURL(e.src);
      obj.set({...options,scaleX:e.width/obj.width,scaleY:e.height/obj.height,
        ...(e.id==="elem-base-background" && locked)});
      layers.push(obj);
    } else if (e.type==="textbox") {
      const key=JSON.stringify([e.text,e.left,e.top]);
      if(seen.has(key)) continue;
      seen.add(key);
      const box = new fabric.Textbox(e.text,{...options,width:Math.max(e.width,e.text.length*e.fontSize*2),fontSize:e.fontSize,
        fontFamily:e.fontFamily || "Arial",fontWeight:e.fontWeight,fontStyle:e.fontStyle,textAlign:e.textAlign});
      box.set({width:box.calcTextWidth()+1});
      box.set({scaleX:e.width/box.width,scaleY:Math.min(1,e.height/box.height)});
      layers.push(box);
    } else if (e.type==="rect") layers.push(new fabric.Rect({...options,width:e.width,height:e.height}));
    else if (e.type==="circle") layers.push(new fabric.Circle({...options,radius:e.width/2,scaleY:e.height/e.width}));
    else throw Error("Unsupported scan layer");
  }
  if (!layers.length || !layers.some(o=>o.selectable)) throw Error("No editable regions");
  return layers;
}

// Capture ordinary bitmap paints at their actual canvas transform. Leave grouped,
// masked and unsupported operations in the PDF.js-rendered background.
async function nativeLayers(page, viewport, content, ops, plan) {
  const paper = surface(viewport.width,viewport.height);
  const ctx = paper.getContext("2d",{willReadFrequently:true});
  const {fnArray} = ops;
  const layers=[],placements=new Map();
  let imageCount=0;
  // Keep unsupported paint runs in their original position in the stack.
  // Only split the raster where an editable operation follows visible ink.
  let ink=false, splits=0;
  const empty=()=>ctx.createImageData(paper.width,paper.height);
  for(const name of ["fill","stroke","fillText","strokeText","strokeRect","fillRect","putImageData"]) {
    const paint=ctx[name].bind(ctx);
    ctx[name]=(...args)=>{ink=true;return paint(...args);};
  }
  function flush() {
    if(!ink) return;
    const pixels=ctx.getImageData(0,0,paper.width,paper.height);
    let left=paper.width,top=paper.height,right=0,bottom=0;
    for(let y=0;y<paper.height;y++) {
      for(let x=0,i=y*paper.width*4+3;x<paper.width;x++,i+=4) {
        if(!pixels.data[i]) continue;
        left=Math.min(left,x);right=Math.max(right,x+1);
        top=Math.min(top,y);bottom=y+1;
      }
    }
    if(right>left) {
      if(++splits>32) throw Error("Complex compositing");
      const tile=surface(right-left,bottom-top);
      tile.getContext("2d").drawImage(paper,-left,-top);
      layers.push(new fabric.FabricImage(tile,{...origin,...locked,left,top}));
      ctx.putImageData(empty(),0,0);
    }
    ink=false;
  }
  const keyFor=obj=>[obj.type,obj.text,Math.round(obj.left*2),Math.round(obj.top*2),
    Math.round(obj.width*obj.scaleX),Math.round(obj.height*obj.scaleY),obj.angle].join("|");
  function add(obj) {
    flush();
    const key=keyFor(obj);
    const previous=placements.get(key);
    // Ignore repeated paints at the same position, never reuse across pages.
    if(previous && obj.type==="textbox" && previous.fill===obj.fill) return;
    if(previous && obj.type==="image") {
      const pixels=o=>o.getElement().getContext("2d").getImageData(0,0,o.width,o.height).data;
      const a=pixels(previous),b=pixels(obj);
      if(a.length===b.length && a.every((v,i)=>v===b[i])) return;
    }
    placements.set(key,obj);
    layers.push(obj);
  }
  const draw = ctx.drawImage.bind(ctx);
  let op;
  ctx.drawImage = (source,...args) => {
    if (![OPS.paintImageXObject,OPS.paintInlineImageXObject].includes(op) || imageCount>=64 || !simple())
      { ink=true; return draw(source,...args); }
    const t = ctx.getTransform();
    const [x,y,w,h] = args.length===8 ? args.slice(4) : [...args,source.width,source.height];
    const points = [[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(([x,y])=>t.transformPoint({x,y}));
    const left = Math.max(0,Math.floor(Math.min(...points.map(p=>p.x))));
    const top = Math.max(0,Math.floor(Math.min(...points.map(p=>p.y))));
    const width = Math.min(paper.width,Math.ceil(Math.max(...points.map(p=>p.x))))-left;
    const height = Math.min(paper.height,Math.ceil(Math.max(...points.map(p=>p.y))))-top;
    if (!(width>=5 && height>=5)) {ink=true;return draw(source,...args);}
    const asset = surface(width,height);
    const dest = asset.getContext("2d");
    dest.setTransform(t.a,t.b,t.c,t.d,t.e-left,t.f-top);
    dest.globalAlpha=ctx.globalAlpha;
    dest.drawImage(source,...args);
    imageCount++;
    add(new fabric.FabricImage(asset,{...origin,left,top,aieditoName:"PDF image"}));
  };
  let groupDepth=0,clipped=false;
  const stack=[];
  function simple(){
    return !groupDepth && !clipped && ctx.globalCompositeOperation==="source-over" &&
      typeof ctx.fillStyle==="string";
  }
  await page.render({canvas:paper,viewport,background:"rgba(0,0,0,0)",operationsFilter:i=>{
    op=fnArray[i];
    if(op===OPS.save) stack.push(clipped);
    if(op===OPS.restore) clipped=stack.pop() ?? false;
    if(op===OPS.clip || op===OPS.eoClip) clipped=true;
    if(op===OPS.beginGroup || op===OPS.beginAnnotation) groupDepth++;
    if(op===OPS.endGroup || op===OPS.endAnnotation) groupDepth--;
    if(!simple()) return true;
    if(plan.paths.has(i)){
      const shape=vectorLayer(plan.paths.get(i),ctx);
      if(shape && shape.width>0 && shape.height>0) {
        flush();
        layers.push(shape);
        return false;
      }
    }
    if(plan.editable && (op===OPS.showText || op===OPS.showSpacedText)) {
      for(const item of plan.runs.get(i) || []) {
        add(nativeText({...item,family:content.styles[item.fontName]?.fontFamily},page,viewport,ctx));
      }
      return false;
    }
    return true;
  }}).promise;
  flush();
  // A page with bitmap resources retains a non-interactive paper layer.
  if(imageCount && layers[0]?.selectable) {
    const white=surface(paper.width,paper.height);
    white.getContext("2d").fillStyle="white";
    white.getContext("2d").fillRect(0,0,white.width,white.height);
    layers.unshift(new fabric.FabricImage(white,{...origin,...locked}));
  }
  return layers;
}

export async function importPdf(file,progress) {
  const pdf = await getDocument({data:await file.arrayBuffer(),maxImageSize:24000000}).promise;
  const pages=[];
  let bytes=0;
  try {
    if(pdf.numPages>40) throw Error("Visual editing supports up to 40 pages.");
    for(let n=1;n<=pdf.numPages;n++) {
      const report=done=>progress("Page "+n+"/"+pdf.numPages+" · "+done+"/"+pdf.numPages+" completed",done,pdf.numPages);
      report(n-1);
      try {
      const page = await pdf.getPage(n);
      const {width,height} = page.getViewport({scale:1});
      if(!(width>0 && height>0 && Math.max(width,height)<=14400)) throw Error("Unsupported PDF dimensions");
      const viewport = page.getViewport({scale:Math.min(2,2200/Math.max(width,height))});
      const content = await page.getTextContent();
      if(content.items.length>3000) throw Error("Too many elements on page "+n);
      const ops = await page.getOperatorList();
      const plan = paintPlan(ops,content);
      const preview = surface(viewport.width,viewport.height);
      await page.render({canvas:preview,viewport,recordImages:true}).promise;
      let layers, warning;
      // Scanners often add invisible search text above the photographed page.
      // Rendering those strings again would leave the scanned lettering behind.
      const hidden = ops.fnArray.some((op,i)=>op===OPS.setTextRenderingMode && ops.argsArray[i][0]===3);
      const bitmap = ops.fnArray.some(op=>op===OPS.paintImageXObject || op===OPS.paintInlineImageXObject);
      // PDF.js records three normalized corners for each image placement.
      // A small standalone logo is a native image, not a scan of the page.
      const coords=page.imageCoordinates;
      let coverage=0;
      for(let i=0;i+5<coords?.length;i+=6) {
        const [x,y,u,v,s,t]=coords.subarray(i,i+6);
        coverage+=Math.abs((u-x)*(t-y)-(v-y)*(s-x));
      }
      // Outlined slides and cropped photographs contain lettering baked into
      // the artwork. Keep PDF.js's exact composite until the user requests OCR.
      const hasText=content.items.some(item=>item.str?.trim());
      const composite=bitmap && !hasText && (ops.fnArray.includes(OPS.eoClip) ||
        ops.fnArray.filter(op=>op===OPS.constructPath).length>12);
      if(composite) {
        layers=[new fabric.FabricImage(preview,{...origin,aieditoType:"pdf-scan",
          aieditoName:"Original page",lockMovementX:true,lockMovementY:true})];
      } else if(!bitmap || (coords?.length && coverage<.65 && !hidden) || (!hidden && content.items.some(item=>item.str?.trim())))
        try { layers = await nativeLayers(page,viewport,content,ops,plan); }
        catch { warning="Page "+n+": unsupported layout preserved."; layers=[new fabric.FabricImage(preview,{...origin,...locked})]; }
      else {
        try { layers = await scan(preview); }
        catch { warning="Page "+n+": scan unavailable or no regions found. Page preserved."; layers=[new fabric.FabricImage(preview,{...origin,...locked})]; }
      }
      const objects = layers.map((obj,i)=>obj.set({aieditoId:"pdf-"+n+"-"+i}).toObject(fields));
      const entry = {pageNumber:n,rotation:page.rotate,points:[width,height],warning,
        dimensions:{width:preview.width,height:preview.height},thumbnail:thumbnail(preview),
        canvasData:{objects,background:"white"}};
      bytes+=new Blob([JSON.stringify(entry)]).size;
      if(bytes>20000000) throw Error("Editable PDF exceeds the 20 MB project limit.");
      pages.push(entry);
      page.cleanup();
      report(n);
      await new Promise(resolve=>setTimeout(resolve,0));
      } catch(error) { throw Error("Page "+n+"/"+pdf.numPages+" failed: "+error.message); }
    }
    return {pdfPages:pages,title:file.name};
  } finally { await pdf.loadingTask.destroy(); }
}

export async function exportPdf(pages) {
  let pdf;
  for(const page of pages) {
    const [w,h]=page.points;
    const orientation=w>h?"landscape":"portrait";
    if(!pdf) pdf=new jsPDF({unit:"pt",format:page.points,orientation,compress:true});
    else pdf.addPage(page.points,orientation);
    const canvas = new fabric.StaticCanvas(null,page.dimensions);
    try {
      await canvas.loadFromJSON(page.canvasData);
      pdf.addImage(renderExport(canvas,1),"PNG",0,0,w,h);
    } finally { await canvas.dispose(); }
  }
  return pdf;
}
