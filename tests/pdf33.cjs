// Run against the original local corpus. Fail closed on a substituted PDF.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const inspect=async({data,full})=>{
 const file=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'unlabeled.pdf',{type:'application/pdf'})
 const {a,selected,figures,vector}=await PrintScan.locate(file)
 const result={selected,parts:a.parts.map(r=>({ref:r.ref,nets:r.nets,model:r.model||'',value:r.value})),warnings:a.warnings}
 let draft
 try{draft=Eagle34.fromPage(vector,selected)}catch(e){result.vectorBlock=e.message}
 if(draft){
  // Exercise exactly the standard open-file path, including page selection.
  await PrintScan.open(file)
  if(JSON.stringify(project.wires)!==JSON.stringify(draft.wires)||!project.pdf34)throw Error('standard PDF open mismatch')
  result.vectorProject=structuredClone(project)
  try{
   const {project:board}=await Seat35.assemble(structuredClone(project),'balanced')
   const restored=validate(JSON.parse(JSON.stringify(board)))
   const plan=Benches.plan(restored)
   Seat35.audit(restored,project)
   result.assembly51={project:restored,contacts:Object.fromEntries(plan.used),issues:plan.issues}
  }catch(e){result.assemblyBlock=e.message}
 }
 try{const {q}=Assembly18.build(structuredClone(a.parts));result.candidate=q.parts.length}catch(e){result.block=e.message}
 if(result.candidate||a.frame34){
  result.detectedMissing=await PrintScan.coverage(file,a)
  result.guarded=result.detectedMissing.length>0&&a.parts.every(p=>p.unverified23)
 }
 if(!full)return result
 const by=Object.fromEntries(a.parts.map(r=>[r.ref,r]))
 const {RI,RF,RSHUNT,U,VBAT,LOAD}=by
 const eq=(...xs)=>!!xs[0]&&xs.every(x=>x===xs[0])
 result.checks=[RI?.x<RF?.x&&RI.h<RI.w,RF?.x>RI?.x&&RF.h<RF.w,RSHUNT?.h>RSHUNT?.w,eq(U?.nets[0],RSHUNT?.nets[0],LOAD?.nets[1]),eq(U?.nets[1],RI?.nets[1],RF?.nets[0]),eq(U?.nets[4],RF?.nets[1]),eq('GND',RI?.nets[0],RSHUNT?.nets[1],VBAT?.nets[1]),eq(VBAT?.nets[0],LOAD?.nets[0]),new Set(a.parts.flatMap(r=>r.nets).filter(Boolean)).size===5,!U.nets[2]&&!U.nets[3]&&!U.model&&[RI,RF,RSHUNT,VBAT].every(r=>r.value==='')&&!!result.block]
 if(result.checks.some(t=>!t))return result
 const rows=structuredClone(a.parts)
 for(const r of rows){
  r.unverified23=false
  if(r.ref==='U'){r.nets[2]='GND';r.nets[3]=VBAT.nets[0];r.model='OPA192'}
  else{if(r.ref==='LOAD'){r.type='resistor';r.pins=['1','2'];r.model=''}
   r.value=String(({VBAT:5,RI:1000,RF:9000,RSHUNT:1,LOAD:99})[r.ref])}
 }
 const {q,jumpers}=Assembly18.build(rows)
 q.name='SBOA165 图 1 · 补参试验 · 5 V / 99 Ω 负载 / 1 Ω 分流'
 const plan=Benches.plan(q)
 const network=Engine.analyze(conductive(q)).pinNet
 const actual=[['U:0','RSHUNT:0','LOAD:1'],['U:1','RI:1','RF:0'],['U:4','RF:1'],['GND18:0','RI:0','RSHUNT:1','VBAT:1','U:2'],['VBAT:0','LOAD:0','U:3']]
 const match=actual.map(ns=>eq(...ns.map(k=>network[k])))
 if(new Set(actual.map(ns=>network[ns[0]])).size!==5)throw Error('short')
 const model=Mixed.analog(q,1e6)
 let frame
 for(let n=0;n<180;n++)frame=model.step([])
 return {...result,q,jumpers,match,holes:plan.issues,volts:frame.diff('U:4','GND18:0')}
}
;(async()=>{
 const root=path.resolve(process.argv[2]||'../../work')
 const inputs=JSON.parse(fs.readFileSync(path.join(__dirname,'../docs/benchmark32.json'),'utf8'))
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const page=await browser.newPage({viewport:{width:1550,height:960}})
 await page.goto(require('node:url').pathToFileURL(path.resolve(process.argv[3]||path.join(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html'))).href)
 const rows=[]
 for(const key of ['ABX00018','ABX00029','A000005','ABX00004']){
  const input=inputs.find(t=>t.file.startsWith(key+'-'))
  const f=fs.readFileSync(path.join(root,input.group==='复测'?'set32':'fresh32',input.file))
  assert.equal(require('node:crypto').createHash('sha256').update(f).digest('hex'),input.sha256)
  const summary=await page.evaluate(async data=>{
   const report=await Sheets32.read(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]))
   const q=Sheets32.projectFrom(report)
   return q.parts.map(t=>({model:t.evidence32.model,ref:t.evidence32.ref,pins:t.evidence32.pins.map(s=>[s.pad,s.label,s.sourcePage,s.annotation33,s.fromCad33,s.track])}))
  },f.toString('base64'))
  if(key==='A000005'){
   const d=summary.find(t=>t.model==='328P-MUR')
   assert.equal(d.pins.length,33)
   const [base,thermal]=[d.pins[2],d.pins[32]]
   assert.equal(base[3],'3*2');assert.equal(thermal[4],true)
   assert.ok(Number.isInteger(base[5])&&base[5]===thermal[5])
   assert.equal(d.pins.filter(t=>!t[4]).length,32)
   const ft=summary.find(t=>t.model==='FT232RL')
   assert.deepEqual(ft.pins.filter(p=>p[1].endsWith('#')).map(p=>[p[0],p[1]]),
    [['2','DTR#'],['3','RTS#'],['6','RI#'],['9','DSR#'],['10','DCD#'],['11','CTS#'],['19','RESET#']])
  }else if(key==='ABX00004'){
   const [radio]=summary.filter(t=>t.model==='ATSAMW25H18-MR510PB')
   assert.equal(radio.ref,'U3');assert.equal(radio.pins.length,59)
   assert.equal(radio.pins.filter(t=>t[2]===1).length,42)
   assert.equal(radio.pins.filter(t=>t[2]===2).length,17)
   assert.equal(radio.pins[17][1],'PA24/USB-DM')
   assert.equal(radio.pins[18][1],'PA25/USB-DP')
  }else{
   const chips=summary.filter(t=>t.model==='ECC508')
   assert.equal(chips.length,1)
   assert.equal(chips[0].ref,'U4')
   assert.deepEqual(chips[0].pins.map(t=>t[1]),['NC','NC','NC','GND','SDA','SCL','NC','VCC','EP'])
   assert.deepEqual(chips[0].pins.map(t=>t[2]),[2,2,2,2,1,1,2,2,2])
  }
  console.log(key,summary.map(s=>[s.model,s.pins.length]))
 }
 console.log('P07 two cross-page units, 18/18, P08 32/32 + one CAD shared pad, P10 59/59 module labels')
 const twin=fs.readFileSync(path.join(root,'set32/A000057-schematics.pdf'))
 assert.equal(require('node:crypto').createHash('sha256').update(twin).digest('hex'),inputs.find(r=>r.file==='A000057-schematics.pdf').sha256)
 const twinPins=await page.evaluate(async data=>{
  const pages=(await Sheets32.read(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]))).pages
  return pages.flatMap(p=>p.devices.filter(d=>d.model.startsWith('ATMEGA32U4')).map(d=>({model:d.model,excluded:d.excluded33,ref:d.ref,n:d.pins.length,minus:d.pins.find(t=>t.pad==='3'),plus:d.pins.find(t=>t.pad==='4')})))
 },twin.toString('base64'))
 assert.equal(twinPins.length,2)
 assert.deepEqual(twinPins.map(t=>t.model).sort(),['ATMEGA32U4-XUAU','ATMEGA32U4-XUMU'])
 assert.equal(twinPins.find(t=>t.model.endsWith('XUMU')).excluded,'NOT USED')
 assert.ok(!twinPins.find(t=>t.model.endsWith('XUAU')).excluded)
 for(const c of twinPins){
  assert.equal(c.n,44);assert.equal(c.minus?.label,'D-');assert.equal(c.plus?.label,'D+')
  assert.ok(Number.isInteger(c.minus.track)&&Number.isInteger(c.plus.track)&&c.minus.track!==c.plus.track)
 }
 console.log('P04 twin controllers',twinPins.map(t=>t.n),'separate USB nets')
 fs.writeFileSync(path.join(root,'pins33.json'),JSON.stringify(twinPins,null,2))
 for(const input of [...inputs].sort((a,b)=>Number(b.file==='sboa165.pdf')-Number(a.file==='sboa165.pdf'))){
  const file=fs.readFileSync(path.join(root,input.group==='复测'?'set32':'fresh32',input.file))
  assert.equal(require('node:crypto').createHash('sha256').update(file).digest('hex'),input.sha256)
  const data=file.toString('base64'),full=input.file==='sboa165.pdf'
  let r
  try{r=await page.evaluate(inspect,{data,full})}catch(e){if(full)throw e;r={error:e.message.split('\n')[0].slice(0,150)}}
  if(full){
   assert.equal(r.checks.filter(Boolean).length,10)
   assert.equal(r.match.filter(Boolean).length,5);assert.deepEqual(r.holes,[])
   assert.ok(Math.abs(r.volts-.5)<.0001)
   fs.writeFileSync(path.join(root,'sboa165-assumed.tgarden'),JSON.stringify(r.q,null,2))
   delete r.q
   console.log('Figure 1',r.checks.length,r.match.length,r.volts,r.jumpers)
   await page.evaluate(async data=>PrintScan.open(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'input.pdf',{type:'application/pdf'})),data)
   await page.locator('#supply33').waitFor({timeout:4000})
   await page.screenshot({path:path.join(root,'sboa165-review.png')})
   page.once('dialog',d=>d.accept())
   await page.locator('#supply33').click()
   assert.ok((await page.locator('#findings18').textContent()).includes('补设'))
   {
    const rows=page.locator('#rows18 .fitrow17')
    await rows.nth(4).locator('select').selectOption('resistor')
    for(let i=0;i<6;i++){
     const r=rows.nth(i)
     const ref=await r.locator('input:not([type])').first().inputValue()
     const value={'VBAT':'5','LOAD':'99','RSHUNT':'1','RI':'1000','RF':'9000','U':'OPA192'}[ref]
     if(!value)throw Error(ref)
     await r.locator('input.model18').first().fill(value)
     await r.locator('[type=checkbox]').check()
    }
    await page.locator('#make18').click()
    console.log(await page.evaluate(()=>({modal:$('#modal').open,tip:$('#notice18')?.textContent,parts:project.parts.map(p=>p.id),issues:Benches.plan(project).issues})))
    const ui=await page.evaluate(()=>{
     const model=Mixed.analog(project,1e6)
     let f
     for(let k=0;k<180;k++)f=model.step([])
     return {volts:f.diff('U:4','GND18:0'),q:project}
    })
    console.log(ui.volts)
    if(Math.abs(ui.volts-.5)>.0001||!Number.isFinite(ui.volts))throw Error('Vout')
    await page.waitForTimeout(2300)
    await page.screenshot({path:path.join(root,'sboa165-placed.png')})
   }
  }
  if(input.file.startsWith('A000053-')){
   assert.ok(!r.vectorProject&&r.vectorBlock?.includes('RP3'),'Do not promote an incomplete single-controller Micro drawing')
  }
  if(r.vectorProject){
   const q=r.vectorProject
   r.vectorInfo={parts:q.parts.length-q.pdf34.markers,nets:q.pdf34.netCount,contacts:q.pdf34.terminals,physical:false}
   fs.writeFileSync(path.join(root,'vector-'+input.sha256+'.json'),JSON.stringify(q))
   delete r.vectorProject
  }
  // Isolated candidates have no independent full-document equivalence evidence.
  const required=input.devices.split(' / ').map(s=>s.match(/^P[0-9]+ (.+) ([0-9]+)$/)).filter(t=>t&&Number(t[2])>=8)
  const missing=required.filter(t=>!r.parts?.some(p=>p.model.toUpperCase()===t[1].toUpperCase()&&p.nets.filter(Boolean).length>=Number(t[2]))).map(t=>t[1])
  if(r.candidate&&missing.length)assert.ok(r.guarded&&r.detectedMissing?.length,input.file+' missing chip guard')
  let reason=r.error||r.block||(!r.candidate?'no automatic board':missing.length?'missing chips: '+[...new Set(missing)].join(', '):'')
  r.verified51=false
  if(r.assembly51){
   const folder=path.join(root,'proof51',input.sha256)
   fs.mkdirSync(folder,{recursive:true})
   const assembly=path.join(folder,'assembly.json')
   fs.writeFileSync(assembly,JSON.stringify(r.assembly51))
   delete r.assembly51
   if(input.sha256==='e90b0a893ee464169b59638bdfa7d102db5c5360d8589d8f8d62b3a953f9c1aa'&&fs.existsSync(path.join(root,'fixtures51'))){
    require('node:child_process').execFileSync('python',[path.join(__dirname,'proof51.py'),path.join(root,input.group==='复测'?'set32':'fresh32',input.file),path.join(root,'nano-cad.zip'),path.join(root,'vector-'+input.sha256+'.json'),assembly,path.join(root,'fixtures51')],{stdio:'inherit'})
    r.verified51=true
    reason=''
   }else reason='assembled; independent fixture or reference missing'
  }else reason=r.assemblyBlock||reason||'independent comparison pending'
  rows.push({name:input.file,sha:input.sha256,...r,reason})
  fs.writeFileSync(path.join(root,'results33.json'),JSON.stringify(rows,null,2))
 }
 assert.equal(rows.length,39)
 console.log('P28',rows.filter(t=>t.vectorInfo).map(t=>[t.name,t.vectorInfo]))
 console.log('P01',rows.filter(r=>r.verified51===true).length,'/',rows.length)
 assert.equal(rows.filter(r=>r.error).length,0,'scan errors, examine results33.json')
 console.log('PDF',rows.length,'partial',rows.filter(r=>r.parts?.length).length,'candidates',rows.filter(r=>r.candidate).length,'errors',rows.filter(r=>r.error).length)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
