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
  const check=await page.evaluate(async()=>{
   const F=Fixture,m=F.defaults,b={x:20,y:30,w:160,h:130,mount11:m}
   const fail=fn=>{try{fn()}catch(e){return true}throw Error('expected rejection of '+String(fn))}
   const d=F.drawing(b)
   const inch='0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n1\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nLWPOLYLINE\n90\n4\n70\n1\n10\n-3\n20\n-1\n10\n-1\n20\n-1\n10\n-1\n20\n0\n10\n-3\n20\n0\n0\nENDSEC\n0\nEOF\n'
   for(const sample of [inch.replace('\n90\n','\n42\n1\n90\n'),inch.replace('70\n1\n10','70\n0\n10'),inch.replace('20\n-1','20\n1'),inch.replace('70\n1','70\n0'),d.replace('EOF',''),d.replace('11\r\n40.64','11\r\n40.63'),F.drawing(b,'panel')])fail(()=>F.read(sample))
   for(const options of [{dx:1},{nx:0},{ny:9},{dy:Infinity},{boss:2},{bore:.01},{nx:1.5}])fail(()=>F.holes({...b,mount11:{...m,...options}}))
   const s=F.sheet(b,{...F.stock,slot:0,rail:0})
   const center=F.holes({...b,mount11:{...m,nx:1,ny:1}})[0]
   for(const [kind,count] of [['outline',4],['panel',38],['jig',12]]){
    const file=F.drawing(b,kind)
    if(file.split('\r\nAcDbEntity\r\n').length!==count+1)throw Error('DXF entity count '+kind)
    if(kind==='jig'&&(!file.includes('POCKET')||!file.includes('FIXTURE')||file.split('NPTH').length!==5))throw Error('fixture layers')
   }
   fail(()=>F.drawing(b,'invalid'))
   const edge=F.read(d)
   const sample=EXAMPLES.find(([p])=>p.endsWith('/simple_led.fzz'))
   const {project:q}=await Fritzing.read(new File([Uint8Array.from(atob(sample[1]),c=>c.charCodeAt(0))],'simple_led.fzz'))
   q.breadboard=false
   const r=Engineering.repair(validate(q)).copy
   const a=Copper.context(r),v=Copper.alternatives(a,'w1').find(o=>o.vias?.length===2).out
   const c=conductive(v),p=pinPositions(c,'pcb')
   const t=F.point(c.board,p['VIA2:0'])
   c.board.mount11={...F.defaults,dx:F.dims(c.board).w-t.x,dy:Fixture.dims(c.board).h-t.y}
   const errs=Engine.check(c,p)
   let blocked=false
   try{await Fab.write(c,p,true)}catch(e){blocked=e.message.includes('螺柱')}
   delete c.board.mount11
   replace(v);changeView('pcb')
   return {edge,inch:F.read(inch),center,cuts:s.cuts.length,errs:errs.map(e=>e.message),blocked}
  })
  assert.deepEqual(check.edge,{w:40.64,h:33.02,ignored:0})
  assert.deepEqual(check.inch,{w:50.8,h:25.4,ignored:0})
  assert.equal(check.center.x,20.32)
  assert.equal(check.cuts,3)
  assert.ok(check.errs.some(t=>t.includes('VIA2')&&t.includes('焊盘')),JSON.stringify(check))
  assert.ok(check.errs.some(t=>t.includes('走线')))
  assert.ok(check.blocked)
  await page.evaluate(()=>act('mechanical'))
  await page.check('#use11')
  const state=()=>page.locator('#apply11').isDisabled()
  assert.equal(await state(),false,await page.innerText('#notice11'))
  await page.fill('#f11-dx','2')
  assert.equal(await state(),true)
  await page.fill('#f11-dx','5')
  await page.fill('#f11-w','8')
  assert.equal(await state(),true)
  await page.fill('#f11-w','40.64')
  for(const tab of ['board','panel','jig']){
   await page.click('[data-tool11='+tab+']')
   assert.equal(await state(),false,await page.innerText('#notice11'))
   assert.equal(await page.locator('#dxf11').isDisabled(),false)
   if(process.env.SHOTS){
    const dir=process.env.SHOTS
    await page.screenshot({path:path.join(dir,tab+'11.png')})
    const event=page.waitForEvent('download')
    await page.click('#dxf11')
    await (await event).saveAs(path.join(dir,tab+'11.dxf'))
   }
  }
  await page.click('#apply11')
  const after=await page.evaluate(async()=>{
   const obj=validate(JSON.parse(JSON.stringify(project)))
   const pins=pinPositions(computed,'pcb')
   const zip=await Fab.write(computed,pins,true)
   return {holes:Fixture.holes(obj.board).length,issues:Engine.check(computed,pins).length,zip:encodeBytes(await zip.arrayBuffer())}
  })
  assert.equal(after.holes,4)
  assert.equal(after.issues,0)
  if(process.env.SHOTS)require('node:fs').writeFileSync(path.join(process.env.SHOTS,'CAM11.zip'),Buffer.from(after.zip,'base64'))
  await page.evaluate(()=>act('undo'))
  assert.equal(await page.evaluate(()=>!!project.board.mount11),false)
  await page.evaluate(()=>act('redo'))
  assert.equal(await page.evaluate(()=>!!project.board.mount11),true)
  await page.setViewportSize({width:360,height:740})
  await page.evaluate(()=>importFile(new File([Fixture.drawing({...project.board,w:208})],'outline.dxf')))
  assert.equal(await page.inputValue('#f11-w'),'52.832')
  assert.ok(await page.evaluate(()=>$('#modal').scrollWidth<=$('#modal').clientWidth+1))
  await page.click('#apply11')
  assert.equal(await page.evaluate(()=>Fixture.holes(project.board)[1].x),47.832)
  console.log('PASS rectangular DXF, inch, NC drill, clearance, panel, jig, undo, mobile import')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
