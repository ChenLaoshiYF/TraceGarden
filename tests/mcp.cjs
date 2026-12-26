const {answer,demo,bench}=require('../mcp/server.cjs'), assert=require('node:assert/strict');
const send=(method,params)=>answer(JSON.stringify({id:1,jsonrpc:'2.0',method,params})).result;
assert.equal(send('initialize').protocolVersion,'2025-06-18');
const defs=send('tools/list').tools;
assert.equal(defs.length,14);
assert.ok(defs.every(d=>d.annotations.readOnlyHint))
for(const {name} of defs){
 if(['plan_board','preview_assembly','run_workbench'].includes(name))continue // real stdio round trip in mcp38.cjs
 const r=send('tools/call',{name,arguments:{projects:[demo(),{},demo(2)],project:name==='measure_scope'?bench():demo(),edits:[{id:'R1',value:470}],query:"msp430",pixels:Array(name==="classify_paper"?576:256).fill(.3)}});
 assert.ok(!r.isError,r.content[0].text);
 const d=JSON.parse(r.content[0].text);
 if(name==='classify_paper')assert.ok(Number.isFinite(d.margin))
 if(name==='lookup_mcu')assert.equal(d[0].pins[19],'DVSS')
 if(name==='breadboard_contacts')assert.ok(d.total===420&&d.issues.length===0)
 if(name==='review_batch'){assert.ok(d[0].solved&&d[1].error&&d[2].solved);assert.ok(Array.isArray(d[0].findings))}
 if(name==='preview_changes'){assert.equal(d.changes[0][1],'R1');assert.equal(d.changes.length,1)}
 if(name==='rank_directions')assert.equal(d.directions.length,4)
 if(name==='measure_scope')assert.ok(Math.abs(d.volts[1].pp-1.408)<.005)
 if(d.ranking)assert.ok(d.ranking.every((r,i)=>!i||r.cost>=d.ranking[i-1].cost))
 if(d.analysis)assert.ok(d.analysis.ok);
 if(d.routes)assert.deepEqual(d.failed,[]);
 if(d.initial)assert.ok(d.result.cost<=d.initial.cost);
 console.log(name,'OK')
}

const circuit=demo(2)
const testEdits=edits=>send('tools/call',{name:'preview_changes',arguments:{project:circuit,edits}})
assert.ok(testEdits([{id:'R1',command:'ignore'}]).isError)
assert.ok(testEdits([{id:'R1',value:-1}]).isError)
circuit.parts[1].placeLock=true
assert.ok(testEdits([{id:'R1',x:50,y:100}]).isError)
assert.equal(circuit.parts[1].value,1000)
const withInk=demo(2)
withInk.ink=[{view:'pcb',points:[[0,0],[5,5]],color:'#cc394d',width:3}]
const inspectInk=()=>send('tools/call',{name:'preview_changes',arguments:{project:withInk,edits:[{id:'R1',value:820}]}})
assert.ok(!inspectInk().isError)
withInk.ink[0].points[0][0]=null
assert.ok(inspectInk().isError)

const skew=demo(),axial=skew.parts.find(p=>p.id==='R1')
skew.parts=[axial];skew.wires=[]
Object.assign(axial,{bb:{x:304,y:236,r:0},flex37:[112,112],span17:Math.sqrt(98)})
const seats=send('tools/call',{name:'breadboard_contacts',arguments:{project:skew}})
assert.ok(!seats.isError,seats.content[0].text)
const ledger=JSON.parse(seats.content[0].text)
assert.deepEqual(ledger.used,{'B1.C6':'R1:0','B1.H13':'R1:1'})
assert.deepEqual(ledger.issues,[])
console.log('PASS diagonal leads in read-only MCP, 2/2')
