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

  await page.evaluate(async()=>{
   const c=document.createElement('canvas');c.width=384;c.height=128
   const g=c.getContext('2d')
   g.fillStyle='white';g.fillRect(0,0,c.width,c.height)
   g.strokeStyle='black';g.lineWidth=6;g.lineCap='round'
   const line=(...points)=>{g.beginPath();for(let i=0;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);g.stroke()}
   g.translate(64,64)
   line(-56,0,-14,0);line(14,0,56,0);line(-14,-45,-14,45);line(14,-45,14,45)
   g.translate(128,0);g.rotate(Math.PI/2)
   line(-56,0,-14,0);line(14,0,56,0);line(-14,-45,-14,45);line(14,-45,14,45)
   g.translate(0,-128)
   line(-50,20,18,-35,29,37,-10,-12,-42,34,19,-7)
   await importFile(new File([await new Promise(r=>c.toBlob(r))],'three.png'))
  })
  await page.fill('#cols8','3');await page.click('#slice8')
  const at=async n=>{
   await page.click('[data-cell8="'+n+'"]')
   return [await page.inputValue('#type8'),Number(await page.inputValue('#angle8'))]
  }
  const cap=await at(0),rot=await at(1),bad=await at(2)
  console.log({cap,rot,bad,marks:await page.evaluate(()=>Recognition.marks('LM-358').slice(0,3).map(h=>h.p.name))})
  assert.equal(cap[0],'capacitor')
  assert.equal(rot[0],'capacitor')
  assert.equal(rot[1]%180,90)
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'vision08.png')})
  await at(1);await page.fill('#tilt8','6');await page.press('#tilt8','Tab')
  assert.equal(await page.inputValue('#tilt8'),'6')
  await page.fill('#tilt8','0');await page.press('#tilt8','Tab')
  await page.setViewportSize({width:390,height:844})
  assert.equal(await page.evaluate(()=>$('#content').scrollWidth-$('#content').clientWidth),0)
  await page.check('#weak8')
  assert.ok(await page.locator('[data-cell8]').count()>=1)
  await page.uncheck('#weak8')
  await at(2);await page.selectOption('#type8','resistor')
  await page.click('#learn8')
  await at(0);await page.click('#learn8')
  await page.click('#compare8')
  assert.match(await page.textContent('#report8'),/留一法.*\/2/)
  const stats=await page.evaluate(()=>{
   const rows=Recognition.corrections(),test=Recognition.evaluate([...rows,...rows])
   const w=Recognition.learn(rows)
   return {count:rows.length,noLeak:test.predictions.every(p=>p.train===2),changed:JSON.stringify(w)!==JSON.stringify(TGModel.weights),trained:Recognition.predict(rows[0].data.map(v=>v/255),w).best[0].type}
  })
  console.log(stats)
  assert.deepEqual(stats,{count:2,noLeak:true,changed:true,trained:'resistor'})
  await page.click('#undo8');await page.click('#undo8')
  const before=await page.evaluate(()=>JSON.stringify(project))
  await at(1);await page.click('#accept8')
  await page.click('#place8')
  assert.deepEqual(await page.evaluate(()=>project.parts.slice(-3).map(p=>p.type)),['capacitor','capacitor','resistor'])
  assert.equal(await page.evaluate(()=>project.parts.at(-2).sch.r%180),90)
  await page.evaluate(()=>undo())
  assert.equal(await page.evaluate(()=>JSON.stringify(project)),before)
  await page.evaluate(()=>act('markings'))
  await page.fill('#mark8','NE-555P')
  assert.match(await page.textContent('#markRows8'),/NE555/)
  await page.click('[data-mark8="0"]')
  assert.equal(await page.evaluate(()=>component().moduleId),'SparkFun-AnalogIC-NE555-P')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
