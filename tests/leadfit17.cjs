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
   const parts=[
    ['npn','100','out +b +v'],['pnp','100','out -b -v'],['diode','0.7','+b in'],['diode','0.7','in -b'],
    ['resistor','22','out g'],['resistor','2k','+v +b'],['resistor','2k','-b -v']
   ].map(([type,value,n],i)=>({type,value,nets:n.split(' '),x:i*55,y:i*24,w:15,h:20}))
   const layouts=[]
   for(const set of [parts,parts.slice().reverse(),[...parts.slice(4),...parts.slice(0,4)]]){
    const q=JSON.parse(JSON.stringify(LeadFit.build(set,{supply:6})))
    validate(q)
    const plan=Benches.plan(q),ps=pinPositions(q,'bb'),map=Engine.analyze(conductive(q)).pinNet
    const holes=q.parts.slice(0,7).flatMap(p=>p.pins.map((_,i)=>Benches.contact(plan.a,ps[p.id+':'+i])?.name))
    layouts.push([plan.issues.length,new Set(holes).size,holes.every(Boolean),new Set(Object.values(map)).size,
     q.wires.filter(w=>{const t=plan.ends.get(w.id);return t.a.name&&t.b.name}).length])
   }
   const valid=(type,span17,lead17)=>LeadFit.valid({...template(type),span17,lead17})
   return {layouts,limits:[valid('resistor',1),valid('resistor',6),valid('diode',8),valid('diode',1),valid('resistor',6,8),valid('resistor',40),valid('npn',2)]}
  })
  for(const x of result.layouts)assert.deepEqual(x,[0,16,true,7,0])
  assert.deepEqual(result.limits,[true,true,true,false,false,false,false])
  console.log('PASS lead budget, three orderings, physical seating, zero internal wires')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
