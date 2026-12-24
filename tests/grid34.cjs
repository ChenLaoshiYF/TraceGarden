// Use unmodified, hash-checked PDF inputs outside the repository.
// For each grid translation run the complete vector decoder, validate the
// project and compare connected components, never just a component count.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const root=path.resolve(process.argv[2]||'../../work')
const samples=require('../docs/benchmark32.json')
const source=input=>{
 const data=fs.readFileSync(path.join(root,input.group==='复测'?'set32':'fresh32',input.file))
 assert.equal(createHash('sha256').update(data).digest('hex'),input.sha256)
 return data.toString('base64')
}
;(async()=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await browser.newPage({viewport:{width:1600,height:1000}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(require('node:url').pathToFileURL(path.join(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  const sample=samples.find(t=>t.file.startsWith('A000005-'))
  const probe=await p.evaluate(async data=>{
   const file=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'without-hints.pdf',{type:'application/pdf'})
   let raw
   const capture=Eagle34.capture
   Eagle34.capture=source=>{raw=source;return capture(source)}
   try{await PrintScan.extract(file,1)}finally{Eagle34.capture=capture}
   const all=[]
   function signature(q){
    const s=Engine.analyze(conductive(q))
    const nets=s.nets.filter(n=>n.pins.length>1).map(n=>n.pins.slice().sort().join('/')).sort()
    return JSON.stringify([q.parts.map(p=>[p.id,p.pins,p.name,p.value]).sort(),nets])
   }
   await PrintScan.open(file)
   const base=signature(project)
   const readback=JSON.parse(JSON.stringify(project))
   for(let i=0;i<29;i++){
    const dx=(i-14)*.375,dy=((i*17)%29-14)*.25
    const translate=strokes=>strokes.map(line=>line.map(([x,y])=>[x+dx,y+dy]))
    const shifted={...raw,words:raw.words.map(w=>({...w,x:w.x+dx,y:w.y+dy})),
     paths:raw.paths.map(t=>({...t,lines:translate(t.lines),curves:translate(t.curves)}))}
    try{
     const q=Eagle34.fromPage(capture(shifted),1)
     all.push({i,dx,dy,same:signature(q)===base})
    }catch(e){all.push({i,dx,dy,same:false,reason:e.message})}
   }
   const safety=[]
   const mutation=(mode,fn)=>{
    const v=capture(raw)
    const changed={...v,words:v.words.map(a=>({...a})),paths:v.paths.map(a=>({...a}))}
    fn(changed)
    let blocked=false
    try{
     const decoded=Eagle34.decode(changed,1,raw);const alt=decoded&&Eagle34.projectFrom(decoded)
     blocked=!alt||signature(alt)!==base
    }catch{blocked=true}
    safety.push({mode,blocked})
   }
   mutation('power label',v=>{v.words.find(w=>w.s==='+5V').s='+3.3V'})
   mutation('removed tap',v=>{v.paths=v.paths.filter(a=>a.ink!=='#008000'||!a.lines.some(([[x,y]])=>Math.abs(x-104.4)<.25&&Math.abs(y-163.32)<.25))})
   mutation('conflicting labels',v=>{const w=v.words.find(w=>w.s==='D5');v.words.push({...w,s:'D9'})})
   return {readback,all,safety}
  },source(sample))
  fs.writeFileSync(path.join(root,'grid34.json'),JSON.stringify(probe,null,2))
  console.log('G34',probe.all.filter(t=>t.same).length,'/29',probe.all.filter(t=>!t.same).slice(0,2),probe.safety)
  assert.ok(probe.all.every(t=>t.same))
  assert.ok(probe.safety.every(t=>t.blocked))
  assert.equal(probe.readback.parts.find(t=>t.id==='Y1').name,'16MHz')
  assert.equal(probe.readback.pdf34.netCount,43)
  for(const [id,name] of Object.entries({RX:'Red LED',TX:'Green LED',L:'Yellow LED',PWR:'Green LED'})){
   assert.equal(probe.readback.parts.find(t=>t.id===id).name,name)
  }
  const c6=probe.readback.parts.find(t=>t.id==='C6')
  assert.deepEqual(c6.evidence34.pins.map(t=>t.net),['GND','3V3'])
  assert.equal(probe.readback.pdf34.terminals,149)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
