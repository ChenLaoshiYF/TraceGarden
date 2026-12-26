// Run against an isolated Windows instance with the artifacts from work36.cjs.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const pid=Number(process.env.TG33PID),dir=path.resolve(process.argv[2])
const {call}=require(process.env.TG33MCP)
const tg=(name,args={})=>call('tg_'+name,{pid,...args})
const state=()=>tg('state')
const rev=async()=>({rev:(await state()).rev})
;(async()=>{
 for(let i=0;i<100;i++){
  await new Promise(r=>setTimeout(r,300))
  if((await tg('windows')).windows.includes(pid))break
 }
 const first=await state()
 const lesson=await tg('lesson',{vin:5,upper:1000,lower:2000,load:2000,project:true})
 assert.equal(lesson.project.parts.length,4)
 assert.ok(Math.abs(lesson.readings.volts-2.5)<1e-6)
 assert.equal(lesson.readings.suggestUpper,1000)
 await assert.rejects(tg('lesson',{upper:0}))
 assert.equal((await state()).rev,first.rev)
 const file=path.join(dir,'profile36.kicad_pcb')
 const pre=await tg('import',{file})
 assert.equal(pre.converted.outline.area,5020)
 assert.equal(pre.converted.outline.cutouts,1)
 assert.equal(pre.converted.parts,2)
 assert.equal((await state()).rev,first.rev)
 await assert.rejects(tg('import',{file,apply:true,rev:first.rev,sha256:'modified'}))
 await assert.rejects(tg('import',{file,apply:true,rev:'old',sha256:pre.sha256}))
 await assert.rejects(tg('import',{file:path.join(dir,'profile36.zip')}))
 const loaded=await tg('import',{file,apply:true,rev:first.rev,sha256:pre.sha256})
 assert.equal(loaded.parts,2)
 assert.deepEqual((await tg('outline')).outline.rings,pre.converted.outline.rings)
 const fzz=await tg('import',{file:path.resolve('data/sketches/core/AnalogInputPot.fzz')})
 assert.ok(fzz.converted.parts>=2)
 assert.equal((await state()).rev,loaded.rev)
 console.log('A37 2/2 KiCad + Fritzing preview, stale/replaced/type guards 3/3')
 await tg('open',{...await rev(),file:path.join(dir,'profile36.tgarden')})
 const start=await state()
 const old=(await tg('outline')).outline
 const r=await tg('outline',{kind:'u',width:90,height:60})
 assert.equal(r.outline.rings[0].length,8)
 assert.equal((await state()).rev,start.rev)
 const bad={rings:[[[0,0],[40,40],[40,0],[0,40]]]}
 await assert.rejects(tg('board',{...bad,rev:start.rev}))
 await assert.rejects(tg('board',{rev:'prior',kind:'rect'}))
 assert.equal((await state()).rev,start.rev)
 const b=await tg('board',{rev:start.rev,kind:'u',width:90,height:60})
 assert.equal((await tg('outline')).outline.cutouts,0)
 await tg('history',{rev:b.rev,action:'undo'})
 assert.deepEqual((await tg('outline')).outline.rings,old.rings)
 const q=(await tg('project')).project
 q.wires[0].pcb=[];q.wires[0].unrouted=false
 const test=path.join(process.env.TRACEGARDEN_EXPORT_DIR,'crossing.tgarden')
 fs.writeFileSync(test,JSON.stringify(q),{flag:'wx'})
 await tg('open',{...await rev(),file:test})
 const inspect=await tg('drc',{previewRoute:true})
 assert.ok(inspect.before.some(x=>x.id==='W'&&x.message.includes('铣槽')))
 assert.equal(inspect.issues.length,0)
 assert.ok(inspect.routes.W.pcb.length>=2)
 assert.equal((await tg('project')).project.wires[0].pcb.length,0)
 await assert.rejects(tg('export',{rev:inspect.rev,format:'fab',name:'crossing'}))
 const done=await tg('route',{rev:inspect.rev})
 assert.deepEqual(done.remaining,[])
 assert.deepEqual((await tg('drc')).issues,[])
 assert.deepEqual((await tg('project')).project.wires[0].pcb,inspect.routes.W.pcb)
 for(const format of ['outline_svg','outline_dxf','fab','kicad_pcb']){
  const saved=await tg('export',{rev:done.rev,format,name:'detour'})
  assert.ok(fs.statSync(saved.file).size>50)
  await assert.rejects(tg('export',{rev:done.rev,format,name:'detour'}))
  if(format.startsWith('outline_')){
   const x=await tg('import',{file:saved.file})
   assert.equal(x.outline.area,5020);assert.equal(x.outline.cutouts,1)
  }
 }
 for(const kind of ['divider','bridge','led']){
  const f=path.resolve('examples/tutorial36',kind+'.tgarden')
  const cur=await tg('open',{...await rev(),file:f})
  const {dc}=await tg('dc',{usb:false})
  assert.ok(dc.ok)
  assert.deepEqual((await tg('drc')).issues,[])
  const expect=kind==='divider'?2.5:kind==='bridge'?30/11:.00936556
  const measure=dc=>kind==='led'?Math.abs(dc.readings.D1.current):Math.abs(dc.readings[kind==='divider'?'R2':'R4'].voltage)
  assert.ok(Math.abs(measure(dc)-expect)<1e-6)
  const edit=await tg('edit',{rev:cur.rev,edits:[{op:'set',id:'R1',value:4700}]})
  assert.equal((await tg('project')).project.parts.find(x=>x.id==='R1').value,4700)
  const changed=(await tg('dc',{usb:false})).dc
  assert.ok(changed.ok&&Math.abs(dc.readings.R1.current-changed.readings.R1.current)>1e-6)
  const saved=await tg('export',{rev:edit.rev,format:'kicad_pcb',name:kind})
  const reread=(await tg('import',{file:saved.file})).converted
  assert.equal(reread.parts,cur.parts)
  assert.ok(Math.abs(reread.outline.area-(await tg('outline')).outline.area)<.06)
  const after=await tg('history',{rev:edit.rev,action:'undo'})
  assert.ok(Math.abs(measure((await tg('dc',{usb:false})).dc)-expect)<1e-6)
  assert.ok(fs.statSync((await tg('export',{rev:after.rev,format:'fab',name:kind})).file).size)
 }
 console.log('W46 3/3 open, DC, change R1, re-solve, export, re-import, undo and CAM')
 console.log('W44 4/4 closed contours, preview, route and undo. W45 4/4 exports.',process.env.TRACEGARDEN_EXPORT_DIR)
})().catch(e=>{console.error(e);process.exitCode=1})
