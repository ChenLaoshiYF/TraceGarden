const assert=require('node:assert/strict'),path=require('path')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await b.newPage()
 await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 const result=await p.evaluate(async()=>{
  const q=blank('8051 → PIC16 → AVR · RC 联合采样');q.breadboard=false
  function add(t,id,v,x,y){
   const part=Controllers.library.find(p=>p.name===t)||template(t)
   q.parts.push({...structuredClone(part),id,value:v,bb:pos(x,y),pcb:pos(x,y),sch:pos(x,y)})
  }
  add('AT89S52','U1',0,350,240);add('ATtiny85','U2',0,810,240)
  add('PIC16F84A','U3',0,565,420);add('battery','V1',5,170,70);add('resistor','R1',1000,570,100)
  add('capacitor','C1',5e-9,650,340);add('resistor','R2',10000,900,345)
  function join(...keys){
   for(const k of keys.slice(1))q.wires.push({id:'w'+q.wires.length,a:keys[0],b:k,layer:0,bb:[],sch:[],pcb:[],color:'#257875',unrouted:true})
  }
  join('V1:1','U3:4','U1:19','U2:3','C1:1','R2:1')
  join('V1:0','U3:13','U3:3','U1:39','U2:7')
  join('U1:0','U3:6');join('U3:5','U2:5')
  join('U2:4','R1:0','R2:0')
  join('R1:1','C1:0')
  const configs=[{id:'U3',mode:'relay'},{id:'U1',mode:'clock'},{id:'U2',mode:'relay'}]
  const signals=await Parallel.run(validate(q),configs,200,r=>['U1:0','U2:4','C1:0'].map(k=>r.diff(k,'V1:1')))
  const check=blank();check.breadboard=false
  check.parts=q.parts.filter(p=>['V1','R1','C1'].includes(p.id))
  check.wires=[['V1:0','R1:0'],['R1:1','C1:0'],['V1:1','C1:1']].map(([a,b],i)=>({a,b,id:'wire'+i}))
  function sample(){
   const state=Mixed.transient(check,1e6),data=[]
   for(let i=0;i<32;i++){
    const sim=Rack.solve(state.graph,[],true)
    state.advance(sim)
    data.push(sim.result.readings.C1)
   }
   return data
  }
  const rc=sample()
  check.parts=check.parts.map(p=>p.id==='C1'?{...p,type:'inductor',value:.005}:p)
  return {q,rc,rl:sample(),rows:signals.samples}
 })
 for(let i=0;i<32;i++){
  const k=Math.pow(5/6,i+1)
  assert.ok(Math.abs(result.rc[i].voltage-5*(1-k))<1e-5)
  assert.ok(Math.abs(result.rl[i].current-.005*(1-k))<1e-8)
 }
 console.log(result.rows.filter((x,i)=>i%12===0).slice(0,8))
 for(const j of [0,1,2])assert.ok(result.rows.some(r=>r[j]>4)&&result.rows.some(r=>r[j]<1))
 if(process.argv[2])require('fs').writeFileSync(process.argv[2],JSON.stringify(result.q))
 }finally{await b.close()}
})()
