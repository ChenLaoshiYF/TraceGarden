const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const {PrintScan,Assembly18}=vm.runInNewContext(['printscan','assembly18'].map(n=>fs.readFileSync(__dirname+'/../web/'+n+'.js','utf8')).join('\n')+';({PrintScan,Assembly18})')
const word=(s,x,y)=>({s,x,y,h:8,w:s.length*4})
const table={words:[word('Desired Output',200,100),word('R1',300,100),word('R2',400,100),word('+5.2V',200,116),word('34kΩ',300,116),word('10kΩ',400,116),word('–200mV',200,132),word('1.69kΩ',300,132),word('10kΩ',400,132)]}
const diagram={words:[word('VPOS 5.2V',100,400),word('VNEG -0.2V',100,500)]}
assert.deepEqual(JSON.parse(JSON.stringify(PrintScan.regulatorValues(table,diagram))).map(v=>[v.ref,v.value]),[['R1P',34000],['R2P',10000],['R1N',1690],['R2N',10000]])
assert.equal(PrintScan.regulatorValues(table,{words:[word('VPOS 3.3V',100,400)]}).length,0)
const d=Assembly18.adapter({type:'ic',model:'ADS8319',pins:['INP','INM','GND','REFIN','VA','VBD','CONVST','SCLK','SDI','SDO']})
assert.deepEqual([...d.pads],[3,4,5,1,2,10,6,8,9,7])
if(process.argv[2]){
 const records=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
 for(const id of [252,282]){
  const row=records.find(r=>r.file==='sbaa'+id+'.pdf')
  const parts=Object.fromEntries(row.parts.map(p=>[p.ref,p]))
  const pairs=id===252?{
   ULDO:['vp','g','vn','op','fp','on','fn','buf'],R1P:['op','fp'],R2P:['fp','g'],R1N:['on','fn'],R2N:['fn','buf'],
   C:['on','g'],C_2:['op','g'],C_3:['vn','g'],C_4:['vp','g'],VINP:['vp','g'],VINN:['g','vn']
  }:{
   UADC:['adcp','adcn'],R1:['vin','n1'],R2:['n1','minus'],R3:['n1','out'],R4:['out','n2'],R5:['buffer','adcp'],R6:['g','adcn'],
   C1:['n1','g'],C2:['n2','g'],C3:['minus','out'],C5:['adcp','adcn'],Vin:['vin','g'],
   U1:['bias','minus','g','supply','out'],U2:['n2','buffer','g','supply','buffer'],VRAIL:['bias','g'],VRAIL_2:['supply','g']
  }
  const expectedValues=id===252?{R1P:34000,R2P:10000,R1N:1690,R2N:10000,C:1e-5,C_2:1e-5,C_3:1e-5,C_4:1e-5,VINP:6,VINN:5}:
   {R1:1370,R2:909,R3:1370,R4:2370,R5:21.8,R6:21.8,C1:3.9e-9,C2:1e-9,C3:1e-9,C5:1.1e-9,VRAIL:2.5,VRAIL_2:5.3}
  const map=new Map(),reverse=new Map()
  for(const [ref,nets] of Object.entries(pairs))for(const [i,n] of nets.entries()){
   const actual=parts[ref].nets[i]
   assert.ok(actual,ref)
   if(map.has(n))assert.equal(map.get(n),actual,ref)
   if(reverse.has(actual))assert.equal(reverse.get(actual),n,ref)
   map.set(n,actual);reverse.set(actual,n)
  }
  for(const [ref,value] of Object.entries(expectedValues))assert.equal(Number(parts[ref].value),value,ref)
  assert.equal(row.parts.length,Object.keys(pairs).length)
  assert.equal(parts[id===252?'ULDO':'UADC'].model,id===252?'TPS7A3901':'ADS8319')
  assert.ok(row.error)
 }
}
console.log('PASS output table, pin sequence, omitted pins and real analog nets')
