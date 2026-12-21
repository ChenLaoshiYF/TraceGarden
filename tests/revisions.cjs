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
  const start=await page.evaluate(async()=>{
   const s=EXAMPLES.find(([n])=>n.endsWith('/simple_led.fzz'))
   const file=new File([Uint8Array.from(atob(s[1]),c=>c.charCodeAt(0))],'simple_led.fzz')
   const {files}=await Fritzing.inspect(file)
   const original=files.find(t=>t.name.endsWith('.fz')).text
   const legacy=original.replace('moduleIdRef="ResistorModuleID"','moduleIdRef="LabOldR"')
   Revisions.alias('LabOldR','ResistorModuleID')
   const {project:q,warnings}=await Fritzing.read(new File([legacy],'legacy.fz'))
   const before=Engine.analyze(conductive((await Fritzing.read(file)).project))
   const after=Engine.analyze(conductive(q))
   const failures=[]
   for(const fn of [()=>Revisions.alias('ResistorModuleID','LEDModuleID'),()=>Revisions.resolve('LabOldR',['connector44']),()=>Revisions.alias('LabOld2','missing')]){
    try{fn()}catch(e){failures.push(e.message)}
   }
   const p=q.parts.find(t=>t.id==='R1')
   replace(q);changeView('pcb')
   myParts=[template('custom','First',['A','B'])];favorites=['X'];Revisions.checkpoint('A')
   myParts=[template('custom','Second',['IN','OUT'])];favorites=['Y']
   Revisions.checkout(0)
   const recovered=[myParts[0].name,favorites[0],stored('library13',[])[1].items[0].name]
   Revisions.checkout(1)
   const restored=myParts[0].name
   const R=Revisions
   R.subscribe('TG-test')
   R.update('TG-test,ACTIVE,Lab demo,2026-01-01')
   R.update('TG-test,EOL,Lab demo,2026-02-15')
   for(const row of ['TG-test,ACTIVE,demo,2025-01-01','TG-test,STALE,demo,2026-01-01','TG-test,EOL,demo,2026-02-30']){
    try{R.update(row)}catch(e){failures.push(e.message)}
   }
   await act('letters')
   return {warning:warnings.find(t=>t.includes('LabOldR')),failures,old:p.sourceID13,target:p.moduleId,before:before.pinNet,after:after.pinNet,
    notices:R.notices(),recovered,restored}
  })
  assert.equal(start.old,'LabOldR')
  assert.equal(start.target,'ResistorModuleID')
  assert.ok(start.warning)
  assert.deepEqual(start.before,start.after)
  assert.deepEqual(start.recovered,['First','X','Second'])
  assert.equal(start.restored,'Second')
  assert.equal(start.failures.length,6)
  assert.equal(start.notices[0].state,'EOL')
  assert.equal(await page.inputValue('#sourceFont13'),'Droid Sans')
  await page.selectOption('#targetFont13','monospace')
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'fonts13.png')})
  await page.click('#apply11')
  assert.equal(await page.evaluate(()=>project.parts.filter(p=>p.font13==='monospace').length),2)
  await page.evaluate(()=>act('undo'))
  assert.equal(await page.evaluate(()=>project.parts.filter(p=>p.font13).length),0)
  await page.reload()
  await page.evaluate(()=>act('watch13'))
  assert.match(await page.innerText('#right10'),/停产通知/)
  await page.click('#seen13')
  assert.ok(!await page.evaluate(()=>Revisions.notices().some(t=>t.unread)))
  await page.click('[data-lib13=aliases]')
  assert.match(await page.innerText('#right10'),/LabOldR/)
  await page.click('[data-lib13=version]')
  await page.click('#get13-0')
  assert.equal(await page.evaluate(()=>myParts[0].name),'First')
  console.log('PASS FZ migration, connector mismatch, saved versions, restoration, notification freshness, font preview')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
