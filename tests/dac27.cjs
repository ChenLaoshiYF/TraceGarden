const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const {Vector18,Assembly18}=vm.runInNewContext(['vector18','assembly18'].map(f=>fs.readFileSync(__dirname+'/../web/'+f+'.js','utf8')).join('\n')+';({Vector18,Assembly18})')
const model='DAC121S101QML-SP'
const line=(...points)=>({lines:points.slice(1).map((p,i)=>[points[i],p]),curves:[]})
const word=(s,x,y)=>({s,x,y,h:8,w:8})
const v={width:500,height:700,words:[word('DAC',100,350),word(model,135,384),word('R1',200,330)],
 paths:[line([80,320],[80,380],[140,380],[170,350],[140,320],[80,320]),line([105,300],[105,320]),line([105,380],[105,400]),line([170,350],[190,350])]}
const r=Vector18.analyze(v).parts.find(t=>t.model===model)
assert.ok(r?.unverified23)
assert.deepEqual([...Assembly18.adapter(r).pads],[1,4,10])
assert.deepEqual([...Assembly18.adapter({...r,pins:['DIN','VOUT','SYNC','GND','VA','SCLK']}).pads],[9,4,7,10,1,8])
assert.equal(new Set(r.nets).size,3)
assert.throws(()=>Assembly18.build([r]))
v.paths.pop()
assert.ok(!Vector18.analyze(v).parts.some(t=>t.model===model))
if(process.argv[2]){
 const docs=JSON.parse(fs.readFileSync(process.argv[2]))
 for(const id of [508,509]){
  const row=docs.find(t=>t.file==='sbaa'+id+'.pdf')
  const p=Object.fromEntries(row.parts.map(t=>[t.ref,t]))
  assert.equal(p.UDAC.model,model)
  assert.equal(p.U.model,'LMP7704-SP')
  assert.equal(p.UDAC.nets[2],'GND')
  assert.ok(p.U.nets.every(Boolean))
  assert.equal(p.CLOAD.value,id===508?'0.000001':'1e-12')
  assert.equal(p.UDAC.nets[1],p[id===508?'R2':'R1'].nets[0])
  assert.equal(p.U.nets[1],p[id===508?'R1':'R2'].nets[1])
  assert.equal(p.U.nets[4],p[id===508?'RISO':'RLINE+'].nets[0])
  assert.equal(p.CLOAD.nets[0],p[id===508?'RISO':'RLINE+'].nets[1])
  assert.ok(row.error)
 }
}
console.log('PASS DAC outline, pin order, omissions and feedback checks')
