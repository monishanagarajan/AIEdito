process.env.NODE_ENV="test";
process.env.SESSION_SECRET=require("node:crypto").randomUUID();
const test=require("node:test");
const assert=require("node:assert/strict");
const app=require("../server");
const jwt=require("jsonwebtoken");
const token=jwt.sign({userId:1},process.env.SESSION_SECRET);
test("reject unsupported, mismatched, invalid and oversized uploads before persistence",async t=>{
    const server=app.listen(0,"127.0.0.1");
    await require("node:events").once(server,"listening");
    t.after(()=>server.close());
    for(const [name,type,body,status] of [
        ["file.exe","application/octet-stream","invalid",400],
        ["fake.pdf","image/png","fake",400],
        ["bad.pdf","application/pdf","fake",400],
        ["large.pdf","application/pdf",new Uint8Array(25*1024*1024+1),413]
    ]) {
        const form=new FormData();
        form.set("document",new Blob([body],{type}),name);
        const res=await fetch("http://127.0.0.1:"+server.address().port+"/api/documents/upload",
            {method:"POST",headers:{Authorization:"Bearer "+token},body:form});
        assert.equal(res.status,status);
        assert.equal((await res.json()).success,false);
    }
});
