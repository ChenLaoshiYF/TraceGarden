'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const url=pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href
async function check(){
 await Engine.ready
 const must=(a,b)=>{if(!a)throw Error(b)}
 const mount={nx:1,ny:1,dx:0,dy:0,bore:3.2,boss:9,gap:.3}
 const C=Copper
 function bank(vertical=false,layer=0,flip=1){
  const q=blank('固定孔旁的并行走线')
  q.breadboard=false;q.board={x:17,y:19,w:320,h:320,mount11:{...mount}}
  for(const [i,d] of [1,9,17,25,36].entries()){
   const w={id:'D'+i,bb:[],sch:[],pcb:[],color:'#237584',layer}
   for(const [j,side] of [-1,1].entries()){
    const u=side*112*(i%2?-1:1),v=d*flip,id='J'+i+'_'+j
    const p=pos(177+(vertical?v:u),179+(vertical?u:v))
    q.parts.push({...template('junction'),id,bb:{...p},sch:{...p},pcb:p})
    w[j?'b':'a']=id+':0'
   }
   q.wires.push(w)
  }
  return validate(q)
 }
 const data=[]
 for(const vertical of [true,false])for(const l of [0,1])for(const sign of [1,-1]){
  const q=bank(vertical,l,sign),old=JSON.stringify(q),plan=C.avoidHoles(q)
  must(plan.tracks.length===4&&plan.extra>0,JSON.stringify([plan.tracks,plan.extra]))
  must(plan.project.wires.every((w,i)=>w.pcb.length===(i===4?0:4)&&w.layer===l&&w.a===q.wires[i].a&&w.b===q.wires[i].b),'endpoints')
  must(!C.context(plan.project).errors.length,'DRC'+JSON.stringify(C.context(plan.project).errors))
  must(JSON.stringify(q)===old,'input changed')
  must(!C.avoidHoles(plan.project).tracks.length,'not idempotent')
  data.push(plan.before.length)
 }
 const lock=bank()
 lock.wires[3].routeLock=true
 const original=JSON.stringify(lock)
 let e=''
 try{C.avoidHoles(lock)}catch(error){e=error.message}
 must(e.includes('D3')&&e.includes('固定')&&JSON.stringify(lock)===original,'lock '+e)
 const far=bank()
 far.wires[4].routeLock=true
 must(JSON.stringify(C.avoidHoles(far).project.wires[4])===JSON.stringify(far.wires[4]),'distant lock')
 const via=bank()
 via.wires[0].pcb=[{...via.parts[0].pcb,x:145,via38:true}]
 try{C.avoidHoles(via);throw Error('via not rejected')}catch(error){must(error.message.includes('过孔'),error.message)}
 const q=bank()
 delete q.board.mount11
 replace(q);changeView('pcb')
 const invoke=async(name,args={})=>{
  await Live32.submit('hole51',btoa(unescape(encodeURIComponent(JSON.stringify({name,args})))))
  return JSON.parse(Live32.take('hole51'))
 }
 const start=JSON.stringify(project),before=historyPast.length
 const preview=await invoke('tg_fixture',{mount,shove:true})
 must(preview.routes?.length===4&&!preview.conflicts.length,JSON.stringify(preview))
 must(JSON.stringify(project)===start&&historyPast.length===before,'preview mutated')
 const blocked=await invoke('tg_fixture',{mount,rev:preview.rev,apply:true})
 must(blocked.error?.includes('螺柱'),JSON.stringify(blocked))
 const stale=await invoke('tg_fixture',{mount,shove:true,rev:'x',apply:true})
 must(stale.error?.includes('变更'),'stale')
 const done=await invoke('tg_fixture',{mount,shove:true,apply:true,rev:preview.rev})
 must(done.routes?.length===4&&!done.conflicts.length&&!done.issues.length,JSON.stringify(done))
 must(historyPast.length===before+1,'single commit')
 const undo=await invoke('tg_history',{rev:done.rev,action:'undo'})
 must(!undo.error&&JSON.stringify(project)===start,'undo '+undo.error)
 Tooling.open()
 return data
}
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  for(const [width,height] of [[1350,864],[360,760],[844,390]]){
   const page=await browser.newPage({viewport:{width,height},hasTouch:width<1100})
   const errs=[]
   page.on('pageerror',e=>errs.push(e.message))
   page.setDefaultTimeout(4000)
   await page.goto(url,{timeout:30000})
   const req=await page.evaluate(check)
   await page.check('#use11')
   for(const k of ['nx','ny'])await page.fill('#f11-'+k,'1')
   await page.fill('#f11-boss','9')
   assert.ok(await page.isDisabled('#apply11'))
   await page.check('#avoid51')
   await page.locator('#avoid51').scrollIntoViewIfNeeded()
   assert.ok(await page.isEnabled('#apply11'),await page.textContent('#notice11'))
   assert.match(await page.textContent('#notice11'),/推挤 4 条/)
   const overflow=await page.evaluate(()=>['#panel10','#left10','#tool11'].map(k=>{const t=$(k);return t.scrollWidth-t.clientWidth}))
   assert.ok(Math.max(...overflow)<3,JSON.stringify(overflow))
   const visible=await page.evaluate(()=>['#apply11','#avoid51'].map(s=>{
    const t=$(s),b=t.getBoundingClientRect()
    return t.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
   }))
   assert.ok(visible.every(Boolean),JSON.stringify({width,visible}))
   if(process.argv[2])await page.screenshot({path:path.join(process.argv[2],'fixture-'+width+'.png')})
   await page.click('#apply11')
   assert.deepEqual(await page.evaluate(()=>[Copper.context(project).errors.length,project.wires.filter(w=>w.pcb.length).length,Fixture.holes(project.board).length]),[0,4,1])
   await page.keyboard.press('Control+z')
   assert.deepEqual(await page.evaluate(()=>[project.wires.flatMap(w=>w.pcb).length,!!project.board.mount11]),[0,false])
   assert.deepEqual(errs,[])
   console.log(width,height,req.length,'banks, via / lock / undo / MCP / preview / DRC')
   await page.close()
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
