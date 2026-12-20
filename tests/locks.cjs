const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await b.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)

  const captions=await page.evaluate(()=>{
   const p={...template('resistor'),id:'R1',sch:pos(120,120)}
   const labels=planLabels([p],[{a:'x',b:'y',sch:[]}],{x:{x:50,y:87},y:{x:190,y:87}})
   return labels.get('R1')
  })
  assert.ok(Math.abs(captions[0].y-87)>10)
  const result=await page.evaluate(async()=>{
   replace(demo(2))
   changeView('pcb')
   const snap=id=>JSON.stringify(project.wires.find(t=>t.id===id))
   choose('w1')
   await act('holdNet')
   const locked=snap('w1')
   const pinA=JSON.stringify(project.parts[0].pcb)
   const pinB=JSON.stringify(project.parts[1].pcb)
   choose('w2')
   await act('ripup')
   const ripped=project.wires[1].unrouted
   const other=snap('w3')
   await act('fillTraces')
   const filled=!project.wires[1].unrouted
   const same=snap('w1')===locked&&snap('w3')===other
   await act('reroute')
   const retained=snap('w1')===locked&&snap('w3')===other
   const part=JSON.stringify(project.parts[2].pcb)
   await act('arrange')
   const local=snap('w1')===locked&&pinA===JSON.stringify(project.parts[0].pcb)&&pinB===JSON.stringify(project.parts[1].pcb)&&part!==JSON.stringify(project.parts[2].pcb)
   await act('route')
   const frozen=snap('w1')===locked
   choose('R2')
   await act('snapEdge')
   const pins=pinPositions(project,'pcb')
   const b=project.board
   const min=Math.min(...Object.entries(pins).filter(([k])=>k.startsWith('R2:')).flatMap(([,p])=>[p.x-b.x,b.x+b.w-p.x,p.y-b.y,b.y+b.h-p.y]))
   const edge=project.parts[2].placeLock
   await act('undo')
   return {same,ripped,filled,retained,local,frozen,min,edge,undo:!project.parts[2].placeLock}
  })
  console.log(result)
  assert.deepEqual(result,{same:true,ripped:true,filled:true,retained:true,local:true,frozen:true,min:6,edge:true,undo:true})
  const amp=await page.evaluate(()=>{
   const q=blank('amplifier')
   const src=standard.find(p=>p.generator),op=standard.find(p=>p.opamp)
   q.parts=[src,op,template('battery',null,null,12),template('battery',null,null,12),template('resistor',null,null,1000),template('resistor',null,null,10000)]
    .map((p,i)=>({...structuredClone(p),id:'D'+i,bb:pos(20,i*50),sch:pos(20,i*50),pcb:pos(20,i*50)}))
   q.breadboard=false
   q.wires=['00 40','41 11','41 50','51 14','01 10','01 21','20 13','01 30','31 12'].map((pair,i)=>{
    const [a,b]=pair.split(' ').map(k=>'D'+k[0]+':'+k[1])
    return {a,b,id:'w'+i,sch:[],bb:[],pcb:[],layer:0,color:'#222222'}
   })
   validate(q)
   const n=Engine.analyze(q).pinNet
   const ac=Signals.response(q,n['D1:4'],'ac',1,1e4,1)[120]
   const tr=Signals.trace(q,n['D0:0'],n['D1:4'],n['D0:1'],src.generator,4)
   let over=false
   try{Signals.trace(q,n['D0:0'],n['D1:4'],n['D0:1'],{...src.generator,amplitude:2},1)}catch(e){over=e.message.includes('电源轨')}
   return {ac,over,stats:Signals.summary(tr)}
  })
  console.log(amp)
  assert.ok(Math.abs(amp.ac[1]-20)<.003)
  assert.ok(Math.abs(amp.stats[1].pp-20)<.02)
  assert.ok(amp.over)
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
