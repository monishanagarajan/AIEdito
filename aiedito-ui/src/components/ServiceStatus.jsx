import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { API_BASE_URL } from "../config/api";

async function request(path) {
  const token = localStorage.getItem("aieditoToken");
  const response = await fetch(API_BASE_URL + "/api/admin/" + path, {
    credentials: "include", cache: "no-store",
    headers: token ? { Authorization: "Bearer " + token } : {}
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

export default function ServiceStatus() {
  const [allowed, setAllowed] = useState(false);
  const [status, setStatus] = useState(null);
  useEffect(() => {
    let active = true;
    if (localStorage.getItem("aieditoCurrentUser"))
      request("access").then(data => active && setAllowed(data.allowed)).catch(() => {});
    return () => { active = false; };
  }, []);
  if (!allowed) return null;
  async function check() {
    if (status) return setStatus(null);
    setStatus({Backend: "Checking..."});
    try { setStatus(await request("status")); }
    catch { setStatus({Backend: "Unavailable or session expired"}); }
  }
  return <div style={{display:"inline-block",position:"relative"}}>
    <button type="button" aria-label="Service status" aria-expanded={!!status} onClick={check}
      style={{background:"transparent",border:0,color:"inherit",cursor:"pointer"}}><Info size={20}/></button>
    {status && <div role="status" style={{position:"absolute",zIndex:100,background:"#141c35",color:"white",padding:14,borderRadius:10,width:245}}>
      {Object.entries(status).map(([key,value]) => <div key={key}>{key} – {value}</div>)}
    </div>}
  </div>;
}
