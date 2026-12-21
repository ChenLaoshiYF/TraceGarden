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
  page.setDefaultTimeout(4500)
  const results=await page.evaluate(async()=>{
   const out=[]
   const cfg={rows:24,cols:35,locks:[]}
   for(const f of ['simple_led','AnalogInputToServo','555_IC_astable','measure_resistance','oscilloscope_pulse_test']){
    const i=EXAMPLES.findIndex(([p])=>p.endsWith('/'+f+'.fzz'))
    await openDemo(i);$('#modal').close()
    const snapshot=JSON.stringify(project),s=Strip.plan(project,cfg),rows=Strip.csv(s)
    if(JSON.stringify(project)!==snapshot)throw Error('mutated input')
    if(rows.length!==s.pins.length+s.cuts.length+s.jumpers.length+1)throw Error('missing rows')
    const map=Engine.analyze(conductive(project)).pinNet
    for(const pin of s.pins)if(map[pin.id]!==pin.net)throw Error(pin.id)
    if(rows.slice(1).some(row=>row[1]+row[3]!==cfg.cols+1||row[2]!==row[4]))throw Error('bad reflection')
    if(s.cuts.length){
     let detected=false
     try{Strip.audit({...s,cuts:s.cuts.slice(1)})}catch(e){detected=e.message.includes('短接')}
     if(!detected)throw Error('short not detected')
    }
    let detected=false
    try{Strip.audit({...s,jumpers:s.jumpers.slice(1)})}catch(e){detected=e.message.includes('跳线')}
    if(!detected)throw Error('open not detected')
    out.push([f,s.pins.length,Strip.audit(s),s.cuts.length,s.jumpers.length])
   }
   replace(demo(1),'R1');await act('strip')
   return out
  })
  assert.deepEqual(results[0].slice(1),[7,3,3,3])
  assert.deepEqual(results[2].slice(1),[27,9,13,11])
  const status=()=>page.innerText('#notice11')
  assert.match(await status(),/5 网/)
  await page.fill('#x12','27')
  await page.fill('#y12','18')
  await page.selectOption('#turn12','0')
  await page.click('#fix12')
  assert.ok(await page.locator('#apply11').isDisabled())
  await page.fill('#x12','8');await page.fill('#y12','6');await page.click('#fix12')
  assert.match(await status(),/1 个固定/)
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'strip12.png')})
  const save=async(k,name)=>{
   const pending=page.waitForEvent('download')
   await page.click(k)
   const file=await pending
   if(process.env.SHOTS)await file.saveAs(path.join(process.env.SHOTS,name))
   return require('node:fs').readFileSync(await file.path(),'utf8')
  }
  assert.match(await save('#svg12','strip12-top.svg'),/R1/)
  await page.click('#back12')
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'cuts12.png')})
  assert.match(await save('#svg12','strip12-back.svg'),/#ac693c/)
  assert.match(await save('#table12','strip12.csv'),/切断铜条/)
  await page.click('#apply11')
  await page.reload()
  await page.evaluate(()=>act('strip'))
  await page.selectOption('#ref12','R1')
  assert.equal(await page.inputValue('#x12'),'8')
  assert.equal(await page.inputValue('#y12'),'6')
  await page.click('#free12')
  assert.match(await status(),/0 个固定/)
  console.log('PASS strip continuity, forced short/open, fixed placement, mirrored CSV and SVG',results)
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
