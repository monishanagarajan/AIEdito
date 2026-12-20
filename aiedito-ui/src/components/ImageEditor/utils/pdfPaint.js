import * as fabric from "fabric";
import { OPS, Util } from "pdfjs-dist";

const origin={originX:"left",originY:"top",strokeWidth:0};
const compact=value=>value.normalize("NFKC").replace(/\s/g,"");

// PDF.js can split a line into several showText operations, or combine multiple
// runs into one text item. Only substitute runs whose glyph ranges agree.
export function paintPlan(ops,content) {
  const paths=new Map(), runs=new Map();
  let glyphs="", offset=0, text="", unsafe=false;
  const spans=[];
  for(let i=0;i<ops.fnArray.length;i++) {
    const op=ops.fnArray[i], args=ops.argsArray[i];
    if(op===OPS.constructPath) {
      const [paint,[raw]]=args;
      // Save before PDF.js turns the command stream into an opaque Path2D.
      if((paint===OPS.fill || paint===OPS.eoFill) && raw?.length<=1024)
        paths.set(i,{paint,raw:Array.from(raw)});
    }
    if(op===OPS.setTextRenderingMode && args[0]!==0) unsafe=true;
    if(op===OPS.showText || op===OPS.showSpacedText) {
      const word=compact(args[0].map(g=>g?.unicode || "").join(""));
      if(word) {
        spans.push({i,start:glyphs.length,end:glyphs.length+word.length});
        glyphs+=word;
      }
    }
  }
  const items=content.items.filter(item=>item.str?.trim());
  let cursor=0;
  for(const item of items) {
    const value=compact(item.str);
    text+=value;
    const [a,b,c,d]=item.transform;
    if(!item.width || item.dir!=="ltr" || a*d-b*c<=0 || Math.abs(a*c+b*d)>.01*Math.hypot(a,b)*Math.hypot(c,d))
      unsafe=true;
    while(cursor<spans.length && spans[cursor].end<=offset) cursor++;
    if(spans[cursor]) {
      const key=spans[cursor].i;
      if(!runs.has(key)) runs.set(key,[]);
      runs.get(key).push(item);
    }
    offset+=value.length;
  }
  return {paths,runs,editable:!unsafe && text===glyphs && !!text};
}

export function nativeText(item,page,viewport,ctx) {
  const [a,b,c,d,x,y]=Util.transform(viewport.transform,item.transform);
  const angle=Math.atan2(b,a);
  const size=Math.hypot(c,d);
  const width=item.width*Math.hypot(...viewport.transform.slice(0,2));
  const font=page.commonObjs.has(item.fontName) ? page.commonObjs.get(item.fontName) : null;
  const family=font?.loadedName && !font.missingFile ? font.loadedName :
    /courier/i.test(font?.name) ? "Courier New" : /times/i.test(font?.name) ? "Times New Roman" :
      /helvetica/i.test(font?.name) ? "Arial" : item.family || "sans-serif";
  const obj=new fabric.Textbox(item.str,{...origin,angle:angle*180/Math.PI,fontSize:size,
    fontFamily:family,fontWeight:font?.bold || /bold/i.test(font?.name) ? "bold":"normal",
    fontStyle:font?.italic || /italic|oblique/i.test(font?.name) ? "italic":"normal",
    width:Math.max(width*2,size*item.str.length*2),fill:ctx.fillStyle,opacity:ctx.globalAlpha,
    padding:0,minWidth:1,aieditoName:item.str.slice(0,40)});
  obj.set({width:obj.calcTextWidth()+.05});
  // PDF coordinates describe the baseline, Fabric positions the top of the line box.
  const baseline=obj.height*(1-obj._fontSizeFraction);
  obj.set({left:x+Math.sin(angle)*baseline,top:y-Math.cos(angle)*baseline,scaleX:width/obj.width});
  return obj;
}

// PDF.js DrawOPS for solid paths. Transform each point with the live drawing
// matrix, which includes page rotation, crop offsets and nested transforms.
export function vectorLayer({raw,paint},ctx) {
  const matrix=ctx.getTransform(),path=[];
  for(let i=0;i<raw.length;) {
    const code=raw[i++], count=[1,1,3,2,0][code];
    if(count===undefined || i+count*2>raw.length) return null;
    const command=[["M","L","C","Q","Z"][code]];
    for(let j=0;j<count;j++){
      const p=matrix.transformPoint({x:raw[i++],y:raw[i++]});
      command.push(p.x,p.y);
    }
    path.push(command);
  }
  if(!path.length || path[0][0]!=="M") return null;
  const props={...origin,fill:ctx.fillStyle,opacity:ctx.globalAlpha,fillRule:paint===OPS.eoFill?"evenodd":"nonzero"};
  if(/^MLLLZ?$/.test(path.map(c=>c[0]).join(""))) {
    const points=path.slice(0,4);
    const xs=points.map(p=>p[1]),ys=points.map(p=>p[2]);
    if(points.every((p,i)=>Math.abs(p[1]-xs[(i+1)%4])<.01 || Math.abs(p[2]-ys[(i+1)%4])<.01)){
      const left=Math.min(...xs),top=Math.min(...ys);
      return new fabric.Rect({...props,left,top,width:Math.max(...xs)-left,height:Math.max(...ys)-top,
        aieditoName:"Rectangle"});
    }
  }
  return new fabric.Path(path,{...props,aieditoName:"PDF graphic",perPixelTargetFind:true});
}
