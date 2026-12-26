const assert=require('node:assert/strict'),path=require('node:path')
;(async()=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 for(const touch of [false,true]){
 const p=await browser.newPage({viewport:{width:touch?900:1440,height:860},hasTouch:touch})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(require('url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 const setup=await p.evaluate(()=>{
  const q=blank('换孔测试')
  q.parts=[{...template('resistor'),bb:pos(296,180),sch:pos(296,180),pcb:pos(296,180),id:'R1'},{...template('led'),bb:pos(424,308),sch:pos(424,308),pcb:pos(424,308),id:'D1'}]
  q.wires=[{id:'W1',a:'R1:0',b:'D1:0',bb:[],pcb:[],sch:[],layer:0,color:'#197aaf'}]
  replace(q)
  return ['a','b'].map(k=>plugs14.ends.get('W1')[k].name)
 })
 const coord=name=>p.evaluate(name=>{
  const h=plugs14.a.names.get(name)
  if(!h)throw Error(name)
  const t=new DOMPoint(h.x,h.y).matrixTransform(canvas.getScreenCTM())
  return {x:t.x,y:t.y}
 },name)
 const state=()=>p.evaluate(()=>({a:plugs14.ends.get('W1').a.name,b:plugs14.ends.get('W1').b.name,wire:project.wires[0].a,anchors:project.parts.filter(p=>p.anchor14).length,
 linked:analysis.pinNet['R1:0']===analysis.pinNet['D1:0'],undo:historyPast.length,issues:plugs14.issues.length,tip:$('#toast').textContent}))
 const cdp=await p.context().newCDPSession(p)
 async function pull(from,to,cancel=false){
  const a=await coord(from),b=await coord(to)
  if(touch){
   const send=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points})
   await send('touchStart',[a]);await send('touchMove',[b]);await send(cancel?'touchCancel':'touchEnd',[])
  }else{
   await p.mouse.move(a.x,a.y);await p.mouse.down();await p.mouse.move(b.x,b.y,{steps:6})
   if(cancel)await p.keyboard.press('Escape')
   await p.mouse.up()
  }
  await p.waitForTimeout(65)
 }
 const before=await state()
 const dest='B1.B20'
 await pull(setup[0],dest)
 const after=await state()
 assert.equal(after.a,dest,JSON.stringify({before,after,touch}))
 assert.equal(after.b,setup[1]);assert.equal(after.anchors,1);assert.equal(after.linked,false)
 assert.equal(after.issues,0)
 await pull(dest,'B1.C6')
 assert.equal((await state()).a,dest)
 await pull(dest,'B1.A14',true)
 assert.equal((await state()).a,dest)
 await pull(dest,'B1.A6')
 const back=await state()
 assert.ok(back.linked);assert.equal(back.anchors,0);assert.equal(back.wire,'R1:0')
 await p.keyboard.press('Control+z')
 assert.equal((await state()).a,dest)
 await p.keyboard.press('Control+z')
 assert.equal((await state()).a,before.a)
 assert.deepEqual(errors,[])
 console.log('PASS',touch?'touch':'mouse',setup.join(' → '),'move, EC change, occupied, cancel, reconnect, undo')
 if(!touch){
  await p.evaluate(()=>replace(validate(structuredClone(DUPLEX32))))
  const ids=await p.evaluate(()=>[...canvas.querySelectorAll('.plug32')].map(el=>[el.dataset.wire,el.dataset.plug32]))
  assert.equal(ids.length,110)
  const result=[]
  const start=Date.now()
  for(const [id,end] of ids){
   if(result.length%10===0)console.log('plug',result.length+1,id,end,(Date.now()-start)+' ms')
   const info=await p.evaluate(([id,end])=>{
    const old=plugs14.ends.get(id)[end],other=end==='a'?'b':'a',fixed=plugs14.ends.get(id)[other]?.name
    const coord=h=>{const t=new DOMPoint(h.x,h.y).matrixTransform(canvas.getScreenCTM());return [t.x,t.y]}
    const dest=id==='W50'&&end==='b'?plugs14.a.names.get('B5.A19'):[...plugs14.a.names.values()].filter(h=>!plugs14.used.has(h.name)&&!plugs14.blocked.has(h.name)&&!plugs14.bus.get(h.group)?.length&&h.group!==old.group&&h.group!==plugs14.ends.get(id)[other]?.group&&/\.[A-J][0-9]+$/.test(h.name)).sort((a,b)=>Math.hypot(a.x-old.x,a.y-old.y)-Math.hypot(b.x-old.x,b.y-old.y))[0]
    return {old:old.name,from:coord(old),fixed,other,to:coord(dest),dest:dest.name}
   },[id,end])
   if(process.env.TG_PLUG_TRACE)console.log('lift',id,end,info.old,info.dest,Date.now()-start)
   await p.mouse.move(...info.from);await p.mouse.down();await p.mouse.move(...info.to,{steps:2});await p.mouse.up()
   if(process.env.TG_PLUG_TRACE)console.log('drop',Date.now()-start)
   const out=await p.evaluate(([id,end,info])=>{
    const ends=plugs14.ends.get(id),target=ends?.[end]?.name,fixed=ends?.[info.other]?.name,issues=plugs14.issues.length,tip=$('#toast').textContent
    const linked=()=>analysis.pinNet['U4:0']===analysis.pinNet['U5:14']
    const disconnected=!linked()
    if(target!==info.old)undo()
    if(id==='W50'&&(!disconnected||!linked()))throw Error('W50 did not disconnect and reconnect')
    return {target,fixed,issues,tip,restored:plugs14.ends.get(id)?.[end]?.name===info.old}
   },[id,end,info])
   result.push({id,end,old:info.old,dest:info.dest,...out,ok:out.target===info.dest&&out.fixed===info.fixed&&out.issues===0&&out.restored})
  }
  assert.deepEqual(result.filter(r=>!r.ok),[])
  assert.deepEqual(errors,[])
  console.log('PASS six-board plug sweep',ids.length,'ends moved and undone; W50 continuity restored')
 }
 await p.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
