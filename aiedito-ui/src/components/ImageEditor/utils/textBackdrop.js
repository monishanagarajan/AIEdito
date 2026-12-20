// Only intercept horizontal artwork that actually sits behind scanned words.
export function isTextBackdrop(obj, blocks) {
  if (obj.isExtracted || !["image","rect"].includes(obj.type) || obj.width < 2*obj.height) return false;
  return blocks.some(block=>(block.lines?.length ? block.lines : [block]).some(line=>{
    const overlap=Math.min(obj.left+obj.width,line.left+line.width)-Math.max(obj.left,line.left);
    const center=line.top+line.height/2;
    return line.text?.trim() && center>=obj.top && center<=obj.top+obj.height &&
      obj.height <= 3*line.height && overlap >= Math.min(line.width,obj.width)*.35;
  }));
}

const luma = ([r,g,b])=>.299*r+.587*g+.114*b;
const rgb = hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
export function inkFor(hex) {
  const [r,g,b]=rgb(hex).map(c=>c<=10 ? c/3294.6 : ((c/255+.055)/1.055)**2.4);
  return .2126*r+.7152*g+.0722*b > .197 ? "#101827" : "#ffffff";
}

// OCR rectangles can include a few white pixels or miss part of a band.
// Fit their four edges to rows/columns containing the actual background.
export function fitBackdrop({data,width,height},box,color) {
  const [r,g,b]=rgb(color);
  const matches=(x,y)=>{
    const i=(y*width+x)*4;
    return Math.max(Math.abs(data[i]-r),Math.abs(data[i+1]-g),Math.abs(data[i+2]-b))<62;
  };
  const edge=(start,dir,limit,inside)=>{
    let pos=start;
    while(pos>=0 && pos<limit && Math.abs(pos-start)<7 && !inside(pos)) pos-=dir;
    if(pos<0 || pos>=limit || !inside(pos)) return start;
    while(pos+dir>=0 && pos+dir<limit && Math.abs(pos+dir-start)<=7 && inside(pos+dir)) pos+=dir;
    return pos;
  };
  const row=y=>{
    let count=0;
    for(let x=box.x;x<box.x+box.width;x++) if(matches(x,y)) count++;
    return count>=box.width*.23;
  };
  const y=edge(box.y,-1,height,row), bottom=edge(box.y+box.height-1,1,height,row);
  const column=x=>{
    let count=0;
    for(let j=y;j<=bottom;j++) if(matches(x,j)) count++;
    return count>=(bottom-y+1)*.23;
  };
  const x=edge(box.x,-1,width,column), right=edge(box.x+box.width-1,1,width,column);
  return {x,y,width:right-x+1,height:bottom-y+1};
}

export function backdropColor({data}) {
  const bins=new Map();
  let best;
  for(let i=0;i<data.length;i+=4) {
    if(data[i+3]<160) continue;
    const key=(data[i]>>4)*256+(data[i+1]>>4)*16+(data[i+2]>>4);
    const bin=bins.get(key) || {count:0,sum:[0,0,0]};
    bins.set(key,bin);
    bin.count++;
    for(let k=0;k<3;k++) bin.sum[k]+=data[i+k];
    if(!best || bin.count>best.count) best=bin;
  }
  if(!best || best.count<data.length/4*.12) return null;
  return "#"+best.sum.map(n=>Math.round(n/best.count).toString(16).padStart(2,"0")).join("");
}

// Estimate ink coverage from the original scan each time. Preserving partial
// coverage keeps the edges of letters smooth through repeated colour changes.
export function paintBackdrop(source, output, from, to) {
  const bg=luma(rgb(from)), ink=inkFor(from)==="#ffffff" ? 255 : 22;
  const next=rgb(to), foreground=rgb(inkFor(to));
  for(let i=0;i<source.length;i+=4) {
    const y=.299*source[i]+.587*source[i+1]+.114*source[i+2];
    const coverage=Math.max(0,Math.min(1,((y-bg)/(ink-bg)-.025)*1.16));
    for(let k=0;k<3;k++) output[i+k]=next[k]+coverage*(foreground[k]-next[k]);
    output[i+3]=source[i+3];
  }
}
