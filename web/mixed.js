// Classic 12-clock 8051 GPIO subset. Reject unknown operations explicitly.
const Mixed=(()=>{
 function mcs51(p,mode,decode){
  const bytes=mode==='clock'?[0xb2,0x90,0x80,0xfc]:mode==='relay'?[0xa2,0x91,0x92,0x90,0x80,0xfa]:
   Array.from(new Uint8Array(decode(mode,/52$/.test(p.moduleId)?8192:4096).buffer))
  const mem=new Uint8Array(256),input=new Uint8Array(4)
  const ports={}
  for(let k=0;k<4;k++){
   const addr=128+16*k
   mem[addr]=255
   ports[k]={
    pinState:i=>!(mem[addr]&(1<<i))?0:k===0?2:3,
    setPin(i,v){input[k]=(input[k]&~(1<<i))|(+v<<i)}
   }
  }
  let pc=0
  const next=()=>{if(pc>=bytes.length)throw Error(p.id+' 程序地址越界');return bytes[pc++]}
  function read(a){
   if(a>=128&&a<=176&&a%16===0)return mem[a]&input[(a-128)/16]
   if(a>=128&&![136,137,138,139,140,141,208,224,240].includes(a))throw Error(p.id+' 未模拟 SFR '+a.toString(16))
   return mem[a]
  }
  function write(a,v){read(a);mem[a]=v}
  const address=b=>b<128?32+(b>>3):b&248
  function set(b,val){const a=address(b),m=1<<(b%8);write(a,val?mem[a]|m:mem[a]&~m)}
  function branch(take){const d=next();if(take)pc=(pc+(d<128?d:d-256))&65535}
  const cpu={cycles:0,step(){
   const op=next();let cost=1
   if(op===0){}
   else if(op===128){branch(true);cost=2}
   else if(op===2){pc=next()*256+next();cost=2}
   else if(op===0x75){write(next(),next());cost=2}
   else if(op===0x74)mem[224]=next()
   else if(op===0xe5)mem[224]=read(next())
   else if(op===0xf5)write(next(),mem[224])
   else if(op===0xa2){const b=next();set(215,read(address(b))&(1<<(b%8)))}
   else if(op===0x92){set(next(),mem[208]&128);cost=2}
   else if([0xc2,0xd2,0xb2].includes(op)){
    const b=next();set(b,op===0xb2?!(mem[address(b)]&(1<<(b%8))):op===0xd2)
   }else if(op===0x20||op===0x30){
    const b=next();branch(!!(read(address(b))&(1<<(b%8)))===(op===0x20));cost=2
   }else if(op>=0x78&&op<=0x7f)mem[(mem[208]&24)+(op&7)]=next()
   else if(op>=0xd8&&op<=0xdf){const a=(mem[208]&24)+(op&7);mem[a]--;branch(mem[a]!==0);cost=2}
   else throw Error(p.id+' 8051 暂不支持指令 0x'+op.toString(16)+'，地址 '+(pc-1))
   // Timers in internal-clock mode. External inputs and split mode require separate scheduling.
   for(let i=0;i<2;i++){
    if(!(mem[136]&(16<<(2*i))))continue
    const cfg=(mem[137]>>(4*i))&15,lo=138+i,hi=140+i
    if(cfg>2)throw Error(p.id+' 定时器仅支持内部时钟模式 0/1/2')
    const mask=cfg===0?31:255
    for(let n=0;n<cost;n++){
     if((mem[lo]&mask)!==mask){mem[lo]++;continue}
     mem[lo]=cfg===2?mem[hi]:0
     if(cfg!==2)mem[hi]++
     if(cfg===2||mem[hi]===0)mem[136]|=32<<(2*i)
    }
   }
   cpu.cycles+=12*cost
  }}
  return {cpu,ports}
 }
 // Backward Euler Norton companions, advanced once per clock after convergence.
 function transient(q,hz){
  const graph=conductive(q),states=[]
  graph.parts=graph.parts.map(p=>{
   if(!['capacitor','inductor'].includes(p.type))return p
   const c=p.type==='capacitor',r=c?1/(hz*p.value):hz*p.value
   if(!(Number.isFinite(r)&&r>0))throw Error(p.id+' 参数无效')
   const src={...template('current'),id:'__history'+states.length,value:0}
   if(q.parts.some(x=>x.id===src.id))throw Error('历史源位号冲突')
   states.push({id:p.id,c,r,src})
   return {...p,type:'resistor',value:r}
  })
  for(const {id,src} of states){
   graph.parts.push(src)
   for(let i=0;i<2;i++)graph.wires.push({a:id+':'+i,b:src.id+':'+i,id:src.id+'w'+i})
  }
  return {active:!!states.length,graph,advance(sim){
   for(const {id,c,r,src} of states){
    const v=sim.diff(id+':0',id+':1')
    if(!Number.isFinite(v))throw Error(id+' 储能元件未接入有效回路')
    const current=v/r+src.value
    src.value=c?-v/r:current
    sim.result.readings[id]={current,voltage:v,power:v*current}
   }
  }}
 }
 // PIC16F84A, 14-bit program words, four oscillator clocks per instruction cycle.
 function pic16(p,mode,decode){
  const init=[0x1683,0x1006,0x1283]
  const rom=mode==='clock'?[...init,0x1406,0x1006,0x2803]:
    mode==='relay'?[...init,0x1c86,0x2807,0x1406,0x2803,0x1006,0x2803]:decode(mode,2048)
  const mem=new Uint8Array(256),input=new Uint8Array(7),ports={}
  mem[3]=24;mem[133]=31;mem[134]=255
  for(const f of [5,6])ports[f===5?'A':'B']={
   pinState:i=>(mem[128+f]&(1<<i))?2:!(mem[f]&(1<<i))?0:f===5&&i===4?2:1,
   setPin(i,v){input[f]=(input[f]&~(1<<i))|(+v<<i)}
  }
  let pc=0,w=0
  function addr(op){
   const f=op&127
   if(f===3||f>=12&&f<=79)return f
   if(f===5||f===6)return f+((mem[3]&32)?128:0)
   throw Error(p.id+' PIC16 未模拟寄存器 '+f)
  }
  function read(a){
   if(a!==5&&a!==6)return mem[a]
   const dir=mem[a+128]
   return ((input[a]&dir)|(mem[a]&~dir))&(a===5?31:255)
  }
  const cpu={cycles:0,step(){
   if(pc>=rom.length)throw Error(p.id+' PIC16 程序地址越界')
   const op=rom[pc++];let cost=1
   if(op===0){}
   else if((op&0x7c00)===0x3000)w=op&255
   else if((op&0x7f80)===128)mem[addr(op)]=w
   else if((op&0x7800)===0x2800){pc=op&1023;cost=2}
   else if(op>=0x1000&&op<0x2000){
    const a=addr(op),v=read(a),mask=1<<((op>>7)&7)
    if(op<0x1800)mem[a]=op&1024?v|mask:v&~mask
    else if(!!(v&mask)===!!(op&1024)){pc++;cost=2}
   }else throw Error(p.id+' PIC16 暂不支持指令 '+op.toString(16))
   cpu.cycles+=4*cost
  }}
  return {cpu,ports}
 }
 // Common-reference modified nodal analysis for MCU and single-pole op-amp circuits.
 function analog(q,hz){
  if(!Number.isFinite(hz)||hz<=0)throw Error('采样频率无效')
  const graph=conductive(q),topology=Engine.analyze(graph),net=k=>topology.pinNet[k]
  const controller=graph.parts.find(Controllers.test)
  const pin=controller?.pins.findIndex(s=>/^(GND|VSS)$/.test(s))
  const ground=graph.parts.find(p=>p.type==='ground')
  const ref=ground?net(ground.id+':0'):controller&&pin>=0?net(controller.id+':'+pin):null
  if(!ref)throw Error('混合模拟电路需要公共参考节点')
  const branches=[],sources=[]
  for(const p of graph.parts){
   if(['ground','junction','note'].includes(p.type)||Controllers.test(p))continue
   const ns=p.pins.map((_,i)=>net(p.id+':'+i))
   if(p.opamp){
    if(ns.length!==5||![p.opamp.gain,p.opamp.gbw].every(x=>Number.isFinite(x)&&x>0))throw Error(p.id+' 运放模型或引脚无效')
    sources.push({p,n:[ns[4],ref],control:ns.slice(0,2),rails:ns.slice(2,4),last:0})
   }else if(p.type==='battery'){
    sources.push({p,n:ns})
   }else if(['resistor','capacitor','inductor','current','diode','led'].includes(p.type)){
    if(ns.length!==2||!Number.isFinite(p.value)||p.type!=='current'&&!(p.value>0))throw Error(p.id+' 无效参数')
    branches.push({p,n:ns,last:0})
   }else throw Error(p.id+' 暂无联合模拟模型')
  }
  // Continuous two-slope I/V curve. 1 ohm forward incremental resistance,
  // 10 pS reverse leakage. No avalanche, capacitance or thermal model.
  const junctions=branches.filter(b=>['diode','led'].includes(b.p.type))
  const leakage=1e-11
  const dt=1/hz
  function sourceVoltage(p,time){
   if(p.generator)return Signals.excitation(p.generator,time)
   const shape=p.pulse
   if(!shape)return p.value
   const elapsed=time-shape.delay+Math.max(dt,shape.period)*1e-12
   if(elapsed<0||shape.cycles&&elapsed>=shape.period*shape.cycles)return shape.low
   const t=elapsed%shape.period
   if(t<shape.rise)return shape.low+(shape.high-shape.low)*t/shape.rise
   if(t<shape.rise+shape.width)return shape.high
   if(t<shape.rise+shape.width+shape.fall)return shape.high+(shape.low-shape.high)*(t-shape.rise-shape.width)/shape.fall
   return shape.low
  }
  let tick=0
  function step(drivers){
   const active=new Set(branches.concat(sources).flatMap(b=>[...b.n,...(b.control||[]),...(b.rails||[])]))
   for(const d of drivers){active.add(net(d.id+':'+d.pin));active.add(net(d.id+':'+d.ref))}
   active.delete(ref)
   const nodes=[...active],n=nodes.length,m=n+sources.length
   if(m>96)throw Error('联合模拟矩阵超过 96 个未知量')
   const index=new Map(nodes.map((k,i)=>[k,i]))
   const idx=k=>k===ref?-1:index.get(k)
   const modes=new Map(),on=new Set(junctions.filter(b=>b.on))
   const limit=Math.max(18,2*junctions.length+8)
   let solution,at
   for(let iteration=0;iteration<limit;iteration++){
    const a=Array.from({length:m},()=>new Float64Array(m+1))
    const stamp=(i,j,x)=>{if(i>=0&&j>=0)a[i][j]+=x}
    const rhs=(i,x)=>{if(i>=0)a[i][m]+=x}
    function conduct(pair,g,h=0){
     const [i,j]=pair.map(idx)
     stamp(i,i,g);stamp(j,j,g);stamp(i,j,-g);stamp(j,i,-g)
     rhs(i,-h);rhs(j,h)
    }
    for(const b of branches){
     const {p,n,last}=b
     if(p.type==='resistor')conduct(n,1/p.value)
     else if(p.type==='capacitor')conduct(n,p.value/dt,-p.value/dt*last)
     else if(p.type==='inductor')conduct(n,dt/p.value,last)
     else if(p.type==='current')conduct(n,0,p.value)
     else if(on.has(b))conduct(n,1,(leakage-1)*p.value)
     else conduct(n,leakage)
    }
    for(const d of drivers){
     const pair=[net(d.id+':'+d.pin),net(d.id+':'+d.ref)]
     conduct(pair,1/d.ohms,-d.volts/d.ohms)
    }
    for(const [k,b] of sources.entries()){
     const [i,j]=b.n.map(idx),r=n+k
     stamp(i,r,1);stamp(j,r,-1)
     stamp(r,i,1);stamp(r,j,-1)
     if(!b.p.opamp){rhs(r,sourceVoltage(b.p,tick*dt));continue}
     const mode=modes.get(k)
     if(mode!==undefined){
      stamp(r,idx(b.rails[mode]),-1)
      continue
     }
     const op=b.p.opamp,mem=op.gain/(2*Math.PI*op.gbw*dt)
     stamp(r,i,mem);stamp(r,j,-mem)
     stamp(r,idx(b.control[0]),-op.gain);stamp(r,idx(b.control[1]),op.gain)
     rhs(r,mem*b.last)
    }
    solution=Signals.solve(a)
    at=k=>k===ref?0:index.has(k)?solution[index.get(k)]:null
    let changed=false
    for(const b of junctions){
     const delta=at(b.n[0])-at(b.n[1])-b.p.value
     if(delta>1e-12&&!on.has(b)){on.add(b);changed=true}
     if(delta< -1e-12&&on.has(b)){on.delete(b);changed=true}
    }
    for(const [k,b] of sources.entries()){
     if(!b.p.opamp)continue
     const lo=at(b.rails[0]),hi=at(b.rails[1])
     if(!(hi>lo))throw Error(b.p.id+' 请核对运放供电')
     const op=b.p.opamp,mem=op.gain/(2*Math.PI*op.gbw*dt)
     const demand=(op.gain*(at(b.control[0])-at(b.control[1]))+mem*b.last)/(1+mem)
     const mode=demand<lo-1e-8?0:demand>hi+1e-8?1:undefined
     if(mode!==modes.get(k)){modes.set(k,mode);changed=true}
    }
    if(!changed)break
    if(iteration===limit-1)throw Error('二极管或运放限幅迭代未收敛，请检查反馈或缩短步长')
   }
   const diff=(a,b)=>{
    const x=at(net(a)),y=at(net(b))
    return x===null||y===null?null:x-y
   }
   const readings={}
   for(const b of branches){
    const v=at(b.n[0])-at(b.n[1]),p=b.p
    let current
    if(p.type==='resistor')current=v/p.value
    else if(p.type==='current')current=p.value
    else if(p.type==='diode'||p.type==='led'){
     b.on=on.has(b)
     current=b.on?v-p.value+leakage*p.value:leakage*v
    }
    else if(p.type==='capacitor'){current=p.value/dt*(v-b.last);b.last=v}
    else{current=b.last+dt/p.value*v;b.last=current}
    readings[p.id]={current,voltage:v,power:v*current}
   }
   for(const [k,b] of sources.entries()){
    const v=at(b.n[0])-at(b.n[1]),current=solution[n+k]
    if(b.p.opamp)b.last=v
    readings[b.p.id]={current,voltage:v,power:v*current}
   }
   tick++
   const outputs=drivers.map(d=>{
    const a=d.id+':'+d.pin,b=d.id+':'+d.ref,voltage=diff(a,b)
    return {...d,a,b,voltage,current:(d.volts-voltage)/d.ohms,conflict:!d.pullup&&drivers.some(t=>!t.pullup&&t!==d&&t.volts!==d.volts&&net(t.id+':'+t.pin)===net(a)&&net(t.id+':'+t.ref)===net(b))}
   })
   return {diff,outputs,result:{...topology,ok:true,readings,nets:topology.nets.map(n=>({...n,voltage:at(n.id)}))}}
  }
  return {step}
 }
 return {mcs51,transient,pic16,analog}
})()
