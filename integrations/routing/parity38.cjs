// Independently encode the original PCB-only FZZ corpus and compare every
// bend, layer, drill and endpoint from native Rust against the packaged worker.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const {pathToFileURL}=require('node:url')
async function capture(idx){
 await Engine.ready
 const [name,data]=EXAMPLES[idx]
 const f=new File([Uint8Array.from(atob(data),v=>v.charCodeAt(0))],name.split('/').pop())
 const {project:q}=await Fritzing.read(f)
 q.breadboard=false;validate(q)
 if(!q.wires.length)return null
 const c=conductive(Engineering.repair(q).copy),pins=pinPositions(c,'pcb'),b=c.board
 const keys=c.parts.flatMap(p=>p.pins.map((v,i)=>p.id+':'+i))
 const wires=c.wires
 if(b.profile36||wires.some(w=>w.routeLock))throw Error('Unexpected constraints in '+name)
 const values=[b.x,b.y,b.w,b.h,keys.length,wires.length]
 for(const k of keys)values.push(pins[k].x,pins[k].y)
 for(const w of wires)values.push(keys.indexOf(w.a),keys.indexOf(w.b),w.layer||0)
 values.push(0)
 const result=await Engine.routeAdvanced(c,pins,{passes:24})
 if(result.failed.length)throw Error('Open '+name+': '+result.failed)
 const vector=[wires.length]
 for(const w of wires){
  const r=result.routes[w.id]
  vector.push(r.layer,r.pcb.length)
  for(const p of r.pcb)vector.push(p.x,p.y,+!!p.via38)
  Object.assign(w,r,{unrouted:false,implicit:false})
 }
 const issues=Engine.check(c,pins)
 if(issues.length)throw Error(name+': '+issues[0].message)
 return {idx,name,values,keys,ids:wires.map(w=>w.id),vector,vias:result.vias}
}
async function main(){
 const root=path.resolve(__dirname,'../..')
 const bin=path.resolve(process.argv[2]||path.join(root,'core/target/release/examples',process.platform==='win32'?'batch.exe':'batch'))
 assert.ok(fs.existsSync(bin),'Build with cargo build --release --example batch --manifest-path core/Cargo.toml')
 const rows=[]
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  let index=0
  const work=async()=>{
   const p=await browser.newPage({offline:true})
   await p.goto(pathToFileURL(path.join(root,'harmony/entry/src/main/resources/rawfile/index.html')).href)
   for(;index<124;){
    const row=await p.evaluate(capture,index++)
    if(row)rows.push(row)
   }
  }
  await Promise.all([work(),work(),work()])
 }finally{await browser.close()}
 rows.sort((a,b)=>a.idx-b.idx)
 assert.equal(rows.length,122)
 const input=['8 2 3 1 9 1 2 8','8 2 3 1','12 8 NaN','99 1',...rows.map(r=>'12 24 1 '+r.values.join(' '))].join('\n')+'\n'
 const start=performance.now()
 const run=spawnSync(bin,[],{input,encoding:'utf8',timeout:300000,maxBuffer:64*1024*1024,windowsHide:true})
 if(run.error)throw run.error
 assert.equal(run.status,0,run.stderr)
 const answers=run.stdout.trim().split(/\r?\n/).map(s=>JSON.parse(s))
 assert.equal(answers.length,rows.length+4)
 const [status,x,y]=answers.shift()
 assert.ok(status===0&&Math.abs(x-2)<1e-10&&Math.abs(y-3)<1e-10)
 assert.deepEqual(answers.splice(0,3),[null,null,null])
 let fields=0,vias=0
 for(const [i,row] of rows.entries()){
  const output=answers[i]
  assert.ok(output&&output.length===row.vector.length,row.name)
  assert.ok(output.every((n,j)=>Math.abs(n-row.vector[j])<=1e-8),'Wasm/native mismatch '+row.name)
  fields+=output.length;vias+=row.vias
 }
 console.log('PASS native Rust vs packaged Wasm',rows.length+'/122',fields,'fields',vias,'vias, 0 open, 0 DRC. Native ms',Math.round(performance.now()-start))
 if(process.argv[3]){
  const out=path.resolve(process.argv[3]);fs.mkdirSync(out,{recursive:true})
  fs.writeFileSync(path.join(out,'inputs.json'),JSON.stringify(rows.map(({vector,...v})=>v)))
  fs.writeFileSync(path.join(out,'res-24.txt'),rows.map((r,i)=>r.idx+' '+JSON.stringify(answers[i])).join('\n')+'\n')
 }
}
main().catch(err=>{console.error(String(err.stack).slice(0,1000));process.exitCode=1})
