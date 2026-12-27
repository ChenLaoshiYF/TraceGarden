// Native file dialogs are the only source of file paths.
(() => {
  "use strict";
  if (window.top !== window || location.href !== "https://tracegarden.invalid/editor" ||
      !window.chrome?.webview) return;
  const native = chrome.webview;
  const block = 192 * 1024;
  const jobs=new Map();
  let counter=0;
  window.traceBench = Object.freeze({
    request(op, params={}, onProgress) {
      return new Promise((resolve,reject)=>{
        const id=++counter;
        const msg=JSON.stringify({...params,op,id});
        if(msg.length>3400000){reject(new Error("单个草图过大，请拆分后使用独立工程。"));return;}
        jobs.set(id,{resolve,reject,onProgress});
        try{native.postMessage("kit40:"+msg);}
        catch(error){jobs.delete(id);reject(error);}
      });
    }
  });
  let active = false, wait = null;
  native.addEventListener("message", event => {
    const d=event.data;
    if(d?.kit40){
      const job=jobs.get(d.kit40);
      if(!job)return;
      if(d.progress!==undefined){job.onProgress?.(d.progress);return;}
      jobs.delete(d.kit40);
      if(d.error)job.reject(new Error(d.error));else job.resolve(d.result);
      return;
    }
    if (!wait) return;
    const fn = wait;
    wait = null;
    fn(event.data);
  });
  function request(message) {
    return new Promise((resolve, reject) => {
      wait = res => {
        if (res.cancelled) reject(new DOMException("已取消文件操作", "AbortError"));
        else if (res.error) reject(new Error(res.error));
        else resolve(res);
      };
      native.postMessage(message);
    });
  }
  async function one(fn) {
    if (active) throw new Error("请先完成当前文件操作。");
    active = true;
    try {return await fn()}
    catch (e) {
      try {await request("clear")} catch {}
      throw e;
    } finally {active = false;}
  }
  const open = () => one(async () => {
    const {name,size} = await request("open");
    const bytes = new Uint8Array(size);
    for (let i=0; i<size; i+=block) {
      const data = atob((await request("read")).data);
      if (data.length !== Math.min(block,size-i)) throw new Error("读取到的文件长度错误。");
      for (let j=0; j<data.length; ++j) bytes[i+j] = data.charCodeAt(j);
    }
    await request("clear");
    const suffix=name.split(".").pop().toLowerCase();
    const type=({png:"image/png",jpeg:"image/jpeg",jpg:"image/jpeg",webp:"image/webp",svg:"image/svg+xml",
      json:"application/json",tgarden:"application/json",ino:"text/plain"})[suffix] || "application/octet-stream";
    return new File([bytes],name,{type});
  });
  const transfer = (filename,blob,finish) => one(async () => {
    if (!(blob instanceof Blob) || blob.size>64*1024*1024) throw new Error("导出文件上限为 64 MiB。");
    const name = String(filename).replace(/[\\/:*?"<>|\u0000-\u001f]/g,"_").trim();
    await request("write:"+blob.size+":"+name);
    for (let i=0; i<blob.size; i+=block) {
      const bytes = new Uint8Array(await blob.slice(i,i+block).arrayBuffer());
      let data="";
      for (let j=0;j<bytes.length;j+=24576) data+=String.fromCharCode(...bytes.subarray(j,j+24576));
      await request("send:"+btoa(data));
    }
    return await request(finish);
  });
  const save=(name,blob)=>transfer(name,blob,"commit");
  const cast = (host,blob) => blob?transfer("snapshot.png",blob,"cast:"+host):
    one(()=>request(host==="stop"?"castStop":"castInfo"));
  const speak=async text=>{
    if(!text){native.postMessage("stopVoice");return}
    return one(()=>request("speak:"+text))
  };
  window.traceFiles = Object.freeze({open,save,cast,speak});
})();
