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
  await page.evaluate(async()=>{
   await openDemo(EXAMPLES.findIndex(([n])=>n.endsWith('/simple_led.fzz')))
   changeView('pcb')
   let info={hosts:['127.0.0.1','192.168.0.1'],url:''}
   window.events13=[]
   window.traceFiles={cast:async(host,blob)=>{
    window.events13.push([host||'status',blob?.type||''])
    if(blob)info={...info,url:'http://127.0.0.1:5757/test/',until:new Date(Date.now()+600000).toISOString()}
    if(host==='stop')info.url=''
    return info
   }}
   await CastView.open()
  })
  assert.equal(await page.inputValue('#host13'),'127.0.0.1')
  assert.equal(await page.isDisabled('#castStop13'),true)
  await page.click('#castStart13')
  await page.waitForSelector('#share13 svg')
  await page.evaluate(()=>$('#modal').close())
  await page.click('#onAir13')
  assert.equal(await page.textContent('#castStart13'),'更新为此图')
  await page.click('#castStart13')
  await page.click('#castStop13')
  assert.deepEqual(await page.evaluate(()=>window.events13),[['status',''],['127.0.0.1','image/png'],['status',''],['update','image/png'],['stop','']])
  assert.equal(await page.locator('#onAir13').count(),0)
  console.log('Presentation defaults to loopback; update requires explicit click; status persists through panel close; stop removes indicator')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
