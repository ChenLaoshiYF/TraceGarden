const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const {Vector18,Assembly18}=vm.runInNewContext(['vector18','assembly18'].map(f=>fs.readFileSync(__dirname+'/../web/'+f+'.js','utf8')).join('\n')+';({Vector18,Assembly18})')
const model='AMC23C14',pins=['VDD1','IN','REF','GND1','GND2','OUT1','OUT2','VDD2']
const test={type:'ic',model,pins:[...pins].reverse()}
assert.deepEqual([...Assembly18.adapter(test).pads],[8,7,6,5,4,3,2,1])
const view={width:500,height:600,transform:[1,0,0,1,0,0]}
const O={save:1,setDash:2,constructPath:3,restore:4,stroke:5}
const path=[5,[[0,10,10,1,10,15]]]
const v=Vector18.capture({getViewport:()=>view},{items:[]},{fnArray:[1,2,3,4,3],argsArray:[[],[[3,2],0],path,[],path]},O)
assert.deepEqual(Array.from(v.paths,p=>p.dashed),[true,false])
if(process.argv[2]){
 const row=JSON.parse(fs.readFileSync(process.argv[2])).find(r=>r.file==='sbaa529.pdf')
 const parts=Object.fromEntries(row.parts.map(p=>[p.ref,p]))
 assert.deepEqual(parts.UISO.pins,pins)
 const nets=parts.UISO.nets
 assert.equal(new Set(nets).size,8)
 assert.ok(nets.every(Boolean))
 const [s,input,ref,g,g2,out1,out2,s2]=nets
 const field=parts.VFIELD.nets[0]
 assert.ok(field&&!nets.includes(field))
 assert.equal(parts.VFIELD.value,'24')
 assert.equal(parts.Z1.model,'27 V')
 const pairs={VFIELD:[field,g],R1:[ref,g],R2:[s2,out1],R3:[s2,out2],R4:[field,s],R5:[field,input],R6:[input,g],
  C1:[s,g],C2:[s,g],C3:[s2,g2],C4:[s2,g2],C5:[ref,g],C6:[input,g],Z1:[g,s]}
 for(const [name,pair] of Object.entries(pairs))assert.deepEqual(parts[name].nets,pair,name)
 assert.deepEqual(parts.Z1.pins,['A','K'])
 assert.equal(row.parts.length,15)
 assert.ok(row.error)
}
console.log('PASS isolation pin mapping and dashed path state')
