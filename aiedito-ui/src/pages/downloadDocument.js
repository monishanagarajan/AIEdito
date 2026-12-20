import { zipSync, strToU8 } from "fflate";

export function wordFile(text) {
  const paragraphs = text.split(/\r?\n/).map(line => {
    const safe = line.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
      .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    return '<w:p><w:r><w:t xml:space="preserve">' + safe + '</w:t></w:r></w:p>';
  }).join("");
  return zipSync({
    "[Content_Types].xml": strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    "_rels/.rels": strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    "word/document.xml": strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + paragraphs + '</w:body></w:document>')
  });
}

export function downloadDocument(editor, title, format) {
  const formats = {
    docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", () => wordFile(editor.innerText)],
    txt: ["text/plain;charset=utf-8", () => editor.innerText],
    html: ["text/html;charset=utf-8", () => '<!doctype html><meta charset="utf-8">' + editor.innerHTML]
  };
  const [type, content] = formats[format];
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content()], {type}));
  link.download = (title.replace(/\.[^.]+$/, "") || "Document") + "-edited." + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
