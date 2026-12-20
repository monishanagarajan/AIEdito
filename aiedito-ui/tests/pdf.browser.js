import { jsPDF } from "jspdf";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import * as fabric from "fabric";
import { importPdf, exportPdf, snapshot } from "../src/components/ImageEditor/utils/pdfProject";
import { API_BASE_URL } from "../src/config/api";
GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();

export async function check() {
  if(!API_BASE_URL.startsWith("http://127.0.0.1:")) throw Error("Local test only");
  const verify=(ok,label)=>{if(!ok) throw Error(label);};
  const canvas=document.createElement("canvas");
  canvas.width=700;canvas.height=380;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="white";ctx.fillRect(0,0,700,380);
  ctx.fillStyle="black";ctx.font="bold 64px Arial";ctx.fillText("SUMMER SALE",40,130);
  ctx.fillStyle="blue";ctx.fillRect(60,180,130,120);
  const doc=new jsPDF({unit:"pt",format:[400,600]});
  doc.text("She are here",30,90);
  doc.setFillColor(10,30,100);doc.rect(30,150,80,40,"F");
  doc.addImage(canvas,"PNG",120,230,210,114);
  doc.addPage([700,380],"landscape");
  doc.addImage(canvas,"PNG",0,0,700,380);
  const file=new File([doc.output("arraybuffer")],"mixed.pdf",{type:"application/pdf"});
  const scanned = new jsPDF({unit:"pt",format:[700,380],orientation:"landscape"});
  scanned.addImage(canvas,"PNG",0,0,700,380);
  const scanFile = new File([scanned.output("arraybuffer")],"scan.pdf",{type:"application/pdf"});
  const previousFetch = window.fetch;
  try {
    window.fetch = (url,...args)=>String(url).includes("/api/image-ai/")
      ? Promise.resolve(Response.json({success:false},{status:503})) : previousFetch(url,...args);
    const fallback = (await importPdf(scanFile,()=>{})).pdfPages[0];
    verify(fallback.warning && fallback.canvasData.objects.length===1 &&
      fallback.canvasData.objects[0].selectable===false,"OCR unavailable fallback");
  } finally { window.fetch = previousFetch; }
  const post=async(path,body,method="POST")=>{
    const json=!(body instanceof FormData);
    const r=await fetch(API_BASE_URL+"/api/documents/"+path,{method,credentials:"include",
      headers:json?{"Content-Type":"application/json"}:{},body:json?JSON.stringify(body):body});
    if(!r.ok)throw Error("API "+path+" "+r.status);
    return (await r.json()).document;
  };
  const form=new FormData();form.set("document",file);form.set("skipOcr","true");
  const scanForm=new FormData();scanForm.set("document",scanFile);scanForm.set("skipOcr","true");
  const uploadedScan=await post("upload",scanForm);
  await post(uploadedScan.id,undefined,"DELETE");
  const saved=await post("upload",form);
  try {
    const project=await importPdf(file,console.log);
    const [native,scan]=project.pdfPages;
    verify(scan.canvasData.objects.some(o=>o.text?.includes("SUMMER")), "scanned text");
    verify(scan.canvasData.objects.some(o=>o.type==="Rect"), "scanned shape");
    const editor=new fabric.StaticCanvas(null,native.dimensions);
    await editor.loadFromJSON(native.canvasData);
    const text=editor.getObjects().find(o=>o.type==="textbox");
    const img=editor.getObjects().find(o=>o.type==="image" && o.selectable);
    verify(text?.text==="She are here","native text");
    verify(img && Math.abs(img.left-240)<2,"image placement "+JSON.stringify(native.canvasData.objects.map(o=>[o.type,o.left])));
    const bg=editor.getObjects()[0].getElement();
    const paper=document.createElement("canvas");paper.width=800;paper.height=1200;
    const paperCtx=paper.getContext("2d");paperCtx.drawImage(bg,0,0);
    verify(paperCtx.getImageData(240,460,420,228).data.every(v=>v===255),"duplicate image");
    text.insertChars("is",undefined,4,7);
    img.set({left:45,scaleX:.7});
    project.pdfPages[0]=snapshot(native,editor);
    await post(saved.id,{content:JSON.stringify(project)},"PUT");
    const reopened=JSON.parse((await post(saved.id,undefined,"GET")).editedContent);
    await editor.loadFromJSON(reopened.pdfPages[0].canvasData);
    verify(editor.getObjects().some(o=>o.text==="She is here"),"saved text");
    verify(editor.getObjects().some(o=>o.type==="image" && o.left===45),"saved image");
    const result=await exportPdf(reopened.pdfPages);
    const output=await getDocument({data:result.output("arraybuffer")}).promise;
    verify(output.numPages===2 && (await output.getPage(2)).view[2]===700,"export");
    await output.loadingTask.destroy();
    await editor.dispose();
    return project.pdfPages.map(p=>[p.warning,p.canvasData.objects.map(o=>[o.type,o.text,o.left])]);
  } finally { await post(saved.id,undefined,"DELETE"); }
}
