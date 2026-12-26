// Exercise the public JSON-RPC interface over a pipe without opening a window.
'use strict'
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process')
const assert=require('node:assert/strict')
const load=name=>JSON.parse(fs.readFileSync(path.resolve(__dirname,'../examples/'+name+'.tgarden'),'utf8'))
const bridge=load('layer-swap38'),six=load('duplex32')
const requests=[]
const call=(name,a)=>requests.push({jsonrpc:'2.0',id:requests.length,method:'tools/call',params:{name,arguments:a}})
requests.push({jsonrpc:'2.0',id:0,method:'tools/list'})
const moved={op:'move',id:'U6',x:1448,y:708,view:'bb'}
call('preview_assembly',{project:six,edits:[moved]})
call('run_workbench',{project:six,includeSamples:true})
call('run_workbench',{project:six})
call('plan_board',{project:bridge,keep:true})
call('plan_board',{project:bridge,drill:false})
call('plan_board',{project:bridge,passes:0})
call('run_workbench',{project:six,substeps:65})
call('preview_assembly',{project:bridge,edits:[{...moved,id:'J1',view:'pcb'}]})
call('preview_assembly',{project:six,edits:[moved,{...moved,id:'unavailable'}]})
call('run_workbench',{project:six,ticks:64,substeps:4})
call('plan_board',{project:bridge,keep:true,arrange:true})
call('preview_assembly',{project:six,edits:[moved]})
const run=spawnSync(process.execPath,[path.resolve(__dirname,'../mcp/server.cjs')],{
 input:requests.map(m=>JSON.stringify(m)).join('\n')+'\n',encoding:'utf8',
 timeout:45000,maxBuffer:12*1024*1024,windowsHide:true
})
if(run.error)throw run.error
assert.equal(run.status,0,run.stderr)
const responses=run.stdout.trim().split(/\r?\n/).map((line,i)=>{
 const r=JSON.parse(line)
 assert.equal(r.id,i)
 if([6,7,8,9,11].includes(i)){
  assert.ok(r.result.isError,'accepted invalid request '+i)
  return r.result.content[0].text
 }
 if(!i)return r.result.tools
 assert.ok(!r.result.isError,i+' '+r.result.content[0].text.slice(0,137))
 return JSON.parse(r.result.content[0].text)
})
assert.equal(responses.length,requests.length)
const [defs,preview,full,summary,plan,held]=responses
assert.equal(defs.length,14)
assert.ok(defs.every(t=>t.annotations.readOnlyHint&&!t.annotations.openWorldHint))
assert.equal(preview.plugs.stayed.length,110)
assert.equal(preview.plugs.separated.length,3)
assert.deepEqual(preview.plugs.moved,[])
assert.ok(!preview.netChanges.equivalent)
assert.equal(preview.before.physical,preview.after.physical)
assert.equal(preview.before.wires,preview.after.wires)
assert.deepEqual(preview,responses[12])
assert.equal(full.channels.length,10)
assert.equal(full.samples.flat().length,5120)
assert.deepEqual(full.channels,summary.channels)
assert.ok(full.channels.every(c=>c.valid===512&&c.rms>0&&c.frequencyHz>0))
assert.ok(!('samples' in summary))
assert.equal(responses[10].ticks,64)
assert.equal(responses[10].substeps,4)
assert.equal(plan.applied,false)
assert.equal(plan.after.vias,1)
assert.equal(plan.after.checks,0)
assert.ok(plan.routes.W3.pcb.some(p=>p.via38))
assert.ok(!held.ok&&held.after.vias===0&&held.remaining.join('')==='W3')
console.log('PASS 14 read-only MCP tools, 13 ordered replies, U6 110/110 fixed plugs, 3 separations, 5120 samples, 1 layer swap')
