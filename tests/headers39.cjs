// Board contacts must remain at the click targets, even after rotation.
const {chromium}=require('playwright')
const path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await b.newPage({viewport:{width:1580,height:1170}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 const counts=await p.evaluate(async()=>{
  await Engine.ready
  let contacts=0,legs=0
  function verify(part){
   const g=canvas.querySelector('[data-part="U1"]')
   const board=g.querySelector('[data-pcb39] path')
   const pads=g.querySelectorAll('[data-socket39]')
   if(!board||pads.length!==part.pins.length)throw Error('board missing')
   for(const pad of pads){
    const id=pad.dataset.socket39
    const hit=canvas.querySelector('[data-pin="U1:'+id+'"]')
    const target=new DOMPoint(+hit.getAttribute('cx'),+hit.getAttribute('cy')).matrixTransform(hit.getScreenCTM())
    const point=new DOMPoint(0,0).matrixTransform(pad.getScreenCTM())
    if(Math.hypot(target.x-point.x,target.y-point.y)>.01)throw Error('offset '+id)
    if(!board.isPointInFill(point.matrixTransform(board.getScreenCTM().inverse())))throw Error('outside '+id)
    contacts++
   }
  }
  for(const moduleId of ['arduino_Uno_Rev3(fix)','arduino_Uno_Rev3','ArduinoUnoR3']){
   const d=PARTS.find(p=>p.moduleId===moduleId)
   for(const r of [0,90,180,270]){
    const q=blank(),part={...fromRecord(d),bb:pos(520,350,r),sch:pos(100,100),pcb:pos(100,100),id:'U1'}
    q.parts=[part];q.breadboard=false;replace(q)
    if(project.parts[0].bb.r!==r)throw Error('rotation')
    verify(part)
   }
  }
  for(const p of Controllers.library.filter(p=>p.dip14&&!Controllers.rail(p))){
   const q=blank()
   q.parts=[{...structuredClone(p),id:'U1',bb:pos(370,200),sch:pos(100,100),pcb:pos(100,100)}]
   replace(q)
   if(canvas.querySelectorAll('[data-leg39]').length!==p.pins.length)throw Error(p.name)
   legs+=p.pins.length
  }
  const file=new File([Uint8Array.from(atob(new Map(EXAMPLES).get('core/Button.fzz')),s=>s.charCodeAt(0))],'Button.fzz')
  const {assembly}=await Fritzing.read(file,{physical:true})
  replace(assembly.project)
  const uno=project.parts.find(t=>t.pins.length===44)
  const pads=canvas.querySelectorAll('[data-pcb39] [data-socket39]')
  const connected=FzSeat39.docked(project,pinPositions(project,'bb')).length
  const zoom=1.63
  const box=canvas.getBoundingClientRect()
  canvas.setAttribute('viewBox',[uno.bb.x-453/zoom,uno.bb.y-504/zoom,box.width/zoom,box.height/zoom].join(' '))
  return {contacts,legs,connected,pads:pads.length,clip:{x:Math.ceil(box.x)+44,y:Math.ceil(box.y)+66,width:818,height:864}}
 })
 assert.equal(counts.contacts,480)
 assert.equal(counts.pads,44)
 assert.equal(counts.connected,2)
 assert.deepEqual(errors,[])
 if(process.argv[2])await p.screenshot({path:process.argv[2],clip:counts.clip})
 console.log('PASS',counts)
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
