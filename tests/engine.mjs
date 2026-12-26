// Usage: node tests/engine.mjs [path/to/trace_engine.wasm | --offline-only]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const offline = process.argv[2] === '--offline-only';
const CORE_WASM = offline ? '' : readFileSync(process.argv[2] ||
  new URL('../core/target/wasm32-unknown-unknown/release/trace_engine.wasm',import.meta.url)).toString('base64');
const context = {window:{},atob,CORE_WASM,console:offline ? {warn(){}} : console};
runInNewContext(readFileSync(new URL('../web/engine.js',import.meta.url),'utf8'),context);
const engine = context.window.Engine;
assert.equal(engine.available,!offline);
assert.equal(await engine.ready,!offline);
if(!offline){
 const mobile={window:{},atob,CORE_WASM,console,WebAssembly:{
  Module:class{constructor(b){assert.ok(b.byteLength>4096);throw Error('mobile main-thread limit')}},
  instantiate:WebAssembly.instantiate
 }};
 runInNewContext(readFileSync(new URL('../web/engine.js',import.meta.url),'utf8'),mobile);
 const m=mobile.window.Engine;
 assert.equal(m.available,false);
 assert.equal(await m.ready,true);
 assert.equal(m.available,true);
 context.mobile=m;
}

const part = (id,type,value) => ({id,type,value,pins:['1','2']});
const wire = (id,a,b,layer=0) => ({id,a,b,layer,pcb:[]});
const board = {x:0,y:0,w:100,h:100};
const project = {
  board, parts:[part('V1','battery',5),part('R1','resistor',330),part('D1','led',2)],
  wires:[wire('w1','V1:0','R1:0'),wire('w2','R1:1','D1:0'),wire('w3','D1:1','V1:1')]
};
const a = engine.analyze(project);
assert.equal(a.ok,!offline);
if(!offline){
 const actual=context.mobile.analyze(project)
 assert.ok(actual.ok)
 assert.equal(JSON.stringify(actual.readings),JSON.stringify(a.readings))
 console.log('PASS async WebView Rust kernel, same DC readings')
}
assert.equal(a.nets.length,3);
assert.equal(a.pinNet['V1:0'],a.pinNet['R1:0']);
assert.notEqual(a.pinNet['V1:0'],a.pinNet['D1:0']);

const cross = {
  board, parts:[part('J1','jack',0),part('J2','jack',0)],
  wires:[wire('h','J1:0','J2:0'),wire('v','J1:1','J2:1')]
};
const coords = {'J1:0':{x:10,y:45},'J2:0':{x:90,y:45},'J1:1':{x:50,y:10},'J2:1':{x:50,y:90}};
assert.equal(engine.check(cross,coords).length,1);
for (const flag of ['implicit','unrouted']) {
  cross.wires[1][flag]=true;
  assert.equal(engine.check(cross,coords).length,0);
  delete cross.wires[1][flag];
}
const ground = {board,parts:['G1','G2'].map(id=>({id,type:'ground',pins:['GND'],value:0})),wires:[]};
const gcoords = {'G1:0':{x:10,y:10},'G2:0':{x:90,y:90}};
assert.equal(engine.analyze(ground).nets.length,1);
assert.equal(engine.check(ground,gcoords).length,1);
ground.wires.push(wire('g','G1:0','G2:0'));
assert.equal(engine.check(ground,gcoords).length,0);
cross.wires[1].layer=1;
assert.equal(engine.check(cross,coords).length,0);
cross.wires[1].layer=0;
assert.ok(engine.check(cross,{...coords,'J1:0':{x:4,y:50}}).length>1);
assert.ok(engine.check(cross,{...coords,'J2:1':{x:50,y:47}}).length>0);
cross.wires[0].pcb=[{x:2,y:2}];
assert.ok(engine.check(cross,coords).some(i=>i.message.includes('板框')));
cross.wires[0].pcb=[];
const diagonal = {'J1:0':{x:10,y:10},'J2:0':{x:90,y:90},'J1:1':{x:10,y:90},'J2:1':{x:90,y:10}};
assert.equal(engine.check(cross,diagonal).length,1);

if (offline) {
  assert.equal(engine.route(cross,coords).failed.length,2);
  assert.equal(Object.keys(a.readings).length,0);
  console.log('PASS offline connectivity and design-rule checks');
} else {
  assert.ok(Math.abs(a.readings.D1.current - 3/331) < 1e-9);
  assert.equal(a.issues.length,0);
  assert.ok(a.readings.V1.power < 0);
  assert.ok(engine.analyze({...project,wires:[...project.wires,wire('short','V1:0','V1:1')]}).issues
    .some(i=>i.id==='V1' && i.level==='error'));
  assert.equal(engine.analyze({parts:[],wires:[]}).nets.length,0);
  const routed = engine.route(cross,coords);
  assert.equal(routed.failed.length,0);
  assert.notEqual(routed.routes.h.layer,routed.routes.v.layer);
  assert.equal(engine.check({...cross,wires:cross.wires.map(w=>({...w,...routed.routes[w.id]}))},coords).length,0);
  assert.equal(engine.route(cross,{}).failed.length,2);

  // Deterministic random permutations exercise route generation and independent DRC.
  let seed = 41;
  function rand(n) { seed = (1664525*seed+1013904223)>>>0; return seed%n; }
  let connected = 0;
  for (let k=0;k<32;k++) {
    const points = Array.from({length:81},(_,i)=>({x:10*(i%9+1),y:10*(Math.floor(i/9)+1)}));
    const parts = [],wires = [],positions = {};
    for(let i=0;i<8;i++) {
      const id = 'J'+i;
      parts.push(part(id,'socket',0));
      for (const pin of [0,1]) positions[id+':'+pin] = points.splice(rand(points.length),1)[0];
      wires.push(wire('w'+i,id+':0',id+':1',rand(2)));
    }
    const {routes} = engine.route({parts,wires,board},positions);
    const placed = wires.filter(w=>routes[w.id]).map(w=>({...w,...routes[w.id]}));
    connected += placed.length;
    const issues = engine.check({parts,wires:placed,board},positions);
    assert.equal(issues.length,0,JSON.stringify({issues,placed,positions}));
  }
  assert.ok(connected > 160);
  console.log('PASS Rust/Wasm solver, bridge, routing and DRC. Random routing connected '+connected+'/256 traces.');
}
