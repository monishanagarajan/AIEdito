// Align tokens instead of comparing by position. A missing word must not
// mark every subsequent word as incorrect.
export function correctionSpans(text,corrected,source) {
  if (!corrected || text===corrected) return [];
  const a=[...text.matchAll(/\S+/gu)], b=corrected.match(/\S+/gu) || [];
  const n=a.length, m=b.length;
  if (!n || !m || n*m>1500000) return [];
  const costs=Array.from({length:n+1},()=>new Uint16Array(m+1));
  for(let i=n;i>=0;i--) for(let j=m;j>=0;j--) {
    costs[i][j]=i===n ? m-j : j===m ? n-i : a[i][0]===b[j] ? costs[i+1][j+1] :
      1+Math.min(costs[i+1][j+1],costs[i+1][j],costs[i][j+1]);
  }
  const changes=new Map();
  const get=i=>{
    if (!changes.has(i)) changes.set(i,{before:[],value:a[i][0],after:[]});
    return changes.get(i);
  };
  let i=0,j=0;
  while(i<n || j<m) {
    if(i<n && j<m && a[i][0]===b[j]) { i++; j++; continue; }
    if(i<n && j<m && costs[i][j]===1+costs[i+1][j+1]) {
      get(i++).value=b[j++];
    } else if(i<n && costs[i][j]===1+costs[i+1][j]) {
      get(i++).value="";
    } else if(changes.has(i-1)) get(i-1).after.push(b[j++]);
    else if(i<n) get(i).before.push(b[j++]);
    else get(n-1).after.push(b[j++]);
  }
  // A removed token such as the second "the" also needs its space removed.
  // Offer the whole repeated phrase so the edit is self-contained.
  return [...changes].map(([index,{before,value,after}])=>{
    let word=a[index][0], start=a[index].index;
    let replacement=[...before,value,...after].filter(Boolean).join(" ");
    if(!replacement && index>0 && !changes.has(index-1) &&
        !text.slice(a[index-1].index,start).includes("\n")) {
      replacement=a[index-1][0];
      word=text.slice(a[index-1].index,start+word.length);
      start=a[index-1].index;
    }
    return {start,end:start+word.length,word,choices:[replacement],
      kind:"Grammar",message:source==="gemini" ? "AI correction" : "Suggested correction"};
  });
}

export function mergeCorrections(...groups) {
  const issues=[];
  for(const item of groups.flat()) {
    const prior=issues.find(i=>i.start<item.end && item.start<i.end);
    if(!prior) issues.push({...item});
    else if(prior.message!=="AI correction" && prior.start===item.start && prior.end===item.end)
      prior.choices=[...new Set([...prior.choices,...item.choices])].slice(0,3);
  }
  return issues.sort((a,b)=>a.start-b.start);
}

export function blockCorrections(blocks,issues) {
  let start=0;
  return blocks.flatMap(block=>{
    const base=start;
    start+=block.text.length+1;
    return issues.filter(i=>i.start>=base && i.end<start).map(i=>({...i,
      blockId:block.id,start:i.start-base,end:i.end-base}));
  });
}

export function draftCorrections(issues,draft,text) {
  if(!draft || !text || text!==draft.originalWord) return [];
  const base=draft.scanStart;
  return issues.filter(i=>i.blockId===draft.block.id && i.start>=base && i.end<=base+text.length &&
      text.slice(i.start-base,i.end-base)===i.word)
    .map(i=>({...i,start:i.start-base,end:i.end-base}));
}
