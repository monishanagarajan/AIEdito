import { zipSync, strToU8 } from "fflate";

export function brandedName(title,exporting=false) {
  let name=(title || "").trim().replace(/^(?:AIEdito\.)+/i,"");
  if(exporting) name=name.replace(/\.(png|jpe?g|webp|svg|gif|pdf|docx)$/i,"").replace(/[\\/:*?"<>|]/g,"_");
  return "AIEdito."+(name || "design");
}

export function editorMark(width, height) {
  const size = Math.min(width / 12, height / 26, Math.max(11, Math.min(width,height) * 0.026));
  return {size, x:width-size*.6, y:height-size*.6};
}

export function renderExport(canvas, scale) {
  const output = canvas.toCanvasElement(scale);
  const ctx = output.getContext("2d");
  const {x,y,size} = editorMark(canvas.width,canvas.height);
  ctx.save();
  ctx.setTransform(scale,0,0,scale,0,0);
  ctx.textAlign = "right";
  ctx.font = "bold " + size + "px Arial, sans-serif";
  ctx.lineJoin = "round";
  ctx.lineWidth = size * .18;
  ctx.strokeStyle = "white";
  ctx.fillStyle = "#164E83";
  ctx.strokeText("AIEdito",x,y);
  ctx.fillText("AIEdito",x,y);
  ctx.restore();
  return output;
}

export function brandedSvg(svg,width,height) {
  const {x,y,size} = editorMark(width,height);
  return svg.replace(/<\/svg>\s*$/, '<text x="'+x+'" y="'+y+'" text-anchor="end" font-family="Arial, sans-serif" font-weight="bold" font-size="'+size+'" fill="#164E83" stroke="white" stroke-width="'+size*.18+'" paint-order="stroke">AIEdito</text></svg>');
}

export function designDocx(png,width,height) {
  const landscape = width > height;
  const w = landscape ? 16838 : 11906, h = landscape ? 11906 : 16838;
  const scale = Math.min((w-1440)/width,(h-1760)/height)*635;
  const extent = 'cx="'+Math.round(width*scale)+'" cy="'+Math.round(height*scale)+'"';
  const ns = "http://schemas.openxmlformats.org/";
  const rel = ns+"officeDocument/2006/relationships";
  const drawing = ns+"drawingml/2006/";
  const relationship = (type,target) => strToU8('<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>');
  return zipSync({
    "[Content_Types].xml":strToU8('<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    "_rels/.rels":relationship("officeDocument","word/document.xml"),
    "word/_rels/document.xml.rels":relationship("image","media/design.png"),
    "word/media/design.png":png,
    "word/document.xml":strToU8(`<w:document xmlns:w="${ns}wordprocessingml/2006/main" xmlns:r="${rel}" xmlns:wp="${drawing}wordprocessingDrawing" xmlns:a="${drawing}main" xmlns:pic="${drawing}picture">
      <w:body><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline>
        <wp:extent ${extent}/><wp:docPr id="1" name="Design"/>
        <a:graphic><a:graphicData uri="${drawing}picture"><pic:pic>
          <pic:nvPicPr><pic:cNvPr id="2" name="design.png"/><pic:cNvPicPr/></pic:nvPicPr>
          <pic:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
          <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${extent}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
        </pic:pic></a:graphicData></a:graphic>
      </wp:inline></w:drawing></w:r></w:p>
      <w:sectPr><w:pgSz w:w="${w}" w:h="${h}" w:orient="${landscape?"landscape":"portrait"}"/>
      <w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="0" w:footer="0" w:gutter="0"/><w:vAlign w:val="center"/></w:sectPr>
      </w:body></w:document>`)
  },{level:0});
}
