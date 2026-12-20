// Reserve room for glyph overhangs without shifting interior columns.
export function scanBounds(left,width,pageWidth) {
  const pad = Math.min(pageWidth * .025, width * .12, 14);
  const x = Math.max(pad,Math.min(left,pageWidth-pad-1));
  return {left:x,width:Math.max(1,Math.min(pageWidth-pad,left+width)-x)};
}

// A thresholded luminance unsharp mask keeps flat colours and JPEG noise quiet.
export function sharpenScan({data,width,height}) {
  const luma = new Float32Array(width*height);
  for (let i=0;i<luma.length;i++) {
    luma[i] = .299*data[i*4]+.587*data[i*4+1]+.114*data[i*4+2];
  }
  const kernel = [1,4,6,4,1];
  const blur = new Float32Array(luma.length);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    for(let k=-2;k<=2;k++)
      blur[y*width+x]+=luma[y*width+Math.max(0,Math.min(width-1,x+k))]*kernel[k+2]/16;
  }
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const i=y*width+x;
    let smooth=0;
    for(let k=-2;k<=2;k++)
      smooth+=blur[Math.max(0,Math.min(height-1,y+k))*width+x]*kernel[k+2]/16;
    const delta=luma[i]-smooth;
    if(Math.abs(delta)<5 || data[i*4+3]!==255) continue;
    const gain=Math.sign(delta)*Math.min(38,(Math.abs(delta)-5)*1.35);
    for(let c=0;c<3;c++) data[i*4+c]+=gain;
  }
}

export function reviewLines(blocks) {
  return blocks.flatMap(block=>{
    if(block.isEdited || block.wordEdits) return [];
    const lines=block.lines?.length ? block.lines : [block];
    return lines.filter(line=>line.text?.trim() && line.width>0 && line.height>0)
      .map((line,i)=>({...line,id:block.id+"-line-"+i,parentId:block.id,
        role:block.role,roleLabel:block.roleLabel}));
  });
}

// Reconstruct flat scan backgrounds in narrow strips, including lines that
// switch from highlighted to ordinary text part way across the page.
export function cleanLine({data,width,height},line) {
  const margin=Math.max(2,Math.round(line.height*.1));
  const x0=line.left <= line.height*.55 ? 0 : Math.max(0,Math.floor(line.left)-margin);
  const right=line.left+line.width;
  const x1=width-right <= line.height*.55 ? width : Math.min(width,Math.ceil(right)+Math.max(4,margin));
  const verticalPad=Math.max(margin,Math.min(6,Math.ceil(line.height*.22)));
  const y0=Math.max(0,Math.floor(line.top)-verticalPad);
  const y1=Math.min(height,Math.ceil(line.top+line.height)+verticalPad);
  const step=Math.max(5,Math.round(line.height*.5));
  const bands=[];
  for(let x=x0;x<x1;x+=step) {
    const end=Math.min(x1,x+step);
    const bins=new Map();
    let best;
    for(let y=y0;y<y1;y++) for(let col=x;col<end;col++) {
      const p=(y*width+col)*4;
      const key=(data[p]>>5)*512+(data[p+1]>>5)*64+(data[p+2]>>5)*8+(data[p+3]>>5);
      const bin=bins.get(key) || {count:0,rgba:[0,0,0,0]};
      bins.set(key,bin);
      bin.count++;
      for(let c=0;c<4;c++) bin.rgba[c]+=data[p+c];
      if(!best || bin.count>best.count) best=bin;
    }
    if(!best) continue;
    const color=best.rgba.map(v=>Math.round(v/best.count));
    if (bands.length && end-x < step*.4) {
      bands[bands.length-1].end=end;
      break;
    }
    if (Math.min(...color)>246) color.fill(255);
    const dark=color[3]>127 && color[0]*.299+color[1]*.587+color[2]*.114<145;
    bands.push({x,end,dark,color});
  }
  // Locate the highlight boundary between strips instead of snapping it to
  // the strip width. Compare whole columns to avoid following letter edges.
  const distance=(i,color)=>Math.abs(data[i]-color[0])+Math.abs(data[i+1]-color[1])+Math.abs(data[i+2]-color[2]);
  for(let n=1;n<bands.length;n++) {
    const a=bands[n-1], b=bands[n];
    if(a.dark===b.dark) continue;
    let best=0, score=0, split=a.x;
    for(let x=a.x;x<b.end;x++) {
      for(let y=y0;y<y1;y++) {
        const i=(y*width+x)*4;
        score+=Math.sign(distance(i,b.color)-distance(i,a.color));
      }
      if(score>best) { best=score; split=x+1; }
    }
    a.end=b.x=split;
  }
  for(const band of bands) {
    for(let y=y0;y<y1;y++) {
      if(y<line.top || y>=line.top+line.height) {
        let matching=0;
        for(let x=band.x;x<band.end;x++)
          if(distance((y*width+x)*4,band.color)<110) matching++;
        if(matching<(band.end-band.x)*.25) continue;
      }
      for(let x=band.x;x<band.end;x++) data.set(band.color,(y*width+x)*4);
    }
  }
  return bands;
}

// Strengthen pale strokes only on rows with a uniform coloured background.
// This leaves neutral paper, photos and flat swatches alone.
export function clarifyColorRows({data,width,height}) {
  let changed=false;
  for(let y=0;y<height;y++) {
    const bins=new Map();
    let best;
    for(let x=0;x<width;x+=2) {
      const i=(y*width+x)*4;
      const r=data[i],g=data[i+1],b=data[i+2];
      if(data[i+3]<250 || Math.max(r,g,b)-Math.min(r,g,b)<24 || Math.max(r,g,b)>205) continue;
      const key=(r>>4)*256+(g>>4)*16+(b>>4);
      const bin=bins.get(key) || {n:0,r:0,g:0,b:0};
      bins.set(key,bin);
      bin.n++; bin.r+=r; bin.g+=g; bin.b+=b;
      if(!best || best.n<bin.n) best=bin;
    }
    if(!best || best.n<Math.max(8,width*.045)) continue;
    const bg=[best.r/best.n,best.g/best.n,best.b/best.n];
    for(let x=0;x<width;x++) {
      const i=(y*width+x)*4;
      if(data[i+3]!==255) continue;
      const t=(data[i+1]-bg[1])/(255-bg[1]);
      if(t<.08 || t>.99 || Math.abs(data[i]-bg[0]-(255-bg[0])*t)>22 ||
        Math.abs(data[i+2]-bg[2]-(255-bg[2])*t)>22) continue;
      const coverage=Math.min(1,Math.max(0,(t-.16)*1.65));
      for(let c=0;c<3;c++) data[i+c]=bg[c]+(255-bg[c])*coverage;
      changed=true;
    }
  }
  return changed;
}

// Keep OCR coordinates in source pixels. The original upload remains untouched.
export async function prepareTextScan(url) {
  if(!url?.startsWith("data:image/")) return url;
  try {
    const image=new Image();
    image.src=url;
    await image.decode();
    if(image.naturalWidth*image.naturalHeight>3000000) return url;
    const surface=document.createElement("canvas");
    surface.width=image.naturalWidth;
    surface.height=image.naturalHeight;
    const ctx=surface.getContext("2d");
    ctx.drawImage(image,0,0);
    const pixels=ctx.getImageData(0,0,surface.width,surface.height);
    if(!clarifyColorRows(pixels)) return url;
    ctx.putImageData(pixels,0,0);
    return surface.toDataURL("image/png");
  } catch {
    return url;
  }
}
