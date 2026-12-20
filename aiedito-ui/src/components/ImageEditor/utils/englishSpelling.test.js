import test from "node:test";
import assert from "node:assert/strict";
import dictionary from "dictionary-en";
import { createWordChecker } from "./englishSpelling.js";
import { focusedWord, wordCorrection, wordChoices } from "./wordChoices.js";

const check = createWordChecker(dictionary);
test("a replacement is checked independently of the original OCR word",()=>{
  for (const [word,expected] of [["Predct","Predict"],["Predikt","Predict"],["predcit","predict"],
    ["Readingg","Reading"],["Predit","Predict"],["exampel","example"]]) {
    const text = "We "+word+" results.";
    const caret = 3+word.length;
    const choices = check(word);
    const mark = wordCorrection(text,focusedWord(text,caret),"",{},choices);
    assert.equal(mark.word,word);
    const [group] = wordChoices(text,caret,"We readable results.","",{},choices);
    assert.equal(group.label,"Spelling");
    const item = group.items.find(item=>item.value===expected);
    assert.ok(item,word);
    assert.equal(text.slice(0,item.start)+item.value+text.slice(item.end),"We "+expected+" results.");
  }
});
test("valid replacements and empty drafts do not receive a dictionary warning",()=>{
  for (const word of ["Predict","predictor","Reading","readable","OCR",""]) assert.deepEqual(check(word),[]);
});
