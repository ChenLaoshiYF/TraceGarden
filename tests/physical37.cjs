// Physical breadboard interaction in the packaged app. No mocked geometry.
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const url=pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href

function circuit(){
 const q=blank('电阻拔插 · 5 V 与 1 kΩ')
 q.parts=[{...template('resistor'),value:1000,bb:pos(296,180),sch:pos(296,180),pcb:pos(296,180),id:'R1'},
          {...template('battery'),value:5,bb:pos(80,234),sch:pos(80,234),pcb:pos(140,234),id:'V1'}]
 q.wires=['0','1'].map((k,i)=>({id:'W'+i,a:'R1:'+k,b:'V1:'+k,bb:[],sch:[],pcb:[],unrouted:true,layer:0,color:'#297ca8'}))
 replace(validate(q),'R1');historyPast=[];historyNext=[];lastTap={};tool='select';refresh()
}
function capture(){
 const l=Benches.plan(project),r=project.parts.find(p=>p.id==='R1')
 return {
  pos:r?.bb||null,
  names:project.wires.map(w=>l.ends.get(w.id)?.a?.name),
  linked:project.wires.map(w=>analysis.pinNet[w.b]===analysis.pinNet['R1:'+w.id.slice(1)]),
  points:[...canvas.querySelectorAll('.wirehit')].map(t=>t.getAttribute('d')),
  active:project.parts.filter(p=>p.anchor14).length,
  current:analysis.readings.R1?.current??null,
  ok:l.issues.length===0,dragging:drag?.kind||null,
  raw:JSON.stringify(project)
 }
}
async function action(p,cdp,touch,at,to,cancel=false){
 const [from,dest]=await p.evaluate(([a,b])=>{
  const m=canvas.getScreenCTM()
  return [a,b].map(([x,y])=>{const pt=new DOMPoint(x,y).matrixTransform(m);return {x:pt.x,y:pt.y}})
 },[at,to])
 const send=(type,position)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:position?[position]:[]})
 if(touch)await send('touchStart',from)
 else{await p.mouse.move(from.x,from.y);await p.mouse.down()}
 await p.evaluate(()=>{window.dragReferences=[canvas.querySelector('[data-hole]'),canvas.querySelector('.wirehit')]})
 if(touch)await send('touchMove',dest)
 else await p.mouse.move(dest.x,dest.y,{steps:3})
 const mid=await p.evaluate(capture)
 const retained=await p.evaluate(()=>dragReferences.every(el=>el&&el.isConnected))
 if(touch)await send(cancel?'touchCancel':'touchEnd')
 else{if(cancel)await p.keyboard.press('Escape');await p.mouse.up()}
 const after=await p.evaluate(capture)
 return {mid,after,retained}
}
async function exercise(b,touch){
 const p=await b.newPage({hasTouch:touch,viewport:touch?{width:900,height:772}:{width:1440,height:920}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 try{
  await p.goto(url);await p.evaluate(()=>Engine.ready)
  const cdp=await p.context().newCDPSession(p)
  await p.evaluate(circuit)
  const old=await p.evaluate(capture)
  assert.ok(Math.abs(old.current-.005)<1e-10)
  assert.deepEqual(old.linked,[true,true])
  assert.ok(old.names.every(Boolean))
  const oldxy=[296,180],newxy=[456,180]
  // A busy WebView may coalesce the last motion or deliver no move at all.
  // Send a different final coordinate on release, using the captured pointer.
  await p.evaluate(({origin,dest,coarse})=>{
   const el=canvas.querySelector('[data-part="R1"]'),m=canvas.getScreenCTM()
   const send=(kind,pt)=>{
    const at=new DOMPoint(...pt).matrixTransform(m)
    const e=new PointerEvent(kind,{pointerType:coarse?'touch':'mouse',pointerId:197,
     isPrimary:true,bubbles:true,button:0,buttons:kind==='pointerup'?0:1,clientX:at.x,clientY:at.y})
    ;(kind==='pointerdown'?el:canvas).dispatchEvent(e)
   }
   const prev=canvas.setPointerCapture
   try{
    canvas.setPointerCapture=()=>{}
    send('pointerdown',origin)
    if(coarse)send('pointermove',[origin[0]+16,origin[1]])
    send('pointerup',dest)
   }finally{canvas.setPointerCapture=prev}
  },{origin:oldxy,dest:newxy,coarse:touch})
  const released=await p.evaluate(capture)
  assert.equal(released.pos.x,newxy[0],'the release coordinate must win even with coalesced pointer events')
  assert.deepEqual(released.names,old.names)
  assert.deepEqual(released.linked,[false,false])
  await p.evaluate(()=>{undo();lastTap={}})
  assert.equal((await p.evaluate(capture)).raw,old.raw)
  const {mid,after:r,retained}=await action(p,cdp,touch,oldxy,newxy)
  assert.equal(mid.dragging,'move')
  assert.equal(r.pos.x,newxy[0])
  assert.deepEqual(mid.points,old.points)
  assert.deepEqual(r.points,old.points)
  assert.deepEqual(r.names,old.names)
  assert.deepEqual(r.linked,[false,false])
  assert.ok(!r.current&&r.ok)
  assert.equal(r.active,2)
  assert.ok(retained,'drag must keep the board and wire nodes mounted')
  await p.evaluate(()=>undo())
  assert.equal((await p.evaluate(capture)).raw,old.raw)
  await p.evaluate(()=>undo(true))
  assert.equal((await p.evaluate(capture)).raw,r.raw)
  await p.reload();await p.evaluate(()=>Engine.ready)
  const saved=await p.evaluate(capture)
  assert.equal(saved.raw,r.raw)
  assert.deepEqual(saved.linked,[false,false])
  const back=await action(p,cdp,touch,newxy,oldxy)
  assert.ok(back.after.ok&&Math.abs(back.after.current-.005)<1e-10)
  assert.deepEqual(back.after.linked,[true,true])
  assert.equal(back.after.active,0,'returning leads should clear automatic junctions')
  assert.deepEqual(await p.evaluate(()=>project.wires.map(w=>w.a)),['R1:0','R1:1'])
  assert.deepEqual(back.after.names,old.names)
  const beforeCancel=back.after.raw
  const cancel=await action(p,cdp,touch,oldxy,newxy,true)
  assert.equal(cancel.after.raw,beforeCancel)
  assert.deepEqual(cancel.mid.points,old.points)
  const plug=await p.evaluate(()=>plugs14.ends.get('W0').a)
  const blocked=await action(p,cdp,touch,oldxy,[plug.x+48,plug.y])
  assert.equal(blocked.after.raw,beforeCancel,'cannot steal an occupied plug')
  assert.ok(await p.evaluate(()=>!document.getElementById('liftHint32')))
  assert.deepEqual(errors,[])
  console.log('PASS',touch?'touch':'mouse','lift, wire shape, 5mA -> open -> 5mA, undo, redo, reload, occupied, cancel')
 }finally{await p.close()}
}
async function suite(){
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{for(const touch of [false,true])await exercise(b,touch)}
 finally{await b.close()}
}
if(require.main===module)suite().catch(e=>{console.error(String(e.stack).slice(0,750));process.exitCode=1})
module.exports={circuit,capture,action,exercise}
