const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await browser.newPage()
  await page.goto(pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  const result=await page.evaluate(()=>{
   const adapter=(model,pins)=>Assembly18.adapter({type:'ic',model,pins}).pads
   const row=(ref,type,value,nets,model='')=>({ref,type,value,nets:nets.split(' '),model,x:50,y:50,w:12,h:6,pins:type==='amp'?['IN+','IN−','VS−','VS+','OUT']:['1','2']})
   const rows=[row('U1','amp','','g m g v out','TLV9062'),row('R1','resistor','845','m out'),row('R2','resistor','1040','in m'),row('R3','resistor','5560','m ref'),row('Vcc','battery','5','v g'),row('Vref','battery','5','ref g'),row('Vi','input','','in g')]
   const {q,jumpers}=Assembly18.build(rows),copy=validate(JSON.parse(JSON.stringify(q)))
   const plan=Benches.plan(copy),net=Engine.analyze(conductive(copy)).pinNet
   const reject=a=>{try{Assembly18.build(a);return false}catch{return true}}
   const line=(...lines)=>({lines,curves:[],fill:false})
   const v={width:600,height:800,words:[{s:'D1 1N4148',x:308,y:286,h:8,w:30},{s:'U1',x:365,y:300,h:9,w:10}],
    paths:[line([[300,295],[310,300]],[[310,300],[300,305]],[[300,305],[300,295]]),line([[310,295],[310,305]]),line([[272,300],[337,300]])]}
   const d=Vector18.analyze(v).parts[0]
   return [copy.parts[0].adapter18.pads,adapter('INA214C',['IN+','IN-','V+','GND','OUT','REF']),
    adapter('INA381A1',['INN','INP','GND','OUT','CMPREF','VS']),plan.issues.length,jumpers,
    net['U1:0']===net['U1:2'],net['U1:1']===net['R1:0'],net['R1:1']===net['U1:4'],
    reject([{...rows[0],nets:['g','m','v','v','out']}]),reject([...rows,rows[1]]),
    d.type,d.nets.every(Boolean)&&d.nets[0]!==d.nets[1],d.ports[0][0]<d.ports[1][0]]
  })
  assert.deepEqual(result,[[3,2,4,8,1],[4,5,3,2,6,1],[10,1,5,9,7,2],0,1,true,true,true,true,true,'diode',true,true])
  console.log('Vector, pinout, physical net and error checks passed')
 }finally{await browser.close()}
})()
