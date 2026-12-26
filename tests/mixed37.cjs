// Compare a six-board mixed simulation against a closed-form RC response.
// The reference only consumes GPIO commands and the component values.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const q=JSON.parse(fs.readFileSync(path.join(__dirname,'../examples/duplex32.tgarden')))
const table=Object.fromEntries(q.parts.map(p=>[p.id,p.value]))
function reference(ports){
 const v=[0,0]
 return ports.map(row=>[1,2].map((k,i)=>{
  const [,,source,rd]=row.find(([id,pin])=>id===(i?'U6':'U2')&&pin===(i?11:4))
  assert.equal(rd,33)
  assert.ok(source===5||source===0)
  const r=table['RF'+k],c=table['CF'+k],led=table['RL'+k],vf=table['D'+k],pull=table['RB'+k+'T']
  const on=source>0,g=1/(led+(on?1:1e11)),req=1/(1/rd+1/pull+g)
  const final=(source/rd+(on?vf*g:0))*req
  const next=final+(v[i]-final)*Math.exp(-1/(q.lab32.hz*(req+r)*c))
  for(const cap of [v[i],next])assert.equal((final*r+cap*req)/(r+req)>vf,on)
  v[i]=next
  return next
 }))
}
async function main(){
 const headless=process.argv.includes('--kernel')
 const browser=headless?null:await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=headless?require('./kernel37.cjs').kernel():await browser.newPage({offline:true})
  const errors=[]
  if(!headless)p.on('pageerror',e=>errors.push(e.message))
  if(!headless)await p.goto(pathToFileURL(path.join(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  const data=await p.evaluate(async project=>{
   if(!await Engine.ready)throw Error('Wasm unavailable')
   const q=validate(project),{devices,probes,reference,hz,ticks}=q.lab32
   async function run(k,reversed=false){
    const ports=[]
    const start=performance.now()
    const result=await Parallel.run(q,reversed?[...devices].reverse():devices,ticks,r=>{
     ports.push(r.outputs.map(d=>[d.id,d.pin,d.volts,d.ohms]))
     return [...probes.map(a=>r.diff(a,reference)),r.result.readings.D1.current,r.result.readings.D2.current]
    },()=>false,hz,k)
    return {...result,ports,ms:performance.now()-start}
   }
   const runs=[]
   for(const k of [1,2,4,8,16,32,64])runs.push(await run(k))
   const reversed=await run(16,true),auto=await Lab32.sample(q),invalid=[]
   for(const k of [0,65,-1,1.1,NaN]){
    try{await Lab32.sample(q,{substeps:k})}catch(e){invalid.push(e.message)}
   }
   let singular=false
   try{Signals.solve([[1,1,2],[2,2,4]])}catch(e){singular=e.message.includes('奇异')}
   return {runs,reversed,auto,invalid,singular}
  },q)
  const {runs,reversed,auto,invalid,singular}=data
  assert.ok(singular)
  assert.equal(invalid.length,5)
  assert.ok(invalid.every(s=>s.includes('子步')))
  assert.equal(auto.substeps,16)
  assert.equal(auto.solver,'rust-mna')
  assert.equal(auto.channels.length,10)
  assert.deepEqual(auto.warnings,[])
  const baseline=runs[0],exact=reference(baseline.ports)
  let prev=Infinity
  for(const run of runs){
   const {cycles,ports,samples,substeps:k,ms}=run
   assert.deepEqual(cycles,baseline.cycles)
   assert.deepEqual(ports,baseline.ports)
   assert.equal(samples.length,512)
   const errs=samples.flatMap((r,t)=>[Math.abs(r[3]-exact[t][0]),Math.abs(r[7]-exact[t][1])])
   const peak=Math.max(...errs),ok=errs.filter(e=>e<=.05).length
   console.log('substeps',k,'within 50 mV',ok,'/1024, peak',+(1000*peak).toFixed(4),'mV, ms',Math.round(ms))
   assert.ok(peak<prev)
   if(k===1)assert.equal(ok,774)
   if(k>=8)assert.equal(ok,1024)
   prev=peak
  }
  assert.deepEqual(auto.samples,runs[4].samples)
  for(let t=0;t<512;t++)for(let channel=0;channel<10;channel++)
   assert.ok(Math.abs(reversed.samples[t][channel]-auto.samples[t][channel])<1e-9,'MCU order affected sample '+t)
  const file=process.argv.slice(2).find(p=>p!=='--kernel')
  if(file)fs.writeFileSync(file,JSON.stringify({runs,auto,exact}))
  assert.deepEqual(errors,[])
  console.log('PASS clocks, GPIO, closed-form RC, channel consistency 5120/5120, invalid steps, singular matrix')
 }finally{if(browser)await browser.close()}
}
main().catch(e=>{console.error(String(e.stack).slice(0,1100));process.exitCode=1})
