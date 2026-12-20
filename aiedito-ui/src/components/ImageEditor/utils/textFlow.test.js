import test from "node:test";
import assert from "node:assert/strict";
import { insetColumn, fitTextBox, pageOverflow, clearEdgeColor, suggestions, wordSelection, groupTextLayers, gapWordRange, wordAt, textRange, replaceRange, spellingMarks } from "./textFlow.js";

test("replace only the word at the caret", () => {
  const text = "A BD day";
  const [first] = suggestions(text, 4);
  assert.equal(text.slice(0,first.start) + first.value + text.slice(first.end), "A BAD day");
  assert.deepEqual(wordSelection("one two one", ["one","two","one"].map((text,id)=>({text,id})),2), [8,11]);
});

test("keep headings distinct and regroup paragraph lines without losing artwork", () => {
  const icon = {type:"image"};
  const heading = {text:"Title",width:70,height:15};
  const body = {text:"First second",width:100,height:30,lines:[{},{}]};
  const line = {type:"textbox"};
  const layers = groupTextLayers([icon,line,line,line],[heading,body]);
  assert.equal(layers[0], icon);
  assert.deepEqual(layers.slice(1).map(el=>el.text), ["Title","First second"]);
  assert.equal(layers[2].height,30);
  assert.deepEqual(groupTextLayers([line],[body]),[line]);
});

test("word edits preserve the selected span and exclude adjacent letters", () => {
  const text = "one two one";
  assert.deepEqual(wordAt(text, 5), [4,7]);
  assert.deepEqual(wordAt(text, 10), [8,11]);
  const tb = {
    text, graphemeSplit: Array.from,
    getSelectionStyles: () => [{fontWeight:"700"}],
    insertChars(value, styles, start, end) {
      assert.equal(styles.length, value.length);
      assert.equal(styles[0].fontWeight,"700");
      this.text = this.text.slice(0,start)+value+this.text.slice(end);
    }
  };
  const range = replaceRange(tb,4,7,"middle");
  assert.deepEqual(range,[4,10]);
  assert.equal(tb.text,"one middle one");
  tb.text = "\u{1F600} one";
  assert.deepEqual(textRange(tb,3,6),[2,5]);
});

test("suggest a correction for only the misspelled word",()=>{
  assert.deepEqual(spellingMarks("Good Evning"),[{start:5,end:11,word:"Evning",value:"Evening"}]);
  assert.deepEqual(spellingMarks("Good Evening"),[]);
  assert.equal(spellingMarks("Good mornng","Good morning")[0].value,"morning");
});

test("ignore original word size and report only panel or page overflow",()=>{
  const rect={left:10,top:10,width:80,height:20};
  const tb={getBoundingRect:()=>rect,aieditoBoxBounds:{width:10,height:10}};
  const page={width:200,height:100};
  assert.equal(pageOverflow(tb,page).overflowDetail,"");
  tb.aieditoBoxBounds.panel={left:0,top:0,right:100,bottom:60};
  assert.equal(pageOverflow(tb,page).overflowsBox,false);
  rect.left=30;
  assert.equal(pageOverflow(tb,page).overflowsBox,true);
  rect.left=130;
  assert.equal(pageOverflow(tb,page).outOfCanvas,true);
});

test("flat background clearing preserves a white symbol surrounded by dark pixels",()=>{
  const data=new Uint8ClampedArray(100).fill(255);
  for (const i of [7,11,13,17]) data.fill(0,i*4,i*4+3);
  assert.ok(clearEdgeColor({data,width:5,height:5}));
  assert.equal(data[3],0);
  assert.equal(data[12*4+3],255);
  assert.equal(data[7*4+3],255);
});

test("body reflows within its own dimensions and restores scale when shortened",()=>{
  const bounds={paragraph:true,width:100,height:20};
  const tb={type:'textbox',left:10,top:10,scaleX:1,scaleY:1,text:"one two three four five six seven eight nine",
    set(props){Object.assign(this,props)},
    initDimensions(){
      let lines=1,used=0;
      for(const word of this.text.split(" ")) {
        if (used+word.length*5>this.width) {lines++;used=0}
        used+=(word.length+1)*5;
      }
      this.height=lines*10;
    },
    setCoords(){}
  };
  const layout=()=>fitTextBox(tb,bounds,{width:500,height:200});
  layout();
  assert.ok(tb.scaleX<1 && tb.height*tb.scaleY<=20 && tb.width*tb.scaleX<=100.001);
  const size=tb.scaleX;
  layout();
  assert.equal(tb.scaleX,size);
  tb.text="one two";
  layout();
  assert.equal(tb.scaleX,1);
  assert.equal(tb.width,100);
});

test("edge text shares a left gutter and keeps the same right edge",()=>{
  assert.deepEqual(insetColumn(0,190,364),{left:10,width:180});
  assert.deepEqual(insetColumn(2,120,364),{left:10,width:112});
  assert.deepEqual(insetColumn(200,140,364),{left:200,width:140});
});

test("clicking either half of a gap targets only the preceding word",()=>{
  const tb = {
    text:"We read  text",
    graphemeSplit:Array.from.bind(Array),
    get2DCursorLocation:charIndex=>({lineIndex:0,charIndex}),
    getHeightOfLine:()=>18,
    _getLineLeftOffset:()=>5,
    __charBounds:[Array.from({length:14},(_,i)=>({left:i*10}))]
  };
  assert.deepEqual(gapWordRange(tb,7,{x:77,y:6}),[3,7]);
  assert.deepEqual(gapWordRange(tb,9,{x:93,y:6}),[3,7]);
  assert.equal(gapWordRange(tb,9,{x:96,y:6}),null);
  assert.equal(gapWordRange(tb,9,{x:93,y:20}),null);
  tb.text="We read text";
  assert.deepEqual(gapWordRange(tb,8,{x:84,y:6}),[3,7]);
});
