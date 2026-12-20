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
  const values=await page.evaluate(async()=>{
   const q=Signals.example(),f=1/(.002*Math.PI),out=Engine.analyze(q).pinNet['C1:0']
   const ac=Signals.response(q,out,'ac',f/10,f*10,1)[120]
   const step=Signals.response(q,out,'step',0,.005,2)
   const rl=structuredClone(q)
   rl.parts[2].type='inductor';rl.parts[2].value=1
   const hp=Signals.response(rl,out,'ac',f/10,f*10,1)[120]
   const temp=Signals.thermal(demo(3),'R1',25,75,100,-2)
   const z=Signals.impedance([1e-7,1e-8],.025,1e-9,1000,1e9)
   const wrong=[]
   for(const line of ['s,V\n1,2\n1,5','Hz,A\n1,1\n2,2','s,V\n0,1\n2,NaN'])try{wrong.push(Signals.measured(line,'s,V',false))}catch{}
   return {ac,hp,tau:step[60],two:step[120],t1:temp[0],t2:temp.at(-1),min:Math.min(...z.map(r=>r[1])),wrong}
  })
  console.log(values)
  const close=(x,y,e=1e-6)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y)
  close(values.ac[1],-3.0102999566);close(values.ac[2],-45)
  close(values.hp[1],-3.0102999566);close(values.hp[2],45)
  close(values.tau[1],5*(1-Math.exp(-1)),.005)
  close(values.two[2],5*(1-Math.exp(-1)),.005)
  assert.ok(values.t1[2]<values.t2[2])
  close(values.min,.025,.001);assert.deepEqual(values.wrong,[])
  await page.click('#commands [data-do=signals]')
  await page.locator('[data-do=demoRC]').click()
  await page.click('#scope summary')
  await page.fill('#paste6','Hz,dB\n10,-1\n159.15,-3.01\n1000,-16')
  await page.click('#attach6')
  assert.equal(await page.locator('#plot6 polyline').count(),3)
  await page.waitForTimeout(100)
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/signals.png'})
  await page.selectOption('#mode6','step')
  await page.click('#play6')
  const old=await page.inputValue('#cursor6')
  await page.waitForTimeout(190)
  await page.click('#play6')
  assert.notEqual(await page.inputValue('#cursor6'),old)
  await page.selectOption('#mode6','z')
  await page.setViewportSize({width:390,height:810})
  assert.ok(await page.evaluate(()=>$('#content').scrollWidth<=$('#content').clientWidth+2))
  const timing=await page.evaluate(async()=>{
   const sample=async name=>{
    await openDemo(EXAMPLES.findIndex(([n])=>n.endsWith('/'+name+'.fzz')))
    await act('signals')
    if($('#notice6').textContent)throw Error($('#notice6').textContent)
   }
   await sample('555_IC_astable')
   const timer=Signals.timer(computed)
   const bad=structuredClone(computed);bad.wires=[]
   let refused=false
   try{Signals.timer(bad)}catch{refused=true}
   await sample('oscilloscope_pulse_test')
   const read=i=>Signals.pulseResponse(computed,analysis.pinNet['Oscilloscope1:'+i])
   const plain=read(1),held=read(2)
   return {f:timer.f,duty:timer.duty,refused,v:plain[101][1],off:plain[202][1],hold:held[202][1]}
  })
  console.log(timing)
  close(timing.f,1/(Math.LN2*(8200+2*68000)*1e-5))
  close(timing.duty,76200/144200)
  assert.ok(timing.refused&&timing.off<.001&&timing.hold>4.2)
  close(timing.v,5*(1-Math.exp(-.01/(220*.000008))),.002)
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
