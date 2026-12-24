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
 // Independent reductions: two loaded Thevenin dividers and a ladder
 // collapsed from its far end. No solver functions in the reference path.
 const report=await p.evaluate(()=>{
  let state=0x31cafe
  function ohms(){
   state=(Math.imul(1664525,state)+1013904223)>>>0
   return [10,47,100,330,470,1000,2200,4700,10000,100000][state%10]
  }
  function solve(v,edges){
   const q=blank('verification');q.breadboard=false
   const nodes={g:['G:0','V:1'],s:['V:0']}
   const parts=[['ground','G',0],['battery','V',v]]
   for(const [a,b,r] of edges){
    const id='R'+parts.length
    parts.push(['resistor',id,r])
    ;(nodes[a]??=[]).push(id+':0')
    ;(nodes[b]??=[]).push(id+':1')
   }
   q.parts=parts.map(([t,id,value])=>({...template(t),id,value,bb:pos(0,0),pcb:pos(0,0),sch:pos(0,0)}))
   q.wires=[]
   for(const [a,...pins] of Object.values(nodes))for(const b of pins)q.wires.push({a,b,id:'w'+q.wires.length})
   const sim=Mixed.analog(q,1e6).step([])
   return {read:n=>sim.diff(nodes[n][0],'G:0'),current:i=>sim.result.readings['R'+(i+2)].current}
  }
  const parallel=(a,b)=>a*b/(a+b)
  const out={bridges:0,ladders:0,checks:0,volts:0,amps:0}
  function check(unit,a,b){
   if(!Number.isFinite(a-b))throw Error('Non-finite '+unit)
   out[unit]=Math.max(out[unit],Math.abs(a-b))
   out.checks++
  }
  for(let i=0;i<500;i++){
   const v=[-12,-3.3,0,1.8,3.3,5,9,12][i%8]
   const [a,b,c,d,r]=Array.from({length:5},ohms)
   const bridge=solve(v,[['s','x',a],['x','g',b],['s','y',c],['y','g',d],['x','y',r]])
   const x=v*b/(a+b),y=v*d/(c+d),left=parallel(a,b),right=parallel(c,d)
   const current=(x-y)/(left+r+right)
   check('amps',bridge.current(4),current)
   check('volts',bridge.read('x'),x-current*left)
   check('volts',bridge.read('y'),y+current*right)
   out.bridges++
   const n=1+(i+Math.floor(i/16))%16,rs=[],rp=[],z=[],edges=[]
   for(let k=0;k<n;k++){
    rs.push(ohms());rp.push(ohms())
    edges.push([k?'n'+(k-1):'s','n'+k,rs[k]],['n'+k,'g',rp[k]])
   }
   for(let k=n-1;k>=0;k--)z[k]=k===n-1?rp[k]:parallel(rp[k],rs[k+1]+z[k+1])
   const ladder=solve(v,edges)
   let u=v
   for(let k=0;k<n;k++){
    const flow=u/(rs[k]+z[k])
    u=flow*z[k]
    check('amps',ladder.current(2*k),flow)
    check('volts',ladder.read('n'+k),u)
   }
   out.ladders++
  }
  return out
 })
 console.log('Thevenin and ladder comparisons, maximum absolute errors',report)
 assert.equal(report.bridges+report.ladders,1000)
 assert.ok(report.volts<1e-8&&report.amps<1e-10)
 }finally{await b.close()}
})()
