import { spellingMarks, suggestions } from "./textFlow.js";

const tokenPattern = /[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu;
const related = new Map([
  ["good", ["goods","great","better","nice"]],
  ["hello", ["hi","hey","welcome"]],
  ["morning", ["mornings","afternoon","evening"]],
  ["document", ["documents","file","record"]],
  ["image", ["images","picture","photo"]]
]);
const following = new Map([
  ["good", ["morning","afternoon","evening","luck"]],
  ["thank", ["you","everyone","them"]],
  ["hello", ["there","world","everyone"]],
  ["optical", ["character","recognition"]],
  ["character", ["recognition","encoding"]],
  ["document", ["processing","editor","management"]],
  ["image", ["editor","processing","recognition"]],
  ["data", ["processing","analysis","entry"]]
]);

// Keep offsets in textarea UTF-16 units until the editor applies the draft.
export function focusedWord(text, caret) {
  const pos = Math.min(text.length,Math.max(0,caret));
  let previous;
  for (const match of text.matchAll(tokenPattern)) {
    if (match.index > pos) break;
    const end = match.index + match[0].length;
    previous = {word:match[0],start:match.index,end,insert:Math.max(pos,end)};
    if (pos <= end) return previous;
  }
  return previous && /^\s*$/.test(text.slice(previous.end,pos)) ? previous : null;
}

function uniqueWords(words,exclude) {
  const seen = new Set([exclude.toLowerCase()]);
  return words.filter(w=>{
    if (typeof w !== "string" || w.length>40 || w.match(tokenPattern)?.[0] !== w || seen.has(w.toLowerCase())) return false;
    seen.add(w.toLowerCase());
    return true;
  }).slice(0,4);
}

export function wordCorrection(text,focus,corrected="",ai={},dictionary=[]) {
  const {word,start,end} = focus;
  const local = spellingMarks(text).find(m=>m.start===start && m.end===end);
  const model = corrected && spellingMarks(text,corrected).find(m=>m.start===start && m.end===end);
  const values = uniqueWords([local?.value,...dictionary,ai.correction,model?.value],word);
  if (!values.length) return null;
  const choices = values.map(value=>word===word.toUpperCase() ? value.toUpperCase() :
    /^[A-Z]/.test(word) ? value[0].toUpperCase()+value.slice(1) : value);
  return {word,start,end,value:choices[0],choices};
}

export function wordChoices(text,caret,context="",corrected="",ai={},dictionary=[]) {
  const focus = focusedWord(text,caret);
  if (!focus) return [];
  const {word,start,end,insert} = focus;
  const fixes = wordCorrection(text,focus,corrected,ai,dictionary)?.choices || [];
  const key = (fixes[0] || word).toLowerCase();
  const matchCase = value => word === word.toUpperCase() && word.length>1 ? value.toUpperCase()
    : /^[A-Z]/.test(word) ? value[0].toUpperCase()+value.slice(1) : value;
  const completions = /^[a-z]+$/i.test(word) ? suggestions(text,end,context).map(s=>s.value) : [];
  const variants = related.get(key) || [];
  const alternatives = uniqueWords([variants[0],...(ai.related||[]),...completions,...variants.slice(1)],word)
    .filter(w=>!fixes.some(f=>f.toLowerCase()===w.toLowerCase()));
  const tokens = context.match(tokenPattern) || [];
  const followers = tokens.flatMap((w,i)=>w.toLowerCase()===key ? [tokens[i+1]] : []);
  const next = uniqueWords([...(ai.next||[]),...(following.get(key)||[]),...followers],word);
  const replacements = values=>values.map(w=>({value:matchCase(w),start,end}));
  const prefix = insert===end ? " " : "";
  const suffix = /^[\p{L}\p{M}]/u.test(text.slice(insert)) ? " " : "";
  return [
    {label:"Spelling",items:replacements(fixes)},
    {label:"Related",items:replacements(alternatives)},
    {label:"Next word",items:next.map(w=>({value:w,insertText:prefix+w+suffix,start:insert,end:insert}))}
  ].filter(group=>group.items.length);
}
