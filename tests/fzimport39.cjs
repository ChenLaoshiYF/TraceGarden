// Test the shipped editor and its live automation entry, with upstream examples.
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const url=pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  for(const mobile of [false,true]){
   const p=await b.newPage(mobile?{viewport:{width:390,height:810},hasTouch:true}:{viewport:{width:1440,height:900}})
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.goto(url)
   await p.evaluate(async()=>{
    await Engine.ready
    window.load39=async name=>{
     const encoded=new Map(EXAMPLES).get(name)
     if(!encoded)throw Error('Missing '+name)
     await importFile(new File([Uint8Array.from(atob(encoded),s=>s.charCodeAt(0))],name.split('/').at(-1)))
    }
    await load39('core/Button.fzz')
   })
   const select=p.locator('#applyAssembly39')
   if(mobile)await select.tap()
   else await select.click()
   assert.deepEqual(await p.evaluate(()=>{
    const q=validate(JSON.parse(JSON.stringify(project)))
    const led=q.parts.find(p=>p.id==='LED1')
    const docks=q=>FzSeat39.docked(q,pinPositions(q,'bb')).length
    const count=docks(q)
    const before=Benches.plan(q)
    const next=structuredClone(q)
    next.parts.find(p=>p.id===led.id).bb.x+=1600
    Physical37.reconcile(q,next)
    const after=Benches.plan(validate(next))
    const fixed=q.wires.every(w=>['a','b'].every(k=>before.ends.get(w.id)[k]?.name===after.ends.get(w.id)[k]?.name))
    const disconnected=docks(next)
    const on=q.breadboard
    undo()
    const back=project.breadboard
    undo(true)
    return [on,count,fixed,disconnected,back,project.breadboard,docks(project),!!project.original.data,before.issues.length]
   }),[true,2,true,0,false,true,2,true,0])
   await p.evaluate(()=>load39('core/555TouchSwitch.fzz'))
   assert.match(await p.locator('#content').innerText(),/B1.J17 → B1.G17/)
   if(mobile)await select.tap()
   else await select.click()
   assert.deepEqual(await p.evaluate(()=>[project.breadboard,Benches.plan(project).issues.length,project.wires.find(w=>w.id==='W10').seat14.b]),[true,0,'B1.G17'])
   await p.evaluate(()=>load39('core/obsolete/Button-SMD.fzz'))
   assert.equal(await select.count(),0)
   assert.equal(await p.evaluate(()=>project.breadboard),false)
   await p.evaluate(()=>$('#modal').close())
   if(!mobile){
    const checked=await p.evaluate(async()=>{
     const file='core/555TouchSwitch.fzz',data=new Map(EXAMPLES).get(file)
     async function request(args){
      await Live32.submit('fixture',btoa(JSON.stringify({name:'tg_import',args:{file,data,physical:true,digest:'sample',...args}})))
      return JSON.parse(Live32.take('fixture'))
     }
     const read=await request({})
     if(read.error)throw Error(read.error)
     const args={apply:true,sha256:'sample',rev:read.rev}
     const denied=await request(args)
     const ok=await request({...args,acceptChanges:true})
     if(ok.error)throw Error(ok.error)
     return [read.converted.assembly.mode,denied.error?.includes('acceptChanges'),project.breadboard,ok.converted.assembly.physical]
    })
    assert.deepEqual(checked,['repaired',true,true,true])
   }
   assert.deepEqual(errors,[])
   await p.close()
   console.log('PASS FZ assembly, separate header, fixed plugs, undo, review guard',mobile?'touch':'desktop + MCP')
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
