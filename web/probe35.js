// Explicit test stimuli on copies. No external pins are grounded implicitly.
const Probe35=(()=>{
 'use strict'
 const pin=(p,i)=>p.id+':'+i
 const prefix='TGPROBE35_'
 function check(q){
  if([...q.parts,...q.wires].some(p=>p.id.startsWith(prefix)))throw Error('试算编号冲突')
 }
 function branch(q,p,i,j,vf,id){
  const pos0=pos(0,0)
  q.parts.push({...template('led'),id,value:vf,bb:pos0,sch:pos0,pcb:pos0})
  for(const [end,index] of [i,j].entries()){
   q.wires.push({a:pin(p,index),b:id+':'+end,id:id+'w'+end,bb:[],sch:[],pcb:[],color:'#292929',layer:0})
  }
 }
 function channels(c){
  check(c)
  const models=[]
  for(const p of [...c.parts]){
   if(p.type!=='custom'||p.pins.length!==4)continue
   const names=p.pins.map(t=>t.toLowerCase().trim())
   const common=names.findIndex(n=>/^common (?:cathode|anode)$/.test(n))
   if(common<0)continue
   const positive=names[common]==='common anode'
   const palette=[['red',2],['green',2.2],['blue',3]]
   const pads=palette.map(([color])=>names.indexOf(color+(positive?' cathode':' anode')))
   if(pads.includes(-1))continue
   for(const [k,[color,vf]] of palette.entries()){
    const id=prefix+p.id+'_'+color,i=pads[k]
    branch(c,p,positive?common:i,positive?i:common,vf,id)
    models.push({id,part:p.id,color,vf})
   }
  }
  return models
 }
 function piezo(q,raw,p,u){
  const net=(obj,i)=>raw.pinNet[pin(obj,i)]
  const ground=u.pins.indexOf('GND')
  const low=p.pins.findIndex((_,i)=>net(p,i)===net(u,ground))
  if(ground<0||low<0||net(p,0)===net(p,1))throw Error(p.id+' 没有独立的回流端')
  const high=1-low,n=net(p,high)
  const index=u.pins.findIndex((s,i)=>/^[AD]\d+/.test(s)&&net(u,i)===n)
  if(index<0)throw Error(p.id+' 未接入控制器端口')
  const key=u.pins[index].match(/^[AD]\d+/)[0],input=key.startsWith('A')
  const c=structuredClone(q)
  // The shield outline has no physical terminals. Ignore only an isolated placeholder.
  c.parts=c.parts.filter(t=>t.moduleId!=='423120090505_2'||t.pins.some((_,i)=>raw.nets.some(r=>r.id===net(t,i)&&r.pins.length>1)))
  const d=c.parts.find(t=>t.id===p.id)
  const capacitance=10e-9
  d.type='capacitor';d.value=capacitance
  const current={...template('current'),id:prefix+'I',value:1e-6,bb:pos(0,0),sch:pos(0,0),pcb:pos(0,0)}
  if(input){
   c.parts.push(current)
   for(const [i,k] of [low,high].entries())c.wires.push({a:pin(p,k),b:pin(current,i),id:prefix+'IP'+i,bb:[],sch:[],pcb:[],layer:0,color:'#292929'})
  }
  const hz=input?100000:100000000,steps=input?1000:600
  const model=Mixed.analog(c,hz)
  const samples=[]
  for(const volts of [5,0]){
   current.value=volts?1e-6:0
   for(let i=0;i<steps;i++){
    const sample=model.step(input?[]:[{id:u.id,pin:index,ref:ground,ohms:33,volts}])
    if(i===0||(i+1)%(steps/20)===0)samples.push(sample.diff(pin(p,high),pin(p,low)))
   }
  }
  if(samples.some(v=>!Number.isFinite(v)))throw Error('非有限输出')
  return {id:p.id,key,input,hz,steps,capacitance,samples,rise:samples[20],fall:samples[41]}
 }
 function sweep(q){
  check(q)
  const units=q.parts.filter(Lab32.uno)
  if(!units.length)throw Error('需要 Uno 端口定义')
  if(q.parts.some(t=>['battery','current','ohmmeter','vcvs'].includes(t.type)))throw Error('已有外加激励，请先核对供电')
  const raw=Lab32.dc(q,false),ports=[],pulses=[],warnings=[]
  const net=(u,i)=>raw.pinNet[pin(u,i)]
  const owners=new Map(),power=new Set()
  for(const u of units){
   if(!Power33.known(u)&&u.moduleId!=='4321DEAB24_ST')throw Error('需要可验证的电源和引脚表')
   const rails=Power33.terminals(u)
   for(const group of rails){
    const values=new Set(group.map(k=>raw.pinNet[k]))
    if(values.size!==1)throw Error(u.id+' 电源总线有断点')
    power.add([...values][0])
   }
   const railIds=rails.map(g=>raw.pinNet[g[0]])
   if(new Set(railIds).size!==3)throw Error('电源轨间短接')
   u.pins.forEach((s,i)=>{
    const port=s.match(/^[AD]\d+/)?.[0]
    if(!port)return
    const n=net(u,i)
    if(!owners.has(n))owners.set(n,new Set())
    owners.get(n).add(u.id+':'+port)
   })
  }
  const blocked=new Set()
  for(const [n,names] of owners)if(power.has(n)||names.size>1){
   warnings.push('跳过并接端口 '+[...names].join(' / '));blocked.add(n)
  }
  for(const u of units){
   const seen=new Set()
   for(const [i,label] of u.pins.entries()){
    const port=label.match(/^D\d+/)?.[0],n=net(u,i)
    if(!port||blocked.has(n)||seen.has(n))continue
    seen.add(n)
    if(!raw.nets.some(t=>t.id===n&&t.pins.some(id=>!id.startsWith(u.id+':'))))continue
    const key=u.id+':'+port
    const [a,b]=[0,1].map(level=>Lab32.dc(q,true,{[key]:level}))
    if(!a.ok||!b.ok){warnings.push('未收敛 · '+key);continue}
    const changes=[]
    for(const id of Object.keys(a.readings)){
     if(id.startsWith('TGUSB32_'))continue
     const low=a.readings[id].current,high=b.readings[id]?.current
     if(Number.isFinite(low)&&Number.isFinite(high)&&Math.abs(low-high)>1e-9)changes.push({id,low,high})
    }
    ports.push({key,changes})
   }
   for(const p of q.parts.filter(t=>t.type==='custom'&&t.pins.length===2&&/piezo/i.test(t.name))){
    if(p.pins.some((_,i)=>blocked.has(net(p,i))))continue
    try{pulses.push(piezo(q,raw,p,u))}catch(e){warnings.push(p.id+' · '+e.message)}
   }
  }
  // Only probe the open ends of a verified single series resistor + LED.
  // A separate clip test must not count as a GPIO response.
  const clips=[]
  if(units.length===1&&!ports.length){
   const ground=Power33.terminals(units[0])[0][0],g=raw.pinNet[ground]
   const pins=n=>raw.nets.find(t=>t.id===n)?.pins||[]
   for(const r of q.parts.filter(t=>t.type==='resistor'&&t.value>0)){
    for(const j of [0,1]){
     const free=net(r,j),series=net(r,1-j)
     if(pins(free).length!==1||pins(series).length!==2)continue
     const led=q.parts.find(t=>t.type==='led'&&net(t,0)===series&&net(t,1)===g)
     if(!led)continue
     const c=structuredClone(conductive(q))
     c.parts=c.parts.filter(t=>t.type!=='note')
     const id=prefix+'CLIP'
     c.parts.push({...template('battery'),id,value:5})
     c.wires.push({id:id+'P',a:id+':0',b:pin(r,j)},{id:id+'N',a:id+':1',b:ground})
     const test=Engine.analyze(c)
     if(test.ok&&test.readings[led.id]?.current>1e-9)clips.push({open:pin(r,j),led:led.id,amps:test.readings[led.id].current})
    }
   }
   if(clips.length)warnings.push('电阻开路端未接控制器，仅逐支路外加 5 V 测试夹')
  }
  const displays=display(q,raw,units,blocked,warnings)
  return {scenario:'USB 标称供电，数字口串 33 Ω，独立切换。压电片假设 10 nF，输入 1 µA 脉冲或输出 5 V 阶跃。显示器逐点试算，不含扫描时序和同时导通。',ports,pulses,displays,clips,warnings}
 }
 function display(q,raw,units,blocked,warnings){
  const results=[]
  if(units.length!==1)return results
  const u=units[0],net=(p,i)=>raw.pinNet[pin(p,i)]
  const io=new Map()
  u.pins.forEach((s,i)=>{
   if(/^[AD]\d+/.test(s)&&!blocked.has(net(u,i)))io.set(net(u,i),pin(u,i))
  })
  const rails=Power33.terminals(u),ground=rails[0][0],supply=rails[1][0]
  function driver(p,i){
   const n=net(p,i)
   if(io.has(n))return {id:io.get(n),r:0}
   for(const t of q.parts.filter(t=>t.type==='resistor')){
    for(const j of [0,1])if(net(t,j)===n){
     const other=net(t,1-j)
     if(io.has(other))return {id:io.get(other),r:t.value}
     if(blocked.has(other))return {id:null,r:t.value}
    }
   }
   for(const t of q.parts.filter(t=>t.type==='pnp')){
    if(net(t,t.pins.indexOf('C'))!==n||net(t,t.pins.indexOf('E'))!==raw.pinNet[supply])continue
    const base=net(t,t.pins.indexOf('B'))
    for(const r of q.parts.filter(t=>t.type==='resistor')){
     for(const j of [0,1])if(net(r,j)===base&&io.has(net(r,1-j)))return {id:io.get(net(r,1-j)),r:r.value,pnp:true}
    }
   }
  }
  for(const p of q.parts){
   if(p.type!=='custom'||p===u)continue
   const pads=p.pins.map((s,i)=>({s,i,drive:driver(p,i)}))
   let col=[],row=[],label=''
   const anode=pads.filter(t=>t.s==='common anode')
   if(anode.length&&pads.some(t=>/^Segment [A-G]/.test(t.s))){
    if(anode.some(t=>net(p,t.i)!==net(p,anode[0].i))){warnings.push(p.id+' 共阳端未连通');continue}
    col=[anode[0]];row=pads.filter(t=>t.s.startsWith('Segment '));label='共阳数码管'
   }else if(pads.length===12&&pads.some(t=>/^Column /.test(t.s))){
    col=pads.filter(t=>/^Column /.test(t.s));row=pads.filter(t=>/^Row /.test(t.s))
    if(col.length!==5||row.length!==7)continue
    label='5 × 7 · 假设列阳极'
   }else if(pads.length===16&&/8x8.*row cathode|LBT2088AH/i.test(p.name)){
    // Derive polarity from the current-limited column side, not the file name.
    col=pads.filter(t=>t.drive?.r>0);row=pads.filter(t=>!t.drive?.r)
    if(col.length!==8||row.length!==8){warnings.push(p.id+' 列侧限流端子不完整，无法判断极性');continue}
    label='8 × 8 · 假设限流侧为列阳极'
   }else continue
   const cells=[]
   for(const a of col)for(const k of row){
    const pair=[a.s,k.s]
    if(!a.drive?.id||!k.drive?.id||a.drive.id===k.drive.id){cells.push({pair,error:'无独立驱动'});continue}
    const c=structuredClone(conductive(q))
    c.parts=c.parts.filter(t=>t.type!=='note')
    let w=0
    const link=(a,b)=>c.wires.push({id:prefix+'W'+w++,a,b})
    const add=(name,type,value,from,to)=>{
     const id=prefix+name
     c.parts.push({...template(type),id,value})
     link(id+':0',from);link(id+':1',to)
    }
    add('V','battery',5,supply,ground)
    add('pixel','led',2,pin(p,a.i),pin(p,k.i))
    add('col','resistor',33,a.drive.id,a.drive.pnp?ground:supply)
    add('row','resistor',33,k.drive.id,ground)
    const on=Engine.analyze(c)
    c.wires.at(-1).b=supply
    const off=Engine.analyze(c)
    if(!on.ok||!off.ok){cells.push({pair,error:'未收敛'});continue}
    cells.push({pair,on:Math.abs(on.readings[prefix+'pixel'].current),off:Math.abs(off.readings[prefix+'pixel'].current)})
   }
   const active=cells.filter(t=>t.on>1e-5&&t.off<1e-7).length
   if(!col.some(t=>t.drive?.r&&!t.drive.pnp)&&!row.some(t=>t.drive?.r))warnings.push(p.id+' 缺少独立串联限流，结果只作拓扑演示')
   results.push({id:p.id,label,active,cells})
  }
  return results
 }
 function panel(q){
  const area=$('#usb32 pre')
  try{
   const result=sweep(q)
   const text=[result.scenario,...result.warnings]
   for(const r of result.ports){
    const changed=r.changes.map(t=>t.id+' '+unit(t.low,'A')+' → '+unit(t.high,'A')).join(' / ')
    text.push(r.key+'   '+(changed||'无电流变化'))
   }
   for(const s of result.clips)text.push('外接 5 V · '+s.open+' → '+s.led+'   '+unit(s.amps,'A'))
   for(const s of result.pulses)text.push(s.id+' · '+s.key+'   '+unit(s.rise,'V')+' → '+unit(s.fall,'V'))
   for(const s of result.displays){
    text.push(s.id+' · '+s.label+'   '+s.active+'/'+s.cells.length)
    for(const c of s.cells)if(c.error)text.push(c.pair.join(' / ')+' · '+c.error)
   }
   area.textContent=text.join('\n')
  }catch(e){area.textContent=e.message}
 }
 return {sweep,panel,channels}
})()
