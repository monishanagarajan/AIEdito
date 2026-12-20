// Reserve a small page gutter without pushing the column into adjacent artwork.
export function insetColumn(left,width,pageWidth) {
  const gutter=Math.min(32,Math.round(pageWidth*.028));
  const shift=Math.max(0,Math.min(gutter-left,width*.22));
  return {left:left+shift,width:Math.max(1,width-shift)};
}

// Keep paragraphs in their column. Standalone words can grow to the panel or page.
export function fitTextBox(tb, bounds, page) {
  if (!bounds || tb.type !== "textbox") return;
  if (bounds.paragraph) {
    // Undo only the previous automatic fit, preserving user scaling and mixed font sizes.
    const sx = Math.abs(tb.scaleX || 1)/(bounds.fitScale || 1);
    const sy = Math.abs(tb.scaleY || 1)/(bounds.fitScale || 1);
    const width = Math.max(1,Math.min(bounds.manualWidth || bounds.width,
      (Math.min(page.width,bounds.panel?.right ?? Infinity)-tb.left)/sx));
    const height = Math.max(1,Math.min(bounds.height,
      (Math.min(page.height,bounds.panel?.bottom ?? Infinity)-tb.top)/sy));
    const measure = scale => {
      tb.set({minWidth:1,strokeWidth:0,splitByGrapheme:false,width:width/scale,scaleX:sx*scale,scaleY:sy*scale});
      tb.initDimensions();
      if (tb.width*scale > width+.001) {
        tb.set({splitByGrapheme:true,width:width/scale});
        tb.initDimensions();
      }
      return tb.height*scale <= height && tb.width*scale <= width+.001;
    };
    let scale=1;
    if (!measure(1)) {
      let high=1;
      for (let i=0;i<24;i++) {
        scale/=2;
        if (measure(scale)) break;
        high=scale;
      }
      for (let i=0;i<10;i++) {
        const mid=(scale+high)/2;
        if (measure(mid)) scale=mid;
        else high=mid;
      }
      measure(scale);
    }
    bounds.fitScale=scale;
    tb.setCoords();
    return;
  }
  const right = bounds.panel?.right ?? page.width;
  const available = Math.max(1,(right-tb.left)/(Math.abs(tb.scaleX)||1));
  const limit = Math.min(available, bounds.manualWidth || available);
  tb.set({minWidth:1, width:limit, splitByGrapheme:false, strokeWidth:tb.stroke ? tb.strokeWidth : 0});
  tb.initDimensions();
  if (tb.width > limit + .01) {
    tb.set({width:limit,splitByGrapheme:true});
    tb.initDimensions();
  } else if (!bounds.manualWidth) {
    const natural = Math.ceil(tb.calcTextWidth()+.1);
    tb.set("width",Math.min(limit,Math.max(natural,tb.aieditoIsWord ? 1 : bounds.width)));
    tb.initDimensions();
  }
  tb.setCoords();
}

export function pageOverflow(tb,page) {
  const {left,top,width,height}=tb.getBoundingRect();
  const exceeds = b => left < b.left-1 || top < b.top-1 || left+width > b.right+1 || top+height > b.bottom+1;
  const panel = tb.aieditoBoxBounds?.panel;
  const outOfCanvas = exceeds({left:0,top:0,right:page.width,bottom:page.height});
  const overflowsBox = !!panel && exceeds(panel);
  return {outOfCanvas,overflowsBox,overflowDetail:outOfCanvas ? "outside page" : overflowsBox ? "outside panel" : "",
    maxCharsHint:Math.max(8,tb.text?.length || 0)};
}

// Group styled OCR lines by the original semantic block. Leave unmatched lines intact.
export function groupTextLayers(elements, blocks) {
  const owners = blocks.flatMap(b => (b.lines?.length ? b.lines : [b]).map(() => b));
  const texts = elements.filter(el => el.type === "textbox");
  if (texts.length !== owners.length) return elements;
  const seen = new Set();
  let index = 0;
  return elements.flatMap(el => {
    if (el.type !== "textbox") return [el];
    const b = owners[index++];
    if (!b?.width || !b.height || !b.text) return [el];
    if (seen.has(b)) return [];
    seen.add(b);
    return [{ ...el, left:b.left, top:b.top, width:b.width, height:b.height,
      text:b.text, name:(b.roleLabel || "Text") + " ? " + b.text.slice(0,22), sourceRegionId:b.id }];
  });
}

export function wordSelection(text, targets, id) {
  let cursor = 0;
  for (const target of targets) {
    const word = target.text.trim();
    const start = text.toLowerCase().indexOf(word.toLowerCase(), cursor);
    if (start < 0) continue;
    cursor = start + word.length;
    if (target.id === id) return [start, cursor];
  }
  return [0,0];
}

const common = ("bad bed bid big bold best better good morning evening great nice new old day the this that they their there " +
  "and are you your have hello world morning thank thanks please welcome image background design document " +
  "text heading title content editing editor change color colour create correct spelling grammar example " +
  "business information data processing intelligent recognition character optical office work working " +
  "receive separate because tomorrow definitely address friend beautiful important different really").split(" ");
const fixes = {prepere:["prepare"],prepair:["prepare"],prepar:["prepare"],mornign:["morning"],morningg:["morning"],evning:["evening"],evenig:["evening"],evenign:["evening"],eveneing:["evening"],evenging:["evening"],goodd:["good"],goood:["good"],bd:["bad","bed","bid"],teh:["the"],helo:["hello","help"],recieve:["receive"],grammer:["grammar"],wrold:["world"]};

export function suggestions(text, caret, context = "") {
  const before = text.slice(0,caret).match(/[a-z]+$/i)?.[0] || "";
  if (!before) return [];
  const token = before + (text.slice(caret).match(/^[a-z]+/i)?.[0] || "");
  const key = token.toLowerCase();
  const options = Object.hasOwn(fixes,key) ? fixes[key] : [];
  const words = [...new Set([...options, ...(context.match(/[a-z]{2,}/gi) || []), ...common])];
  const results = words.filter(w => w.toLowerCase() !== key &&
    (options.includes(w) || w.toLowerCase().startsWith(key)));
  return results.slice(0,3).map(w => ({
    value: token === token.toUpperCase() ? w.toUpperCase() :
      /^[A-Z]/.test(token) ? w[0].toUpperCase()+w.slice(1) : w,
    start: caret-before.length, end: caret-before.length+token.length
  }));
}


// DOM selections use UTF-16 offsets. Fabric indexes graphemes.
export function textRange(tb, start, end) {
  return [start,end].map(offset => tb.graphemeSplit(tb.text.slice(0,offset)).length);
}

export function replaceRange(tb, start, end, value) {
  const length = tb.graphemeSplit(value).length;
  const style = tb.getSelectionStyles(start, start+1)[0] || {};
  tb.insertChars(value, Array.from({length}, () => ({...style})), start, end);
  return [start, start + length];
}

export function wordAt(text, index) {
  for (const match of text.matchAll(/\S+/gu)) {
    const end = match.index + match[0].length;
    if (index >= match.index && index <= end) return [match.index, end];
  }
  return null;
}

export function spellingMarks(text, corrected = "") {
  const words = [...text.matchAll(/[A-Za-z]+/g)];
  const alternatives = corrected.match(/[A-Za-z]+/g) || [];
  return words.flatMap(([word],i) => {
    const key = word.toLowerCase();
    const suggestion = /^go{3,}d+$/.test(key) ? "good" : Object.hasOwn(fixes,key) ? fixes[key][0] :
      (alternatives.length === words.length && alternatives[i].toLowerCase() !== key ? alternatives[i] : null);
    if (!suggestion) return [];
    const value = word === word.toUpperCase() ? suggestion.toUpperCase() :
      /^[A-Z]/.test(word) ? suggestion[0].toUpperCase()+suggestion.slice(1) : suggestion;
    return [{start:words[i].index,end:words[i].index+word.length,word,value}];
  });
}

export function updateSpan(tb,start,end,value) {
  const before = tb.graphemeSplit(tb.text).slice(start,end);
  const after = tb.graphemeSplit(value);
  const limit = Math.min(before.length,after.length);
  let first=0, tail=0;
  while (first<limit && before[first]===after[first]) first++;
  while (tail<limit-first && before[before.length-tail-1]===after[after.length-tail-1]) tail++;
  if (first !== before.length || first !== after.length)
    replaceRange(tb,start+first,end-tail,after.slice(first,after.length-tail).join(""));
  return start+after.length;
}

// Remove only the connected flat backdrop, keeping similar colors inside icons intact.
export function clearEdgeColor({data,width,height}) {
  const size=width*height;
  const corners=[0,width-1,size-width,size-1];
  const close=(a,b)=>Math.abs(data[a*4]-data[b*4])<=22 &&
    Math.abs(data[a*4+1]-data[b*4+1])<=22 && Math.abs(data[a*4+2]-data[b*4+2])<=22;
  const seed=corners.find(i=>data[i*4+3]>240 && corners.filter(j=>close(i,j)).length>=3);
  if (seed===undefined) return false;
  const queue=new Uint32Array(size);
  let end=0;
  const visit=i=>{
    if (!data[i*4+3] || !close(seed,i)) return;
    data[i*4+3]=0;
    queue[end++]=i;
  };
  for (let x=0;x<width;x++) { visit(x); visit(size-width+x); }
  for (let y=0;y<size;y+=width) { visit(y); visit(y+width-1); }
  for (let n=0;n<end;n++) {
    const i=queue[n];
    if (i%width) visit(i-1);
    if ((i+1)%width) visit(i+1);
    if (i>=width) visit(i-width);
    if (i<size-width) visit(i+width);
  }
  return end>0;
}

// Fabric rounds a click to the nearest caret, so either side of a space
// may be returned. Only treat the actual space as a gap, not the next letter.
export function gapWordRange(tb,index,point) {
  const chars = tb.graphemeSplit(tb.text);
  for (const offset of [index,index-1]) {
    if (!/^[^\S\r\n]$/u.test(chars[offset] || "")) continue;
    const {lineIndex,charIndex} = tb.get2DCursorLocation(offset);
    const row = tb.__charBounds?.[lineIndex];
    const cell = row?.[charIndex];
    if (!cell || !row[charIndex+1]) continue;
    let top = 0;
    for (let line=0;line<lineIndex;line++) top+=tb.getHeightOfLine(line);
    if (point.y<top || point.y>=top+tb.getHeightOfLine(lineIndex)) continue;
    const x = point.x-tb._getLineLeftOffset(lineIndex);
    if (x<cell.left || x>=row[charIndex+1].left) continue;
    const before = chars.slice(0,offset).join("");
    const match = /(\S+)[^\S\r\n]*$/u.exec(before);
    if (match) return [match.index,match.index+match[1].length];
  }
  return null;
}
