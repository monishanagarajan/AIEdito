import test from "node:test";
import assert from "node:assert/strict";
import {wordChoices,focusedWord} from "./wordChoices.js";

function apply(text,choice) {
  return text.slice(0,choice.start)+(choice.insertText ?? choice.value)+text.slice(choice.end);
}
test("correct only the active instance and keep punctuation",()=>{
  const text="Goood, Goooood!";
  const groups=wordChoices(text,9);
  assert.equal(apply(text,groups[0].items[0]),"Goood, Good!");
  assert.equal(apply(text,groups[1].items[0]),"Goood, Goods!");
  assert.equal(wordChoices("Goood",0)[0].items[0].value,"Good");
});
test("insert the next word without replacing a word or doubling spaces",()=>{
  for(const text of ["Good","Good ","Good day","Good!"]) {
    const next=wordChoices(text,text==="Good " ? 5 : 4).find(g=>g.label==="Next word");
    assert.equal(apply(text,next.items[0]),"Good morning"+text.slice(4).trimEnd());
  }
});
test("AI choices use the active word and ignore phrases or duplicates",()=>{
  const groups=wordChoices("a strng one",4,"","",{correction:"strong",related:["firm","Firm","too long"],next:["case"]});
  assert.deepEqual(groups.map(g=>g.items.map(i=>i.value)),[["strong"],["firm"],["case"]]);
  assert.equal(apply("a strng one",groups[0].items[0]),"a strong one");
  assert.equal(focusedWord("✨ தமிழ்",5).word,"தமிழ்");
  assert.deepEqual(wordChoices("  ",1),[]);
  assert.doesNotThrow(()=>wordChoices("constructor",3));
});

test("Prepere shows Prepare immediately even after typing a space",()=>{
  for (const [input,expected] of [["Prepere ","Prepare "],["prepere","prepare"],["PREPERE!","PREPARE!"],["Prepere Character Recognition","Prepare Character Recognition"]]) {
    const [group]=wordChoices(input,input.endsWith(" ") ? input.length : 7);
    assert.equal(group.label,"Spelling");
    assert.equal(apply(input,group.items[0]),expected);
  }
  assert.ok(!wordChoices("Prepare",7).some(g=>g.label==="Spelling"));
});
