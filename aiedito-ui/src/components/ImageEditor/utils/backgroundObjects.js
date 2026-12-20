// Connected flat regions cover boxes missed by the graphics detector, even
// when the upload has no OCR text. Reject irregular contours and the page.
export function findBoxes({width,height,data},scale=1) {
  const size=width*height, seen=new Uint8Array(size), queue=new Int32Array(size);
  const boxes=[];
  for(let i=0;i<size;i++) {
    if(seen[i] || data[i*4+3]<220) continue;
    let x0=i%width,x1=x0,y0=Math.floor(i/width),y1=y0;
    const r=data[i*4],g=data[i*4+1],b=data[i*4+2];
    let count=1;
    queue[0]=i;
    seen[i]=1;
    function visit(p) {
      if(seen[p] || data[p*4+3]<220 || Math.abs(data[p*4]-r)>19 ||
        Math.abs(data[p*4+1]-g)>19 || Math.abs(data[p*4+2]-b)>19) return;
      queue[count++]=p;
      seen[p]=1;
    }
    for(let j=0;j<count;j++) {
      const p=queue[j],x=p%width,y=Math.floor(p/width);
      x0=Math.min(x0,x); x1=Math.max(x1,x); y1=Math.max(y1,y);
      if(x>0) visit(p-1);
      if(x+1<width) visit(p+1);
      if(y>0) visit(p-width);
      if(y+1<height) visit(p+width);
    }
    const w=x1-x0+1,h=y1-y0+1;
    if(w<12 || h<10 || w*h<Math.max(300,size*.001) || w*h>size*.88 || count<w*h*.53) continue;
    const corners=[x0+1,x1-1].flatMap(x=>[y0+1,y1-1].map(y=>4*(y*width+x)));
    if(corners.filter(p=>Math.abs(data[p]-r)+Math.abs(data[p+1]-g)+Math.abs(data[p+2]-b)<85).length<3) continue;
    boxes.push({id:"box-"+i,type:"rect",flatBox:true,name:Math.abs(w-h)<=2?"Square":"Rectangle",
      left:Math.round(x0/scale),top:Math.round(y0/scale),width:Math.round(w/scale),height:Math.round(h/scale),
      fill:"#"+[r,g,b].map(v=>v.toString(16).padStart(2,"0")).join("")});
  }
  return boxes.sort((a,b)=>b.width*b.height-a.width*a.height).slice(0,60);
}

export function detectBoxes(image) {
  const scale=Math.min(1,900/Math.max(image.width,image.height));
  const canvas=document.createElement("canvas");
  canvas.width=Math.round(image.width*scale);
  canvas.height=Math.round(image.height*scale);
  const ctx=canvas.getContext("2d");
  ctx.drawImage(image.getElement(),0,0,canvas.width,canvas.height);
  return findBoxes(ctx.getImageData(0,0,canvas.width,canvas.height),scale);
}

export function mergeBoxes(objects,boxes) {
  const result=[...objects];
  for(const box of boxes) {
    const index=result.findIndex(o=>{
      const w=Math.max(0,Math.min(o.left+o.width,box.left+box.width)-Math.max(o.left,box.left));
      const h=Math.max(0,Math.min(o.top+o.height,box.top+box.height)-Math.max(o.top,box.top));
      return w*h>Math.max(o.width*o.height,box.width*box.height)*.78;
    });
    if(index<0) result.push(box);
    else if(!result[index].isExtracted && ["rect","image"].includes(result[index].type))
      result[index]={...result[index],flatBox:true};
  }
  return result;
}

export function intersectsBox(line,box) {
  return line.left<box.left+box.width && line.left+line.width>box.left &&
    line.top<box.top+box.height && line.top+line.height>box.top;
}

// Estimate the paper behind the box from nearby pixels, ignoring thin
// antialiasing fringes. Use the median so neighbouring letters don't bleed.
export function eraseBox(pixels,{x,y,width,height}) {
  const {data,width:w,height:h}=pixels;
  const samples=[[],[],[],[]];
  function sample(col,row) {
    if(col<0 || row<0 || col>=w || row>=h) return;
    for(let c=0;c<4;c++) samples[c].push(data[4*(row*w+col)+c]);
  }
  for(let i=x;i<x+width;i++) {sample(i,y-3);sample(i,y+height+2);}
  for(let j=y;j<y+height;j++) {sample(x-3,j);sample(x+width+2,j);}
  const paper=samples.map(a=>a.sort((a,b)=>a-b)[a.length>>1] ?? 255);
  for(let j=y;j<y+height;j++) for(let i=x;i<x+width;i++) data.set(paper,4*(j*w+i));
}
