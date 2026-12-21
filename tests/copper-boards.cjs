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
  page.setDefaultTimeout(5000)
  const results=await page.evaluate(async()=>{
   const C=Copper,records=[]
   const open=async name=>{
    const entry=EXAMPLES.find(([path])=>path.endsWith('/'+name+'.fzz'))
    const {project:q}=await Fritzing.read(new File([Uint8Array.from(atob(entry[1]),c=>c.charCodeAt(0))],name+'.fzz'))
    q.breadboard=false
    return Engineering.repair(validate(q)).copy
   }
   for(const [file,id,index,x,y] of [['simple_led','w3',0,85,80],['AnalogInputToServo','w2',2,71.22,225.297],['555_IC_astable','w1',3,174.556,29]]){
    const q=await open(file),ctx=C.context(q),source=JSON.stringify(q)
    const count=t=>t.wires.filter((w,i)=>w!==q.wires[i]).length
    const after=C.push(ctx,id,index,{x,y})
    const check=out=>{
     const c=C.context(out)
     if(c.errors.length||JSON.stringify(c.a.pinNet)!==JSON.stringify(ctx.a.pinNet))throw Error(file+' net/geometry')
    }
    check(after)
    const line=C.wire(q,'w1')
    const len=C.length(C.points(line,ctx.pins))
    const tuned=C.tune(ctx,'w1',len+3,3,4)
    check(tuned.out)
    const r={file,moved:count(after),before:len,tuned:tuned.actual,angles:C.acute(ctx).length}
    if(file==='555_IC_astable'){
     const pair=C.pair(ctx,'w10','w12',.508,'BENCH')
     check(pair)
     r.freqBefore=Signals.timer(conductive(q)).f
     r.freqAfter=Signals.timer(conductive(pair)).f
    }
    records.push(r)
    if(JSON.stringify(q)!==source)throw Error(file+' mutation')
   }
   await openDemo(EXAMPLES.findIndex(x=>x[0].endsWith('/simple_led.fzz')))
   $('#modal').close();selected='R1';changeField('value',{value:'470'})
   changeView('pcb');await act('arrange');route()
   const before=analysis.readings.LED1.current
   const options=C.alternatives(C.context(project),'w1',3,1.6)
   const plan=options.find(o=>o.vias?.length===2)
   if(!plan)throw Error(JSON.stringify(options.map(o=>o.reason)))
   commit(()=>{project=plan.out;selected='w1'})
   const after=analysis.readings.LED1.current
   return {records,before,after,choices:options.map(o=>[o.layers,o.score]),pinCount:Object.keys(pins).length}
  })
  console.log(results)
  assert.ok(results.records.every(o=>o.moved>=2&&Math.abs(o.tuned-o.before-3)<1e-6))
  assert.equal(results.records[2].freqAfter,results.records[2].freqBefore)
  assert.ok(Math.abs(results.after-1/471)<1e-9)
  assert.equal(results.pinCount,9)
  const report=await page.evaluate(()=>({board:project.board,pins:pinPositions(project,'pcb')}))
  const prefix=process.env.VIA_PREFIX
  const fs=require('node:fs')
  const save=(ext,obj)=>{if(prefix)fs.writeFileSync(prefix+'.'+ext,JSON.stringify(obj,null,2))}
  if(prefix)fs.writeFileSync(prefix+'.log',JSON.stringify(report));save('report.json',results)
  save('json',await page.evaluate(()=>analysis));save('tgarden',await page.evaluate(()=>project))
  const download=page.waitForEvent('download')
  await page.evaluate(()=>act('tht'))
  const cam=await download
  const bytes=fs.readFileSync(await cam.path())
  if(prefix)fs.writeFileSync(prefix+'.zip',bytes)
  await page.reload()
  await page.evaluate(()=>changeView('pcb'))
  const again=page.waitForEvent('download')
  await page.evaluate(()=>act('tht'))
  assert.ok(fs.readFileSync(await(await again).path()).equals(bytes))
  console.log('PASS imported board trace trials, two drilled transitions and byte-identical CAM after reload')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
