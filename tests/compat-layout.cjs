const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const context=vm.createContext({PARTS:[]});
context.window=context;
for(const name of ['meter','art','model','nucleo40','controllers','board-art40','benches','layout']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/'+name+'.js'),'utf8'),context);
}
const {arrange}=context.Layout;
const planes=['bb','sch','pcb'];
const paths=(q,v)=>JSON.stringify([q.parts.map(p=>p[v]),q.wires.map(w=>w[v])]);
const endpoints=q=>JSON.stringify(q.wires.map(w=>[w.id,w.a,w.b,w.layer]));
function fixture(){
  const q=context.demo();
  q.breadboard=false;
  for(const [id,n] of [['Arduino1',54],['A2',1],['B3',16]]) {
    const p={...context.template('custom',id,Array.from({length:n},(_,i)=>String(i))),id};
    for(const v of planes) p[v]={x:320,y:180,r:90};
    q.parts.push(p);
    q.wires.push({id:'e'+id,a:id+':0',b:'SW1:1',color:'#7743cc',layer:1,bb:[],sch:[],pcb:[]});
  }
  return q;
}
test('do not silently disconnect active breadboard contacts',()=>{
  const q=context.demo(), prev=JSON.stringify(q);
  assert.throws(()=>arrange(q,'bb'),/孔组导通/);
  assert.equal(JSON.stringify(q),prev);
});
for(const v of planes) test('layout edits only '+v+' and preserves pin identities',()=>{
  const q=fixture(), before=structuredClone(q);
  assert.ok(arrange(q,v).message);
  context.validate(q);
  assert.equal(endpoints(q),endpoints(before));
  for (const other of planes.filter(view=>view!==v)) assert.equal(paths(q,other),paths(before,other));
  const pins=context.pinPositions(q,v);
  assert.equal(new Set(Object.values(pins).map(p=>p.x+','+p.y)).size,Object.keys(pins).length);
  if(v!=='pcb') for(const w of q.wires) {
    const points=[pins[w.a],...w[v],pins[w.b]];
    for(let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i];
      assert.ok(a.x===b.x || a.y===b.y);
    }
  }
  const first=paths(q,v);
  arrange(q,v);
  assert.equal(paths(q,v),first);
});
test('small board expands and prior copper is invalidated',()=>{
  const q=fixture();
  q.board={x:-25,y:10,w:8,h:8};
  q.busRoutes={old:{layer:1,pcb:[]}};
  assert.match(arrange(q,'pcb').message,/扩大/);
  const b=q.board;
  for (const {x,y} of Object.values(context.pinPositions(q,'pcb'))) {
    assert.ok(x>b.x+5 && x<b.x+b.w-5 && y>b.y+5 && y<b.y+b.h-5);
  }
  assert.ok(!q.busRoutes && q.wires.every(w=>w.unrouted===true && !w.pcb.length));
});
