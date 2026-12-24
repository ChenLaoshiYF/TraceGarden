const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const {Assembly18,PrintScan,Vector18}=vm.runInNewContext(['assembly18','vector18','printscan'].map(n=>fs.readFileSync(__dirname+'/../web/'+n+'.js','utf8')).join('\n')+';({Assembly18,PrintScan,Vector18})')
for(const [model,pins,pads] of [
 ['THS4551','IN- VOCM IN+ VS+ VS- OUT+ OUT- PD',[1,2,8,3,6,4,5,7]],
 ['INA826','IN- RG1 RG2 IN+ VS- VS+ REF OUT',[1,2,3,4,5,8,6,7]],
 ['ADS7057','AINM AINP AVDD GND CS SDO SCLK DVDD',[8,7,6,5,1,2,3,4]]
])assert.deepEqual([...Assembly18.adapter({model,pins:pins.split(' '),type:'ic'}).pads],pads)
const word=(s,x,y,h=8)=>({s,x,y,h,w:s.length*h/2})
const indexPage={words:[word('Heater Schematic',130,220),word('......',335,220),word('11',450,220),word('12',450,250),word('Circuit Diagram .... 31',240,280)]}
assert.deepEqual([...PrintScan.schematicPages(indexPage,13)],[11])
const vector={width:600,height:800,region19:true,words:[word('R',100,400),word('f1',106,402,5),word('2k',116,400),word('Cf2 30pF',230,405)],paths:[]}
assert.deepEqual([...Vector18.analyze(vector).labels].map(t=>t.ref+'='+t.raw),['Rf1=2k','Cf2=30pF'])
const paths=[]
for(const x of [50,350]){
 for(let i=0;i<10;i++){
  paths.push({lines:[[[x+3*i,390+(i%2)*4],[x+3*i+3,390+((i+1)%2)*4]]],curves:[]})
 }
}
const figures=PrintScan.panels({...vector,paths,words:[word('Figure 1. A',120,430),word('Figure 2. B',420,430),word('R1 1k',65,380),word('R1 2k',365,380)]})
assert.equal(figures.length,2)
assert.deepEqual([...figures].map(f=>f.a.parts.map(p=>p.value).join(',')),['1000','2000'])
assert.ok(figures.every(f=>f.a.parts.every(p=>p.unverified23)))
if(process.argv[2]){
 const rows=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
 function parts(n){
  const r=rows.find(r=>r.file==='sbaa'+n+'.pdf')
  assert.ok(r.error)
  return Object.fromEntries(r.parts.map(p=>[p.ref,p]))
 }
 const a=parts(246)
 const expected={UADC:'m p av g',Rfilt1:'f1 p',Rfilt2:'f2 m',Rf1:'n f1',Rf2:'i f2',Rg1:'g n',Rg2:'buf i',Rs1:'o1 f1',Rs2:'o2 f2',Cfilt:'p m',Cf1:'n f1',Cf2:'i f2',VSENSOR:'vin g',U:'n cm i hi lo o1 o2',U_2:'vin buf neg pos buf',VOCM:'cm g',VRAIL:'hi g',VRAIL_2:'av g',VRAIL_3:'g lo',VRAIL_4:'pos g',VRAIL_5:'g neg'}
 assert.deepEqual(Object.keys(a).sort(),Object.keys(expected).sort())
 const forward=new Map(),reverse=new Map()
 for(const [name,nets] of Object.entries(expected)){
  const actual=a[name].nets
  assert.equal(actual.length,nets.split(' ').length)
  for(const [i,net] of nets.split(' ').entries()){
   assert.ok(actual[i])
   if(forward.has(net))assert.equal(actual[i],forward.get(net),name)
   if(reverse.has(actual[i]))assert.equal(net,reverse.get(actual[i]),name)
   forward.set(net,actual[i]);reverse.set(actual[i],net)
  }
 }
 assert.equal(forward.get('g'),'GND')
 for(const [name,v] of Object.entries({Rfilt1:18.2,Rfilt2:18.2,Rf1:2000,Rf2:2000,Rg1:1000,Rg2:1000,Rs1:10,Rs2:10,Cfilt:330e-12,Cf1:30e-12,Cf2:30e-12,VOCM:1.65,VRAIL:5,VRAIL_2:3.3,VRAIL_3:.3,VRAIL_4:2.5,VRAIL_5:2.5}))assert.equal(Number(a[name].value),v,name)
 assert.deepEqual(a.U.pins,['IN-','VOCM','IN+','VS+','VS-','OUT+','OUT-'])
 assert.equal(a.U.model,'THS4551')
 assert.equal(a.UADC.model,'ADS7057')
 const b=parts(245),c=parts(243),d=parts(242),e=parts(247)
 assert.equal(b.U.model,'INA826')
 assert.deepEqual(b.U.nets.slice(1,3),b.Rg.nets)
 assert.equal(b.U.nets[6],b.U_2.nets[4])
 assert.equal(c.Iin.model,'电流输入')
 assert.equal(c.USENSE.model,'INA240A1')
 assert.equal(c.USENSE.nets[c.USENSE.pins.indexOf('INP')],c.VCM.nets[0])
 assert.notEqual(c.VCM.nets[0],'GND')
 assert.equal(c.USENSE.nets[c.USENSE.pins.indexOf('INN')],c.Iin.nets[0])
 assert.deepEqual(d.Rf2.nets,d.Cf2.nets)
 assert.equal(+d.Rg2.value,1e5)
 assert.equal(+e.Cflt.value,370e-12)
 for(const p of [d,e,b,a]){
  const nets=p.UADC.pins.flatMap((s,i)=>/VDD|REF|VSS|GND/.test(s)?[p.UADC.nets[i]]:[])
  assert.equal(new Set(nets).size,nets.length)
 }
 console.log('SBAA246 visible nets',forward.size,'parts',Object.keys(expected).length)
}
console.log('PASS subscript labels, separate panels, three pin maps')
