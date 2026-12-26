const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const search=require('./search.cjs'),optimize=require('./optimize.cjs')
const editor=path.resolve(__dirname,'../../harmony/entry/src/main/resources/rawfile/index.html')
;(async()=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'trace-routing-'))
 try{
  const p=await browser.newPage({offline:true})
  await p.goto(pathToFileURL(editor).href)
  const {data,q,raw}=await p.evaluate(async()=>{
   const [name,data]=EXAMPLES[0]
   const file=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name.split('/').at(-1))
   const {project:q}=await Fritzing.read(file)
   const raw=JSON.stringify(q)
   q.breadboard=false
   return {data,q,raw}
  })
  const file=path.join(tmp,'switch.fzz'),native=path.join(tmp,'switch.tgarden'),out=path.join(tmp,'candidate.tgarden')
  fs.writeFileSync(file,Buffer.from(data,'base64'));fs.writeFileSync(native,raw)
  const go=(input,output)=>optimize(['--input',input,'--output',output,'--grow','--depth','144'])
  const r=await go(file,out)
  console.log("FZZ",r.before.open,r.after.open)
  assert.equal(r.before.open,1)
  assert.equal(r.after.checks+r.after.open,0)
  assert.equal(r.output,out)
  const saved=fs.readFileSync(out,'utf8')
  await assert.rejects(go(file,out),/原文件/)
  assert.equal(fs.readFileSync(out,'utf8'),saved)
  const again=await go(native,path.join(tmp,'native.tgarden'))
  assert.equal(again.after.open+again.after.checks,0)
  assert.equal(fs.readFileSync(native,'utf8'),raw)
  const call=project=>p.evaluate(search,{project,filename:'t.tgarden',depth:1})
  const prior=await call(JSON.parse(saved))
  assert.equal(prior.q,null)
  const clone=()=>JSON.parse(JSON.stringify(q))
  for(const modify of [a=>a.parts[0].placeLock=true,a=>a.wires[0].routeLock=true]){
   const v=clone();modify(v)
   await assert.rejects(call(v),/锁定/)
  }
  const small=clone()
  small.board.w=150;small.board.h=150
  const denied=await call(small)
  assert.equal(denied.expanded,true)
  assert.equal(denied.q,null)
  const br=await p.evaluate(()=>{
   const b=blank();b.breadboard=true
   const one=template('resistor',null,null,1000)
   const two=template('resistor',null,null,2200)
   b.parts=[{...one,id:'R1',bb:pos(296,180),sch:pos(110,90),pcb:pos(170,125)},
            {...two,id:'R2',bb:pos(296,196),sch:pos(200,90),pcb:pos(270,145)}]
   const box=Benches.config(b)[0]
   return {b,box,count:conductive(b).wires.length}
  })
  assert.ok(br.count>0)
  await assert.rejects(call(br.b),/铜条/)
  console.log('routing check OK')
 }finally{
  await browser.close()
  if(path.dirname(path.resolve(tmp))===path.resolve(os.tmpdir())&&path.basename(tmp).startsWith('trace-routing-')){
   fs.rmSync(tmp,{recursive:true,force:true})
  }
 }
})().catch(e=>{console.error(e.message.slice(0,400));process.exitCode=1})
