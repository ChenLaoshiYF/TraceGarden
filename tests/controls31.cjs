const assert=require('node:assert/strict'),path=require('path')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await b.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(require('url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 const shot=async name=>{if(process.argv[2])await p.screenshot({path:path.join(process.argv[2],name+'.png')})}
 const select=p.locator('#tools [data-do=select]'),wire=p.locator('#tools [data-do=wire]')
 assert.equal(await select.getAttribute('aria-pressed'),'true')
 assert.equal(await p.locator('#details .eSeries [aria-pressed=true]').count(),1)
 await shot('workspace31')
 await wire.hover()
 await p.waitForSelector('#tip31 kbd',{timeout:3000})
 assert.equal(await p.locator('#tip31 kbd').innerText(),'W')
 await p.keyboard.press('Escape')
 assert.ok(!await p.isVisible('#tip31'))
 await wire.click()
 assert.equal(await wire.getAttribute('aria-pressed'),'true')
 await select.focus()
 await p.keyboard.press('ArrowRight')
 assert.equal(await p.evaluate(()=>document.activeElement.dataset.do),'hand')
 await p.keyboard.press('End')
 assert.equal(await p.evaluate(()=>document.activeElement.dataset.do),'repeatWire')
 await select.click()
 await p.click('#rail10 [data-do=style10]')
 await p.mouse.move(900,510)
 await p.waitForFunction(()=>!document.body.classList.contains('themeSwap31'))
 await shot('light31')
 for(const width of [1280,1024,861,768,390,320]){
  await p.setViewportSize({width,height:780})
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const next=p.locator('#stage .next31')
  const needs=await p.locator('#tools').evaluate(e=>e.scrollWidth-e.clientWidth>2)
  if(needs){
   await next.waitFor({state:'visible',timeout:3000})
   await next.click({timeout:3000})
   assert.ok(await p.locator('#tools').evaluate(e=>e.scrollLeft>0))
   const back=p.locator('#stage .prev31')
   await back.click({timeout:3000})
  }
  if(width===390)await shot('mobile31')
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' overscroll')
 }
 assert.deepEqual(errors,[])
 console.log('PASS pointer, keyboard, hover, shortcuts, presets, toolbar overflow and six widths')
 }finally{await b.close()}
})()
