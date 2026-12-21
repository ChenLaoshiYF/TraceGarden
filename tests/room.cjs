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
  page.setDefaultTimeout(4000)
  const summary=await page.evaluate(async()=>{
   const q=blank('room'),b=q.board
   q.breadboard=false
   const at=(x,y,r=0)=>pos(b.x+x/.254,b.y+y/.254,r)
   const part=(id,x,y)=>({...template('led'),id,pcb:at(x,y),sch:at(x,y),bb:at(x,y)})
   const p=part('D1',40,40),other=part('D2',52,40),j=part('D3',70,42),k=part('D4',20,42)
   q.parts=[p,other,j,k]
   q.wires=[{id:'route',a:'D3:0',b:'D4:0',pcb:[at(40,42)],layer:1,color:'#329955',sch:[],bb:[]}]
   p.room11={...Room.cfg,heat:12,quiet:3,travel:14,radius:5,cable:3}
   const verify=()=>Room.run(q,pinPositions(q,'pcb')).issues.map(e=>e.message)
   const hot=verify()
   const crosses=Engine.check(q,pinPositions(q,'pcb')).filter(e=>e.message.includes('晶振')).length
   p.pcb.r=90
   const rotated=verify()
   other.pcb=at(38,60)
   const bend=verify()
   p.room11.turn=0
   const flip=verify()
   const clone=JSON.parse(JSON.stringify(q))
   clone.parts[0].room11.cable=30
   let refused=false
   try{validate(clone)}catch(e){refused=e.message.includes('半径')}
   const source=EXAMPLES.find(([n])=>n.endsWith('/simple_led.fzz'))
   const fzz=new File([Uint8Array.from(atob(source[1]),c=>c.charCodeAt(0))],'simple_led.fzz')
   const board=(await Fritzing.read(fzz)).project
   board.breadboard=false
   replace(Engineering.repair(validate(board)).copy,'LED1')
   changeView('pcb')
   await act('room11')
   return {hot,crosses,rotated,bend,flip,refused}
  })
  const has=(a,m)=>a.some(t=>t.includes(m))
  assert.ok(has(summary.hot,'散热')&&has(summary.hot,'插拔')&&summary.crosses,JSON.stringify(summary))
  assert.ok(!has(summary.rotated,'插拔'))
  assert.ok(has(summary.bend,'线束')&&!has(summary.flip,'线束'),JSON.stringify(summary))
  assert.ok(summary.refused)
  await page.fill('#r-z','11')
  await page.fill('#r-heat','3')
  const tab=k=>page.click('[data-room11='+k+']')
  await tab('plug')
  await page.fill('#r-travel','7')
  await page.fill('#r-cable','3')
  assert.ok(await page.locator('#apply11').isDisabled())
  await page.fill('#r-radius','6')
  assert.ok(!await page.locator('#apply11').isDisabled())
  await tab('light')
  await page.check('#r-lens')
  await page.fill('#r-x','3')
  assert.match(await page.innerText('#errors11'),/光轴/)
  await page.click('#align11')
  assert.doesNotMatch(await page.innerText('#errors11'),/光轴/)
  await page.click('#apply11')
  await page.evaluate(()=>act('room11'))
  await tab('height')
  await page.check('#r-cap')
  await page.fill('#r-cw','44')
  assert.ok(await page.locator('#apply11').isDisabled())
  await page.fill('#r-cw','40.64')
  assert.match(await page.innerText('#errors11'),/3.000 mm/)
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'room11.png')})
  await page.click('#apply11')
  const state=await page.evaluate(async()=>{
   const trial=validate(JSON.parse(JSON.stringify(project)))
   const c=conductive(trial),p=pinPositions(c,'pcb')
   const result=Room.run(c,p)
   const conflict=await Fab.write(c,p,true).then(()=>'',e=>e.message)
   const led=c.parts.find(t=>t.id==='LED1')
   led.pcb.x+=1
   return {missing:result.missing,conflict,shift:Room.run(c,p).issues.map(e=>e.message),check:problems.map(e=>e.message)}
  })
  assert.ok(state.missing>0)
  assert.ok(has(state.shift,'光轴')&&has(state.check,'超出限制')&&state.conflict,JSON.stringify(state))
  await page.evaluate(()=>act('undo'))
  assert.ok(await page.evaluate(()=>!project.board.cap11&&component().room11.lens))
  await page.evaluate(()=>act('room11'))
  await page.click('#delete11')
  assert.ok(await page.evaluate(()=>!component().room11))
  console.log('PASS imported LED assembly, rotation, heat, height, crystal, harness, optical datum, undo')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
