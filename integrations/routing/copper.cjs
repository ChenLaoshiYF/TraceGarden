// Regenerate a manufacturing preview only for zero-DRC, fully routed designs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const dir=path.resolve(process.argv[2])
 const list=JSON.parse(fs.readFileSync(path.join(dir,'results.json')))
 const destination=path.join(dir,'copper')
 fs.mkdirSync(destination,{recursive:true})
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await browser.newPage({offline:true})
  await p.goto(pathToFileURL(path.resolve(__dirname,'../../harmony/entry/src/main/resources/rawfile/index.html')).href)
  const reports=[]
  for(const r of list.filter(r=>r.after&&!r.after.open&&!r.after.checks)){
   assert(Number.isInteger(r.idx)&&r.idx>=0&&r.idx<124)
   const saved=r.chosen>=0?JSON.parse(fs.readFileSync(path.join(dir,r.idx+'.tgarden'))):null
   const {bytes,...report}=await p.evaluate(async({idx,saved})=>{
    await Engine.ready
    const [name,data]=EXAMPLES[idx]
    const f=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name.split('/').at(-1))
    const {project:q}=await Fritzing.read(f)
    q.breadboard=false;validate(q)
    const source=conductive(q),board=conductive(saved?validate(saved):Engineering.repair(q).copy)
    const pins=pinPositions(board,'pcb')
    if(Engine.check(board,pins).length||board.wires.some(w=>w.implicit||w.unrouted))throw Error('Verification failed: '+name)
    const links=source.wires.map(w=>[w.a,w.b])
    try{
     const zip=await Fab.write(board,pins)
     return {name,idx,links,bytes:Array.from(new Uint8Array(await zip.arrayBuffer()))}
    }catch(e){return {name,idx,error:e.message}}
   },{idx:r.idx,saved})
   assert.equal(report.name,r.name)
   if(bytes)fs.writeFileSync(path.join(destination,r.idx+'.zip'),Buffer.from(bytes),{flag:'wx'})
   reports.push(report)
  }
  fs.writeFileSync(path.join(destination,'nets.json'),JSON.stringify(reports,null,2),{flag:'wx'})
  console.log('Exported',reports.filter(x=>!x.error).length,'/',reports.length)
  for(const bad of reports.filter(x=>x.error))console.log(bad.idx,bad.error)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
