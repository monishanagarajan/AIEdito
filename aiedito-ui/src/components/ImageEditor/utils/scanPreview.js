import { API_BASE_URL } from "../../../config/api";

// Hold one in-flight preview across the tour. Never put base64 layers in router history.
let pending;
export function prepareGraphics(imageUrl,imageBase64,regions,token) {
  const lines = (regions || []).flatMap(b => b.lines?.length ? b.lines : [b])
    .map(({text,left,top,width,height})=>({text,left,top,width,height}));
  const result = fetch(`${API_BASE_URL}/api/image-ai/decompose-design`, {
    method:"POST", credentials:"include",
    headers:{"Content-Type":"application/json", ...(token ? {Authorization:"Bearer "+token} : {})},
    body:JSON.stringify({imageBase64,lines})
  }).then(res=>res.ok ? res.json() : null).then(data=>data?.success ? data : null).catch(()=>null);
  pending = {imageUrl,result,lines:JSON.stringify(lines)};
  setTimeout(()=>{ if (pending?.result===result) pending=null; },120000);
}

export function takeGraphics(imageUrl) {
  if (!imageUrl || pending?.imageUrl !== imageUrl) return null;
  const job=pending;
  pending=null;
  return job;
}
