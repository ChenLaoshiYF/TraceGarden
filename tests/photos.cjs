const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await b.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  const out=await page.evaluate(async()=>{
   await openDemo(EXAMPLES.findIndex(([n])=>n.endsWith('/simple_led.fzz')))
   changeView('pcb')
   const im=await Assembly.photo(new File([await pngBlob()],'sample.png',{type:'image/png'}))
   const before=Assembly.canvas(450,300),after=Assembly.canvas(300,450),done=Assembly.canvas(450,300)
   before.getContext('2d').drawImage(im,0,0,450,300)
   const g=after.getContext('2d');g.translate(300,0);g.rotate(Math.PI/2);g.drawImage(before,0,0)
   const A=[{x:20,y:10},{x:420,y:280}],B=[{x:290,y:20},{x:20,y:420}]
   const t=Photos.solve(A,B);Photos.blend(done,before,after,t,1,'diff')
   const d=done.getContext('2d').getImageData(0,0,450,300).data
   let delta=0,rejected=0
   for(let i=0;i<d.length;i+=4)delta+=d[i]+d[i+1]+d[i+2]
   const b=project.board,tl={x:16,y:32},tr={x:390,y:14},bl={x:18,y:241}
   const m=Photos.board(b,[tl,tr,bl]),pt=Photos.map(m,{x:b.x+b.w,y:b.y+b.h})
   for(const fn of [()=>Photos.solve(A,[tl,tl]),()=>Photos.board(b,[tl,bl,tr]),()=>Photos.board(b,[tl,tl,tl])]){
    try{fn()}catch{rejected++}
   }
   return {delta,pt,rejected,base:before.toDataURL(),turn:after.toDataURL()}
  })
  assert.ok(out.delta<300,out.delta);assert.equal(out.rejected,3)
  assert.ok(Math.hypot(out.pt.x-392,out.pt.y-223)<1e-6)
  async function photo(data,name,points){
   const pending=page.waitForEvent('filechooser')
   await page.click('#loadPhoto13')
   await (await pending).setFiles({name,mimeType:'image/png',buffer:Buffer.from(data.split(',')[1],'base64')})
   await page.waitForSelector('#image13:visible')
   for(const [x,y] of points)await page.locator('#image13').click({position:{x,y}})
  }
  await page.evaluate(()=>Photos.open())
  await photo(out.base,'before.png',[[20,10],[420,280]])
  await photo(out.turn,'after.png',[[238,18],[18,350]])
  assert.equal(await page.isEnabled('#exportPhoto13'),true)
  await page.selectOption('#compare13','diff')
  const got=page.waitForEvent('download')
  await page.click('#exportPhoto13');assert.equal((await got).suggestedFilename(),'repair.png')
  await page.evaluate(()=>Photos.open(true))
  await photo(out.base,'orientation.png',[[12,16],[394,15],[21,211]])
  await page.selectOption('#orient13','R1')
  assert.match(await page.textContent('#notice11'),/R1/)
  if(process.env.CAPTURE_DIR)await page.screenshot({path:path.resolve(process.env.CAPTURE_DIR,'photos13.png')})
  // Use known synthetic pixels. The Edge fake device may disappear after its first stop().
  await page.evaluate(()=>{
   const source=Assembly.canvas(640,480),g=source.getContext('2d')
   window.synthCount=0
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async o=>{
    if(o.audio!==false||!o.video)throw Error('Unexpected microphone or no video')
    if(++window.synthCount===2)throw new DOMException('driver stop','NotReadableError')
    const s=source.captureStream(20)
    setTimeout(()=>{g.fillStyle='#0dbe8b';g.fillRect(0,0,640,480)},80)
    return s
   }})
  })
  await page.click('#back13');assert.equal(await page.isEnabled('#exportPhoto13'),false)
  await page.click('#capture13')
  await page.waitForFunction(()=>$('#live13').videoWidth>0&&$('#live13').readyState>=2,null,{timeout:22000}).catch(async e=>{throw Error((await page.textContent('#notice11'))+' '+e.message)})
  await page.evaluate(()=>{window.tr=$('#live13').srcObject.getVideoTracks()[0]})
  await page.click('#capture13')
  assert.equal(await page.evaluate(()=>window.tr.readyState),'ended')
  await page.click('#capture13')
  await page.waitForFunction(()=>$('#live13').videoWidth>0&&$('#live13').readyState>=2,null,{timeout:22000}).catch(async e=>{throw Error((await page.textContent('#notice11'))+' '+e.message)})
  await page.evaluate(()=>{window.tr=$('#live13').srcObject.getVideoTracks()[0];$('#modal').close()})
  assert.equal(await page.evaluate(()=>window.tr.readyState),'ended')
  assert.equal(await page.evaluate(()=>window.synthCount),3)
  console.log('simple_led: rotated pixel error='+out.delta+', registration, overlay, invalid anchors, export, synthetic camera release x2')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
