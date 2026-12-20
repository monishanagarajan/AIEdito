import { buildCanvasWordTargets } from "./ocrBlockUtils.js";
import { wordSelection } from "./textFlow.js";

// Keep unselected prefixes and suffixes in the layer, outside the edit field.
export function selectedScanRange(blocks, first, last) {
  const targets = buildCanvasWordTargets(blocks);
  const a = targets.findIndex(w => w.id === first);
  const b = targets.findIndex(w => w.id === last);
  if (a < 0 || b < 0) return null;
  const from = targets[Math.min(a,b)], to = targets[Math.max(a,b)];
  const parts = blocks.slice(blocks.findIndex(x => x.id === from.parentBlockId),
    blocks.findIndex(x => x.id === to.parentBlockId) + 1);
  if (parts.some(p => p.isEdited || p.wordEdits)) return null;
  const text = parts.map(p => p.text).join(" ");
  const words = buildCanvasWordTargets(parts);
  const [start,firstEnd] = wordSelection(text,words,from.id);
  const [,end] = wordSelection(text,words,to.id);
  if (firstEnd <= start || end <= start) return null;
  const block = {...parts[0], text};
  if (parts.length > 1) {
    block.lines = parts.flatMap(p => p.lines?.length ? p.lines : [p]);
    block.words = words;
    block.left = Math.min(...parts.map(p => p.left));
    block.top = Math.min(...parts.map(p => p.top));
    block.width = Math.max(...parts.map(p => p.left + p.width)) - block.left;
    block.height = Math.max(...parts.map(p => p.top + p.height)) - block.top;
  }
  return {block, offsets:[start,end], merged:parts.slice(1).map(p => p.id)};
}

// A highlight can stop halfway through a line. Split only on a committed
// edit so selecting or copying never changes the document or its outline.
export function highlightedRun(block,bands,first,last=first) {
  if (!block || block.isEdited || block.wordEdits || !bands.length) return null;
  const words=buildCanvasWordTargets([block]);
  const index=words.findIndex(w=>w.id===first);
  const endIndex=words.findIndex(w=>w.id===last);
  if (index<0 || endIndex<0) return null;
  const inside=(w,b)=>w.left+w.width/2>=b.left && w.left+w.width/2<=b.left+b.width &&
    w.top+w.height/2>=b.top && w.top+w.height/2<=b.top+b.height;
  const band=bands.find(b=>inside(words[index],b) && inside(words[endIndex],b));
  if (!band) return null;
  let a=Math.min(index,endIndex), b=Math.max(index,endIndex);
  while(a>0 && inside(words[a-1],band)) a--;
  while(b+1<words.length && inside(words[b+1],band)) b++;
  const span=i=>wordSelection(block.text,words,words[i].id);
  const start=span(a)[0], end=span(b)[1];
  if (!span(a)[1] || end<=start) return null;
  const offsets=first===last ? [0,end-start] :
    [span(Math.min(index,endIndex))[0]-start,span(Math.max(index,endIndex))[1]-start];
  if (offsets[0]<0 || offsets[1]<=offsets[0]) return null;
  const part=(items,text,suffix)=>{
    const left=Math.min(...items.map(w=>w.left)), top=Math.min(...items.map(w=>w.top));
    const width=Math.max(...items.map(w=>w.left+w.width))-left;
    const height=Math.max(...items.map(w=>w.top+w.height))-top;
    const lines=block.lines?.filter(line=>items.some(w=>w.top+w.height/2>=line.top &&
      w.top+w.height/2<=line.top+line.height)).map(line=>{
      const row=items.filter(w=>w.top+w.height/2>=line.top && w.top+w.height/2<=line.top+line.height);
      const x=Math.min(...row.map(w=>w.left));
      return {...line,left:x,width:Math.max(...row.map(w=>w.left+w.width))-x,text:row.map(w=>w.text).join(" ")};
    });
    return {...block,id:block.id+suffix,text:text.trim(),words:items,lines,left,top,width,height};
  };
  const before=block.text.slice(0,start).trim(), after=block.text.slice(end).trim();
  if ((before && !a) || (after && b===words.length-1)) return null;
  const run=part(words.slice(a,b+1),block.text.slice(start,end),"");
  run.left=Math.max(run.left,band.left);
  run.width=Math.min(run.width,band.left+band.width-run.left);
  run.bandId=band.id;
  return {run,band,offsets,sourceStart:start,
    before:before ? part(words.slice(0,a),before,"-before") : null,
    after:after ? part(words.slice(b+1),after,"-after") : null};
}
