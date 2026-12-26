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
 assert.equal(info.serverInfo.version,'0.36.1')
 assert.equal((await send('tools/list')).tools.length,24)
 assert.ok((await call('windows')).windows.includes(pid))
 const original=await call('project')
 const fresh=await call('open',{rev:original.rev,file:path.resolve(__dirname,'../examples/duplex32.tgarden')})
 assert.equal(fresh.boards,6)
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
 assert.ok(Math.abs(run.channels[8].max-.00851454)<.000001)
 assert.ok(Math.abs(run.channels[9].max-.00612969)<.000001)
 const shown=await call('view',{view:'scope'})
 assert.equal(shown.panel,'scope')
 if(process.argv[4]){
  const r=await call('pdf',{file:path.resolve(process.argv[4])})
  assert.ok(r.pages[0].devices.some(d=>d.model==='ATMEGA328P-PU'&&d.pins.length===28))
 }
 await call('save',{rev:shown.rev,name:'..'},true)
 const back=await call('history',{action:'undo',rev:shown.rev})
 assert.equal(back.name,original.name)
 console.log('PASS native stdio / named pipe · state, open, wire, value, undo, rollback, stale revision, PDF, DC, 6 MCU, 512 ticks',run.channels.slice(-2))
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>child.stdin.end())
