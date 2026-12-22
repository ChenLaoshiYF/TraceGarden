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
   const pair=[row('U1B','amp','','a b g v b','TLV9062'),row('U1A','amp','','x a g v a','TLV9062'),
    row('Vs','battery','5','v g'),row('Vi','input','','x g')]
   const board=Assembly18.build(pair,true)
   const dual=validate(JSON.parse(JSON.stringify(board.q)))
   const part=dual.parts.find(p=>p.adapter18)
   const contacts=Benches.plan(dual)
   if(board.jumpers!==3||contacts.issues.length||part.adapter18.units.join('/')!=='U1A/U1B')throw Error('physical pair '+board.jumpers)
   const graph=conductive(dual)
   graph.parts.find(p=>p.id==='Vi').generator={...generatorDefault}
   const z=Engine.analyze(graph).pinNet
   const pin=i=>z[part.id+':'+(i-1)]
   if(!pin(1)||!pin(7)||pin(1)!==pin(2)||pin(1)!==pin(5)||pin(6)!==pin(7)||pin(7)===pin(1)||pin(4)!==z['Vs:1']||pin(8)!==z['Vs:0'])throw Error('dual pin mapping')
   const gain=Signals.response(graph,pin(7),'ac',10,1000,1)[120][1]
   if(!Number.isFinite(gain)||Math.abs(gain)>.1)throw Error('dual gain '+gain)
   if(Assembly18.pack([{...pair[0],nets:['a','b','g','w','b']},pair[1]]).length!==2)throw Error('mixed supplies')
   if(adapter('INA381A1',['IN−','IN+','VS','/ALERT','CMPIN']).join(',')!=='10,1,2,3,8')throw Error('INA pin names')
   if(adapter('INA185A1',['REF','GND','INP','INN','VCC','OUT']).join(',')!=='5,2,3,4,6,1')throw Error('DRL')
   if(adapter('INA190A1',['IN-','OUT','REF','IN+','ENABLE','VS','GND']).join(',')!=='8,5,3,7,2,1,4')throw Error('DDF')
   if(adapter('TLV4021R1',['IN','V-','V+','OUT']).join(',')!=='2,4,3,1')throw Error('DSBGA')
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
