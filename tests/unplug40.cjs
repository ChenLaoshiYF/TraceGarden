// A user can disconnect, save, reconnect and undo, or delete a dangling wire.
const {chromium}=require('playwright'),path=require('node:path')
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 const url=pathToFileURL(path.resolve(process.argv[2]||path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html'))).href
 try{
 for(const mobile of [false,true]){
  const p=await b.newPage({viewport:{width:mobile?820:1390,height:810},hasTouch:mobile,isMobile:mobile})
  p.setDefaultNavigationTimeout(45000);p.setDefaultTimeout(3200)
  const err=[]
  p.on('pageerror',e=>err.push(e.message))
  await p.goto(url)
  const setup=await p.evaluate(async()=>{
   await Engine.ready
   const q=blank('导线拔插')
   q.parts=[{...template('resistor'),bb:pos(296,180),sch:pos(296,180),pcb:pos(296,180),id:'R1'},{...template('led'),bb:pos(424,308),sch:pos(424,308),pcb:pos(424,308),id:'D1'}]
   q.wires=[{id:'W1',a:'R1:0',b:'D1:0',bb:[{x:248,y:235},{x:392,y:235}],pcb:[],sch:[],layer:0,color:'#197aaf'}]
   replace(q);return JSON.stringify(project)
  })
  const cdp=await p.context().newCDPSession(p)
  const read=()=>p.evaluate(()=>{
   const a=plugs14.ends.get('W1'),w=project.wires[0]
   return {a:a?.a?.name,b:a?.b?.name,free:project.parts.filter(p=>p.freeEnd39).length,
    parts:project.parts.length,wires:project.wires.length,bends:w?.bb,
    linked:analysis.pinNet['R1:0']===analysis.pinNet['D1:0'],doc:JSON.stringify(project)}
  })
  const point=k=>p.evaluate(k=>{
   const h=k==='a'||k==='b'?plugs14.ends.get('W1')[k]:k==='line'?{x:320,y:235}:plugs14.a.names.get(k)
   const m=new DOMPoint(h.x,h.y).matrixTransform(canvas.getScreenCTM())
   return {x:m.x,y:m.y}
  },k)
  const press=async k=>{
   const {x,y}=await point(k)
   if(mobile)await p.touchscreen.tap(x,y)
   else await p.mouse.click(x,y)
  }
  const drag=async(k,name)=>{
   const a=await point(k),t=await point(name)
   if(mobile){
    const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points})
    await touch('touchStart',[a]);await touch('touchMove',[t]);await touch('touchEnd',[])
   }else{
    await p.mouse.move(a.x,a.y);await p.mouse.down()
    await p.mouse.move(t.x,t.y,{steps:7});await p.mouse.up()
   }
  }
  const undo=()=>p.keyboard.press('Control+z')
  const unplug=async k=>{
   await press('line')
   const el=p.locator('#wireActions40 [data-do="unplug'+k.toUpperCase()+'40"]')
   if(mobile)await el.tap();else await el.click()
  }
  const base=await read()
  assert.ok(base.linked)
  await unplug('a')
  const loose=await read()
  assert.ok(!loose.linked&&loose.free===1&&!loose.a&&loose.b===base.b)
  assert.deepEqual(loose.bends,base.bends)
  await p.evaluate(s=>replace(JSON.parse(s)),loose.doc)
  assert.deepEqual(await read(),loose)
  await drag('a',base.b)
  assert.deepEqual(await read(),loose)
  await drag('a','B1.B20')
  const moved=await read()
  assert.equal(moved.a,'B1.B20')
  assert.equal(moved.b,base.b)
  assert.equal(moved.free,0)
  assert.deepEqual(moved.bends,base.bends)
  await undo();assert.equal((await read()).doc,loose.doc)
  await drag('a',base.a)
  const restore=await read()
  assert.ok(restore.linked&&restore.free===0)
  assert.deepEqual(restore.bends,base.bends)
  if(!mobile){
   const {x,y}=await point('b')
   await p.mouse.click(x,y,{button:'right'})
   await p.locator('[data-command="unplugB40"]').click()
  }else await unplug('b')
  await unplug('a')
  const floating=await read()
  assert.equal(floating.free,2)
  await p.locator('#wireActions40 [data-do=trash]').click()
  const removed=await read()
  assert.equal(removed.wires,0);assert.equal(removed.parts,2)
  await undo();assert.deepEqual(await read(),floating)
  await p.evaluate(s=>{
   const t=JSON.parse(s);t.wires[0].routeLock=true;replace(t)
  },setup)
  const locked=await read()
  await drag('a','B1.B20')
  await press('line');await p.keyboard.press('Delete')
  assert.equal(await p.locator('#wireActions40 [data-do=trash]').count(),0)
  assert.deepEqual(await read(),locked)
  assert.deepEqual(err,[])
  console.log('OK',mobile?'touch':'mouse','unplug · reopen · conflict · move · undo · restore circuit · floating delete · lock')
  await p.close()
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
