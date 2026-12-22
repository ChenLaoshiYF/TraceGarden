const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const scan=vm.runInNewContext(fs.readFileSync(__dirname+'/../web/printscan.js','utf8')+'; PrintScan')
const values=text=>JSON.parse(JSON.stringify(scan.assignments(text)))
assert.deepEqual(values('R3 is 2 × 10 kΩ = 20 kΩ. R2 can be calculated to equal 133 kΩ.'),[['R2',133000],['R3',20000]])
assert.deepEqual(values('calculate R2 = 131.3kΩ.'),[['R2',131300]])
for(const verb of ['chose','choose','select']){
 assert.deepEqual(values(verb+' both R1 and R2 as 10 kΩ.'),[['R1',10000],['R2',10000]])
}
assert.deepEqual(values('R1,min=10Ω R1,max=20Ω R1 is 2×10kΩ=21kΩ R3=2mΩ'),[])
assert.deepEqual(values('R1=10Ω R1=20Ω'),[['R1',10],['R1',20]])
console.log('PASS cross-page units, conflicts, subscript limits, arithmetic and shared values')
