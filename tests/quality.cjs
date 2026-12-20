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
  const result=await page.evaluate(()=>{
   const qa=Quality
   const short=demo(2)
   short.wires.push({...short.wires[0],id:'short',a:'BT1:0',b:'BT1:1'})
   const before=JSON.stringify(short)
   const {q,issue}=qa.isolate(short)
   const d=demo(1),a=Engine.analyze(conductive(d))
   const conf=qa.confidence('1, 2, 3, 4, 5')
   const stats=qa.lots(d,'R1,X,通过\nD1,Lot1,故障\nD2,Lot2,通过')
   const cid=a.nets[0].pins.slice().sort().join('|')
   d.workshop={inspection:{records:{[cid]:{volts:String(a.nets[0].voltage+.5),result:'待复核'}}}}
   const fault=qa.symptoms(d,a,'偏高',.1)
   const reuse=qa.reuse(d,'500 500',10)
   const dip=blank()
   dip.parts.push({...template('custom','DIP',['A','B','C','D']),id:'U1',bb:pos(176,228)})
   const trench=qa.sockets(dip,Engine.analyze(conductive(dip)))
   dip.parts[0].bb.y=180
   const bad=qa.sockets(dip,Engine.analyze(conductive(dip)))
   const spec={w:.4,h:.2,er:4,t:.035,amps:.5,thickness:1.6,via:.3,plate:.025,count:2,near:.3}
   const stack=qa.stack(spec)
   const board=demo(2)
   board.parts.forEach((p,i)=>{p.pcb=pos(150+i*90,130)})
   board.parts[1].pins=['AGND','DGND']
   board.parts[2].pins=['AGND','DGND']
   board.wires[0].pcb=[{x:120,y:135},{x:180,y:135}]
   board.wires[1].pcb=[{x:115,y:137},{x:180,y:137}]
   const report=qa.wireReport(board,Engine.analyze(board),spec)
   const rejected=[]
   for(const f of [()=>qa.confidence('5'),()=>qa.lots(d,'R1,A,故障\nR1,A,通过'),()=>qa.stack({...spec,h:0}),()=>qa.isolate(d)])
    try{f();rejected.push(false)}catch{rejected.push(true)}
   return {rejected,short:[q.parts.length,q.wires.length,issue.code,before===JSON.stringify(short),Engine.analyze(q).ok],conf,stats:stats[0],fault:fault.length,used:reuse.filter(r=>r[4]===500).length,trench,bad:bad.trench,stack,runs:report.runs,drop:report.rows[0],ground:report.ground}
  })
  console.log(result)
  assert.deepEqual(result.short,[1,1,8,true,false])
  assert.ok(result.rejected.every(Boolean))
  assert.ok(Math.abs(result.conf.low-1.03676)<.0001)
  assert.equal(result.fault,1);assert.equal(result.stats.lot,'Lot1')
  assert.equal(result.used,2)
  assert.equal(result.trench.trench[0][2],'跨沟槽')
  assert.ok(result.trench.probes.every(r=>/^[AJ]\d/.test(r[2])))
  assert.notEqual(result.bad[0][2],'跨沟槽')
  assert.ok(result.stack.z>50&&result.stack.z<52)
  assert.ok(result.runs.some(r=>Math.abs(r[5]-60*.254)<1e-6))
  assert.ok(result.ground.some(r=>r[2].includes('同网')))
  assert.ok(Math.abs(result.drop[5]-result.drop[3]*.01724/.4/.035*.5)<1e-8)
  await page.evaluate(()=>act('desk'))
  const click=k=>page.click('#'+k),tab=i=>page.click('[data-page="'+i+'"]')
  await tab(7)
  await page.fill('#ciData','3.1 3 2.9')
  await click('ciSave')
  assert.equal(await page.evaluate(()=>Object.values(project.workshop.confidence)[0].n),3)
  await tab(8)
  await page.fill('#availableLengths','250,200,150')
  await click('useOld')
  await click('socketSave')
  assert.ok(await page.evaluate(()=>project.workshop.probeHoles.length>0))
  await tab(9)
  await click('saveStack')
  assert.equal(await page.evaluate(()=>project.workshop.stack.t),.035)
  await tab(7)
  assert.equal(await page.inputValue('#ciData'),'3.1 3 2.9')
  const xml=await page.evaluate(async()=>{
   let answer
   window.traceFiles={save:async(name,blob)=>{answer=await blob.text()}}
   $('#solvedSheet').click()
   await new Promise(resolve=>setTimeout(resolve,80))
   const svg=new DOMParser().parseFromString(answer,'image/svg+xml')
   return [!!svg.querySelector('parsererror'),svg.querySelectorAll('[data-part]').length,answer.includes('参考读数')]
  })
  assert.deepEqual(xml,[false,6,true])
  assert.equal(await page.textContent('#deskError'),'')
  await tab(10)
  await page.fill('#fab1_1','0.5')
  await click('saveRules')
  assert.ok((await page.textContent('#rules7')).includes('线宽'))
  assert.ok((await page.textContent('#rules7')).includes('0.95'))
  await page.selectOption('#holeMode',{index:1})
  assert.ok((await page.textContent('#rules7')).includes('0.75'))
  const versions=await page.evaluate(()=>{
   const a=demo(2),b=demo(2)
   b.parts[1].value=330
   return [a,b].map(o=>JSON.stringify(o)).slice(0,2)
  })
  await page.evaluate(()=>act('transfer'))
  await page.setInputFiles('#batchFiles',versions.map((s,i)=>({name:'rev'+i+'.tgarden',buffer:Buffer.from(s),mimeType:'application/json'})))
  await click('compareQueue')
  await page.waitForSelector('#saveParts7')
  const info=await page.textContent('#transfer6')
  assert.ok(info.includes('变化 1 个位号')&&info.includes('4 种物料'),info)
  assert.ok((await page.textContent('#version7')).includes('电阻网络'))
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
