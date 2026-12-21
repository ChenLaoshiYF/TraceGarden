const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)

  const tested=await page.evaluate(()=>{
   const check=(ok,why)=>{if(!ok)throw Error(why)}
   const q=blank()
   let count=0
   for(const [kind,n] of Object.entries({legacy:420,mini:170,half:400,full:830,plain:630,rail:100})){
    q.benches14=[{kind,x:0,y:0,cuts:[]}]
    const map=Benches.atlas(q)
    check(map.cells.size===n&&map.names.size===n,kind+' contacts')
    for(const h of map.cells.values()){
     const part=(id,t)=>({...template('junction'),id,bb:pos(t.x,t.y),sch:pos(t.x,t.y),pcb:pos(t.x,t.y)})
     const other=map.groups.get(h.group).find(t=>t.name!==h.name)
     q.parts=[part('J1',h),part('J2',other)]
     q.wires=[{id:'w1',a:'J1:0',b:'J2:0',bb:[],sch:[],pcb:[],seat14:{a:h.name,b:other.name}}]
     const invalid=Benches.plan(q)
     check(invalid.issues.length===2&&!invalid.ends.get('w1').a&&!invalid.ends.get('w1').b,h.name+' blocked lock')
     delete q.wires[0].seat14
     const plan=Benches.plan(q),{a,b}=plan.ends.get('w1')
     check(plan.used.size===4&&a.group===h.group&&b.group===a.group&&a.name!==b.name&&plan.used.get(h.name)==='J1:0',h.name+' occupied')
     count++
    }
   }
   const a=Benches.plan(demo(1))
   check(a.used.size===22&&!a.issues.length,'reference 10 pins and 12 ends')
   const over=blank()
   over.parts=Array.from({length:5},(_,i)=>({...template('junction'),id:'J'+i,bb:pos(168,148+16*i)}))
   over.wires=[{id:'w1',a:'J1:0',b:'J2:0',bb:[]}]
   check(Benches.plan(over).issues.length===2,'saturated bus')
   over.parts[0].bb=over.parts[1].bb
   check(Benches.hits(over).issues.length===1,'occupied hole')
   replace(blank())
   return count
  })
  assert.equal(tested,2550)
  const click=async name=>{
   const point=await page.evaluate(name=>{
    const {x,y}=plugs14.a.names.get(name),pt=new DOMPoint(x,y).matrixTransform(canvas.getScreenCTM())
    return [pt.x,pt.y]
   },name)
   await page.mouse.click(...point)
  }
  await click('B1.A1');await click('B1.E1')
  assert.equal(await page.evaluate(()=>project.wires.length),0)
  await click('B1.A1');await click('B1.F6')
  assert.deepEqual(await page.evaluate(()=>Benches.ledger(project).at(-1).filter((_,i)=>i===2||i===4)),['B1.A1','B1.F6'])
  // Placing a resistor over an explicitly selected socket must not silently move a plug.
  const blocked=await page.evaluate(()=>{
   const before=JSON.stringify(project)
   let reason=''
   try{addPart(template('resistor'),{x:216,y:148})}catch(e){reason=e.message}
   return [reason,JSON.stringify(project)===before,Benches.plan(project).ends.get('w1')?.a?.name]
  })
  assert.match(blocked[0],/B1\.A1/)
  assert.deepEqual(blocked.slice(1),[true,'B1.A1'])
  await page.evaluate(()=>{choose('w1');refresh()})
  await page.uncheck('[data-field=seat15a]')
  assert.equal(await page.evaluate(()=>project.wires[0].seat14.a),undefined)
  await page.evaluate(()=>addPart(template('resistor'),{x:216,y:148}))
  assert.notEqual(await page.evaluate(()=>Benches.plan(project).ends.get('w1').a.name),'B1.A1')
  await page.evaluate(()=>{undo();undo()})
  assert.equal(await page.evaluate(()=>project.wires[0].seat14.a),'B1.A1')
  await page.evaluate(()=>runAction('benches'))
  await page.selectOption('#size14','full')
  await page.click('#right14')
  await page.locator('#split14 input').first().check()
  await page.click('#apply14')
  assert.deepEqual(await page.evaluate(()=>{
   const q=validate(JSON.parse(JSON.stringify(project))),{names}=Benches.atlas(q)
   return [names.size,names.get('B2.T+25').group!==names.get('B2.T+26').group,names.get('B1.T+1').group!==names.get('B2.T+1').group]
  }),[1250,true,true])
  await click('B1.B1');await click('B2.D10')
  assert.deepEqual(await page.evaluate(()=>[project.wires.length,plugs14.used.size,analysis.nets.length]),[2,4,1])
  await page.evaluate(()=>{undo();undo()})
  assert.equal(await page.evaluate(()=>Benches.atlas(project).names.size),420)
  const total=await page.evaluate(()=>{
   const seen=new Set()
   for(const d of Controllers.library){
    replace(blank())
    addPart(d)
    const a=Benches.plan(project),p=component(),n=p.pins.length
    if(seen.has(p.moduleId)||a.issues.length||a.used.size!==(d.dip14?n:0))throw Error('placement '+p.name)
    seen.add(p.moduleId)
    if(a.bus.size!==a.used.size)throw Error('short '+p.name)
    for(const v of ['bb','sch','pcb'])if(Object.keys(pinPositions(project,v)).length!==n)throw Error('pins '+p.name)
    const copy=JSON.parse(JSON.stringify(project))
    validate(copy)
    copy.parts[0].pins.reverse()
    let refused=false
    try{validate(copy)}catch{refused=true}
    if(!refused)throw Error('permuted pin order '+p.name)
   }
   replace(blank());runAction('mcu14')
   return seen.size
  })
  assert.equal(total,23)
  await page.fill('#filterM14','SDA')
  assert.match(await page.textContent('#mcuList14'),/PIC16F877A/)
  await page.fill('#filterM14','MSP430G2553')
  await page.click('#placeM14')
  assert.deepEqual(await page.evaluate(()=>[component().pins[19],component().pins[1],plugs14.used.size]),['DVSS','P1.0/A0',20])
  const volts=await page.evaluate(()=>{
   const q=blank();q.breadboard=false
   q.parts=[{...structuredClone(Controllers.library[2]),id:'U1',bb:pos(300,200),sch:pos(300,200),pcb:pos(300,200)},
    {...template('resistor'),value:975,id:'R1',bb:pos(450,200),sch:pos(450,200),pcb:pos(450,200)}]
   q.wires=[4,3].map((n,i)=>({id:'w'+i,a:'U1:'+n,b:'R1:'+i,bb:[],sch:[],pcb:[],layer:0,color:colors[i]}))
   replace(q,'U1')
   const before=JSON.stringify(q),run=v=>Controllers.drive(q,q.parts[0],4,3,v,25)
   return [run(5),run(0),JSON.stringify(q)===before]
  })
  assert.deepEqual(volts,[{current:.005,voltage:4.875},{current:0,voltage:0},true])
  const reading=await page.evaluate(async()=>{
   await openDemo(EXAMPLES.findIndex(([n])=>n.endsWith('/measure_dc_voltage.fzz')))
   running=true;choose('VM1');draw()
   return Meter.reading(component())
  })
  assert.deepEqual(reading,['3.000','V','DC'])
  console.log('PASS',tested,'hole conflicts, independent boards, explicit wires, undo,',total,'controllers, GPIO, meter')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
