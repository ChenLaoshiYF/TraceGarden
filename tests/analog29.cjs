const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await b.newPage()
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  const report=await p.evaluate(async data=>{
   const q=validate(JSON.parse(data))
   const amp={...template('custom','OPA206',['IN+','IN−','VS−','VS+','OUT']),id:'U4',
     opamp:{gain:1e5,gbw:3.6e6},bb:pos(800,600),sch:pos(800,600),pcb:pos(800,600)}
   q.parts.push(amp)
   const join=(a,b)=>q.wires.push({id:'w'+q.wires.length,a,b,layer:0,bb:[],sch:[],pcb:[],color:'#257875'})
   join('U4:0','C1:0');join('U4:1','U4:4');join('U4:2','V1:1');join('U4:3','V1:0')
   const configs=[{id:'U1',mode:'clock'},{id:'U2',mode:'relay'},{id:'U3',mode:'relay'}]
   const sim=await Parallel.run(validate(q),configs,256,r=>[r.diff('U1:0','V1:1'),r.diff('U3:5','V1:1'),r.diff('C1:0','V1:1'),r.diff('U4:4','V1:1')])
   const loaded=structuredClone(q)
   for(const [id,type,value,x] of [['RLED','resistor',330,900],['DLED','led',1.9,1000]]){
    loaded.parts.push({...template(type),id,value,bb:pos(x,700),sch:pos(x,700),pcb:pos(x,700)})
   }
   for(const [a,b] of [['U4:4','RLED:0'],['RLED:1','DLED:0'],['DLED:1','V1:1']]){
    loaded.wires.push({id:'w'+loaded.wires.length,a,b,layer:0,bb:[],sch:[],pcb:[],color:'#257875'})
   }
   const led=await Parallel.run(validate(loaded),configs,256,r=>[r.diff('U4:4','V1:1'),r.result.readings.DLED.current,r.result.readings.RLED.current])
   const comparator=blank('函数源比较器');comparator.breadboard=false
   function part(type,id,value,pins){
    const p={...template(type,id,pins,value),id,bb:pos(0,0),sch:pos(0,0),pcb:pos(0,0)}
    comparator.parts.push(p);return p
   }
   part('ground','G',0);part('battery','VCC',5);part('battery','BIAS',2.5)
   const input=part('battery','VIN',0)
   input.generator={...generatorDefault,shape:'square',hz:125000,offset:2.5,amplitude:1}
   const op=part('custom','U',0,['IN+','IN−','VS−','VS+','OUT'])
   op.opamp={gain:1e5,gbw:3.6e6};part('resistor','LOAD',10000)
   const wires=[['G:0','VCC:1'],['G:0','BIAS:1'],['G:0','VIN:1'],['G:0','U:2'],['G:0','LOAD:1'],['VCC:0','U:3'],['VIN:0','U:0'],['BIAS:0','U:1'],['U:4','LOAD:0']]
   comparator.wires=wires.map(([a,b],i)=>({id:'w'+i,a,b}))
   function wave(){
    const core=Mixed.analog(comparator,1e6)
    return Array.from({length:12},()=>core.step([]).diff('U:4','G:0'))
   }
   const square=wave()
   delete input.generator
   input.pulse={low:1.5,high:3.5,delay:2e-6,rise:0,fall:0,width:3e-6,period:8e-6,cycles:1}
   const pulse=wave()
   return {q,sim,square,pulse,led,loaded}
  },fs.readFileSync(path.resolve(__dirname,'../examples/mixed25.tgarden'),'utf8'))
  assert.equal(report.sim.samples.length,256)
  assert.ok(report.led.samples.some(r=>r[1]>.008)&&report.led.samples.some(r=>r[1]<1e-8))
  for(const [v,i,j] of report.led.samples){
   assert.ok(Math.abs(i-j)<1e-9)
   assert.ok(Math.abs(i-Math.max(0,(v-1.9)/331))<1e-9)
  }
  assert.deepEqual(report.square.slice(0,8),[5,5,5,5,0,0,0,0])
  assert.deepEqual(report.pulse.slice(0,8),[0,0,5,5,5,0,0,0])
  for(const row of report.sim.samples)assert.ok(row.slice(2).every(Number.isFinite))
  assert.ok(report.sim.samples.some(r=>r[3]>4)&&report.sim.samples.some(r=>r[3]<1))
  assert.ok(Math.abs(report.sim.samples.at(-1)[3]-report.sim.samples.at(-1)[2])<.3)
  if(process.argv[4])fs.writeFileSync(process.argv[4],JSON.stringify(report.loaded))
  if(process.argv[5])fs.writeFileSync(process.argv[5],['tick,Vout_V,I_LED_A,I_R_A',...report.led.samples.map((row,i)=>[i,...row].join(','))].join('\n'))
  if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report.q))
  if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(report.sim))
  console.log('PASS MCU to RC and feedback amplifier',report.sim.samples.at(-1))
 }finally{await b.close()}
})()
