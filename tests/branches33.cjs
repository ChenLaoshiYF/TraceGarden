// Bench probes for four specific examples. Logic inputs and equivalent loads are test assumptions.
// This does not emulate firmware, hardware current limits, or propagation delay.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const page=await browser.newPage()
 await page.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 // Derive the four scenarios from the shipping examples, never edit the originals.
 const tests=await page.evaluate(async()=>{
 const rows=[]
 for(const [name,data] of EXAMPLES){
  if(!/^core\/(Shift_Register(_2x)?|Photocell|npnPowerTransistor)\.fzz$/.test(name))continue
  const {project:q}=await Fritzing.read(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name.split('/').at(-1)))
  q.breadboard=false;validate(q)
  rows.push({name,q})
 }
 if(rows.length!==4)throw Error('Missing reference projects')
 const pick=name=>structuredClone(rows.find(t=>t.name.endsWith('/'+name+'.fzz')).q)
 function ok(v,n){if(!v)throw Error(n)}
 function pin(c,n){const i=c.pins.indexOf(n);ok(i>=0,'pin '+n);return c.id+':'+i}
 function shift(q,repair){
  const regs=q.parts.filter(c=>c.moduleId==='1a7828b6466fac9fd042221e931124c4')
  const m=q.parts.find(Power33.known),io=n=>pin(m,m.pins.find(t=>t.match(/^D\d+/)?.[0]===n))
  let sim=Lab32.dc(q)
  const net=a=>sim.pinNet[a], same=(a,b)=>net(a)===net(b)&&net(a)!=null
  const ground=pin(m,'GND'),hi=pin(m,'5V')
  const getFirst=()=>regs.find(c=>same(io('D11'),pin(c,'DS')))
  const bad=regs.find(c=>same(io('D11'),pin(c,"Q7'")))
  const before=JSON.stringify(q)
  if(bad){
   ok(!same(pin(bad,'DS'),io('D11'))&&!q.wires.some(w=>[w.a,w.b].includes(pin(bad,'DS'))),'DS wired')
   if(!repair)return {error:'D11 tied to serial output and DS floating'}
   const wire=q.wires.find(w=>[w.a,w.b].includes(io('D11'))&&[w.a,w.b].includes(pin(bad,"Q7'")))
   ok(wire,'ambiguous')
   const key=wire.a===io('D11')?'b':'a'
   wire[key]=pin(bad,'DS')
   wire.bb=[];wire.sch=[];wire.pcb=[]
   q.name+=' · 测试副本 D11 接 DS'
   sim=Lab32.dc(q)
  }
  const order=[getFirst()]
  while(order.length<regs.length){
   const next=regs.find(c=>!order.includes(c)&&same(pin(c,'DS'),pin(order.at(-1),"Q7'")))
   ok(next,'broken serial chain');order.push(next)
  }
  ok(order.length===regs.length,'chain')
  const outs=[]
  for(const c of order){
   for(const [label,target] of [['GND',ground],['OE',ground],['MR',hi],['VCC',hi],['SH_CP',io('D12')],['ST_CP',io('D8')]])ok(same(pin(c,label),target),'control '+label)
   for(let i=0;i<8;i++){
    const a=pin(c,'Q'+i)
    const R=q.parts.find(r=>r.type==='resistor'&&[0,1].some(j=>same(a,r.id+':'+j)))
    ok(R,'missing resistor')
    const node=R.id+(same(a,R.id+':0')?':1':':0')
    const led=q.parts.find(r=>r.type==='led'&&same(node,pin(r,'anode'))&&same(ground,pin(r,'cathode')))
    ok(led,'missing LED')
    outs.push({a,led:led.id,r:R.id})
   }
  }
  ok(new Set(outs.map(v=>v.led)).size===outs.length,'duplicate led')
  const trials=[]
  for(const target of [0,...outs.map((_,i)=>1<<i),0x55aa&((1<<outs.length)-1)]){
   const serial=order.map(()=>0),stored=order.map(()=>0)
   for(let j=outs.length-1;j>=0;j--){
    let ds=(target>>j)&1
    for(let i=0;i<serial.length;i++){
     const carry=serial[i]>>7
     serial[i]=((serial[i]<<1)|ds)&255
     ds=carry
    }
    ok(stored.every(b=>!b),'premature latch')
   }
   for(let i=0;i<stored.length;i++)stored[i]=serial[i]
   const latch=stored.reduce((mask,byte,i)=>mask|(byte<<(8*i)),0)
   const z=structuredClone(q)
   for(const [i,o] of outs.entries()){
    const id='OutputR'+i
    z.parts.push({...template('resistor'),value:33,id,bb:{x:5000+i*100,y:4000,r:0}})
    z.wires.push({a:id+':0',b:(latch>>i)&1?hi:ground,id:id+'p'},{a:id+':1',b:o.a,id:id+'n'})
   }
   const d=Lab32.dc(z)
   ok(d.ok,'DC')
   let observed=0
   const amps=outs.map(({led,r},i)=>{
    const a=Math.abs(d.readings[led].current)
    ok(Math.abs(a-Math.abs(d.readings[r].current))<1e-7,'KCL')
    if(a>1e-6)observed|=1<<i
    return a
   })
   ok(observed===target,'LED state '+observed+' '+target)
   trials.push({target,observed,amps})
  }
  if(!bad)ok(before===JSON.stringify(q),'changed source')
  return {outs,trials,copy:bad?q:null}
 }
 const fault=shift(pick('Shift_Register_2x'),false);ok(fault.error,'expected conflict')
 const single=shift(pick('Shift_Register'),false),dual=shift(pick('Shift_Register_2x'),true)
 const ldr=[1000,10000,100000].map(R=>{
  const q=pick('Photocell'),p=q.parts.find(t=>t.moduleId==='2010BBCD20113PhotocellModuleID')
  ok(p.pins.join()==='pin 0,pin 1','LDR pins')
  p.type='resistor';p.value=R
  const d=Lab32.dc(q),m=q.parts.find(Power33.known)
  const v=d.nets.find(n=>n.id===d.pinNet[pin(m,'A2')]).voltage
  ok(d.ok&&Math.abs(v-5*10000/(10000+R))<1e-6,'A2 '+v)
  return {R,v}
 })
 const bjt=[0,1].map(state=>{
  const q=pick('npnPowerTransistor'),p=q.parts.find(t=>t.moduleId==='1238DBDC00')
  ok(p.pins.join()==='base,collector,emitter','BCE expected')
  const inds=[2,0,1],m=q.parts.find(Power33.known)
  for(const w of q.wires)for(const k of ['a','b'])if(w[k].startsWith(p.id+':'))w[k]=p.id+':'+inds.indexOf(Number(w[k].split(':')[1]))
  p.type='npn';p.value=100;p.pins=['E','B','C'];p.connectorIds=inds.map(i=>p.connectorIds[i])
  const d=Lab32.dc(q,true,{[m.id+':D9']:state})
  const led=q.parts.filter(t=>t.type==='led').map(t=>Math.abs(d.readings[t.id].current))
  const ic=d.readings[p.id].current
  ok(d.ok&&led.length===4&&led.every(a=>state?a>1e-3:a<1e-9),'BJT drive')
  ok(Math.abs(led.reduce((a,b)=>a+b,0)-ic)<1e-7,'BJT collector KCL')
  return {state,ok:d.ok,led,ic}
 })
 return {fault,single,dual,ldr,bjt}
 })
 const dir=process.argv[2]?path.resolve(process.argv[2])+path.sep:null
 const copy=tests.dual.copy
 assert.ok(copy)
 if(dir){
  fs.mkdirSync(dir,{recursive:true})
  assert.equal(fs.readdirSync(dir).length,0,'Use an empty output directory')
  fs.writeFileSync(dir+'双595-换孔测试副本.tgarden',JSON.stringify(copy),{flag:'wx'})
 }
 delete tests.dual.copy
 if(dir)fs.writeFileSync(dir+'受控支路复测.json',JSON.stringify(tests,null,2),{flag:'wx'})
 assert.equal(tests.single.trials.length,10)
 assert.equal(tests.dual.trials.length,18)
 console.log('D06',tests.single.trials.length+tests.dual.trials.length,'/28 controlled output masks. D07',tests.ldr.length,'/3 A2 voltages. D08',tests.bjt.length,'/2 D9 states. Original dual:',tests.fault.error)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
