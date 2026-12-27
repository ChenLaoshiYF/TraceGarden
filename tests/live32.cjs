// Run only against an isolated Windows editor instance. Explicit PID required.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const pid=Number(process.argv[2])
assert.ok(Number.isSafeInteger(pid)&&pid>0)
const child=require('node:child_process').spawn(process.execPath,[process.argv[3]||path.resolve(__dirname,'../mcp/live.cjs')],{windowsHide:true,stdio:['pipe','pipe','inherit']})
const lines=require('node:readline').createInterface({input:child.stdout})[Symbol.asyncIterator]()
let id=0
async function send(method,params){
 child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:++id,method,params})+'\n')
 const msg=JSON.parse((await lines.next()).value)
 assert.equal(msg.id,id);assert.ok(!msg.error);return msg.result
}
async function call(name,args={},err=false){
 const r=await send('tools/call',{name:'tg_'+name,arguments:{pid,...args}})
 const body=r.content[0].text
 if(err){assert.ok(r.isError,'expected rejection: '+name);return body}
 if(r.isError)throw Error(body)
 return JSON.parse(body)
}
;(async()=>{
 const info=await send('initialize',{protocolVersion:'2025-06-18'})
 assert.equal(info.serverInfo.version,'0.40.4')
 const tools=(await send('tools/list')).tools
 assert.equal(tools.length,28)
 assert.ok(tools.find(t=>t.name==='tg_board_copy')?.inputSchema.properties.candidateSha256)
 assert.ok(tools.find(t=>t.name==='tg_preview')?.annotations.readOnlyHint)
 assert.ok((await call('windows')).windows.includes(pid))
 const original=await call('project')
 const db=await call('mcu',{query:'f411re',detail:true})
 assert.equal(db.models.length,1)
 const board=db.models[0]
 assert.equal(board.count,108)
 const pin=board.connectors.find(c=>c.port==='CN10.11')
 assert.equal(pin.name,'PA5')
 const empty=await call('new',{rev:original.rev,name:'MCP · 控制器试装'})
 const serial='void setup(){Serial.begin(115200);}\nvoid loop(){}\n'
 const edits=[{op:'mcu',id:'U1',moduleId:board.moduleId,x:920,y:260},
  {op:'mcu',id:'U2',moduleId:'tg14-stm32f103c8t6-blue-pill',x:400,y:236},
  {op:'sketch',id:'U1',source:serial}]
 const previewMCU=await call('preview',{rev:empty.rev,edits})
 assert.deepEqual(previewMCU.after.sketches.devices,[['U1',serial.length]])
 assert.equal((await call('state')).rev,empty.rev)
 const programmed=await call('edit',{rev:empty.rev,edits})
 const u1=(await call('mcu',{id:'U1'})).device
 const u2=(await call('mcu',{id:'U2'})).device
 assert.equal(u1.sketchLength,serial.length)
 assert.equal(u1.pins[pin.i].net,u1.pins.find(t=>t.port==='CN5.6').net)
 assert.equal(u2.pins.filter(t=>t.hole).length,40)
 assert.equal(u2.sketchLength,0)
 await call('edit',{rev:empty.rev,edits:[{op:'sketch',id:'U2',source:serial}]},true)
 await call('edit',{rev:programmed.rev,edits:[{op:'sketch',id:'U1',source:'// reject'},{op:'sketch',id:'Y3',source:serial}]},true)
 assert.equal((await call('state')).rev,programmed.rev)
 const archive={format:'pio',rev:programmed.rev,id:'U1',board:'nucleo_f411re',name:'nucleo-'+pid+'-'+Date.now()}
 await call('export',{...archive,board:'uno'},true)
 await call('export',{...archive,id:'U2',board:'bluepill_f103c8'},true)
 const file=(await call('export',archive)).file
 assert.ok(file.endsWith('-source.zip'))
 const bytes=fs.readFileSync(file)
 assert.equal(bytes.readUInt32LE(0),0x04034b50)
 assert.ok(bytes.includes(Buffer.from('src/main.ino'))&&bytes.includes(Buffer.from(serial)))
 await call('export',archive,true)
 assert.deepEqual(fs.readFileSync(file),bytes)
 const undo1=await call('history',{rev:programmed.rev,action:'undo'})
 assert.equal(undo1.parts,0)
 await call('history',{rev:undo1.rev,action:'undo'})
 assert.deepEqual((await call('project')).project,original.project)
 console.log('PASS MCU · live stdio · 108 pinout · 40 seats · preview · sketch · 4 rejections · ZIP · undo')
 const fresh=await call('open',{rev:(await call('state')).rev,file:path.resolve(__dirname,'../examples/duplex32.tgarden')})
 assert.equal(fresh.boards,6)
 const preview=await call('preview',{rev:fresh.rev,edits:[{id:'U6',op:'move',view:'bb',x:1448,y:708}]})
 assert.equal(preview.rev,fresh.rev)
 assert.equal(preview.before.physical,preview.after.physical)
 assert.equal(preview.plugs.stayed.length,110)
 assert.deepEqual(preview.plugs.moved,[])
 assert.equal(preview.plugs.separated.length,3)
 assert.ok(!preview.netChanges.equivalent)
 assert.equal((await call('project')).rev,fresh.rev)
 const bom=await call('bom')
 assert.ok(bom.rows.length>3&&bom.connections.length>=fresh.wires)
 const replug=await call('replug',{rev:fresh.rev,id:'W1',end:'b',hole:'B1.A28'})
 assert.equal((await call('project')).project.wires[0].seat14.b,'B1.A28')
 const restored=await call('history',{rev:replug.rev,action:'undo'})
 const change=await call('edit',{rev:restored.rev,edits:[
  {op:'set',id:'RL1',value:1000},{op:'add',kind:'resistor',id:'RX',x:1990,y:570,value:1200},
  {op:'wire',id:'WX',a:'RX:0',b:'U6:9'}]})
 assert.equal(change.wires,fresh.wires+1)
 assert.ok((await call('edit',{rev:fresh.rev,edits:[{op:'remove',id:'U1'}]},true)).includes('tg_state'))
 await call('edit',{rev:change.rev,edits:[{op:'remove',id:'U1'},{op:'wire',id:'WY',a:'U1:0',b:'U2:0'}]},true)
 assert.equal((await call('state')).rev,change.rev)
 assert.equal((await call('project')).project.parts.find(t=>t.id==='RL1').value,1000)
 const undo=await call('history',{action:'undo',rev:change.rev})
 assert.equal(undo.wires,fresh.wires)
 assert.equal((await call('view',{view:'sch'})).view,'sch')
 await call('view',{view:'bb'})
 assert.ok((await call('dc')).dc.ok)
 const report=await call('inspect')
 assert.ok(Object.keys(report.contacts).length>100)
 const run=await call('run')
 assert.equal(run.cycles.length,6);assert.equal(run.samples.length,512)
 for(const channel of run.channels){assert.ok(channel.max>0&&channel.min<channel.max);assert.equal(channel.valid,512)}
 assert.ok(!run.warnings.some(x=>x.includes('争用')))
 // The published 0.36 reference used one analog step per MCU cycle.
 const single=await call('run',{substeps:1})
 assert.ok(Math.abs(single.channels[8].max-.00851454)<.000001)
 assert.ok(Math.abs(single.channels[9].max-.00612969)<.000001)
 assert.equal(run.substeps,16)
 const table=Object.fromEntries((await call('project')).project.parts.map(p=>[p.id,p.value]))
 // Independent backward-Euler recurrence for the source impedance, R-C
 // network and piecewise LED load. Check every point on both branches.
 for(const run32 of [single,run])for(const i of [0,1]){
  const n=i+1,R=table['RF'+n],C=table['CF'+n],rl=table['RL'+n],vf=table['D'+n],rb=table['RB'+n+'T']
  let capacitor=0,peak=0
  for(const row of run32.samples){
   const on=row[2+4*i]>2.5,g=1/(rl+(on?1:1e11)),req=1/(1/33+1/rb+g),goal=on?(5/33+vf*g)*req:0
   const k=run32.substeps
   capacitor=goal+(capacitor-goal)*Math.pow(1+1/(run32.hz*k*(R+req)*C),-k)
   const voltage=(goal*R+capacitor*req)/(R+req),led=Math.max(0,voltage-vf)/(rl+1)
   assert.ok(Math.abs(row[3+i*4]-capacitor)<1e-9)
   assert.ok(Math.abs(row[8+i]-led)<1e-9)
   peak=Math.max(peak,led)
  }
  assert.ok(Math.abs(run32.channels[8+i].max-peak)<1e-9)
 }
 const shown=await call('view',{view:'scope'})
 assert.equal(shown.panel,'scope')
 if(process.argv[4]){
  const r=await call('pdf',{file:path.resolve(process.argv[4])})
  assert.ok(r.pages[0].devices.some(d=>d.model==='ATMEGA328P-PU'&&d.pins.length===28))
 }
 await call('save',{rev:shown.rev,name:'..'},true)
 const back=await call('history',{action:'undo',rev:shown.rev})
 assert.equal(back.name,original.name)
 const startBoard=await call('open',{rev:back.rev,file:path.resolve(__dirname,'../examples/layer-swap38.tgarden')})
 const keep=await call('drc',{previewRoute:true,keep:true,drill:false})
 assert.deepEqual(keep.remaining,['W3'])
 const plan=await call('drc',{previewRoute:true,keep:true})
 assert.equal(plan.prior.open,1);assert.equal(plan.after.vias,1);assert.equal(plan.rev,startBoard.rev)
 const applied=await call('route',{rev:startBoard.rev,keep:true})
 assert.equal(applied.applied,true)
 assert.equal(applied.after.open,0);assert.equal(applied.after.vias,1)
 assert.deepEqual((await call('project')).project.wires[2].pcb,plan.routes.W3.pcb)
 assert.equal((await call('drc')).issues.length,0)
 if(process.env.TRACEGARDEN_EXPORT_DIR){
  const k=await call('export',{rev:applied.rev,format:'kicad_pcb',name:'pcblayers38'})
  const txt=fs.readFileSync(k.file,'utf8')
  assert.equal((txt.match(/\(via \(at /g)||[]).length,1)
  const copy={file:k.file,vias:true,annulus:.4}
  const before=await call('board_copy',copy)
  assert.equal(before.sha256,require('node:crypto').createHash('sha256').update(txt).digest('hex'))
  assert.ok(before.requiresDrc)
  const config={...copy,name:'migration51',sha256:before.sha256,candidateSha256:before.candidateSha256}
  await call('board_copy',{...config,candidateSha256:'wrong'},true)
  const saved=await call('board_copy',config)
  assert.equal(saved.candidateSha256,require('node:crypto').createHash('sha256').update(fs.readFileSync(saved.file)).digest('hex'))
  assert.equal(fs.readFileSync(k.file,'utf8'),txt)
  await call('board_copy',config,true)
  assert.equal((await call('state')).rev,applied.rev)
  const cam=await call('export',{rev:applied.rev,format:'fab',name:'pcblayers38'})
  assert.ok(fs.statSync(cam.file).size>100)
 }
 const restoredBoard=await call('history',{action:'undo',rev:applied.rev})
 assert.deepEqual((await call('drc')).remaining,['W3'])
 assert.equal((await call('history',{action:'undo',rev:restoredBoard.rev})).name,original.name)
 assert.ok(run.channels.every(ch=>ch.rms>0&&ch.frequencyHz>0&&ch.peakToPeak>0))
 console.log('PASS W55 U6 110/110, 3 separated, offline preview, 1 via and rollback, 10 measured channels')
 console.log('PASS native stdio / named pipe · state, open, wire, value, undo, rollback, stale revision, PDF, DC, 6 MCU, 512 ticks',run.channels.slice(-2))
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>child.stdin.end())
