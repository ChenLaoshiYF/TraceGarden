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
  // Older Android WebViews throw on re-entry while the same dialog is open.
  await page.evaluate(()=>{
   const d=$('#modal'),open=d.showModal
   d.showModal=function(){
    if(this.open)throw Error('second showModal')
    open.call(this)
   }
  })
  page.setDefaultTimeout(3500)
  const corners=()=>page.evaluate(()=>[[240,95],[610,315]].map(([x,y],i)=>{
   const pt=new DOMPoint(x,y).matrixTransform(canvas.getScreenCTM())
   return {x:Math.round(pt.x),y:Math.round(pt.y),id:i+1}
  }))
  await page.evaluate(()=>{replace(demo(2));changeView('sch')})
  const [left,right]=await corners()
  await page.keyboard.press('b')
  await page.mouse.move(left.x,left.y)
  await page.mouse.down()
  await page.mouse.move(right.x,right.y,{steps:9})
  await page.mouse.up()
  await page.waitForSelector('#saveUnit9',{timeout:2000})
  await page.fill('#unitName9','Divider 1k/2k')
  await page.click('#saveUnit9')
  await page.click('[data-unit9="0"]')
  assert.equal(await page.innerText('#problem9'),'')
  assert.match(await page.innerText('#content'),/R1:0、R2:1/)
  await page.fill('#count9','2')
  await page.click('#add9')
  const read=()=>page.evaluate(()=>[project.parts.length,project.wires.length,analysis.pinNet,project.wires.slice(3).every(w=>w.unrouted&&!w.pcb.length)])
  const [parts,wires,net,unrouted]=await read()
  assert.deepEqual([parts,wires,unrouted],[7,5,true])
  assert.equal(net['CH1_R1:1'],net['CH1_R2:0'])
  assert.equal(new Set([net['R1:1'],net['CH1_R1:1'],net['CH2_R1:1']]).size,3)
  await page.evaluate(()=>act('modules'))
  await page.click('[data-unit9="0"]')
  await page.click('#add9')
  assert.match(await page.innerText('#problem9'),/冲突/)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+z')
  assert.equal((await read())[0],3)
  await page.keyboard.press('Control+y')
  assert.equal((await read())[0],7)
  await page.reload()
  assert.equal((await read())[0],7)
  const checks=await page.evaluate(()=>{
   const p=demo(2)
   p.parts.push({...template('ground'),id:'G1',bb:pos(300,300),sch:pos(300,300),pcb:pos(300,300)})
   const isolated=Modules.collect(p,new Set(['G1'])).circuit
   const g=Modules.expand(p,isolated,'AMP',1,2).out
   const bypin=Engine.analyze(conductive(g)).pinNet
   const trans=demo(2)
   trans.wires[1].a='BT1:0'
   const crop=Modules.collect(trans,new Set(['R1','R2'])).circuit
   const via=Engine.analyze(conductive(crop)).pinNet
   const limit=Modules.expand(demo(2),crop,'X',0,32)
   return [new Set(['G1','AMP1_G1','AMP2_G1'].map(id=>bypin[id+':0'])).size,via['R1:0']===via['R2:0'],limit.created.length]
  })
  assert.deepEqual(checks,[3,true,64])
  await page.setViewportSize({width:1024,height:768})
  await page.evaluate(()=>{replace(demo(2));changeView('sch');return act('boxSelect')})
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
  const pts=await corners()
  const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  await send('touchStart',pts.slice(0,1))
  await send('touchStart',pts)
  await send('touchEnd',[])
  await page.waitForSelector('#repeat9',{timeout:2000})
  assert.match(await page.innerText('#modal h2'),/2 个元件/)
  await page.click('#repeat9')
  await page.fill('#first9','7')
  await page.click('#add9')
  assert.ok((await read())[2]['CH7_R2:0'])
  console.log('PASS module reuse, boundary pins, net bijection, isolated GND, implicit transit, undo, redo, reload, 32 channels, two-touch review')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
