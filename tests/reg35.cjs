// Entire local FZZ corpus. Condition on original connectivity, then clip a load onto the output rail.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await browser.newPage()
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(require('node:url').pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
  const rows=await p.evaluate(async()=>{
   const rows=[]
   for(const [name,data] of EXAMPLES){
    const {project:q}=await Fritzing.read(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name))
    q.breadboard=false;validate(q)
    if(q.parts.some(Lab32.uno)||Lab32.dc(q).ok)continue
    const before=JSON.stringify(q)
    if(!q.parts.some(Reg35.known)){
     rows.push({name,skipped:true,links:Lab32.dc(q,false).nets.filter(n=>n.pins.length>1).length})
     continue
    }
    const result=Reg35.run(q)
    if(before!==JSON.stringify(q))throw Error('input changed')
    const rejected=fn=>{
     const c=structuredClone(q),u=c.parts.find(Reg35.known)
     fn(c,u)
     try{Reg35.run(c);return false}catch{return true}
    }
    const guards=[rejected((c,u)=>u.pins.reverse()),rejected((c,u)=>u.connectorIds.reverse()),
     rejected((c,u)=>c.wires.push({id:'short',a:u.id+':1',b:u.id+':2'})),
     rejected(c=>c.parts.push({...template('battery'),id:'Vext'}))]
    rows.push({name,guards,result,q})
   }
   return rows
  })
  const solved=rows.filter(t=>!t.skipped)
  assert.equal(solved.length,4)
  assert.deepEqual(rows.filter(t=>t.skipped).map(t=>[t.name,t.links]),[['core/Shields/ComposedArduinoR4WifiShield.fzz',0]])
  let count=0
  for(const r of solved){
   assert.deepEqual(r.guards,[true,true,true,true])
   for(const c of r.result.cases){
    if(c.closed){
     const expected=r.result.path==='D3'?.7+c.amp:r.result.path==='S3'?.05*c.amp:0
     assert.ok(Math.abs(c.vin-(c.source-expected))<2e-6)
     assert.ok(Math.abs(c.vout-Math.min(5,c.vin-2))<2e-6)
     assert.ok(Math.abs(c.vout/c.ohms-c.load)<1e-8)
     assert.ok(Math.abs(c.load+.005-c.amp)<2e-7)
     assert.ok(c.watts>0)
    }else{
     assert.equal(c.vin,null)
     assert.equal(c.watts,null)
     assert.ok(Math.abs(c.vout)<1e-8&&Math.abs(c.amp)<1e-8)
    }
    count++
   }
  }
  assert.equal(count,25)
  await p.evaluate(q=>replace(q),solved[3].q)
  await p.locator('[data-do=reg35]').first().click({timeout:5000})
  assert.match(await p.locator('#modal pre').innerText(),/断开/)
  assert.deepEqual(errors,[])
  if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(rows,null,2))
  console.log('D21 4/5 D22 25/25 16 negative checks; isolated shield has no multi-terminal nets')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
