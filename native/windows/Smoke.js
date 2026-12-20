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
      const example = EXAMPLES.findIndex(x=>x[0].endsWith('/simple_led.fzz'));
      check(example>=0,'missing Fritzing fixture');
      await openDemo(example);
      document.querySelector('#modal').close();
      const before = analysis.readings.LED1.current;
      check(project.parts.find(p=>p.id==='R1').value===35 && before>0.027,'import');
      selected='R1';
      changeField('value',{value:'470'});
      await act('run');
      const after = analysis.readings.LED1.current;
      check(analysis.ok && Math.abs(after-1/471)<1e-8 && !analysis.issues.length,'LED DC current');
      changeView('pcb');
      await act('arrange');
      route();
      const pins = pinPositions(project,'pcb');
      const issues = Engine.check(computed,pins,analysis);
      check(!issues.length && computed.wires.length===4 && computed.wires.every(w=>!w.unrouted),'routing');
      await act('desk')
      check(document.querySelectorAll('.thermal span').length===16,'board traffic grid')
      const trial=Engineering.experiment(computed,'VCC1','R1','LED1',5,42)
      check(trial.samples.length===128 && Math.abs(trial.grid[3][3]-1000*after)<1e-7,'tolerance sweep')
      document.querySelector('#modal').close()
      await exportFile('save');
      await exportFile('net');
      await exportFile('tht');
      window.tgReport={source:EXAMPLES[example][0],before,after,ohms:470,pins,board:project.board,wires:computed.wires,issues};
      window.tgSmokeResult="PASS";
    } catch (e) {window.tgSmokeResult=String(e);}
  })();
  return true;
})()
