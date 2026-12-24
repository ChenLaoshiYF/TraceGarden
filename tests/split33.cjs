const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm')
const Sheets=vm.runInNewContext(fs.readFileSync(__dirname+'/../web/sheets32.js','utf8')+';Sheets32')
const names=['NC','NC','NC','GND','SDA','SCL','NC','VCC','EP']
const half=(page,ref,ids)=>({page,ref,model:'ECC508',pins:ids.map(n=>({pad:String(n),label:names[n-1],track:n})),conflicts:[]})
const x=half(1,'U4A',[5,6]),y=half(2,'U4B',[1,2,3,4,7,8,9])
const run=(...d)=>Sheets.units33(d.map(s=>({page:s.page,devices:[s]}))).map(t=>t.d)
const merged=run(y,x)
assert.equal(merged.length,1)
assert.deepEqual(Array.from(merged[0].pins,p=>p.label),names)
assert.deepEqual(Array.from(merged[0].pins,p=>p.sourcePage),[2,2,2,2,1,1,2,2,2])
assert.equal(x.pins.length,2)
assert.equal(y.pins.length,7)
for(const alt of [{ref:'U3B'},{model:'OTHER'},{excluded33:'DNP'},{conflicts:['8']},{page:1},{pins:y.pins.slice(1)},
 {pins:y.pins.map(p=>p.pad==='4'?{...p,label:'VCC'}:p)}]){
 assert.equal(run(x,{...y,...alt}).length,2)
}
assert.equal(run(x,y,x).length,3)
assert.equal(run(x,y,{...y,ref:'U4'}).length,3)
console.log('PASS cross-page pin ownership, conflicts, repeated units, exclusions, incomplete or contradictory pinouts')
