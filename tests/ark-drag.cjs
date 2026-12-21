const {chromium}=require('playwright'),path=require('path'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:740}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{window.TracePicker={}})
  await page.goto(require('url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  const count=()=>page.evaluate(()=>project.parts.length)
  const tile=page.locator('#catalog [data-add]').first()
  const pt=await tile.boundingBox()
  const start=async()=>{
   await page.mouse.move(pt.x+30,pt.y+35)
   await page.mouse.down()
   await page.mouse.move(855,605,{steps:12})
  }
  for(const view of ['bb','sch','pcb']){
   await page.evaluate(v=>{replace(demo(1),'D1');changeView(v)},view)
   await start();await page.mouse.up()
   assert.equal(await count(),7,view)
   const d=await page.evaluate(()=>{
    const p=component(),q=snap(clientPt({clientX:855,clientY:605}),p)
    return Math.hypot(p[view].x-q.x,p[view].y-q.y)
   })
   assert.ok(d<0.01,view+' placement')
   await page.keyboard.press('Control+z')
   assert.equal(await count(),6)
   await start();await page.keyboard.press('Escape');await page.mouse.up()
   assert.equal(await count(),6)
   await start();await page.mouse.move(1150,290);await page.mouse.up()
   assert.equal(await count(),6)
   await tile.click()
   assert.equal(await count(),7)
  }
  assert.deepEqual(errors,[])
  console.log('PASS ArkWeb mouse placement, undo, escape, outside drop and click in three views')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
