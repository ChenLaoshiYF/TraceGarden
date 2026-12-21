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
  const sample=require('node:fs').readFileSync(path.resolve(__dirname,'fixtures/shell.step'),'utf8')
  const result=await page.evaluate(async s=>{
   const m=Step.parse(s),reject=[]
   for(const test of [s.replace('PLANE(','SPLINE('),s.replace('LINE(','CIRCLE('),s.replace('.MILLI.','.KILO.'),s.replace('DATA;','DATA;#9999=MAPPED_ITEM();'),s.replace('#14=','#15='),s.replace('CLOSED_SHELL','OPEN_SHELL')]){
    try{Step.parse(test);reject.push('miss')}catch(e){reject.push('ok')}
   }
   await openDemo(EXAMPLES.findIndex(([n])=>n.endsWith('/simple_led.fzz')))
   project.parts.find(p=>p.id==='R1').room11={...Room.cfg,width:7,depth:2,z:3}
   await importFile(new File([s],'shell.stp'))
   const c=$('#scene13'),before=c.toDataURL()
   $('#yaw13').value=35;$('#yaw13').dispatchEvent(new Event('input'))
   const after=c.toDataURL()
   return [m.size,m.bodies,m.faces.length,reject,before!==after,$('#notice11').textContent]
  },sample)
  assert.deepEqual(result.slice(0,5),[[130,86,20],5,30,Array(6).fill('ok'),true])
  assert.match(result[5],/^1 个尺寸包络/)
  if(process.env.CAPTURE_DIR)await page.screenshot({path:path.resolve(process.env.CAPTURE_DIR,'shell13.png')})
  const got=page.waitForEvent('download')
  await page.click('#stepSave13');assert.equal((await got).suggestedFilename(),'shell.png')
  await page.fill('#dim13-3','-2')
  assert.equal(await page.isEnabled('#stepSave13'),false)
  console.log('STEP → 5 bodies, 30 faces, 130 × 86 × 20 mm, 6 rejections, rotate, plate thickness, PNG')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
