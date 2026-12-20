const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await b.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)

  const result=await page.evaluate(async()=>{
   const q=demo(2)
   q.breadboard=false
   replace(q);changeView('sch')
   const before=JSON.stringify(analysis.pinNet)
   await act('partition')
   const flow=project.parts.map(p=>p.sch.x)
   const a=demo(2)
   a.breadboard=false
   const copy=p=>({...structuredClone(p),id:p.id+'B'})
   a.parts.push(...a.parts.slice(1).map(copy))
   for(const w of a.wires.slice()){
    const alt=k=>k.replace('R1:','R1B:').replace('R2:','R2B:')
    a.wires.push({...copy(w),a:alt(w.a),b:alt(w.b)})
   }
   const groups=Layout.zones(a,true).clusters.map(g=>g.map(t=>t.p.id))
   const prev=JSON.stringify(Engine.analyze(a).pinNet)
   Layout.partition(a,'pcb')
   validate(a)
   const unchanged=prev===JSON.stringify(Engine.analyze(a).pinNet)
   const distances=a.parts.map(p=>[p.id,p.pcb.x,p.pcb.y])
   const dec=Signals.example()
   dec.parts.push({...template('custom','U',['VCC','GND','AVDD']),id:'U1',bb:pos(200,200),sch:pos(190,230),pcb:pos(535,235)})
   dec.wires.push(...[0,1].map(i=>({...dec.wires[0],id:'dec'+i,a:'U1:'+i,b:'C1:'+i})))
   const check=Quality.decoupling(dec,Engine.analyze(dec))
   const same=before===JSON.stringify(analysis.pinNet)
   replace(dec);await act('desk');$('[data-page="1"]').click()
   return {flow,groups,same,unchanged,distances,unrouted:a.wires.every(w=>w.unrouted),closest:check.rows[0],missing:!check.rows[1].cap,grid:document.querySelectorAll('.zones8 span').length}
  })
  console.log(result)
  assert.equal(result.flow.length,3)
  assert.ok(result.flow[0]<result.flow[1]&&result.flow[1]<result.flow[2])
  assert.deepEqual(result.groups,[['BT1'],['R1','R2'],['R1B','R2B']])
  assert.ok(result.unchanged&&result.same&&result.unrouted)
  assert.equal(new Set(result.distances.map(a=>a.slice(1).join())).size,5)
  assert.equal(result.closest.cap,'C1:0')
  assert.ok(Math.abs(result.closest.mm-.254*Math.hypot(5,20))<1e-8)
  assert.ok(result.missing)
  assert.equal(result.grid,16)
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
