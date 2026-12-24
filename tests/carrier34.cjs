const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await b.newPage({viewport:{width:1460,height:860}}),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(require('node:url').pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
  const source=JSON.parse(fs.readFileSync(process.argv[2]))
  const report=await p.evaluate(q=>{
   const check=(test,what)=>{if(!test)throw Error(what)}
   const m=Eagle34.carrier(q)
   const invalid=[]
   for(const f of [
     q=>q.wires.pop(),
     q=>q.parts.find(p=>p.id==='J1').pins.reverse(),
     q=>q.parts.find(p=>p.id==='J2').evidence34.pins[0].net='GND',
     q=>q.wires.find(w=>[w.a,w.b].includes('J2:0')).net34='5V']){
    const t=structuredClone(q);f(t)
    try{Eagle34.carrier(t);invalid.push(false)}catch{invalid.push(true)}
   }
   const u=m.parts[0]
   function run(){
    const l=Benches.plan(m)
    check(l.used.size===30&&!l.issues.length&&l.bus.size===30,JSON.stringify(l.issues))
    const pins=u.pins.map((net,i)=>{
     const hole=l.socketFor('U1:'+i),free=l.free(hole,hole)
     check(free&&free.group===hole.group&&!l.blocked.has(free.name),'blocked '+hole.name)
     return [i<15?'J2':'J1',i<15?15-i:i-14,net,hole.name,free.name]
    })
    return pins
   }
   const pins=run()
   u.bb.r=180;run();u.bb.r=0
   u.bb.y+=16;run();u.bb.y-=16
   const before=JSON.stringify(m)
   m.parts.push({...template('resistor'),id:'R1',bb:pos(392,212),pcb:pos(500,150),sch:pos(600,200)})
   invalid.push(Benches.plan(m).issues.some(x=>x.message.includes('模块下方')))
   m.parts[1].bb.y=180
   invalid.push(Benches.plan(m).issues.some(x=>x.message.includes('共孔')))
   m.parts.pop()
   const dc=Lab32.dc(m,false)
   check(dc.pinNet['U1:13']===dc.pinNet['U1:18']&&dc.pinNet['U1:12']===dc.pinNet['U1:17']&&dc.pinNet['U1:12']!==dc.pinNet['U1:13'],'buses')
   check(before===JSON.stringify(m),'mutation')
   Eagle34.load(q)
   return {pins,invalid,m}
  },source)
  assert.ok(report.invalid.every(Boolean))
  await p.locator('[data-do=nanoCarrier]').first().click({timeout:3500})
  assert.deepEqual(await p.evaluate(()=>project),report.m)
  if(process.argv[3]){fs.writeFileSync(process.argv[3]+'.json',JSON.stringify(report.pins));await p.screenshot({path:process.argv[3]+'.png'})}
  assert.deepEqual(await p.evaluate(()=>{undo();return project}),source)
  assert.deepEqual(await p.evaluate(()=>{undo(true);return project}),report.m)
  assert.deepEqual(errors,[])
  console.log('P31',report.pins.length,'/30; P32',report.invalid.length,'/6; undo redo ok')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
