import {util} from "fabric";
import {getScanLines} from "./utils/scanRendering";
import {textRange} from "./utils/textFlow";

export function glyphBoxes(tb,start,end,matrix) {
  const [from,to]=textRange(tb,start,end);
  const boxes=[];
  let cursor=0, y=-tb.height/2;
  for(let row=0;row<tb.textLines.length && cursor<to;row++) {
    const h=tb.getHeightOfLine(row);
    const count=tb._textLines[row].length;
    if(from<cursor+count && to>cursor) {
      tb.getLineWidth(row);
      const bounds=tb.__charBounds[row];
      const first=bounds[Math.max(0,from-cursor)];
      const last=bounds[Math.min(count,to-cursor)-1];
      if(first && last) boxes.push({x:first.left+tb._getLineLeftOffset(row)-tb.width/2,
        y:y+h/tb.lineHeight-1,width:last.left+last.width-first.left,matrix});
    }
    cursor+=count+tb.missingNewlineOffset(row);
    y+=h;
  }
  return boxes;
}

export default function ScanProofMarks({image,canvas,blocks,words,issues,draft,zoom,onSelect}) {
  if(!canvas || !issues.length) return null;
  const rows=getScanLines(image);
  const layers=canvas.getObjects();
  const imageMatrix=image && util.multiplyTransformMatrices(image.calcTransformMatrix(),
    [1,0,0,1,-image.width/2,-image.height/2]);
  return issues.map(issue=>{
    const block=blocks.find(b=>b.id===issue.blockId);
    if(!block || (draft?.tb.visible && (draft.block.id===block.id || draft.merged?.includes(block.id)))) return null;
    const boxes=[];
    if(block.isEdited) {
      const tb=layers.find(o=>o.sourceRegionId===block.id && o.type==="textbox" && o.visible);
      if(tb) boxes.push(...glyphBoxes(tb,issue.start,issue.end,tb.calcTransformMatrix()));
    } else if(image?.visible) {
      for(const {id,start,tb} of rows) {
        if(id!==block.id || start<0 || start>=issue.end || start+tb.text.length<=issue.start) continue;
        boxes.push(...glyphBoxes(tb,Math.max(0,issue.start-start),Math.min(tb.text.length,issue.end-start),
          util.multiplyTransformMatrices(imageMatrix,tb.calcTransformMatrix())));
      }
      if(!boxes.length) {
        let pos=0;
        for(const word of words) {
          if(word.parentBlockId!==block.id) continue;
          const start=block.text.indexOf(word.text,pos);
          if(start<0) continue;
          pos=start+word.text.length;
          if(start<issue.end && pos>issue.start) boxes.push({x:word.left,y:word.top+word.height,
            width:word.width,matrix:imageMatrix});
        }
      }
    }
    return boxes.map(({x,y,width,matrix},i)=>{
      const [a,b,c,d,e,f]=matrix;
      const scale=Math.max(.1,Math.hypot(c,d)*zoom);
      const label=issue.word+" \u2192 "+(issue.choices[0] || "Remove");
      return <button key={block.id+"-"+issue.start+"-"+i} type="button"
        className="scan-proof-line" title={label} aria-label={label}
        onMouseDown={event=>event.preventDefault()} onClick={()=>onSelect(block,issue)}
        style={{width,height:6/scale,borderBottomWidth:Math.ceil(2/scale),
          transform:"matrix("+[a,b,c,d,e+a*x+c*(y-5/scale),f+b*x+d*(y-5/scale)].join(",")+")"}}/>;
    });
  });
}
