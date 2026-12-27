const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const root=process.argv[2]
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await b.newPage()
  page.on('pageerror',e=>console.error('page error',e.message.slice(0,250)))
  await page.goto(pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
  await page.evaluate(async()=>await Engine.ready)
  const cases=root?JSON.parse(fs.readFileSync(path.join(root,'复开42.json'),'utf8')):[]
  const output=[]
  for(const s of cases){
   const q=JSON.parse(fs.readFileSync(path.join(root,s.file),'utf8'))
   const result=await page.evaluate(q=>{
    try{
     const t=validate(q),before=JSON.stringify(t),raw=Lab32.dc(t,false),a=Devices51.analyze(t)
     if(before!==JSON.stringify(t))throw Error('edit')
     const pins=JSON.stringify(raw.pinNet)===JSON.stringify(a.pinNet)
     const issues=a.issues.filter(e=>e.level==='error')
     const finite=a.channels.filter(t=>t.current!==null&&t.voltage!==null)
     const ohm=finite.filter(t=>t.kind===2&&Math.abs(t.current-t.voltage/t.value)>1e-7)
     return {raw:raw.ok,ok:a.ok,unknown:raw.unmodeled.length,missing:a.unmodeled,pins,issues,ohm,rejected:a.rejected,branches:a.channels.length,finite:finite.length,warnings:a.models.flatMap(v=>v.warnings)}
    }catch(e){return {error:e.message}}
   },q)
   output.push({file:s.file,kind:s.kind,...result})
  }
  if(root)fs.writeFileSync(path.join(root,'models51.json'),JSON.stringify(output,null,2))
  if(root)console.log('legacy fixtures',output.filter(t=>t.raw).length,'solved',output.filter(t=>t.ok).length,'known',output.filter(t=>t.ok&&!t.missing.length).length,'stable',output.filter(t=>t.pins).length)
  const seen=new Set()
  for(const r of output){
   const why=r.error||r.issues.map(i=>i.message).join(' ')||r.rejected.map(i=>i.message).join(' ')
   if(why&&!seen.has(why)){seen.add(why);console.log(r.file.slice(5,49),why.slice(0,145))}
  }
  const originals=await page.evaluate(async()=>{
   const results=[]
   for(const [name,data]of EXAMPLES){
    const {project:q}=await Fritzing.read(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name.split('/').at(-1)))
    q.breadboard=false;validate(q)
    const saved=JSON.stringify(q),raw=Lab32.dc(q,false),legacy=Lab32.dc(q)
    const item={name,explicit:raw.ok,nominal:legacy.ok,batteries:q.parts.filter(t=>['battery','current','ohmmeter','vcvs'].includes(t.type)).length}
    results.push(item)
    try{
     const original=Devices51.analyze(q)
     item.strict=original.ok
     item.originalUnknown=original.unmodeled
     item.details=q.parts.filter(p=>original.unmodeled.includes(p.id)).map(({id,name,moduleId,pins,connectorIds,buses,type})=>({id,name,moduleId,pins,connectorIds,buses,type}))
     const {dc:a,title,copy,added}=Devices51.experiment(q,{supply:!raw.ok})
     const restored=Devices51.analyze(validate(JSON.parse(JSON.stringify(copy))))
     if(JSON.stringify(a)!==JSON.stringify(restored))throw Error('reopen mismatch')
     if(saved!==JSON.stringify(q))throw Error('mutated original')
     const passive=a.channels.filter(t=>t.current===null).map(t=>t.id+' / '+t.label)
     const nodes=passive.length?copy.parts.map(p=>[p.id,p.type,p.moduleId||'',p.value||0]):undefined
     const network=passive.length?a.nets.filter(n=>n.pins.length>1).map(n=>[n.pins,n.voltage]):undefined
     const missing=a.unmodeled,issues=a.issues.filter(i=>i.level==='error')
     const stable=q.parts.every((p,i)=>JSON.stringify(p)===JSON.stringify(copy.parts[i]))
     const wires=q.wires.every((p,i)=>JSON.stringify(p)===JSON.stringify(copy.wires[i]))
     const source=copy.parts.filter(p=>added.includes(p.id)&&p.type==='battery')
     const loads=source.map(p=>a.readings[p.id]?.current)
     const regs=a.channels.filter(k=>k.kind===21).map(k=>k.voltage)
     const bad=a.channels.filter(t=>t.current!==null&&t.kind===2&&Math.abs(t.current-t.voltage/t.value)>1e-8)
     Object.assign(item,{solved:a.ok,title,passive,nodes,network,missing,issues,rejected:a.rejected,stable,wires,loads,regs,bad,branches:a.channels.length,finite:a.channels.filter(k=>k.current!==null).length,ordinary:Object.keys(a.readings).length})
    }catch(e){item.error=e.message}
   }
   return results
  })
  if(root)fs.writeFileSync(path.join(root,'experiments51.json'),JSON.stringify(originals,null,2))
  for(const k of ['explicit','nominal','strict','solved','stable','wires'])console.log(k,originals.filter(t=>t[k]).length)
  for(const v of originals.filter(t=>!t.solved||t.missing?.length||!t.stable||!t.wires||t.bad.length||t.regs.length).slice(0,20))console.log(path.basename(v.name),JSON.stringify({error:v.error,missing:v.missing,rejected:v.rejected,issue:v.issues,regs:v.regs,stable:v.stable,wires:v.wires}).slice(0,215))
  console.log('with supply',originals.filter(t=>!t.explicit&&t.solved&&!t.missing.length&&t.stable&&t.wires).length)
  assert.equal(originals.length,124)
  assert.equal(originals.filter(t=>t.explicit).length,19)
  assert.equal(originals.filter(t=>!t.explicit&&!t.batteries).length,105)
  assert(originals.every(t=>t.strict===t.explicit&&t.solved&&t.stable&&t.wires&&!t.bad.length&&!t.missing.length&&t.loads.every(Number.isFinite)))
  assert(originals.every(t=>!t.regs.length||t.regs.every(v=>/with_switch/.test(t.name)?v===0:Math.abs(v-5)<.01)))
  if(root)assert.equal(output.length,105)
  assert(output.every(t=>t.ok&&!t.missing.length))
  assert(output.every(t=>t.pins&&!t.ohm.length))
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,450));process.exitCode=1})
