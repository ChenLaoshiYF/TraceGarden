// Observability experiments, not measurements of an unmodified sketch.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
;(async()=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await browser.newPage()
  await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  const rows=await p.evaluate(async()=>{
   const rows=[]
   for(const [name,data] of EXAMPLES){
    const {project:q}=await Fritzing.read(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name.split('/').at(-1)))
    q.breadboard=false;validate(q)
    const z=Lab32.dc(q)
    if(!z.rails||z.loads.length||z.idle41)continue // fixed cohort of 44 externally supplied networks
    const before=JSON.stringify(q),b=q.parts.find(Power33.known)
    const trials=[]
    const check=(action,t)=>{
     const currents=[]
     for(const part of q.parts){
      if(['ground','junction','switch','ammeter','voltmeter','custom'].includes(part.type))continue
      const r=t.readings[part.id]
      if(r&&Math.abs(r.current)>1e-9)currents.push({id:part.id,amps:r.current})
     }
     trials.push({action,ok:t.ok,currents:t.ok?currents:[]})
    }
    for(const sw of q.parts.filter(t=>t.type==='switch')){
     const v=structuredClone(q);v.parts.find(s=>s.id===sw.id).value=sw.value?0:1
     check(sw.id+(sw.value?' open':' closed'),Lab32.dc(v))
    }
    for(const [i,label] of b.pins.entries()){
     const port=label.match(/^D[0-9]+/i)?.[0]
     if(!port||!q.wires.some(w=>[w.a,w.b].includes(b.id+':'+i)))continue
     for(const state of [0,1])check(port+'='+state,Lab32.dc(q,true,{[b.id+':'+port]:state}))
    }
    if(before!==JSON.stringify(q))throw Error('mutated original '+name)
    const positive=trials.filter(t=>t.currents.length)
    rows.push({name,trials,sw:positive.some(t=>!t.action.includes('=')),gpio:positive.some(t=>t.action.includes('=')),missing:z.unmodeled.map(id=>q.parts.find(p=>p.id===id).name)})
   }
   return rows
  })
  assert.equal(rows.length,44)
  const c=rows.filter(r=>r.sw||r.gpio)
  console.log('D05',c.length,'/',rows.length,'switch',rows.filter(r=>r.sw).length,'gpio',rows.filter(r=>r.gpio).length,'trials',rows.reduce((s,r)=>s+r.trials.length,0))
  if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(rows,null,2)+'\n')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
