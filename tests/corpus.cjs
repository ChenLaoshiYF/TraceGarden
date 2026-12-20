// Offline, deterministic review of every bundled sketch. A solver finding is recorded,
 // not treated as proof that the imported model matches the original hardware.
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const fs=require('node:fs')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await b.newPage()
  await p.goto(pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  const results=await p.evaluate(async()=>{
   const entries=[]
   for(const [name,encoded] of EXAMPLES){
    try{
     const file=new File([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],name.split('/').at(-1))
     const {project:q,warnings}=await Fritzing.read(file)
     q.breadboard=false
     validate(q)
     const {solved,nets,parts,findings,unmodeled}=Engineering.review(q)
     const issues=Array.from(new Set(findings.map(o=>o.message))).slice(0,3)
     let pcb
     if(q.wires.length){
      try{
       const original=JSON.stringify(q)
       const {before,after,improved}=Engineering.repair(q)
       if(original!==JSON.stringify(q))throw Error('mutated input')
       pcb={before,after,improved}
      }catch(e){pcb={error:e.message}}
     }
     entries.push({name,parts,nets,solved,unmodeled:unmodeled.length,warnings:warnings.length,findings:findings.length,issues,pcb})
    }catch(e){entries.push({name,error:e.message})}
   }
   return entries
  })
  if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(results,null,2)+'\n')
  console.log({examples:results.length,errors:results.filter(r=>r.error).length,solved:results.filter(r=>r.solved).length,clean:results.filter(r=>r.solved&&!r.findings).length})
  console.log({attempted:results.filter(r=>r.pcb).length,improved:results.filter(r=>r.pcb?.improved).length,clearPCB:results.filter(r=>r.pcb?.after&&r.pcb.after.checks+r.pcb.after.unconnected===0).length,errors:results.filter(r=>r.pcb?.error).length})
  assert.ok(results.find(r=>r.name.endsWith('/simple_led.fzz')).pcb.improved)
  assert.ok(!results.some(r=>r.pcb?.error==='mutated input'))
  assert.equal(results.length,124)
  assert.deepEqual(results.filter(r=>r.error),[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
