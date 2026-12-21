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

  const fs=require('node:fs')
  const create=process.argv.includes('--generate')
  const folder=path.resolve(__dirname,'../examples/controllers')
  if(create)fs.mkdirSync(folder,{recursive:true})
  const library=await page.evaluate(()=>{
   replace(blank());Controllers.catalogue()
   const list=$('#mcuList14'),count=list.length
   for(let i=0;i<count;i++){
    list.selectedIndex=i
    list.dispatchEvent(new Event('change'))
    if(!$('#pins14').children.length||$('#placeM14').disabled)throw Error('Empty pin table '+list.value)
   }
   $('#modal').close()
   return {count,models:Controllers.library.map(p=>p.moduleId)}
  })
  console.log('pin tables',library.count)
  assert.ok(library.count>=109)
  const rows=[]
  for(const id of library.models){
   const entry=await page.evaluate(id=>{
    const d=Controllers.library.find(p=>p.moduleId===id)
    const q=blank(d.name+' · 输入开关负载')
    q.code='// 仅用于外部电路试算，不运行固件。'
    q.benches14=[{kind:'half',x:0,y:0,cuts:[]},{kind:'mini',x:560,y:-58,cuts:[]}]
    replace(q);addPart(d)
    const u=component()
    if(u.header14)u.bb=pos(395,226)
    u.sch=pos(202,300);u.pcb=pos(285,218)
    const ref=u.pins.findIndex(s=>/^(D?VSS|GND)$/.test(s))
    const out=u.pins.findIndex(s=>/^(PB0|PD2|RA0|P1\.0|GP2|IO4)(\/|$)/.test(s))
    if(Math.min(ref,out)<0)throw Error(d.name)
    const t=pinPositions(q,'bb'),a=t['U1:'+out],b=t['U1:'+ref]
    const add=(id,type,v,bb,sch,pcb)=>q.parts.push({...template(type),value:v,id,bb,sch,pcb})
    add('R1','resistor',10000,pos(792,122),pos(465,165,90),pos(485,150))
    add('R2','resistor',1000,pos(904,122),pos(465,315,90),pos(565,150))
    add('SW1','switch',0,pos(904,234),pos(465,449,90),pos(565,306))
    add('BT1','battery',u.logic14,pos(838,411),pos(664,305,90),pos(485,306))
    const route=(a,b,k,bb,sch)=>q.wires.push({id:'w'+(q.wires.length+1),a,b,color:colors[k],layer:0,unrouted:true,
       bb:bb.map(([x,y])=>({x,y})),sch:sch.map(([x,y])=>({x,y})),pcb:[]})
    route('BT1:0','R1:0',0,[[766,331],[705,331],[705,122]],[[664,87],[465,87]])
    route('R1:1','R2:0',3,[],[[465,239]])
    route('R2:1','SW1:0',4,[[952,166],[872,166]],[[465,379]])
    route('SW1:1','BT1:1',6,[[936,331],[910,331]],[[465,538],[664,538]])
    const s=pinPositions(q,'sch'),io=s['U1:'+out],gnd=s['U1:'+ref]
    const y=a.y>230?348:47,z=b.y>230?383:24
    route('U1:'+out,'R1:1',3,[[a.x,y],[840,y]],io.x<202?[[81,io.y],[81,63],[387,63],[387,239],[465,239]]:[[387,io.y],[387,239],[465,239]])
    route('U1:'+ref,'SW1:1',6,[[b.x,z],[660,z],[660,287],[936,287]],[[gnd.x<202?53:331,gnd.y],[gnd.x<202?53:331,538],[465,538]])
    validate(q)
    return {q,out,ref,pin:u.pins[out],ground:u.pins[ref]}
   },id)
   const file=path.join(folder,id+'.tgarden')
   if(create)fs.writeFileSync(file,JSON.stringify(entry.q,null,2)+'\n')
   await page.setInputFiles('#pick',file)
   await page.waitForFunction(n=>project.name===n&&project.parts.length===5,entry.q.name,{timeout:5000})
   const result=await page.evaluate(({out,ref})=>{
    const q=project,u=q.parts[0],s=q.parts.find(t=>t.id==='SW1')
    const before=JSON.stringify(q)
    const analyze=v=>{
     s.value=v
     const run=Engine.analyze(conductive(q))
     if(!run.ok||run.pinNet['U1:'+out]!==run.pinNet['R1:1']||run.pinNet['U1:'+ref]!==run.pinNet['BT1:1'])throw Error('network '+u.name)
     return u.logic14-run.readings.R1.voltage
    }
    const open=analyze(0),closed=analyze(1);s.value=0
    const low=Controllers.drive(q,u,out,ref,0,25)
    const plan=Benches.plan(q)
    if(plan.issues.length||before!==JSON.stringify(q))throw Error(u.name+' altered')
    return {open,closed,low:low.voltage,volts:u.logic14,pins:plan.used.size}
   },entry)
   const near=(a,b)=>assert.ok(Math.abs(a-b)<.00005,id+' '+a+' vs '+b)
   near(result.open,result.volts)
   near(result.closed,result.volts/11)
   near(result.low,result.volts/401)
   rows.push([entry.q.parts[0].name,entry.pin,entry.ground,result.open,result.closed,result.low,result.pins])
   if(process.env.TRACE_MCU_SHOT&&id==='tg14-atmega328p')await page.screenshot({path:process.env.TRACE_MCU_SHOT})
  }
  assert.equal(rows.length,23)
  if(create)fs.writeFileSync(path.join(folder,'measurements.json'),JSON.stringify(rows,null,2)+'\n')
  const recorded=JSON.parse(fs.readFileSync(path.join(folder,'measurements.json'),'utf8'))
  assert.equal(recorded.length,rows.length)
  for(const [i,row] of recorded.entries()){
   assert.deepEqual(row.slice(0,3),rows[i].slice(0,3))
   for(let k=3;k<7;k++)assert.ok(Math.abs(row[k]-rows[i][k])<.000001)
  }
  console.log('PASS',rows.length,'MCU example files: open, closed and low drive; 69 response checks')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
