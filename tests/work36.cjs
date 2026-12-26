const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await b.newPage({viewport:{width:1420,height:900}}),errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
 const snap=async name=>{if(process.argv[2])await p.screenshot({path:path.join(process.argv[2],name+'.png')})}
 const out=await p.evaluate(async()=>{
  const ok=(x,t)=>{if(!x)throw Error(t)},P=Profile36
  let round=0,unsafe=0
  for(const k of ['l','u','ellipse','ring','rect','round','hex','slot']){
   const b=P.make(project.board,P.preset(k,90,60,7))
   const m=P.metrics(b.profile36)
   for(const data of [Contours36.svg(P.svg(b)),Contours36.dxf(Fixture.drawing(b))]){
    const z=P.metrics(data.rings)
    ok(Math.abs(z.area-m.area)<.001&&Math.abs(z.perimeter-m.perimeter)<.001&&z.cutouts===m.cutouts&&z.vertices===m.vertices,k+' outline mismatch')
    round++
   }
  }
  const dxf=s=>['0','SECTION','2','HEADER','9','$INSUNITS','70','4','0','ENDSEC','0','SECTION','2','ENTITIES',...s.split(' '),'0','ENDSEC','0','EOF'].join('\n')
  for(const code of ['0 CIRCLE 10 10 20 10 40 10','0 LWPOLYLINE 90 2 70 1 10 0 20 0 42 1 10 20 20 0 42 1','0 ARC 10 0 20 0 40 10 50 0 51 180 0 ARC 10 0 20 0 40 10 50 180 51 360']){
   const m=P.metrics(Contours36.dxf(dxf(code)).rings)
   ok(Math.abs(m.area-Math.PI*100)<1,'circle or bulge');round++
  }
  const v=[[0,0],[90,0],[90,60],[0,60]],cut=[[30,20],[49,20],[49,40],[30,40]]
  const bad=[
   ()=>P.normalize([v,[[1,1],[10,1],[5,1],[9,9]]]),
   ()=>P.normalize([v,[[0,1],[10,1],[3,4]]]),
   ()=>P.normalize([v,cut,[[31,22],[40,23],[32,25]]]),
   ()=>P.normalize([v,cut,[[40,21],[51,24],[45,19]]]),
   ()=>P.normalize([v,[[50,40],[100,41],[49,41]]]),
   ()=>P.normalize([[[0,0],[20,12],[0,20],[20,0]]]),
   ()=>P.normalize([v,[[9,3],[NaN,3],[0,1]]]),
   ()=>Contours36.dxf(dxf('0 LINE 10 0 20 0 11 2 21 2')),
   ()=>Contours36.dxf(dxf('0 SPLINE 10 0 20 0')),
   ()=>Contours36.svg('<svg width="10mm" height="10mm" viewBox="0 0 10 10"><script/></svg>'),
   ()=>Contours36.svg('<svg width="10mm" height="10mm" viewBox="0 0 10 10"><path d="M0,0 L10,10 L10,0"/></svg>'),
   ()=>Contours36.svg('<svg width="10mm" height="10mm" viewBox="0 0 10 10"><rect transform="rotate(15)" width="10" height="10"/></svg>')]
  for(const f of bad){let err;try{f()}catch(e){err=e.message}ok(err,'unsafe geometry accepted '+f);unsafe++}
  const q=blank('slot')
  q.breadboard=false
  q.board=P.make(q.board,[v,cut])
  for(const [id,x] of [['A',10],['B',75]]){
   const u=template('junction')
   Object.assign(u,{id,pcb:pos(q.board.x+x/.254,q.board.y+30/.254),bb:pos(10,10),sch:pos(10,10)})
   q.parts.push(u)
  }
  q.wires.push({id:'W',a:'A:0',b:'B:0',bb:[],sch:[],pcb:[],layer:0,color:'#112233'})
  validate(q)
  const ps=pinPositions(q,'pcb')
  ok(Engine.check(q,ps).some(s=>s.id==='W'&&s.message.includes('铣槽')),'slot DRC')
  let refused=false;try{await Fab.write(q,ps)}catch(e){refused=e.message.includes('铣槽')}
  ok(refused,'fabrication rejection')
  for(const layer of [0,1]){
   q.wires[0].layer=layer
   const r=Engine.route(q,ps)
   ok(!r.error&&r.routes.W?.pcb.length>=2,'detour '+JSON.stringify(r))
   Object.assign(q.wires[0],r.routes.W)
   ok(Engine.check(q,ps).length===0,'post-route')
  }
  const kc=await Formats.write(q,'kicad_pcb')
  const txt=typeof kc==='string'?kc:await kc.text()
  ok((txt.match(/\(gr_line /g)||[]).length===8,'edge.cuts')
  const reopened=(await Formats.read(new File([txt],'slot.kicad_pcb'))).project
  ok(reopened.board.profile36?.length===2,'lost cutout on reopen')
  const m=P.metrics(reopened.board.profile36)
  ok(Math.abs(m.area-5020)<.01&&Math.abs(m.perimeter-378)<.01,'reopened slot')
  const pack=await Fab.write(q,ps)
  const bytes=new Uint8Array(await pack.arrayBuffer())
  const result=Array.from(bytes)
  let sweep=0
  for(const vin of [1,3.3,5,12])for(const upper of [100,1000,4700])for(const lower of [220,2000,10000])for(const load of [null,220,2000]){
   const t=Lesson36.solve({vin,upper,lower,load})
   ok(Math.abs(t.volts-vin/(1+upper/lower+(load?upper/load:0)))<1e-6,'divider')
   ok(Math.abs(t.current-t.lowerCurrent-t.loadCurrent)<1e-8&&Math.abs(t.watts-vin*t.current)<1e-6,'conservation')
   sweep++
  }
  replace(q);changeView('pcb')
  let lost=false
  try{await exportFile('fzz',true)}catch(e){lost=e.message.includes('异形板')}
  ok(lost,'lossy FZZ export must fail')
  return {round,unsafe,sweep,bytes:result,txt,q}
 })
 if(process.argv[2]){
  fs.writeFileSync(path.join(process.argv[2],'profile36.tgarden'),JSON.stringify(out.q))
  fs.writeFileSync(path.join(process.argv[2],'profile36.zip'),Buffer.from(out.bytes))
  fs.writeFileSync(path.join(process.argv[2],'profile36.kicad_pcb'),out.txt)
 }
 console.log('roundtrip',out.round,'rejections',out.unsafe,'divider',out.sweep)
 await p.evaluate(()=>act('shape36'));await p.locator('#kind36').selectOption('u');await snap('profile')
 await p.locator('#use36').click({timeout:2400});assert.equal(await p.evaluate(()=>project.board.profile36[0].length),8)
 await p.evaluate(()=>undo());assert.equal(await p.evaluate(()=>project.board.profile36.length),2)
 await p.evaluate(()=>act('lesson36'));await p.locator('#load36').selectOption("2000")
 assert.ok((await p.locator('#reading36').textContent()).includes('2.5 V'))
 await snap('lesson')
 await p.locator('#build36').click({timeout:2400})
 assert.equal(await p.evaluate(()=>project.parts.length),4)
 await p.evaluate(()=>undo());assert.equal(await p.evaluate(()=>project.board.profile36.length),2)
 for(const width of [390,768,1280]){
  await p.setViewportSize({width,height:820})
  for(const k of ['lesson36','shape36']){
   await p.evaluate(k=>act(k),k)
   await snap(k+'-'+width)
   const dims=await p.evaluate(()=>{const c=$('#content'),btn=$('.work36 .primary');return [c.clientWidth,c.scrollWidth,btn.getBoundingClientRect().height]})
   assert.ok(dims[1]<=dims[0]+2&&dims[2]>30,[width,k,dims].join(' '))
   await p.keyboard.press('Escape')
  }
 }
 assert.deepEqual(errors,[])
 console.log('PCB edge + cutout, Rust two-layer detour, KiCad, Gerber, undo, 6 responsive layouts passed')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
