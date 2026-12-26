// Re-run the same 122 PCB-only layouts in the actual packaged editor.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
async function case38(idx){
 await Engine.ready
 const [name,data]=EXAMPLES[idx]
 const f=new File([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],name.split('/').pop())
 const {project:q}=await Fritzing.read(f)
 // Keep the historical PCB-only benchmark. Never alter the live project.
 q.breadboard=false;validate(q)
 if(!q.wires.length)return {name,idx,skipped:true}
 const original=JSON.stringify(q)
 const base=Engineering.repair(q)
 const saved=JSON.stringify(base.copy)
 const result=await Route38.plan(base.copy)
 const {q:c,before,after,remaining,ok,engine}=result
 if(before.open!==base.after.unconnected||before.checks!==base.after.checks)throw Error('Base mismatch')
 if(original!==JSON.stringify(q)||saved!==JSON.stringify(base.copy))throw Error('Input changed')
 const reopened=validate(JSON.parse(JSON.stringify(c)))
 const raw=Route38.measure(q),now=Route38.measure(reopened)
 if(!Engineering.compare(raw.a,now.a).equivalent)throw Error('Net changed')
 if(JSON.stringify(now.stats)!==JSON.stringify(after))throw Error('Statistics changed on reload')
 if(JSON.stringify(base.copy.parts)!==JSON.stringify(reopened.parts)||JSON.stringify(base.copy.board)!==JSON.stringify(reopened.board))throw Error('Placement changed')
 if(!ok&&JSON.stringify(c)!==saved)throw Error('Unsafe candidate')
 return {name,idx,before,after,remaining,chosen:ok?1:-1,engine,q:ok?reopened:null}
}
async function main(){
 const out=path.resolve(process.argv[2]||'layers-out')
 fs.mkdirSync(out,{recursive:true})
 if(fs.readdirSync(out).length)throw Error('Choose an empty output directory')
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 const rows=[]
 try{
  let next=0
  const run=async()=>{
   const p=await b.newPage({offline:true})
   await p.goto(pathToFileURL(path.resolve(__dirname,'../../harmony/entry/src/main/resources/rawfile/index.html')).href)
   for(;next<124;){
    const i=next++
    let result
    try{result=await p.evaluate(case38,i)}
    catch(e){throw Error('Case '+i+': '+e.stack)}
    const {q,...r}=result
    if(q)fs.writeFileSync(path.join(out,i+'.tgarden'),JSON.stringify(q),{flag:'wx'})
    rows.push(r)
    if(!r.skipped&&(r.after.open||r.after.checks||i%10===0))console.log(i,r.name,JSON.stringify(r.after),r.remaining)
   }
  }
  await Promise.all([run(),run(),run()])
 }finally{await b.close()}
 rows.sort((a,b)=>a.idx-b.idx)
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(rows,null,2),{flag:'wx'})
 const active=rows.filter(r=>r.before)
 assert.equal(active.length,122)
 for(const k of ['before','after']){
  const sum=field=>active.reduce((n,r)=>n+r[k][field],0)
  console.log(k,active.filter(r=>!r[k].open&&!r[k].checks).length,'/122, open',sum('open'),'vias',sum('vias'),'mm',sum('mm').toFixed(2))
 }
 assert.equal(active.reduce((n,r)=>n+r.before.open,0),284)
 assert.equal(active.filter(r=>!r.before.checks&&!r.before.open).length,62)
 assert.equal(active.filter(r=>!r.after.checks&&!r.after.open).length,122)
 console.log('PASS 122 unchanged PCB layouts, net bijections and persistence')
}
if(require.main===module)main().catch(err=>{console.error(err.stack);process.exitCode=1})
module.exports=case38
