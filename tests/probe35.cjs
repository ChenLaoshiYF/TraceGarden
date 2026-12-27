// Independent counts from the original embedded FZZ set, without editing a fixture.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(require('node:url').pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
  const cases=await page.evaluate(async()=>{
   const rows=[]
   for(const [name,data] of EXAMPLES){
    const {project:q}=await Fritzing.read(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name))
    q.breadboard=false;validate(q)
    const raw=Lab32.dc(q,false),base=Lab32.dc(q)
    if((base.ok&&!base.idle41)||!q.parts.some(Lab32.uno))continue // retain reset-only boards for active sweeps
    const before=JSON.stringify(q)
    const row={name,reason:base.idle41?base.scenario:base.railFailure,raw:raw.ok}
    try{
     const run=Probe35.sweep(q)
     row.delta=run.ports.filter(r=>r.changes.length>0).length
     row.displays=run.displays
     row.pulses=run.pulses
     row.clips=run.clips
     row.warnings=run.warnings
     row.active=!!row.delta||row.pulses.some(t=>t.rise>.1&&t.rise>t.fall)||row.displays.some(t=>t.active>0)
    }catch(e){row.error=e.message}
    if(before!==JSON.stringify(q))throw Error(name+' modified input')
    rows.push(row)
   }
   return rows
  })
  if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(cases,null,2))
  const display=cases.flatMap(t=>t.displays||[]),cells=display.flatMap(t=>t.cells)
  const io=cases.filter(t=>t.reason?.includes('GPIO'))
  const piezo=io.flatMap(t=>t.pulses||[])
  console.log('D17',io.filter(t=>t.active).length,'/',io.length,'D18',cases.filter(t=>t.active).length,'/',cases.length,'D19',display.reduce((n,t)=>n+t.active,0),'/',cells.length)
  for(const t of cases)if(!t.active||t.warnings?.length)console.log(t.name,t.error||t.warnings)
  const open=cases.find(t=>t.name.endsWith('/treeduino.fzz'))
  console.log('D20',open.clips.length,'/ 6 external clips',open.clips[0])
  assert.equal(open.active,false)
  assert.equal(open.clips.length,6)
  assert.ok(open.clips.every(c=>c.amps>.012&&c.amps<.015))
  assert.equal(cases.length,27)
  assert.equal(cases.filter(t=>t.active).length,26)
  assert.equal(cells.length,294)
  assert.equal(display.reduce((n,t)=>n+t.active,0),282)
  assert.equal(cells.filter(c=>c.error==='无独立驱动').length,12)
  assert.equal(io.length,18)
  assert.equal(io.filter(t=>t.active).length,18)
  assert.equal(piezo.length,3)
  for(const s of piezo){
   const R=s.input?1e6:33,V=s.input?1:5,r=Math.pow(1+1/(s.hz*R*s.capacitance),-s.steps)
   assert.ok(Math.abs(s.rise-V*(1-r))<1e-4&&Math.abs(s.fall-V*r*(1-r))<1e-4)
  }
  assert.ok(cases.every(t=>!t.raw))
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
