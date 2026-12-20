const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const path=require('node:path')
async function run(){
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await b.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(4000)
  await p.goto(pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  await p.click('[data-view=pcb]')
  await p.click('[data-do=compare]')
  assert.equal(await p.locator('.pair svg').count(),2)
  await p.click('#modal [data-do=close]')
  assert.equal(await p.locator('#edgeReadout span').count(),4)
  const original=await p.evaluate(()=>exportArt())
  await p.uncheck('[data-visible="0"]')
  assert.equal(await p.locator('.wirehit').count(),0)
  assert.equal(await p.evaluate(()=>exportArt()),original)
  assert.equal(await p.evaluate(()=>netLayer),1)
  await p.click('[data-copper="0"]')
  assert.equal(await p.locator('.wirehit').count(),7)
  await p.selectOption('#gridSize','2.5')
  assert.equal(await p.evaluate(()=>snap({x:2.4,y:2.4}).x),2.5)
  const meter=await p.locator('#edgeReadout').innerText()
  for(const [key,value] of [['x','21.5'],['y','12.7']]){
   await p.fill('[data-field='+key+']',value)
   await p.press('[data-field='+key+']','Enter')
   await p.locator('[data-field='+key+']').blur()
  }
  const xy=await p.evaluate(()=>[(component().pcb.x-project.board.x)*.254,(project.board.y+project.board.h-component().pcb.y)*.254])
  assert.ok(Math.abs(xy[0]-21.5)<1e-6 && Math.abs(xy[1]-12.7)<1e-6,JSON.stringify(xy))
  assert.notEqual(await p.locator('#edgeReadout').innerText(),meter)
  for(const width of [320,390,768,900,1024,1100,1366,1920]){
   await p.setViewportSize({width,height:800})
   const layout=await p.evaluate(()=>['header','#ribbon','footer'].map(s=>[s,document.querySelector(s).scrollWidth-document.querySelector(s).clientWidth]))
   assert.ok(layout.every(([s,x])=>x<=1),width+JSON.stringify(layout))
   assert.equal(await p.locator('#quickRoute').isVisible(),width<=860)
   console.log(width,'px OK')
  }
  assert.deepEqual(errors,[])
  console.log('PASS layer isolation, CAM units, grid, margin gauge, package comparison and responsive controls')
 }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
