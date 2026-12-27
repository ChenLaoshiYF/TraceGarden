// Run with node tests/audit33.cjs [output.json] against the shipped editor.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await browser.newPage()
 await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 const rows=await p.evaluate(async()=>{
  const rows=[]
  for(const [name,data] of EXAMPLES){
   const f=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name.split('/').at(-1))
   const {project:q,warnings}=await Fritzing.read(f)
   q.breadboard=false;validate(q)
   const before=JSON.stringify(q),raw=Lab32.dc(q,false),a=Lab32.dc(q),rep=Engineering.review(q)
   if(before!==JSON.stringify(q)||JSON.stringify(raw.pinNet)!==JSON.stringify(a.pinNet)||rep.solved!==a.ok)throw Error(name+' changed nets or inconsistent solve')
   if(a.idle41){
    if(raw.ok||!a.ok||a.loads.length||a.rails.length!==2||a.rails.some(s=>!(Math.abs(s.amps)<1e-9)))throw Error('reset current '+name)
    const board=q.parts.find(Power33.known)
    const bad={...board,connectorIds:[]}
    for(const sample of [{nominal33:false},{wires:[]},{parts:q.parts.map(t=>t===board?bad:t)}]){
     if(Lab32.dc({...q,...sample}).ok)throw Error('unsafe reset '+name)
    }
   }
   const codes=[...new Set(raw.issues.map(i=>i.code))].sort()
   const boards=q.parts.filter(Power33.known)
   const missing=warnings.filter(w=>/引脚推断|缺少定义/.test(w))
   const topo=warnings.filter(w=>/悬空线段|独立线段/.test(w)).concat(raw.issues.filter(i=>i.code===7).map(i=>i.id+' '+i.message))
   const models=a.unmodeled.map(id=>id+' '+q.parts.find(p=>p.id===id).name)
   const cause=raw.ok?'原图可求解':!codes.includes(9)?'其他求解错误':boards.length?'缺电源 · Uno 供电端口未建模':'缺电源 · 无明确激励'
   const loads=Object.entries(a.readings).filter(([id,r])=>Math.abs(r.current)>1e-9&&q.parts.some(t=>t.id===id&&!['battery','current','ground','ammeter','voltmeter'].includes(t.type))).map(([id])=>id)
   const why=a.railFailure||(!a.ok?'没有受支持的板载激励':'')
   if(a.scenario&&(!a.rails?.length||a.rails.some(r=>!Number.isFinite(r.amps)||!Number.isFinite(a.nets.find(n=>n.id===r.net).voltage))))throw Error(name+' invalid rails')
   rows.push({name,raw:raw.ok,idle41:!!a.idle41,ok:a.ok,cause,codes,board:boards.map(b=>b.moduleId),missing,topo,models,why,rails:a.rails||[],loads,scenario:a.scenario||''})
  }
  return rows
 })
 const fixed=rows.filter(r=>!r.raw&&r.ok)
 const totals={files:rows.length,raw:rows.filter(r=>r.raw).length,failed:rows.filter(r=>!r.raw).length,ok:rows.filter(r=>r.ok).length,fixed:fixed.length,load:fixed.filter(r=>r.loads.length).length}
 console.log(totals)
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify({totals,rows},null,2)+'\n')
 assert.equal(rows.filter(r=>r.idle41).length,8)
 assert.ok(fixed.filter(r=>!r.idle41).length>=73)
 assert.equal(totals.files,124);assert.equal(totals.raw,19);assert.equal(totals.failed,105)
 assert.ok(rows.every(r=>r.raw||r.codes.includes(9)));assert.ok(fixed.length>=73)
 const checks=await p.evaluate(async()=>{
  const [name,d]=EXAMPLES.find(([n])=>n==='core/AnalogInputFSR.fzz')
  const {project:q}=await Fritzing.read(new File([Uint8Array.from(atob(d),c=>c.charCodeAt(0))],name.split('/').at(-1)))
  q.breadboard=false;validate(q)
  const b=q.parts.find(Power33.known),[g,v,t]=Power33.terminals(b)
  const c={...q,parts:[b,{...template('resistor'),id:'RX',value:1000,bb:pos(30,50)}],wires:[{id:'WX1',a:v[0],b:'RX:0'},{id:'WX2',a:g[0],b:'RX:1'}]}
  const solve=changes=>Lab32.dc({...c,...changes})
  const ok=solve({}),read=ok.readings.RX
  const voltage=solve({wires:[{...c.wires[0],a:t[0]},c.wires[1]]}).readings.RX.voltage
  const cases=[{nominal33:false},{sourceInfo:{}},{wires:c.wires.slice(0,1)},{wires:[...c.wires,{id:'WS',a:g[0],b:v[0]}]},
    {wires:[...c.wires,{id:'WS',a:t[0],b:v[0]}]},{parts:[{...b,connectorIds:[]},c.parts[1]]}]
  if(cases.some(z=>solve(z).ok))throw Error('unsafe supply inferred')
  replace(validate(q))
  if(!analysis.scenario)throw Error('no rail in editor')
  Lab32.power();$('#nominal33').click()
  if(analysis.ok)throw Error('power off ignored')
  $('#modal').close();undo()
  if(!analysis.ok)throw Error('undo failed')
  return [read.voltage,read.current,ok.rails[0].amps,voltage]
 })
 ;[5,.005,.005,3.3].forEach((v,i)=>assert.ok(Math.abs(checks[i]-v)<1e-8,JSON.stringify(checks)))
 console.log('PASS nominal supply, 5 V / 3.3 V, current sign, disable & undo, no fake CAD endpoints')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
