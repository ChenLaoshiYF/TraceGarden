const assert=require('node:assert/strict'),path=require('path')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await b.newPage()
 await p.goto(require('url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 const results=await p.evaluate(()=>{
  function series(type,value,r,v){
   const q=blank('series');q.breadboard=false
   q.parts=[['ground','G',0],['battery','V',v],['resistor','R',r],[type,'X',value]].map(([t,id,value])=>({...template(t),id,value,bb:pos(0,0),pcb:pos(0,0),sch:pos(0,0)}))
   q.wires=[['G:0','V:1'],['V:0','R:0'],['R:1','X:0'],['G:0','X:1']].map(([a,b],i)=>({a,b,id:'w'+i}))
   return q
  }
  const runs=[]
  for(const [t,vf] of [['diode',.7],['led',1.9]])for(const r of [10,330,10000])for(const v of [-5,0,vf-.05,vf,vf+.05,5]){
   const sim=Mixed.analog(series(t,vf,r,v),1e6).step([])
   const a=sim.result.readings
   const expected=v>vf*(1+1e-11*r)?(v-vf+vf*1e-11)/(r+1):v*1e-11/(1+r*1e-11)
   runs.push({t,v,r,error:Math.abs(expected-a.X.current),kcl:Math.abs(a.R.current-a.X.current),balance:Math.abs(a.X.power+a.R.power+a.V.power)})
  }
  for(const type of ['capacitor','inductor']){
   const c=type==='capacitor',q=series(type,c?1e-6:1,1000,5),sim=Mixed.analog(q,1e6)
   let err=0
   for(let i=1;i<=4000;i++){
    const v=sim.step([]).diff('X:0','G:0'),decay=Math.exp(-i/1000)
    err=Math.max(err,Math.abs(v-5*(c?1-decay:decay)))
   }
   runs.push({type,err})
  }
  const q=series('diode',.7,1000,0)
  q.parts[1].pulse={low:-3,high:5,delay:2e-6,rise:0,fall:0,width:2e-6,period:4e-6,cycles:3}
  const core=Mixed.analog(q,1e6)
  const toggles=Array.from({length:16},()=>core.step([]).result.readings.X.current>.004)
  return {runs,toggles}
 })
 for(const r of results.runs){
  if(r.type)assert.ok(r.err<.001,JSON.stringify(r))
  else assert.ok(r.error<1e-10&&r.kcl<1e-10&&r.balance<1e-9,JSON.stringify(r))
 }
 assert.deepEqual(results.toggles.map(Number).join(''),'0011001100110000')
 console.log('PASS 36 diode/LED DC points, pulsed recovery, RC/RL peak errors (V)',results.runs.slice(-2))
 }finally{await b.close()}
})()
