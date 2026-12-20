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

  await page.locator('#commands [data-do=instruments]').click()
  await page.click('#demoGen7')
  assert.equal(await page.inputValue('#mode6'),'scope')
  assert.equal(await page.textContent('#notice6'),'')
  const result=await page.evaluate(()=>{
   const [input,output,gnd]=[1,2,0].map(i=>analysis.pinNet['XSC1:'+i])
   const g={...generatorDefault,hz:1/(.002*Math.PI)}
   const rows=Signals.trace(computed,input,output,gnd,g,4)
   const diff=Signals.trace(computed,input,gnd,output,g,4)
   const phase=Math.atan2(...[Math.cos,Math.sin].map(f=>rows.slice(-200).reduce((v,[t,x,y])=>v+y*f(2*Math.PI*g.hz*t),0)))*180/Math.PI
   const checks=[]
   for(const [p,s] of [['missing',g],[input,{...g,hz:0}],[input,{...g,duty:101}],[input,{...g,shape:'bad'}]]){
    try{Signals.trace(computed,p,output,gnd,s,4)}catch(e){checks.push(e.message)}
   }
   return {phase,checks,stats:Signals.summary(rows),error:Math.max(...diff.map(([t,v,u],i)=>Math.abs(v-u-rows[i][1])))}
  })
  console.log(result)
  assert.ok(Math.abs(result.phase+45)<.2)
  assert.ok(Math.abs(result.stats[1].rms-.5)<.002)
  assert.ok(Math.abs(result.stats[1].pp-Math.SQRT2)<.004)
  assert.ok(result.error<1e-10)
  assert.equal(result.checks.length,4)
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'scope07.png')})
  for(const shape of ['triangle','ramp','square']){
   await page.selectOption('#shape7',shape)
   assert.equal(await page.textContent('#notice6'),'')
   assert.match(await page.textContent('#stats7'),/CH2/)
  }
  await page.fill('#duty7','25')
  await page.fill('#hz7','0')
  await page.click('#calc6')
  assert.ok(await page.isDisabled('#csv6'))
  await page.fill('#hz7','200')
  await page.click('#calc6')
  const csv=await page.evaluate(async()=>{
   let data
   window.traceFiles={save:async(name,blob)=>{data=blob.text()}}
   $('#csv6').click()
   return await data
  })
  const lines=csv.split(/\r?\n/)
  assert.equal(lines[0],'s,CH1_V,CH2_V')
  assert.equal(lines.length,801)
  assert.ok(Math.abs(lines.slice(1).filter(l=>+l.split(',')[1]===1).length-200)<3)
  await page.click('#saveGen7')
  const state=await page.evaluate(async()=>{
   const q=JSON.stringify(project)
   undo();const old=project.parts[0].generator.hz
   await importFile(new File([q],'test.tgarden'))
   return [old,project.parts[0].generator.hz,project.parts[0].generator.duty]
  })
  assert.deepEqual(state,[160,200,25])
  await page.evaluate(()=>{changeView('sch');$('#toast').hidden=true})
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'bench07.png')})
  await page.setViewportSize({width:390,height:844})
  await page.click('#file')
  await page.click('#popup [data-do=instruments]')
  assert.equal(await page.inputValue('#shape7'),'square')
  assert.equal(await page.evaluate(()=>$('#content').scrollWidth-$('#content').clientWidth),0)
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'phoneScope07.png')})
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
