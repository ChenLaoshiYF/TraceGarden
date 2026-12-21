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
  const report=await page.evaluate(async()=>{
   const make=(ys=[95,122,149])=>{
 const q=blank('三通道测试');q.breadboard=false;q.board={x:0,y:0,w:320,h:230}
 for(const [i,y] of ys.entries()){
  const w={id:'t'+i,bb:[],sch:[],pcb:[],color:'#345678',layer:0}
  for(const [j,x] of [85-25*i,235+25*i].entries()){
   const id='J'+i+'_'+j
   q.parts.push({...template('junction'),id,bb:pos(x,y),sch:pos(x,y),pcb:pos(x,y)})
   w[j?'b':'a']=id+':0'
  }
  q.wires.push(w)
 }
 return validate(q)
}
   const C=Copper
   const require=(truth,label)=>{if(!truth)throw Error(label)}
   const rejects=(f,txt)=>{
    try{f()}catch(e){if(e.message.includes(txt))return;throw e}
    throw Error('Expected rejection: '+txt)
   }
   const q=make(),source=JSON.stringify(q),ctx=C.context(q),pins=ctx.pins
   const dest=C.push(ctx,'t0',0,{x:140,y:152})
   require(dest.wires.every(w=>w.pcb.length===4)&&C.context(dest).errors.length===0,'cascade')
   require(dest.wires[2].pcb[1].y===157,'second neighbour')
   require(JSON.stringify(q)===source,'input mutation')
   const lock=make()
   lock.wires[1].routeLock=true
   rejects(()=>C.push(C.context(lock),'t0',0,{x:120,y:125}),'固定走线')
   rejects(()=>C.push(ctx,'t0',0,{x:120,y:1}),'板边')
   const diagonal=make([95,122])
   const rotate=({x,y})=>({x:180+(x-y)/Math.SQRT2,y:15+(x+y)/Math.SQRT2})
   diagonal.board={x:0,y:0,w:450,h:360}
   for(const p of diagonal.parts)p.pcb={...rotate(p.pcb),r:0}
   const moved45=C.push(C.context(diagonal),'t0',0,rotate({x:135,y:128}))
   require(moved45.wires.every(w=>w.pcb.length===4)&&!C.context(moved45).errors.length,'diagonal push')
   const opposite=make()
   opposite.wires[1].layer=1
   const shifted=C.push(C.context(opposite),'t0',0,{x:100,y:122})
   require(!shifted.wires[1].pcb.length,'opposite layer touched')
   const paired=C.pair(ctx,'t0','t1',.508,'USB'),pairCtx=C.context(paired)
   const across=C.push(pairCtx,'t0',2,{x:155,y:113})
   require(C.context(across).errors.length===0,'pair clearance')
   const dx=across.wires[1].pcb[1].y-across.wires[0].pcb[1].y
   require(Math.abs((dx-1.4)*.254-.508)<1e-8,'pair motion')
   const renamed=C.rename(paired,'t1','LAN')
   require(JSON.stringify(renamed.wires.map(w=>w.pcb))===JSON.stringify(paired.wires.map(w=>w.pcb)),'rename geometry')
   require(Engine.analyze(renamed).nets.filter(n=>/^LAN_[PN]$/.test(n.alias)).length===2,'pair aliases')
   const edited=structuredClone(paired)
   edited.wires[1].pcb[1].y-=2
   rejects(()=>validate(edited),'差分线间距')
   rejects(()=>C.pair(ctx,'t0','t0',.508,'A'),'不同的网络')
   const aligned=make()
   for(const [i,p] of aligned.parts.entries())p.pcb.x=i%2?235:85
   const moved=C.push(C.context(aligned),'t0',0,{x:130,y:155})
   require(C.context(moved).errors.length===0&&moved.wires[2].pcb.length,'equal span shoulders')
   const L=w=>C.length(C.points(w,pins))
   const before=paired.wires.map(L)
   const tuned=C.tune(pairCtx,'t0',before[1],4,4)
   const after=tuned.out.wires.map(L)
   const movedTune=C.push(C.context(tuned.out),'t1',2,{x:160,y:107})
   require(Math.abs(L(movedTune.wires[0])-L(movedTune.wires[1]))<.0001,'pair lost matching on drag')
   const short=structuredClone(paired)
   short.wires.push({...q.wires[0],id:'w33',a:'J0_0:0',b:'J1_0:0'})
   rejects(()=>validate(short),'不能短接')
   require(Math.abs(after[0]-after[1])<1e-6&&tuned.turns>1,'tuned pair')
   rejects(()=>C.tune(ctx,'t0',50000,3,.01),'空间不足')
   const alternatives=C.alternatives(ctx,'t0',3,1.6)
   require(alternatives.length===6&&alternatives.every(o=>o.out),'via alternatives')
   for(const o of alternatives){
    const n=C.context(o.out)
    require(!n.errors.length&&n.a.nets.length===ctx.a.nets.length,'via network')
    require(Math.abs(o.score-(o.len+4.6*o.vias.length))<1e-6,'via cost')
    require(o.tracks.every((w,i)=>!i||w.layer!==o.tracks[i-1].layer),'layer sequence')
   }
   const ret=make([100,105])
   ret.wires[1].layer=1
   const state=C.context(ret),ref=state.a.pinNet[ret.wires[1].a]
   require(C.returns(state,'t0',ref,1.3).missing===0,'return reference')
   ret.wires[1].pcb=[{x:120,y:105},{x:120,y:146},{x:185,y:146},{x:185,y:105}]
   const gap=C.returns(C.context(ret),'t0',ref,1.3)
   require(gap.gaps.length===1&&gap.missing>14&&gap.missing<17,'partial return gap')
   ret.wires[1].unrouted=true
   const open=C.returns(C.context(ret),'t0',ref,1.3)
   require(open.groups===2&&open.open===1&&Math.abs(open.missing-38.1)<.0001,'unrouted ground')
   const corner=make()
   corner.wires[0].pcb=[{x:190,y:95},{x:165,y:70}]
   require(Math.abs(C.acute(C.context(corner))[0].deg-(45-Math.atan2(25,70)*180/Math.PI))<.001,'acute angles')
   require(!C.acute(C.context(dest)).length,'right angle false positive')
   replace(q);changeView('pcb');pcbGrid=1
   return {dx,before,after,turns:tuned.turns,missing:gap.missing}
  })
  console.log(report)
  async function dragSegment(a,b){
   const [p,r]=await page.evaluate(([a,b])=>[a,b].map(([x,y])=>{
    const t=new DOMPoint(x,y).matrixTransform(canvas.getScreenCTM())
    return {x:t.x,y:t.y}
   }),[a,b])
   await page.mouse.move(p.x,p.y)
   await page.mouse.down()
   await page.mouse.move(r.x,r.y,{steps:15})
   await page.mouse.up()
  }
  await dragSegment([160,95],[160,152])
  assert.deepEqual(await page.evaluate(()=>project.wires.map(w=>w.pcb.length)),[4,4,4])
  await page.keyboard.press('Control+z')
  assert.deepEqual(await page.evaluate(()=>project.wires.map(w=>w.pcb.length)),[0,0,0])
  await page.keyboard.press('l')
  await page.selectOption('#lead10','t0')
  await page.selectOption('#peer10','t1')
  await page.fill('#tag10','BUS')
  await page.click('#preview10')
  await page.click('#apply10')
  const current=()=>page.evaluate(()=>[project.wires[0].pair10?.name,project.wires[0].pcb[1].y,project.wires[1].pcb[1].y,Engine.check(computed,pins,analysis).length])
  const p=await current()
  assert.equal(p[0],'BUS')
  await dragSegment([148,p[1]],[148,p[1]+5])
  const moved=await current()
  console.log('motion',p,moved,await page.evaluate(()=>[selected,tool,drag?.kind,document.getElementById('toast').textContent,project.wires[0].pcb]))
  assert.equal(moved[3],0)
  assert.ok(moved[1]>p[1]+3)
  assert.ok(Math.abs(moved[2]-moved[1]-3.4)<1e-5)
  await page.evaluate(()=>{choose('t1');return act('traces')})
  assert.ok(await page.isDisabled('#apply10'))
  assert.match(await page.innerText('#message10'),/当前走线/)
  await page.click('[data-trace10="tune"]')
  await page.click('#match10')
  assert.equal(await page.inputValue('#lead10'),'t0')
  await page.click('#apply10')
  await page.reload()
  const lens=await page.evaluate(()=>{
   changeView('pcb')
   return project.wires.map(w=>Copper.length(Copper.points(w,pins)))
  })
  assert.ok(Math.abs(lens[0]-lens[1])<1e-5)
  await page.evaluate(()=>{choose('t0');return act('traces')})
  await page.click('#release10')
  await page.evaluate(()=>act('via'))
  await page.locator('[data-option10]').filter({hasText:'2 孔'}).first().click()
  await page.click('#apply10')
  assert.equal(await page.evaluate(()=>project.parts.filter(p=>p.via10).length),2)
  await page.keyboard.press('Control+z')
  assert.equal(await page.evaluate(()=>project.parts.filter(p=>p.via10).length),0)
  console.log('PASS trace tools and actual pointer gestures')
  for(const [dir,sign] of [['left',-1],['right',1]]){
   await page.evaluate(async()=>{await act('example10');await act('timing')})
   await page.selectOption('#detour10',dir)
   assert.equal(await page.locator('#side10').count(),1)
   assert.ok(await page.evaluate(()=>getComputedStyle($('#read10 .line span')).color===getComputedStyle($('#read10 .line')).color))
   assert.match(await page.innerText('#message10'),sign===1?/右侧/:/左侧/)
   await page.click('#apply10')
   const dy=await page.evaluate(()=>{
    const pins=pinPositions(project,'pcb'),w=project.wires[0]
    return w.pcb.map(v=>v.y-pins[w.a].y)
   })
   assert.ok(dy.some(y=>y*sign>1)&&dy.every(y=>y*sign>=-1e-6))
  }
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
