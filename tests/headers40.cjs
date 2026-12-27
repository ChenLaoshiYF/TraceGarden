// Pin art, electrical contact positions, physical mounting and older project dimensions.
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await b.newPage({viewport:{width:1580,height:1060}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(pathToFileURL(path.resolve(process.argv[2]||path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html'))).href)
  const counts=await p.evaluate(async()=>{
   await Engine.ready
   const result={boards:0,contacts:0,mounted:0,checks:0,legacy:0,failures:{}}
   function check(ok,title){
    if(ok)result.mounted++
    else result.failures[title]=(result.failures[title]||0)+1
    result.checks++
   }
   function verify(u){
    const group=canvas.querySelector('[data-part="U1"] [data-module40]')
    const board=group?.querySelector('rect'),pads=group?.querySelectorAll('[data-socket39]')
    if(!board||pads.length!==u.pins.length)throw Error('Missing pads '+u.name)
    const names=new Set()
    for(const pad of pads){
     const i=Number(pad.dataset.socket39)
     const hit=canvas.querySelector('[data-pin="U1:'+i+'"]')
     const target=new DOMPoint(+hit.getAttribute('cx'),+hit.getAttribute('cy')).matrixTransform(hit.getScreenCTM())
     const point=new DOMPoint(0,0).matrixTransform(pad.getScreenCTM())
     if(Math.hypot(target.x-point.x,target.y-point.y)>.01)throw Error('offset '+u.name+' '+i)
     if(!board.isPointInFill(point.matrixTransform(board.getScreenCTM().inverse())))throw Error('outside '+u.name+' '+i)
     names.add(Controllers.port(u,i));result.contacts++
    }
    if(names.size!==u.pins.length)throw Error('duplicate connector '+u.name)
   }
   for(const d of Controllers.library.filter(Controllers.kit)){
    result.boards++
    const q=blank(d.name),u={...structuredClone(d),bb:pos(485,330),sch:pos(132,140),pcb:pos(210,120),id:'U1'}
    q.parts=[u];q.breadboard=false
    for(const r of [0,90,180,270]){
     u.bb.r=r;replace(structuredClone(q));verify(u)
    }
    if(['esp32-s3-devkitc-1','esp32-c3-devkitm-1'].includes(Controllers.kit(d).board)){
     const old=structuredClone(u);old.header14=10
     Controllers.validatePart(old)
     if(Controllers.pins(old,'bb')[0].y!==80||Controllers.pins(u,'bb')[0].y!==72)throw Error('Pitch drift')
     result.legacy++
    }
    if(!u.dip14)continue
    for(const kind of ['legacy','half','full','plain','f400','f830','f840','f420','f270','f200','mini','rail']){
     const x=48,y=-110,deck={kind,x,y,cuts:[]}
     const t=blank();t.breadboard=true;t.benches14=[deck]
     for(const r of [0,180]){
      u.bb.r=r;t.parts=[]
      const at=Benches.mount(u,{x:396,y:126},Infinity,t)
      const fits=kind!=='rail'&&(kind!=='mini'||u.pins.length<=34)
      if(!at||!fits){check(!!at===fits,kind+' slot');continue}
      u.bb=pos(at.x,at.y,r);t.parts=[u]
      const a=Benches.plan(t)
      check(!a.issues.length&&a.used.size===u.pins.length,kind+' '+(a.issues[0]?.message.slice(0,3)||'contact'))
     }
    }
   }
   return result
  })
  console.log('Board checks',JSON.stringify(counts))
  assert.ok(counts.boards>=25&&counts.contacts>3000)
  assert.equal(counts.legacy,2)
  assert.equal(counts.mounted,counts.checks)
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
