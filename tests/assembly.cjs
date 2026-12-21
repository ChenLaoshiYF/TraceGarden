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
  const batch='荣泰 / L15-07'
  const result=await page.evaluate(async batch=>{
   await openDemo(EXAMPLES.findIndex(([n])=>n.endsWith('/simple_led.fzz')))
   choose('R1')
   const before=bomRows().find(r=>r[0]==='R1')
   if(before[2]!=='电阻'||before[3]!=='35 Ω')throw Error('nominal resistor instead of actual value '+before)
   component().value=470
   if(bomRows().find(r=>r[0]==='R1')[3]!=='470 Ω')throw Error('stale BOM')
   Assembly.open()
   const input=$('#batch13');input.value=batch;input.dispatchEvent(new Event('input'))
   const p=component(),q=project,c=$('#code13 canvas'),data=Assembly.scan(c)
   const round=Assembly.unpack(q,data)
   const copy=structuredClone(q);copy.parts.find(t=>t.id===p.id).value++
   let rejects=0
   for(const [model,raw] of [[copy,data],[{...q,name:'second'},data],[q,'https://example.org'],[q,'TG1/%bad']]){
    try{Assembly.unpack(model,raw)}catch{rejects++}
   }
   const screen=$('#line13').textContent,voice=[]
   Object.defineProperty(window,'traceFiles',{configurable:true,value:{speak:async text=>voice.push(text)}})
   $('#say13').click();$('#stop13').click()
   delete window.traceFiles
   return {rejects,ref:round.p.id,batch:round.batch,voice,screen}
  },batch)
  assert.deepEqual([result.ref,result.batch,result.rejects],['R1',batch,4])
  assert.ok(result.screen.includes('R1') && result.screen.includes('470 Ω') && !result.screen.includes('220'));assert.deepEqual(result.voice,[result.screen,''])
  const down=page.waitForEvent('download')
  await page.click('#save13')
  const label=await (await down).path()
  if(process.env.CAPTURE_DIR){
   require('node:fs').copyFileSync(label,path.resolve(process.env.CAPTURE_DIR,'R1-label.png'))
   await page.screenshot({path:path.resolve(process.env.CAPTURE_DIR,'assembly13.png')})
  }
  await page.evaluate(()=>{$('#modal').close();choose(project.parts.find(t=>t.id!=='R1').id)})
  await page.setViewportSize({width:390,height:844})
  await page.evaluate(()=>Assembly.open(true))
  const file=page.waitForEvent('filechooser')
  await page.click('#read13')
  await (await file).setFiles({name:'R1-label.png',mimeType:'image/png',buffer:require('node:fs').readFileSync(label)})
  await page.waitForFunction(()=>selected==='R1'&&view==='pcb'&&!$('#modal').open,null,{timeout:4000})
  console.log('simple_led → R1 printed QR → 390px scan, 4 mismatches blocked, native voice dispatch + stop')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
