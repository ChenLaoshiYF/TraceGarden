const {answer,demo}=require('../mcp/server.cjs'), assert=require('node:assert/strict');
const send=(method,params)=>answer(JSON.stringify({id:1,jsonrpc:'2.0',method,params})).result;
assert.equal(send('initialize').protocolVersion,'2025-06-18');
const defs=send('tools/list').tools;
assert.equal(defs.length,4);
for(const {name} of defs){
 const r=send('tools/call',{name,arguments:{project:demo(),pixels:Array(256).fill(.3)}});
 assert.ok(!r.isError,r.content[0].text);
 const d=JSON.parse(r.content[0].text);
 if(d.analysis)assert.ok(d.analysis.ok);
 if(d.routes)assert.deepEqual(d.failed,[]);
 if(d.initial)assert.ok(d.result.cost<=d.initial.cost);
 console.log(name,'OK')
}
