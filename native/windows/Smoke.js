// Only executed for --self-test. The dedicated temporary profile never opens user files.
(() => {
  if (!(window.traceFiles && window.Engine?.available &&
      typeof window.runAction==="function" && typeof window.changeView==="function")) return false;
  (async () => {
    const check = (ok,msg) => {if (!ok) throw Error(msg)};
    try {
      check(window.location.href==="https://tracegarden.invalid/editor","origin");
      check(document.querySelector("svg"),"drawing surface");
      if (typeof demo==="function") {
        const result=Engine.analyze(demo(1));
        check(result.ok && result.nets.length>0,"WASM working point");
      }
      window.changeView("sch"); window.changeView("pcb"); window.changeView("bb");
      for (const size of [0,1,196608,460801]) {
        const data=Uint8Array.from({length:size},(_,i)=>i%251);
        await traceFiles.save("检查.png",new Blob([data]));
        const file=await traceFiles.open(), received=new Uint8Array(await file.arrayBuffer());
        check(file.type==="image/png" && file.size===size && received.every((v,i)=>v===data[i]),"round trip "+size);
      }
      const failure=await traceFiles.save("invalid.exe",new Blob(["blocked"])).then(()=>false,()=>true);
      check(failure,"invalid type");
      window.tgSmokeResult="PASS";
    } catch (e) {window.tgSmokeResult=String(e);}
  })();
  return true;
})()
