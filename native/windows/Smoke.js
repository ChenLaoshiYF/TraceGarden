// Only executed for --self-test. The dedicated temporary profile never opens user files.
(() => {
  if (!(window.traceFiles && window.Engine?.available &&
      typeof window.runAction==="function" && typeof window.changeView==="function")) return false;
  (async () => {
    const check = (ok,msg) => {if (!ok) throw Error(msg)};
    try {
      check(window.location.href==="https://tracegarden.invalid/editor","origin");
      check(document.querySelector("#canvas"),"drawing surface");
      check(document.querySelector("#part15-meter")&&document.querySelectorAll("#models15 image").length>=41,"offline materials");
      // Render an offline, generated one-page PDF through the native WebView.
      let pdfData="%PDF-1.4\n",offsets=[]
      const objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
         "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Resources << >> /Contents 4 0 R >>",
         "<< /Length 15 >>\nstream\n0 0 80 80 re f\nendstream"]
      objects.forEach((obj,i)=>{offsets.push(pdfData.length);pdfData+=(i+1)+" 0 obj\n"+obj+"\nendobj\n"})
      const xref=pdfData.length
      pdfData+="xref\n0 5\n0000000000 65535 f \n"+offsets.map(n=>String(n).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Root 1 0 R /Size 5 >>\nstartxref\n"+xref+"\n%%EOF\n"
      const page17=await PrintScan.extract(new Blob([pdfData]))
      check(page17.pages===1 && page17.c.width===1500 && page17.c.getContext("2d").getImageData(40,500,1,1).data[0]<10,"PDF render")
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
      const sample=async name=>{
        const i=EXAMPLES.findIndex(x=>x[0].endsWith('/'+name+'.fzz'))
        check(i>=0,'missing '+name)
        await openDemo(i);document.querySelector('#modal').close()
      }
      await sample('measure_resistance')
      const ohms=analysis.readings.VM1.ohms
      check(ohms===440,'ohms')
      await sample('555_IC_astable')
      const hz=Signals.timer(computed).f
      check(Math.abs(hz-1/(Math.LN2*1.442))<.000001,'555 oscillator')
      await sample('oscilloscope_pulse_test')
      const held=Signals.pulseResponse(computed,analysis.pinNet['Oscilloscope1:2'])[202][1]
      check(held>4.2&&held<4.3,'pulse hold')
      const bench=Signals.bench()
      const pick=Engine.analyze(bench).pinNet
      const traces=Signals.trace(bench,pick['XSC1:1'],pick['XSC1:2'],pick['XSC1:0'],bench.parts[0].generator,4)
      const scope=Signals.summary(traces)
      check(Math.abs(scope[1].pp-1.408)<.005,'RC oscilloscope')
      await act('example10')
      const pairBoard=Copper.pair(Copper.context(project),'D1','D2',.508,'RX')
      const pairCtx=Copper.context(pairBoard)
      check(!pairCtx.errors.length&&pairCtx.a.nets.filter(n=>n.alias).length===2,'differential spacing')
      const match=Copper.tune(pairCtx,'D1',Copper.length(Copper.points(pairBoard.wires[0],pairCtx.pins))+5,4,4)
      check(!Copper.context(match.out).errors.length,'meander DRC')
      const d=demo(2)
      const div=Modules.collect(d,new Set(['R1','R2']))
      const copies=Modules.expand(d,div.circuit,'CH',1,2)
      const channelNets=Engine.analyze(conductive(copies.out)).pinNet
      check(div.ports.length===2&&copies.created.length===4&&channelNets['CH1_R1:1']===channelNets['CH1_R2:0']&&channelNets['CH1_R1:1']!==channelNets['CH2_R1:1'],'isolated channels')
      const offers=Substitute.stock('999,2,THT',d.parts[1],1)
      check(offers.length===1&&offers[0].value===999,'available resistor')
      const glyph=Array.from({length:256},(_,j)=>Number(j%16===4||j%16===11||Math.floor(j/16)===7&&(j%16<4||j%16>11)))
      const candidates=Recognition.predict(glyph)
      check(candidates.directions.length===4&&Recognition.marks('NE555P').length>0,'offline classifiers')
      Layout.partition(d,'sch')
      check(d.parts[0].sch.x<d.parts[1].sch.x,'signal flow')
      const failed=demo(2)
      failed.wires.push({...failed.wires[0],id:'fault',a:'BT1:0',b:'BT1:1'})
      const minimal=Quality.isolate(failed)
      check(minimal.q.parts.length===1&&minimal.q.wires.length===1&&minimal.issue.code===8,'fault isolation')
      const low=Quality.confidence('1 2 3 4 5').low
      check(Math.abs(low-1.03675)<.0001,'confidence')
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
      const options=Copper.alternatives(Copper.context(project),'w1')
      check(options.some(o=>o.vias?.length===2),'two via transition')
      const trial=Engineering.experiment(computed,'VCC1','R1','LED1',5,42)
      check(trial.samples.length===128 && Math.abs(trial.grid[3][3]-1000*after)<1e-7,'tolerance sweep')
      document.querySelector('#modal').close()
      await act('mechanical')
      document.querySelector('#use11').click()
      check(!document.querySelector('#apply11').disabled,'mount array')
      document.querySelector('#apply11').click()
      check(Fixture.holes(project.board).length===4&&!Engine.check(computed,pins,analysis).length,'mounting DRC')
      const outline11=Fixture.drawing(project.board)
      check(Fixture.read(outline11).w===40.64,'DXF board width')
      await traceFiles.save('profile.dxf',new Blob([Fixture.drawing(project.board,'jig')]))
      await exportFile('save');
      await exportFile('net');
      await exportFile('tht');
      check(Benches.plan(demo(1)).used.size===22&&Controllers.library.length===56&&FLASH40.length===41&&Object.keys(BUTTON40).length===56&&Controllers.library.some(p=>p.name==='ATtiny2313A')&&new Set(DUPLEX32.parts.filter(p=>p.mcu14).map(p=>p.moduleId)).size===6,'breadboard and MCU')
      check(LocatorNet.length===8&&PaperNet.layers.length===4,'paper models')
      const strips=Strip.plan(project,{cols:28,rows:18,locks:[]})
      check(Strip.audit(strips)===3,'stripboard verification')
      const films=await Fritzing.films(await Fab.write(computed,pins,true))
      let matches=0
      for(const f of films){
        const layer=Film.role(f.name)
        const parsed=await Film.parse(f.text,layer)
        const cmp=Film.inspect(computed,layer,parsed,{dx:0,dy:0,drill:1})
        check(!cmp.extra.length&&!cmp.missing.length,'CAM '+layer)
        matches+=cmp.matching.length
      }
      check(films.length===7&&matches===52,'film count')
      const png=await pngBlob(),beforeCast=await traceFiles.cast()
      check(!beforeCast.url && beforeCast.hosts.length===1,"cast default")
      const cast=await traceFiles.cast("127.0.0.1",png)
      check(cast.url.startsWith("http://127.0.0.1:") && (await traceFiles.cast("update",png)).url===cast.url,"loopback snapshot")
      await traceFiles.cast("stop")
      check(!(await traceFiles.cast()).url,"stop cast")
      const tag=Assembly.label(project,project.parts.find(p=>p.id==="R1"),"LOT-13")
      check(Assembly.unpack(project,Assembly.scan(tag)).p.id==="R1","R1 label")
      await Assembly.save("R1-label",tag)
      const voice=await traceFiles.speak(Assembly.instruction(project.parts.find(p=>p.id==="R1"),0))
      // Mechanical contacts and mixed-signal calculations in this exact
      // installed WebView. No edits are made to the user's draft.
      const mechanics37=await (async()=>{
        const q=blank("Axial contact check")
        q.parts=[{...template('resistor'),id:'R1',value:1000,bb:pos(296,180),sch:pos(296,180),pcb:pos(296,180)},
          {...template('battery'),id:'V1',value:5,bb:pos(80,234),sch:pos(80,234),pcb:pos(140,234)}]
        q.wires=[0,1].map(i=>({id:'W'+i,a:'R1:'+i,b:'V1:'+i,bb:[],sch:[],pcb:[],unrouted:true,layer:0,color:'#297ca8'}))
        const current=x=>Engine.analyze(conductive(validate(x))).readings.R1?.current||0
        const seats=x=>Benches.ledger(x).slice(1).map(r=>r[2]).join(',')
        const old=seats(q)
        check(Math.abs(current(q)-.005)<1e-9,'DC baseline')
        const held=structuredClone(q)
        held.parts[0].bb=pos(456,180)
        Physical37.reconcile(q,held)
        check(!current(held)&&seats(held)===old&&held.wires.length===2,'wire pull')
        const skew=structuredClone(q)
        Leads37.form(skew,'R1',1,'B1.H13')
        Physical37.reconcile(q,skew)
        check(!current(skew)&&seats(skew)===old,'lead movement')
        const back=JSON.parse(JSON.stringify(skew))
        Leads37.form(back,'R1',1,'B1.C12')
        Physical37.reconcile(skew,back)
        check(Math.abs(current(back)-.005)<1e-9&&back.parts.length===2&&seats(back)===old,'reseat')
        const sample=await Lab32.sample(validate(structuredClone(DUPLEX32)))
        check(sample.solver==='rust-mna'&&sample.substeps===16&&!sample.warnings.length&&sample.channels.length===10&&
          sample.channels.every(c=>c.valid===512&&c.max>c.min),'MNA channels')
        return {sockets:old,readings:[current(q),current(held),current(skew),current(back)],channels:sample.channels.length,steps:sample.substeps}
      })()
      window.tgReport={mechanics37,speechBytes:voice.bytes,cast:"loopback",label:"R1",matches,stripCuts:strips.cuts.length,matchMm:match.actual,viaOptions:options.filter(o=>o.out).length,copies:copies.created,directions:candidates.directions.length,stockOhms:offers[0].value,scope,faultCode:minimal.issue.code,ciLower:low,ohmsMeasured:ohms,oscillatorHz:hz,heldVolts:held,source:EXAMPLES[example][0],before,after,ohms:470,pins,board:project.board,wires:computed.wires,issues};
      window.tgSmokeResult="PASS";
    } catch (e) {window.tgSmokeResult=String(e);}
  })();
  return true;
})()
