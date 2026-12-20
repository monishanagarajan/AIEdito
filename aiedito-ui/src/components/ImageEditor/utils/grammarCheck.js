export function grammarInput(draft,text) {
  if (!draft || draft.section || draft.target) return {text,start:0,end:text.length};
  const parts=draft.tb.graphemeSplit(draft.original);
  const before=parts.slice(0,draft.originalStart).join("");
  const after=parts.slice(draft.originalEnd).join("");
  return {text:before+text+after,start:before.length,end:before.length+text.length};
}

// Harper counts Unicode code points. Textarea selections use UTF-16 offsets.
export async function checkGrammar(linter,{text,start,end}) {
  const issues=[];
  const points=Array.from(text);
  const add=(from,to,choices,kind,message)=>{
    if (from<start || to>end || from===to) return;
    const word=text.slice(from,to);
    const values=[...new Set(choices.filter(value=>value!==word))].slice(0,3);
    if (!values.length) return;
    issues.push({start:from-start,end:to-start,word,choices:values,kind,message});
  };
  for (const match of text.matchAll(/\bwhat\s+(for)(?=\s+(?:the\s+)?meaning\b)/gi)) {
    const from=match.index+match[0].length-3;
    const replacement=/^for\s+the\b/i.test(text.slice(from)) ? "is" : "is the";
    add(from,from+3,[match[1]==="FOR" ? replacement.toUpperCase() : replacement],
      "Grammar","Use “What is the meaning” to ask for a definition.");
  }
  const lints=await linter.lint(text,{language:"plaintext"});
  for (const lint of lints) {
    const kind=lint.lint_kind();
    if (["Style","Readability","Enhancement","Regionalism"].includes(kind)) continue;
    const span=lint.span();
    const from=points.slice(0,span.start).join("").length;
    const to=from+lint.get_problem_text().length;
    if (issues.some(item=>item.start===from-start)) continue;
    const choices=lint.suggestions().map(s=>
      (s.kind()===2 ? text.slice(from,to) : "")+s.get_replacement_text());
    add(from,to,choices,["Spelling","Typo"].includes(kind) ? "Spelling" : "Grammar",lint.message());
  }
  return issues.sort((a,b)=>a.start-b.start);
}
