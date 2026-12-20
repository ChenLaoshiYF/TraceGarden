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
  const result=await page.evaluate(async()=>{
   const demoFile=async name=>{
    await openDemo(EXAMPLES.findIndex(([n])=>n.endsWith('/'+name+'.fzz')))
    $('#modal').close()
    if(!analysis.ok||analysis.unmodeled.length)throw Error(name+' failed')
   }
   await demoFile('measure_resistance')
   const resistance=analysis.readings.VM1.ohms
   await demoFile('measure_dc_voltage')
   const volt=analysis.readings.VM1.voltage
   await demoFile('measure_dc_current')
   const meter=project.parts.find(p=>p.type==='ammeter')
   const amps=analysis.readings[meter.id].current
   await demoFile('simple_potentiometer')
   const pot=project.parts.find(p=>p.type==='pot')
   pot.tap=.25;analyze()
   const initial=analysis.readings.VM1.voltage
   const reload=await Fritzing.read(new File([await Fritzing.write(project)],'test.fzz'))
   const r=reload.project.parts.find(p=>p.type==='pot')
   const again=Engine.analyze(reload.project).readings.VM1?.voltage
   const amp=new File(['* test\nV1 vcc 0 5\nR1 vcc c 1k\nR2 vcc b 220k\nQ1 c b 0 Demo\n.model Demo NPN (BF=80)\nM1 x a 0 0 Missing\n.end'],'amp.cir')
   const {project:q}=await Formats.read(amp)
   replace(q)
   const tx=q.parts.find(p=>p.type==='npn')
   const ic=analysis.readings[tx.id]?.current
   const reread=(await Formats.read(new File([spice()],'roundtrip.cir'))).project
   const ic2=Engine.analyze(reread).readings[reread.parts.find(p=>p.type==='npn').id]?.current
   const src=(await Formats.read(new File(['* source\nI1 0 i 1m\nR2 i 0 1k\nE1 out 0 i 0 -3\nR1 out 0 1k\n.end'],'gain.cir'))).project
   const vout=Engine.analyze(src).readings[src.parts.find(p=>p.type==='vcvs').id]?.voltage
   return {resistance,volt,amps,initial,tap:r?.tap,again,ic,ic2,vout,skip:q.importIssues}
  })
  console.log(result)
  assert.equal(result.resistance,440)
  assert.equal(result.volt,3)
  assert.ok(Math.abs(Math.abs(result.amps)-3/220.01)<1e-6)
  assert.equal(result.tap,.25)
  assert.ok(Math.abs(result.initial-result.again)<1e-8&&result.initial>.7&&result.initial<2.3)
  assert.ok(Math.abs(result.ic-80*4.35/220100)<1e-8)
  assert.equal(result.ic,result.ic2)
  assert.ok(Math.abs(result.vout+3)<1e-8)
  assert.equal(result.skip[0].line,7)
  const pulse=await page.evaluate(async()=>{
   const input='* Pulse RC\nV1 a 0 DC 1 PULSE(0 5 0 0 0 10ms 30m 3)\nR1 a b 220\nC1 b 0 8u\n.end'
   const {project:q}=await Formats.read(new File([input],'pulse.cir'))
   replace(q)
   const circuit=spice()
   const net=(await Formats.read(new File([circuit],'next.cir'))).project
   const fzz=(await Fritzing.read(new File([await Fritzing.write(project)],'roundtrip.fzz'))).project
   const v=t=>t.parts.find(o=>o.pulse)
   const c=q.parts.find(p=>p.type==='capacitor')
   const x=Signals.pulseResponse(computed,analysis.pinNet[c.id+':0'])
   return {first:v(q).pulse,second:v(net).pulse,third:v(fzz).pulse,dc:v(net).value,on:x[101][1]}
  })
  assert.deepEqual(pulse.first,pulse.second)
  assert.deepEqual(pulse.first,pulse.third)
  assert.equal(pulse.dc,1);assert.equal(pulse.first.width,.01);assert.equal(pulse.first.cycles,3)
  assert.ok(pulse.on>4.98&&pulse.on<5)
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
