const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await browser.newPage({viewport:{width:1512,height:932}})
 await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 const results=await p.evaluate(async()=>{
  replace(validate(structuredClone(DUPLEX32)))
  if(new Set(project.parts.filter(p=>p.mcu14).map(p=>p.moduleId)).size!==6)throw Error('Repeated CPU type')
  const plan=Benches.plan(project)
  const unseated=project.parts.flatMap(t=>Benches.accessory(t)?[]:t.pins.map((_,i)=>t.id+':'+i)).filter(id=>!plan.socketFor(id))
  const pins=analysis.pinNet
  const ground=['U1:19','U2:3','U3:4','U4:10','U4:30','U5:7','U5:21','U6:9','D1:1','D2:1']
  const res=await Lab32.scope()
  const raw=JSON.stringify(project)
  const reports=[]
  for(const [name,data] of EXAMPLES){
   const file=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name.split('/').at(-1))
   const {project:q}=await Fritzing.read(file);q.breadboard=false;validate(q)
   const base=Lab32.dc(q,false)
   if(base.ok){reports.push({name,raw:true,unmodeled:base.unmodeled.length});continue}
   const before=JSON.stringify(q)
   try{
    const a=Lab32.dc(q,true)
    const board=q.parts.find(Lab32.uno)
    const tested=[]
    if(!a.loads.length)for(let i=0;i<14;i++){
     const port='D'+i
     const pin=board.pins.findIndex(x=>x.match(/^D\d+/i)?.[0]===port)
     if(pin<0||!q.wires.some(w=>[w.a,w.b].includes(board.id+':'+pin)))continue
     for(const level of [0,1]){
      const t=Lab32.dc(q,true,{[board.id+':'+port]:level})
      if(t.ok&&t.loads.length)tested.push(port+'='+level+' → '+t.loads.join('/'))
     }
    }
    reports.push({name,raw:false,usb:a.ok,external:a.external,loads:a.loads,tested,unmodeled:a.unmodeled.length})
   }catch(e){reports.push({name,raw:false,error:e.message})}
   if(JSON.stringify(q)!==before)throw Error('USB scenario modified imported design')
  }
  const tags=[{page:1,labels:[{page:1,name:'UART_TX',net:1}]},{page:2,labels:[{page:2,name:'UART_TX',net:2}]}]
  const links=Sheets32.links(tags)
  tags[1].labels.push({page:2,name:'UART_TX',net:3})
  const pin=(page,track)=>({page,devices:[{model:'IC',pins:[{pad:'3',label:'TX',track,signal:'UART_TX'}],conflicts:[]}]})
  const doc={links,pages:[pin(1,1),pin(2,2)]}
  const separate=Sheets32.projectFrom(doc).wires.length,merged=Sheets32.projectFrom(doc,['UART_TX']).wires.length
  doc.links=Sheets32.links(tags)
  return {separate,merged,ambiguous:Sheets32.projectFrom(doc,['UART_TX']).wires.length,unseated,issues:plan.issues,ground:ground.every(t=>pins[t]===pins['V1:1']),unchanged:JSON.stringify(project)===raw,res,reports}
 })
 assert.deepEqual(results.unseated,[]);assert.deepEqual(results.issues,[]);assert.ok(results.ground&&results.unchanged)
 assert.deepEqual([results.separate,results.merged,results.ambiguous],[0,1,0])
 const rows=results.reports
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(rows,null,2))
 console.log({raw:rows.filter(r=>r.raw).length,usb:rows.filter(r=>r.usb).length,external:rows.filter(r=>r.external).length,load:rows.filter(r=>r.loads?.length).length,driven:rows.filter(r=>r.tested?.length).length})
 assert.equal(rows.length,124);assert.ok(rows.filter(r=>r.raw).length>=19)
 assert.ok(rows.filter(r=>r.usb||r.raw).length>=119);assert.ok(rows.filter(r=>r.loads?.length).length>=30)
 assert.deepEqual(results.res.warnings,[]);assert.equal(results.res.channels.length,10)
 for(const c of results.res.channels)assert.ok(c.max>c.min&&c.valid===512)
 console.log('PASS 6 breadboards, grounded outputs, 6 MCUs, 512 ticks, cross-page opt-in + ambiguity guard, USB/GPIO scenarios')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
