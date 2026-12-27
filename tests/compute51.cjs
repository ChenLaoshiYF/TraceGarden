'use strict'
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const url=pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href
const {chromium}=require('playwright')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await browser.newPage({offline:true,hasTouch:true,viewport:{width:1200,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message.slice(0,180)))
  page.setDefaultTimeout(12000)
  await page.goto(url)
  const stats=await page.evaluate(async()=>{
   await Engine.ready
   const checks=[]
   const check=(k,condition)=>{if(!condition)throw Error(k);checks.push(k)}
   const measured=await Compute51.bench()
   const n=4096,hz=8192
   const noise=Array.from({length:n},(_,i)=>Math.sin(i*1.345+(i%51)*.37)*Math.cos(i*.0187))
   const samples=Array.from({length:n},(_,i)=>[noise[i],-(noise[i-7]||0),Math.sin(2*Math.PI*100*i/hz)*.375+2,1,i===1?null:3])
   const channels=['A','B','sine','DC','NC'].map(name=>({name,unit:'V'}))
   const data={hz,samples,channels}
   const r=await Compute51.analyze(data,{backend:'cpu',channel:0,radius:32})
   check('lags',r.lags[0].lag===0&&r.lags[1].lag===7&&r.lags[1].coefficient<-.99)
   check('skips',r.skipped[0].reason==='直流常量'&&r.skipped[1].reason==='缺样')
   const fft=(await Compute51.analyze(data,{channel:2})).spectrum
   check('FFT',fft.peaks[0].hz===100&&Math.abs(fft.peaks[0].amplitude-.375)<1e-8&&Math.abs(fft.mean-2)<1e-8)
   const linear=Compute51.fft(samples.slice(0,4000).map(t=>t[2]),hz,'rect')
   check('padded',linear.size===4096&&linear.df===2)
   const fixed=await Compute51.analyze(data,{channel:3})
   check('constant',fixed.lags.length===0&&fixed.spectrum.peaks.length===0)
   for(const params of [{channel:4},{channel:7},{radius:999},{window:'unsupported'}]){
    let reject=false
    try{await Compute51.analyze(data,params)}catch{reject=true}
    check('reject '+JSON.stringify(params),reject)
   }
   const gpu=await Compute51.analyze(data,{backend:'gpu',channel:0,radius:32})
   const neural=await Compute51.analyze(data,{backend:'npu',channel:0,radius:32})
   for(const alt of [gpu,neural]){
    check('verified '+alt.requested,alt.lags.every((t,i)=>t.lag===r.lags[i].lag&&Math.abs(t.coefficient-r.lags[i].coefficient)<.0001))
    check('fallback '+alt.requested,alt.backend===alt.requested||alt.backend==='cpu'&&!!alt.warning)
   }
   if(measured.measurements[1].ok)check('WebGL readback',gpu.backend==='gpu')
   const large=Array.from({length:32768},(_,i)=>Array.from({length:20},(_,k)=>i===99&&k===4?null:i===650&&k===7?10:((i+k)%2)))
   const stats=Engine.waveform(large,1000)
   check('large samples',stats.length===20&&stats[7].max===10&&stats[4].valid===32767&&stats[19].mean===.5)
   const gaps=Scope38.envelope(large,4,0,32767,250),peaks=Scope38.envelope(large,7,0,32767,250)
   check('gap',gaps.includes(-1)&&gaps.length<1200)
   check('one point pulse',peaks.includes(650)&&peaks.length<1200&&peaks.every((k,i)=>!i||peaks[i-1]<k))
   const block=large.map(t=>t[3])
   const last=Compute51.normalized(block)
   const many=Engine.correlate(Array(20).fill(last),last,64)
   check('32768 x 20',many.length===129*20&&Math.abs(many[64]-1)<1e-9&&Math.abs(many.at(-65)-1)<1e-9)
   const q=structuredClone(DUPLEX32)
   replace(q)
   const original=JSON.stringify(project)
   await Live32.submit('trace',btoa(JSON.stringify({name:'tg_run',args:{spectrum:true,summaryOnly:true,channel:0,backend:'cpu'}})))
   const report=JSON.parse(Live32.take('trace'))
   check('MCP compact '+(report.error||''),!report.samples&&report.analysis?.spectrum?.size>0&&original===JSON.stringify(project))
   const info=await Lab32.scope()
   check('scope opened',info.ticks===q.lab32.ticks)
   return {checks,measured,lag:r.lags[1],graphics:gpu.backend,neural:neural.backend}
  })
  console.log('analysis',stats.checks.length,JSON.stringify(stats.measured))
  await page.locator('#warn32').tap()
  await page.locator('#spectrumOpen51').tap()
  await page.waitForFunction(()=>!$('#exportFFT51').disabled)
  await page.locator('#fft51').tap()
  await page.keyboard.press('Home')
  const home=await page.locator('#cursor51').textContent()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowRight')
  await page.locator('#fft51').press('End')
  assert.notEqual(home,await page.locator('#cursor51').textContent())
  for(const [width,height] of [[1300,890],[360,740],[830,390]]){
   await page.setViewportSize({width,height})
   await page.waitForFunction(()=>Math.abs($('#fft51').width-$('#fft51').clientWidth*devicePixelRatio)<2)
   assert(await page.evaluate(()=>['#modal','#content','#spectrum51'].every(k=>$(k).scrollWidth<=$(k).clientWidth+2)))
   if(process.argv[2])await page.screenshot({path:path.join(process.argv[2],'fft'+width+'.png')})
  }
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#exportFFT51').tap()])
  const file=fs.readFileSync(await download.path(),'utf8')
  assert.match(file,/^frequency_hz,amplitude_/)
  assert(file.split('\r\n').length>=258)
  await page.evaluate(()=>{$('#modal').close();Settings40.open('code')})
  await page.locator('#computeBackend51').selectOption('cpu')
  assert.equal(await page.evaluate(()=>Compute51.prefs()),'cpu')
  await page.locator('#computeProbe51').tap()
  await page.waitForFunction(()=>!$('#computeProbe51').disabled)
  assert.match(await page.locator('#computeStatus51').textContent(),/Rust/)
  assert.deepEqual(errors,[])
  if(process.argv[2])fs.writeFileSync(path.join(process.argv[2],'compute51.json'),JSON.stringify(stats,null,2))
  console.log('spectrum: reference, cursor, CSV, 3 viewports and backend selection verified')
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,650));process.exitCode=1})
