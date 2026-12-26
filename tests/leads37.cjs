// End-to-end interaction with both formed axial leads and fixed wire plugs.
const {chromium}=require('playwright')
const path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
const {circuit,capture}=require('./physical37.cjs')
const file=path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')
async function run(b,touch){
 const p=await b.newPage({hasTouch:touch,viewport:touch?{width:690,height:860}:{width:1410,height:920}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(pathToFileURL(file).href)
 await p.evaluate(()=>Engine.ready)
 await p.evaluate(circuit)
 const before=await p.evaluate(capture)
 const coord=hole=>p.evaluate(hole=>{
  const h=plugs14.a.names.get(hole)
  const pt=new DOMPoint(h.x,h.y).matrixTransform(canvas.getScreenCTM())
  return [pt.x,pt.y]
 },hole)
 const pins=()=>p.evaluate(()=>['R1:0','R1:1'].map(k=>plugs14.socketFor(k)?.name))
 assert.deepEqual(await pins(),['B1.C6','B1.C12'])
 const start=await coord('B1.C12'),target=await coord('B1.H13')
 async function mouse(from,to,cancel=false){
  await p.keyboard.down('Shift')
  await p.mouse.move(...from);await p.mouse.down()
  await p.mouse.move(...to,{steps:3})
  const mid=await p.evaluate(()=>({kind:drag?.kind,active:Leads37.active,text:$('#leadInfo37')?.textContent}))
  assert.equal(mid.kind,'lead37',JSON.stringify(mid))
  assert.ok(mid.active&&mid.text)
  if(cancel)await p.keyboard.press('Escape')
  await p.mouse.up()
  await p.keyboard.up('Shift')
 }
 async function tap(to){
  await p.evaluate(()=>{selected='R1';refresh();document.body.classList.add('inspect')})
  await p.locator('[data-do=leadB37]').first().tap()
  assert.ok(await p.evaluate(()=>Leads37.active))
  await p.touchscreen.tap(...to)
 }
 if(touch)await tap(target)
 else {
  await mouse(start,target,true)
  assert.equal((await p.evaluate(capture)).raw,before.raw)
  await mouse(start,target)
 }
 const after=await p.evaluate(capture)
 assert.deepEqual(await pins(),['B1.C6','B1.H13'],await p.textContent('#toast'))
 assert.deepEqual(after.points,before.points)
 assert.deepEqual(after.names,before.names)
 assert.deepEqual(after.linked,[true,false])
 assert.ok(after.ok&&!after.current)
 assert.deepEqual(await p.evaluate(()=>component().flex37),[112,112])
 assert.ok(await p.evaluate(()=>Math.abs(component().span17-Math.sqrt(98))<1e-9))
 assert.ok(await p.evaluate(()=>!Leads37.active&&!$('#leadGhost37')&&!$('#leadInfo37')))
 await p.evaluate(()=>undo())
 assert.equal((await p.evaluate(capture)).raw,before.raw)
 await p.evaluate(()=>undo(true))
 assert.equal((await p.evaluate(capture)).raw,after.raw)
 await p.reload()
 await p.evaluate(()=>Engine.ready)
 assert.deepEqual(await pins(),['B1.C6','B1.H13'])
 assert.deepEqual((await p.evaluate(capture)).points,before.points)
 const stalled=(await p.evaluate(capture)).raw
 for(const name of ['B1.E6','B1.C30',before.names[1]]){
  if(touch)await tap(await coord(name))
  else await mouse(await coord('B1.H13'),await coord(name))
  assert.equal((await p.evaluate(capture)).raw,stalled,'invalid placement '+name)
 }
 const reports=await p.evaluate(async()=>{
  let seq=0
  async function live(name,args={}){
   const token='lead'+(++seq)
   await Live32.submit(token,btoa(unescape(encodeURIComponent(JSON.stringify({name:'tg_'+name,args})))))
   return JSON.parse(Live32.take(token))
  }
  const edit=async edits=>live('edit',{rev:(await live('state')).rev,edits})
  const move=(pin,hole)=>({op:'moveLead',id:'R1',pin,hole})
  const saved=JSON.stringify(project)
  const bad=await edit([move(1,'B1.C12'),move(0,'B1.E12')])
  const rollback=!!bad.error&&JSON.stringify(project)===saved
  const ok=await edit([move(1,'B1.C12')])
  const current=analysis.readings.R1?.current
  const state=Benches.plan(project)
  const original=[state.socketFor('R1:0').name,state.socketFor('R1:1').name]
  const second=await edit([move(0,'B1.H4')])
  const reverse=Benches.plan(project)
  const points=[reverse.socketFor('R1:0').name,reverse.socketFor('R1:1').name]
  const fake=structuredClone(project);fake.parts.find(p=>p.id==='R1').flex37[0]+=16
  let blocked=false;try{validate(fake)}catch{blocked=true}
  return {rollback,ok:!ok.error&& !second.error,current,original,points,blocked}
 })
 assert.ok(reports.rollback&&reports.ok&&reports.blocked,JSON.stringify(reports))
 assert.ok(Math.abs(reports.current-.005)<1e-9)
 assert.deepEqual(reports.original,['B1.C6','B1.C12'])
 assert.deepEqual(reports.points,['B1.H4','B1.C12'])
 assert.deepEqual(errors,[])
 await p.close()
 console.log('PASS',touch?'touch':'mouse','R1 skew, fixed lead and plugs, short/length/occupancy guards, undo, redo, reopen, atomic MCP reverse')
}
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{for(const touch of [false,true])await run(b,touch)}
 finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,820));process.exitCode=1})