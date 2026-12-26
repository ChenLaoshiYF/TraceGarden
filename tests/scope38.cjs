'use strict'
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const q=JSON.parse(fs.readFileSync(path.join(__dirname,'../examples/duplex32.tgarden')))
const url=pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href
const {chromium}=require('playwright')
const close=(x,y,tol=1e-10)=>assert.ok(Math.abs(x-y)<tol,x+' != '+y)
async function check(b,touch){
 const errors=[],page=await b.newPage({offline:true,hasTouch:touch,acceptDownloads:true,viewport:touch?{width:390,height:844}:{width:1440,height:900}})
 page.setDefaultTimeout(7000)
 page.on('pageerror',e=>errors.push(e.message))
 const hit=async sel=>touch?page.locator(sel).tap():page.locator(sel).click()
 const snap=async name=>{if(process.argv[2]){
  fs.mkdirSync(process.argv[2],{recursive:true})
  await page.screenshot({path:path.join(process.argv[2],(touch?'phone-':'desktop-')+name+'.png')})
 }}
 try{
  await page.goto(url)
  const {data,synthetic,invalid}=await page.evaluate(async q=>{
   await Engine.ready
   const invalid=[]
   for(const [xs,hz] of [[[[1],[2]],0],[[[1],[2,3]],400],[[[1],[Infinity]],1],[[[1]],400]]){
    try{Engine.waveform(xs,hz)}catch(e){invalid.push(e.message)}
   }
   const synthetic=Engine.waveform(Array.from({length:128},(_,i)=>[
    3*Math.sin(2*Math.PI*i/16)-2,i===28?null:12,null,0,i<10?0:5
   ]),8000)
   replace(q)
   const body=btoa(JSON.stringify({name:'tg_run',args:{}}))
   await Live32.submit('sample-38',body)
   const data=JSON.parse(Live32.take('sample-38'))
   if(data.error)throw Error(data.error)
   await Lab32.scope()
   return {data,synthetic,invalid}
  },q)
  assert.equal(invalid.length,4)
  close(synthetic[0].mean,-2);close(synthetic[0].frequencyHz,500)
  close(synthetic[0].rms,Math.sqrt(8.5));close(synthetic[0].peakToPeak,6)
  assert.equal(synthetic[1].valid,127)
  assert.equal(synthetic[2].rms,null)
  assert.ok(synthetic.slice(1).every(c=>c.frequencyHz===null))
  assert.equal(data.channels.length,10)
  for(const [i,ch] of data.channels.entries()){
   const x=data.samples.map(r=>r[i])
   close(ch.max,Math.max(...x));close(ch.min,Math.min(...x))
   close(ch.peakToPeak,ch.max-ch.min)
   close(ch.mean,x.reduce((a,v)=>a+v,0)/512)
   close(ch.rms,Math.sqrt(x.reduce((a,v)=>a+v*v,0)/512))
   assert.ok(ch.frequencyHz>0&&ch.risingEdges>=2,ch.name)
   assert.ok(ch.highFraction>0&&ch.highFraction<1)
  }
  const pane=page.locator('#scope32 canvas')
  await page.locator('#time38[data-range="0-511"]').waitFor()
  const box=await pane.boundingBox()
  const columns=box.width>630?2:1
  const w=box.width/columns,offset=w>365?123:67
  const mark=async (frac,col)=>{
   const x=box.x+col*w+offset+frac*(w-offset-76)
   if(touch)await page.touchscreen.tap(x,box.y+8)
   else await page.mouse.click(x,box.y+8)
  }
  // Include BOTH desktop lanes. A stale fixed 67px inset used to shift
  // the left edge by roughly 50 samples on a wide screen.
  await mark(0,0);await mark(.75,columns-1)
  const [a,d]=await page.locator('#time38').evaluate(el=>el.dataset.cursor.split(',').map(Number))
  assert.ok(a<=1&&Math.abs(d-383)<=3,[a,d])
  await snap('cursors')
  await hit('#plus38')
  const span=await page.locator('#time38').evaluate(el=>el.dataset.range.split('-').map(Number))
  assert.equal(span[1]-span[0],255)
  await hit('#minus38')
  assert.equal(await page.locator('#time38').getAttribute('data-range'),'0-511')
  await hit('#warn32')
  assert.equal(await page.locator('#meter38 tbody tr').count(),10)
  assert.ok((await page.locator('#meter38 p').first().textContent()).includes('Δt'))
  const table=await page.locator('#meter38 table').evaluate(t=>{
   const pos=[...t.tHead.rows[0].cells].findIndex(c=>c.textContent==='B − A')
   return {height:Math.max(...[...t.rows].map(r=>r.offsetHeight)),visible:Math.floor(t.parentElement.clientHeight/t.rows[1].offsetHeight),
     delta:[...t.tBodies[0].rows].map(r=>parseFloat(r.cells[pos].textContent))}
  })
  assert.ok(table.height<=40&&table.visible>=7,JSON.stringify(table))
  const delta=table.delta
  delta.forEach((n,i)=>close(n,data.samples[d][i]-data.samples[a][i],.0001))
  await snap('table')
  const dl=page.waitForEvent('download')
  await hit('#export38')
  const download=await dl
  assert.equal(download.suggestedFilename(),'trace-512-samples.csv')
  const rows=fs.readFileSync(await download.path(),'utf8').trim().split(/\r?\n/)
  assert.equal(rows.length,513)
  assert.ok(rows[0].includes('time_s')&&rows[0].includes('D2 [A]'))
  for(let i=0;i<512;i++){
   const v=rows[i+1].split(',').map(Number)
   assert.equal(v[0],i+1);close(v[1],(i+1)/1e6,1e-15)
   assert.deepEqual(v.slice(2),data.samples[i])
  }
  await page.keyboard.press('Escape')
  await hit('#clear38')
  if(!touch){
   await pane.focus()
   for(const key of ['Home','Space','Shift+ArrowRight','Space'])await page.keyboard.press(key)
   assert.equal(await page.locator('#time38').getAttribute('data-cursor'),'0,10,')
  }
  assert.deepEqual(errors,[])
  console.log('PASS',touch?'touch':'mouse','A/B',a,d,'MCP and CSV 5120/5120. Per-channel metrics and zoom OK')
 }catch(e){await snap('scope-error');throw e}
 finally{await page.close()}
}
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(String(e.stack).slice(0,1036));process.exitCode=1})
