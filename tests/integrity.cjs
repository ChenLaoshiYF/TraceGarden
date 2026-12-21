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
  const summary=await page.evaluate(async()=>{
   await act('example10')
   const q=project,p=pinPositions(q,'pcb')
   const init=Integrity.loop(q,p,'D1','D2')
   const flip=JSON.parse(JSON.stringify(q))
   ;[flip.wires[0].a,flip.wires[0].b]=[flip.wires[0].b,flip.wires[0].a]
   const swapped=Integrity.loop(flip,p,'D1','D2')
   flip.wires[0].pcb=[{x:230,y:200}]
   let crossed=false
   try{Integrity.loop(flip,p,'D1','D2')}catch(e){crossed=e.message.includes('交叉')}
   const flex=Integrity.flex(.2,9.9,1,90)
   await act('integrity')
   return {init:init.area,swapped:swapped.area,crossed,flex}
  })
  assert.ok(Math.abs(summary.init-66.04*7.62)<1e-7)
  assert.ok(Math.abs(summary.init-summary.swapped)<1e-7&&summary.crossed)
  assert.equal(summary.flex.min,9.9)
  assert.ok(summary.flex.pass&&Math.abs(summary.flex.arc-5*Math.PI)<1e-7)
  const status=()=>page.innerText('#notice11')
  assert.match(await status(),/跨分割 2/)
  await page.selectOption('#i-layer','0')
  assert.match(await status(),/跨分割 0/)
  await page.selectOption('#i-layer','1')
  await page.fill('#i-at','0')
  assert.ok(await page.locator('#apply11').isDisabled())
  await page.fill('#i-at','40')
  await page.click('#apply11')
  assert.equal(await page.evaluate(()=>problems.filter(i=>i.message.includes('跨过')).length),2)
  await page.evaluate(()=>act('loop12'))
  await page.click('#apply11')
  await page.evaluate(async()=>{
   commit(()=>{project.wires[0].pcb=[{x:150,y:100},{x:310,y:100}]})
   await act('loop12')
  })
  assert.match(await page.innerText('#result12'),/变化 53.85%/)
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'loop12.png')})
  await page.click('[data-int12=flex]')
  assert.match(await status(),/超过/)
  await page.fill('#i-r','12')
  assert.match(await status(),/未超出/)
  await page.click('[data-int12=split]')
  await page.click('#clear12')
  assert.ok(await page.evaluate(()=>!project.board.split12&&!!project.board.loop12))
  console.log('PASS reference split, side, loop area, crossing, reversal, baseline, bend strain')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
