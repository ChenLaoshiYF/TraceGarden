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
  page.setDefaultTimeout(6000)
  const report=await page.evaluate(async()=>{
   const i=EXAMPLES.findIndex(([p])=>p.endsWith('/simple_led.fzz'))
   await openDemo(i);$('#modal').close();selected='R1';changeField('value',{value:'470'})
   changeView('pcb');await act('arrange');route()
   commit(()=>{project.board.mount11={...Fixture.defaults}})
   const start=JSON.stringify(project)
   const opts={dx:0,dy:0,drill:1,clear:.1,thickness:.12,min:.66}
   const zip=await Fab.write(computed,pinPositions(computed,'pcb'),true)
   const entries=await Fritzing.films(zip)
   let count=0
   for(const f of entries){
    const k=Film.role(f.name)
    const imgs=await Film.parse(f.text,k)
    const r=Film.inspect(computed,k,imgs,opts)
    if(r.extra.length||r.missing.length)throw Error(f.name)
    count+=r.matching.length
   }
   const copper=entries.find(t=>t.name==='board.GTL').text
   const head='%FSLAX46Y46*%\n%MOMM*%\n'
   const end='M02*\n'
   const mask=head+'%ADD10R,0.120X0.20*%\n%ADD11C,0.60*%\n%ADD12O,0.3X0.60*%\nD10*\nX1000000Y1000000D03*\nD11*\nX5000000Y5000000D03*\nD12*\nX8000000Y4000000D03*\n'+end
   const stencil=Film.inspect(computed,'gtp',await Film.parse(mask,'gtp'),opts)
   const at=copper.match(/X[0-9]+Y[0-9]+D03\*/)[0].slice(0,-4)
   const silk=head+'%ADD10C,0.15*%\nD10*\n'+at+'D02*\n'+at+'D01*\nX1000000Y1000000D03*\n'+end
   const collided=Film.inspect(computed,'gto',await Film.parse(silk,'gto'),opts)
   const moved=Film.inspect(computed,'gtl',await Film.parse(copper,'gtl'),{...opts,dx:.1})
   const removed=copper.replace(/X[0-9]+Y[0-9]+D01\*\s*M02\*/,'M02*')
   const lost=Film.inspect(computed,'gtl',await Film.parse(removed,'gtl'),opts)
   let failed=0
   for(const v of [copper.replace('D10*','%LPC*%\nD10*'),copper.replace('C,1.727200','P,1.727200X6')]){
    try{await Film.parse(v,'gtl')}catch{failed++}
   }
   await filmEditor(new File([zip],'board.zip'))
   return {count,moved:[moved.extra.length,moved.missing.length],lost:lost.missing.map(t=>t.id),n:entries.length,stencil:[stencil.extra.length,stencil.extra[0]?.ratio,stencil.matching.length],collisions:collided.missing.map(p=>p.id),failed,start,copper,removed,mask,silk}
  })
  assert.equal(report.n,7)
  assert.equal(report.count,52)
  assert.deepEqual(report.moved,[11,11])
  assert.equal(report.lost.length,1)
  assert.ok(report.lost[0])
  assert.ok(Math.abs(report.stencil[1]-.3125)<1e-8)
  assert.equal(report.stencil[0],1)
  assert.equal(report.stencil[2],2)
  assert.equal(report.collisions.length,1)
  assert.equal(report.failed,2)
  await page.selectOption('#layers12',{label:'board.GTL'})
  await page.locator('#legend12').filter({hasText:'相符 11'}).waitFor()
  await page.fill('#dx12','0.5')
  assert.match(await page.innerText('#legend12'),/缺少 11/)
  await page.click('[data-find12="0"]')
  await page.click('#reset12')
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'offset12.png')})
  const load=async(name,body)=>{
   await page.setInputFiles('#input12',{name,mimeType:'application/octet-stream',buffer:Buffer.from(body)})
   await page.waitForFunction(n=>!document.querySelector('#type12').disabled&&document.querySelector('#layers12 option:checked')?.textContent===n,name)
  }
  await load('lab-custom.gbr',report.removed)
  await page.selectOption('#type12','gtl')
  await page.click('#left10 summary')
  await page.fill('#suffix12','-custom.gbr')
  await page.click('#map12')
  await page.locator('#legend12').filter({hasText:/缺少 1(?!\d)/}).waitFor()
  const dl=page.waitForEvent('download')
  await page.click('#csv12')
  const csv=require('node:fs').readFileSync(await (await dl).path(),'utf8')
  assert.ok(csv.includes(report.lost[0]))
  assert.equal(await page.evaluate(()=>JSON.stringify(project)),report.start)
  await page.evaluate(()=>act('close'))
  await page.reload()
  await page.evaluate(()=>act('films'))
  await load('again-custom.gbr',report.copper)
  await page.locator('#legend12').filter({hasText:'相符 11'}).waitFor()
  assert.equal(await page.inputValue('#type12'),'gtl')
  await load('front.gto',report.silk)
  await page.locator('#legend12').filter({hasText:'涉及焊盘 1'}).waitFor()
  await load('lab-F_Paste.gbr',report.mask)
  await page.locator('#legend12').filter({hasText:'低于阈值 1'}).waitFor()
  await page.fill('#thick12','0')
  assert.ok(await page.locator('#csv12').isDisabled())
  await page.fill('#thick12','.12')
  await page.setViewportSize({width:360,height:740})
  assert.ok(await page.evaluate(()=>$('#modal').scrollWidth<=$('#modal').clientWidth+1))
  console.log('PASS 7 CAM files, 52 matched; shifted, lost, silk, stencil, mapping and CSV')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
