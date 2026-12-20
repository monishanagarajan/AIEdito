import test from "node:test";
import assert from "node:assert/strict";
import { Point, Rect, util } from "fabric";
import { moveTargets } from "./moveTargets.js";

const local = (obj, point) => point.transform(util.invertTransform(obj.calcTransformMatrix()));
function paragraph(width) {
  const box = new Rect({left:100, top:80, originX:"center", originY:"center", width:100, height:20, scaleX:2});
  return Object.assign(Object.create(box), {
    getLineWidth:()=>width, getHeightOfLine:()=>20, textLines:["example"]
  });
}

test("moving text survives a background switch and overlapping whitespace", () => {
  const body = paragraph(90), short = paragraph(20);
  for (const box of [body, short]) Object.defineProperty(box,"type",{value:"textbox"});
  const bg = new Rect({width:500,height:500});
  for (const visible of [true,false]) {
    bg.visible = visible;
    const stack = [body, short, bg];
    assert.deepEqual(moveTargets(stack,new Point(150,80),local),[body]);
    assert.deepEqual(moveTargets(stack,new Point(10,80),local),[body,short]);
    assert.deepEqual(moveTargets(stack,new Point(350,80),local),[]);
    assert.equal(stack[2],bg);
  }
  short.selectable = false;
  body.visible = false;
  assert.deepEqual(moveTargets([body,short],new Point(10,80),local),[]);
});
