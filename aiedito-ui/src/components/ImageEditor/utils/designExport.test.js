import test from "node:test";
import assert from "node:assert/strict";
import { brandedSvg, designDocx, editorMark } from "./designExport.js";
import mammoth from "mammoth";
import {unzipSync,strFromU8} from "fflate";

test("AIEdito fits the lower right corner and SVG retains the design",()=>{
  const {x,y,size} = editorMark(430,255);
  assert.ok(x<430 && x>400 && y<255 && y>230 && size>0);
  assert.match(brandedSvg("<svg><g/></svg>\n",430,255),/^<svg><g\/><text .*AIEdito<\/text><\/svg>$/);
});
test("Word reader loads the embedded page with the original PNG bytes",async()=>{
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64");
  for (const [w,h] of [[430,255],[255,430]]) {
    const buffer = Buffer.from(designDocx(png,w,h));
    const files = unzipSync(buffer);
    assert.ok(strFromU8(files["word/document.xml"]).includes(w>h?"landscape":"portrait"));
    const result = await mammoth.convertToHtml({buffer});
    assert.ok(result.value.includes(png.toString("base64")));
  }
});
