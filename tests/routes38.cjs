// Exercise the real editor, including the Web Worker running the Rust kernel.
// The same two locked barriers are tested by the native router.
'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const url=pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href

function read(){
 const {stats,issues}=Route38.measure(project)
 const count=sel=>canvas.querySelectorAll(sel).length
 return {stats,issues,history:historyPast.length,board:JSON.stringify(project.board),
  json:JSON.stringify(project),locks:JSON.stringify(project.wires.slice(0,2)),parts:JSON.stringify(project.parts),
  sides:[count('[data-side38="0"]'),count('[data-side38="1"]')],vias:count('[data-via38]'),
  totals:Array.from(document.querySelectorAll('#layerdock .layerRow b'),e=>+e.textContent)}
}
async function guards(){
 const must=(x,s)=>{if(!x)throw Error(s)}
 const bad=async(func,key)=>{
  let why
  try{await func()}catch(e){why=e.message}
  must(why&&why.includes(key),'missing guard '+key+' / '+why)
 }
 const invoke=async(name,args={})=>{
  const body=btoa(unescape(encodeURIComponent(JSON.stringify({name,args}))))
  await Live32.submit('try38',body)
  return JSON.parse(Live32.take('try38'))
 }
 const start=JSON.stringify(project),snap=historyPast.length
 const frozen=JSON.stringify(project.wires.slice(0,2))
 const {rev}=await invoke('tg_state')
 const lockedOnly=await invoke('tg_drc',{previewRoute:true,drill:false})
 must(lockedOnly.error===undefined&&!lockedOnly.ok&&lockedOnly.remaining.join(',')==='W3'&&lockedOnly.after.vias===0,JSON.stringify(lockedOnly))
 const via=await invoke('tg_drc',{previewRoute:true,keep:true,passes:1})
 must(via.ok&&!via.applied&&via.after.vias===1&&via.after.open===0&&via.issues.length===0,JSON.stringify(via))
 must(via.routes.W3.pcb.some(b=>b.via38)&&via.prior.open===1,'preview missing path')
 must(JSON.stringify(project)===start&&historyPast.length===snap,'preview changed document')
 await bad(()=>Route38.plan(project,{passes:0}),'选项')
 await bad(()=>Route38.plan(project,{drill:1}),'选项')
 await bad(()=>Route38.plan(project,{arrange:true}),'固定')
 await bad(()=>Route38.plan(project,{keep:true,arrange:true}),'增量')
 const corrupt=JSON.parse(start);corrupt.wires[0].unrouted=true
 await bad(()=>Route38.plan(corrupt),'锁')
 const q=JSON.parse(start)
 q.wires[0].pcb=[{x:80,y:70,via38:'yes'}]
 await bad(()=>validate(q),'换层')
 q.wires[0].pcb=[{x:80,y:70,via38:true},{x:80,y:70}]
 await bad(()=>validate(q),'换层')
 const cancel=Route38.run()
 must(Route38.cancel(),'could not cancel')
 must((await cancel).canceled&&!Route38.active&&!document.querySelector('#job38'),'job after cancellation')
 must(JSON.stringify(project)===start&&historyPast.length===snap,'cancellation edited')
 const pending=Route38.run()
 await bad(()=>Route38.run(),'结束')
 project.name+='*'
 await bad(()=>pending,'改变')
 must(project.name.endsWith('*')&&historyPast.length===snap,'stale candidate applied')
 project.name=JSON.parse(start).name
 const changed=await invoke('tg_route',{rev,keep:true,drill:true})
 must(changed.applied&&changed.after.vias===1&&changed.remaining.length===0,JSON.stringify(changed))
 must(changed.rev!==rev&&historyPast.length===snap+1,'wrong revision or history')
 const saved=JSON.stringify(project)
 const stale=await invoke('tg_route',{rev})
 must(stale.error?.includes('工程已变更')&&JSON.stringify(project)===saved,'stale MCP')
 must(frozen===JSON.stringify(project.wires.slice(0,2)),'locks changed')
 const probe=JSON.parse(saved),w=probe.wires[2]
 const hole=w.pcb.find(p=>p.via38)
 hole.x=80 // plated into W1 on F.Cu
 must(Route38.measure(probe).issues.some(i=>i.message.includes('过孔')),'missed via to trace')
 hole.x=80;hole.y=55
 must(Route38.measure(probe).issues.some(i=>i.message.includes('过孔')),'missed via to pad')
 const viaLock=JSON.parse(saved)
 viaLock.wires[2].routeLock=true
 const same=await Route38.plan(viaLock)
 must(!same.ok&&JSON.stringify(same.q)===JSON.stringify(viaLock),'via lock changed')
 const kept=await Route38.plan(project,{drill:false,keep:true})
 must(!kept.ok&&kept.after.vias===1,'keep deleted a via')
 choose('W3')
 must(!document.querySelector('#details [data-field="layer"]')&&!document.querySelector('#details [data-do="straight"]'),'unsafe layer or straighten')
 await bad(()=>act('straight'),'跨层')
 const written=await Formats.write(project,'kicad_pcb')
 const text=typeof written==='string'?written:await written.text()
 const vias=text.split('\n').filter(l=>l.trim().startsWith('(via '))
 const traces=text.split('\n').filter(l=>l.trim().startsWith('(segment '))
 must(vias.length===1&&traces.length===4,'KiCad '+vias.length+' '+traces.length)
 const id=vias[0].match(/\(net (\d+)\)/)?.[1]
 const sides=traces.filter(l=>l.includes('(net '+id+')'))
 must(+id>0&&sides.length===2&&sides.some(l=>l.includes('B.Cu'))&&sides.some(l=>l.includes('F.Cu')),'via net')
 must(vias[0].includes('(drill 0.4)')&&vias[0].includes('(size 0.8128)'),'via diameter')
 const k=(await Formats.read(new File([text],'switch.kicad_pcb'))).project
 must(k.eda?.vias?.length===1&&Math.abs(k.eda.vias[0].drill*.254-.4)<1e-5,'KiCad via read')
 const back=await invoke('tg_history',{action:'undo',rev:changed.rev})
 must(!back.error&&JSON.stringify(project)===start,'MCP undo')
 return {remained:lockedOnly.remaining.length,text,paths:sides.length}
}
async function check(browser,touch){
 const errors=[],page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1440,height:900},hasTouch:touch,offline:true})
 page.setDefaultTimeout(6500)
 page.on('pageerror',e=>errors.push(e.message))
 const hit=async sel=>{const el=page.locator(sel).filter({visible:true}).first();if(touch)await el.tap();else await el.click()}
 const screen=async key=>{
  if(!process.argv[2])return
  fs.mkdirSync(process.argv[2],{recursive:true})
  await page.screenshot({path:path.join(process.argv[2],(touch?'touch':'desk')+key+'.png')})
 }
 try{
  await page.goto(url)
  await page.evaluate(async()=>{await Engine.ready;await act('lesson38');historyPast=[];historyNext=[];refresh()})
  const first=await page.evaluate(read)
  assert.deepEqual(first.stats,{open:1,checks:0,vias:0,mm:45.72,bends:0},JSON.stringify(first.issues))
  assert.deepEqual(first.totals,[1,1,1])
  const tested=await page.evaluate(guards)
  if(!touch&&process.argv[2]){fs.mkdirSync(process.argv[2],{recursive:true});fs.writeFileSync(path.join(process.argv[2],'bridge.kicad_pcb'),tested.text)}
  await page.evaluate(async()=>{choose('');await act('routeReview38')})
  await screen('Review')
  const valid=await page.locator('#review38 button').evaluateAll(list=>list.every(el=>{
   const box=el.getBoundingClientRect(),style=getComputedStyle(el)
   return box.width>65&&box.height>=35&&parseFloat(style.fontSize)>=12&&el.scrollWidth<=el.clientWidth+1
  }))
  assert.ok(valid,'Review controls must have legible labels')
  assert.equal(await page.locator('#review38').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true)
  await hit('#discard38')
  assert.equal((await page.evaluate(read)).json,first.json)
  await page.evaluate(async()=>act('routeReview38'))
  await hit('#apply38')
  const good=await page.evaluate(read)
  assert.deepEqual(good.stats,{open:0,checks:0,vias:1,mm:66.04,bends:0})
  assert.deepEqual(good.totals,[2,2,0])
  assert.deepEqual(good.sides,[1,1])
  assert.equal(good.vias,1)
  for(const k of ['parts','board','locks'])assert.equal(good[k],first[k])
  await screen('Routes')
  await page.evaluate(()=>undo())
  assert.equal((await page.evaluate(read)).json,first.json)
  if(touch)await page.evaluate(()=>undo(true))
  else await page.keyboard.press('Control+y')
  assert.equal((await page.evaluate(read)).json,good.json)
  await page.reload()
  await page.evaluate(async()=>{await Engine.ready;changeView('pcb')})
  const saved=await page.evaluate(read)
  assert.equal(saved.json,good.json)
  await page.evaluate(()=>{choose('W3');return act('ripup')})
  assert.equal((await page.evaluate(read)).stats.open,1)
  await hit('[data-do="route"]')
  await page.waitForFunction(()=>!Route38.active&&Route38.measure(project).stats.open===0)
  assert.equal((await page.evaluate(read)).json,good.json)
  if(!touch){
   await hit('#layerdock input[data-visible="0"]')
   assert.deepEqual((await page.evaluate(read)).sides,[0,1])
   await hit('#layerdock input[data-visible="0"]')
   await hit('#layerdock input[data-visible="1"]')
   assert.deepEqual((await page.evaluate(read)).sides,[1,0])
  }
  assert.deepEqual(errors,[])
  console.log('PASS',touch?'touch':'mouse','preview, no drill, locked barriers, 1 via, MCP, stale, undo, cancel, DRC, KiCad, reload')
 }catch(e){
  console.error('UI',await page.evaluate(()=>document.querySelector('#modal[open]')?.textContent.slice(-188)))
  await screen('Error');throw e
 }finally{await page.close()}
}
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(String(e.stack||e).slice(0,1300));process.exitCode=1})
