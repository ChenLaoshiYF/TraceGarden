const assert=require('node:assert/strict')
;(async()=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await browser.newPage()
  await page.goto(require('node:url').pathToFileURL(require('node:path').resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  const sample=require('fs').readFileSync(require('path').resolve(__dirname,'../examples/four-boards.tgarden'),'utf8')
  const rc=await page.evaluate(s=>{
   const q=validate(JSON.parse(s)),plan=Benches.plan(q)
   for(const p of q.parts.filter(p=>p.dip14||p.type==='resistor'))p.pins.forEach((_,i)=>{
    if(!plan.socketFor(p.id+':'+i))throw Error('unseated '+p.id)
   })
   const sim=Rack.solve(q,q.parts.filter(p=>p.dip14).map(p=>({id:p.id,pin:4,ref:3,volts:3.3,ohms:33})))
   if(sim.outputs.length!==4||sim.outputs.some(p=>Math.abs(p.voltage-3300/1033)>1e-6)||plan.issues.length)throw Error('load test')
   project=Signals.bench();Rack.open()
   document.querySelector('#runScope').click()
   return document.querySelector('#range22').textContent
  },sample)
  console.log(rc)
  assert.match(rc,/电路响应/)
  await page.reload()
  const values=await page.evaluate(()=>{
   const q=blank()
   q.breadboard=true
   q.benches14=Array.from({length:8},(_,i)=>({kind:'full',x:i*1400,y:0,cuts:[]}))
   const atlas=Benches.atlas(q),drivers=[]
   function part(type,id,x,y){
    const t=type==='micro'?template('custom','Arduino test',['D2','GND'],0):template(type)
    q.parts.push({...t,id,bb:pos(x,y),sch:pos(x,y),pcb:pos(x,y)})
   }
   function wire(a,b){q.wires.push({a,b,id:'w'+q.wires.length,bb:[],sch:[],pcb:[],layer:0})}
   part('ground','G',30,0)
   part('battery','Floating',60,-300)
   for(let i=0;i<8;i++){
    const id='U'+i,x=i*1400
    part('micro',id,x,0)
    drivers.push({id,pin:0,ref:1,volts:i?0:3.3,ohms:33})
    const h=Array.from(atlas.cells.values()).find(t=>t.x>x+150&&t.x<x+500&&t.y===148)
    part('junction','A'+i,h.x,h.y)
    part('junction','B'+i,h.x,h.y+16)
    wire(id+':0','A'+i+':0');wire(id+':1','G:0')
    if(i)wire('B'+(i-1)+':0','A'+i+':0')
   }
   const old=JSON.stringify(q),r=Rack.solve(q,drivers)
   if(r.diff('Floating:0','G:0')!==null)throw Error('isolated input')
   project=q;Rack.open()
   return [r.outputs.map(s=>[s.voltage,s.current,s.conflict]),JSON.stringify(q)===old,atlas.cells.size]
  })
  console.log(values)
  assert.equal(values[2],6640)
  assert.ok(values[1])
  values[0].forEach(([v,i,c],j)=>{assert.ok(c);assert.ok(Math.abs(v-.4125)<1e-5);assert.ok(Math.abs(i-(j?-.0125:.0875))<1e-5)})
  await page.click('#addDrive',{timeout:3000})
  await page.click('#rackRun')
  assert.ok((await page.textContent('#rackNote')).includes('网络数'))
  assert.equal(await page.locator('#channels output').count(),2)
 }finally{await browser.close()}
})()
