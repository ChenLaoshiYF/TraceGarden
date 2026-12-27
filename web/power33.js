// Only solve the exposed rails of a recognized, powered Fritzing board.
// The CAD netlist, original parts, and high-impedance GPIOs stay unchanged.
const Power33=(()=>{
 const norm=s=>s.toUpperCase().replace(/[ +]/g,'')
 const known=p=>p.type==='custom'&&/^(arduino_Uno_Rev3(?:\(fix\))?|ArduinoUnoR3)$/i.test(p.moduleId)
 const profile='Uno 标称供电假设 · 仅外接电源轨，GPIO 高阻，未执行程序'
 function terminals(p){
  const legacy=/^(ArduinoUnoR3|4321DEAB24_ST)$/i.test(p.moduleId)
  const expected=legacy?[[1,19,20],[18],[17]]:[[44,50,57,88,89],[40,46,87],[86]]
  const ids=p.connectorIds||[]
  if(ids.length!==p.pins.length||new Set(ids).size!==ids.length)throw Error('接插件编号缺失或重复')
  return expected.map((group,k)=>{
   const label=['GND','5V','3V3'][k]
   if(p.pins.filter(s=>norm(s)===label).length!==group.length)throw Error('电源脚数量异常 '+label)
   return group.map(n=>{
    const i=ids.indexOf('connector'+n)
    if(i<0||norm(p.pins[i])!==label)throw Error('引脚与封装不符 '+label)
    return p.id+':'+i
   })
  })
 }
 function solve(c){
  const base=Engine.analyze(c)
  const boards=c.parts.filter(known)
  if(!boards.length||c.sourceInfo?.format!=='Fritzing'||c.nominal33===false||base.ok||
     !base.issues.some(i=>i.code===9)||base.issues.some(i=>i.level==='error'&&i.code!==9)||
     c.parts.some(p=>['battery','current','vcvs','ohmmeter'].includes(p.type)))return base
  const reject=reason=>({...base,railFailure:reason,issues:[...base.issues,{id:boards[0].id,level:'warning',message:reason}]})
  if(boards.length!==1)return reject('多板供电需指定电源归属')
  const b=boards[0],nets=new Map(base.nets.map(n=>[n.id,n]))
  const external=n=>n.pins.some(k=>!k.startsWith(b.id+':')&&c.parts.some(p=>p.id===k.split(':')[0]&&!['ground','junction','note'].includes(p.type)&&!p.anchor14))
  try{
   const groups=terminals(b)
   const [g,v5,v3]=groups.map(r=>{
    const n=nets.get(base.pinNet[r[0]])
    if(!n||r.some(k=>base.pinNet[k]!==n.id))throw Error('板内电源总线不连续')
    return n
   })
   if(new Set([g.id,v5.id,v3.id]).size!==3)throw Error('供电轨短接，已阻止自动供电')
   if(!external(g))throw Error('未找到外接负载地线')
   const vin=b.pins.findIndex(s=>norm(s)==='VIN')
   if(vin<0||nets.get(base.pinNet[b.id+':'+vin]).pins.length!==1)throw Error('VIN 接线需单独核对')
   const ground=c.parts.filter(p=>p.type==='ground').map(p=>base.pinNet[p.id+':0'])
   if(ground.some(n=>n!==g.id))throw Error('参考地与控制板地线不同')
   const ports=[v5,v3].flatMap((n,i)=>external(n)?[{id:'_rail33_'+i,net:n.id,volts:i?3.3:5,pin:groups[i+1][0]}]:[])
   // USB reset operating point only for passive, ground-referenced GPIO branches.
   // Do not assume a firmware level, supply a floating branch or synthesize ground.
   const idle41=!ports.length
   if(idle41){
    const rejectIdle=()=>{throw Error('没有可确认的接地 GPIO 无源支路，需额外激励')}
    const passive=c.parts.filter(p=>p!==b&&!['junction','ground'].includes(p.type))
    if(!passive.length||passive.some(p=>!['resistor','led','diode'].includes(p.type)||p.pins.length!==2))rejectIdle()
    const paths=passive.map(p=>[0,1].map(i=>base.pinNet[p.id+':'+i]))
    if(paths.some(([x,y])=>x==null||y==null||x===y))rejectIdle()
    const reached=new Set([g.id])
    for(let size=-1;size!==reached.size;){
     size=reached.size
     for(const [x,y] of paths)if(reached.has(x)||reached.has(y)){reached.add(x);reached.add(y)}
    }
    if(paths.some(([x,y])=>!reached.has(x)||!reached.has(y)))rejectIdle()
    const io=b.pins.map((label,i)=>({label,net:base.pinNet[b.id+':'+i]})).filter(t=>t.net!==g.id&&reached.has(t.net))
    if(!io.length||io.some(t=>!/^D(?:[0-9]|1[0-3])(?:\D|$)/i.test(t.label))||new Set(io.map(t=>t.net)).size!==io.length)rejectIdle()
    if(b.pins.some((label,i)=>base.pinNet[b.id+':'+i]===g.id&&norm(label)!=='GND'))rejectIdle()
    ports.push({id:'_rail33_0',net:v5.id,volts:5,pin:groups[1][0]},{id:'_rail33_1',net:v3.id,volts:3.3,pin:groups[2][0]})
   }
   const scenario=idle41?'Uno 标称复位 · GPIO 高阻 · 无外接电源轨，未运行程序或驱动 LED':profile
   const parts=c.parts.slice(),wires=c.wires.slice()
   for(const s of ports){
    if([...parts,...wires].some(p=>p.id.startsWith(s.id)))throw Error('临时电源标识冲突')
    parts.push({id:s.id,type:'battery',pins:['+','-'],value:s.volts})
    ;[s.pin,groups[0][0]].forEach((pin,i)=>wires.push({id:s.id+'W'+i,a:s.id+':'+i,b:pin}))
   }
   const a=Engine.analyze({...c,parts,wires})
   if(!a.ok)return reject('供电模型无法收敛，检查短路或冲突激励')
   const byId=new Map(a.nets.map(n=>[n.id,n.voltage]))
   const solvedNets=base.nets.map(n=>({...n,voltage:byId.get(a.pinNet[n.pins[0]])}))
   const rails=ports.map(s=>{
    const r=a.readings[s.id]
    if(!r||!Number.isFinite(r.current)||Math.abs(byId.get(a.pinNet[s.pin])-s.volts)>1e-6)throw Error('实际电压与标称不符')
    return {net:s.net,volts:s.volts,amps:-r.current}
   })
   const readings=Object.create(null)
   for(const p of c.parts)if(a.readings[p.id])readings[p.id]=a.readings[p.id]
   const loads=Object.keys(readings).filter(id=>Math.abs(readings[id].current)>1e-9)
   const issues=a.issues.filter(i=>!(i.code===1&&i.id===b.id))
   if(idle41&&(loads.length||rails.some(r=>Math.abs(r.amps)>1e-9)||c.parts.some(t=>['resistor','led','diode'].includes(t.type)&&(!readings[t.id]||!(Math.abs(readings[t.id].voltage)<1e-6)))))throw Error('复位静态支路未通过零电流复核')
   issues.unshift({id:b.id,level:'warning',message:scenario+'。'+rails.map(s=>s.volts+' V / '+Number((s.amps*1000).toPrecision(4))+' mA').join('，')+(loads.length?'':'。无可测负载电流')})
   return {...base,nets:solvedNets,ok:a.ok,readings,issues,unmodeled:a.unmodeled.filter(id=>id!==b.id),scenario,idle41,rails,loads,partialModel:b.id}
  }catch(e){return reject(e.message)}
 }
 // Persist explicit test sources only in a detached, validated schematic copy.
 function poweredCopy(input){
  const q=structuredClone(input)
  if(q.breadboard||q.eda)throw Error('仅用于导入的 Fritzing 原理图，请先切回原始接线。')
  const c=conductive(q),a=solve({...c,parts:c.parts.filter(p=>p.type!=='note')})
  const b=q.parts.find(known)
  if(!a.ok||!a.rails?.length||!b)throw Error('未确认独立供电轨与回流地，不生成激励。')
  const groups=terminals(b)
  const fresh='EX42_'
  if([...q.parts,...q.wires].some(p=>p.id.startsWith(fresh)))throw Error('已存在激励或编号冲突')
  const count=q.parts.length
  for(const [i,rail] of a.rails.entries()){
   const id=fresh+'V'+i
   const k=rail.volts===5?1:rail.volts===3.3?2:0
   if(!k||a.pinNet[groups[k][0]]!==rail.net)throw Error('电源端点不符')
   const supply={...template('battery','仿真激励 '+rail.volts+' V',null,rail.volts),id}
   for(const v of ['bb','pcb','sch']){
    const pts=q.parts.slice(0,count).map(p=>p[v]).filter(Boolean)
    supply[v]=pos(Math.max(0,...pts.map(p=>p.x))+220,(b[v]?.y||0)+i*180)
   }
   q.parts.push(supply)
   for(const j of [0,1])q.wires.push({id:id+'W'+j,bb:[],sch:[],pcb:[],a:id+':'+j,b:groups[j?0:k][0],color:j?'#303640':'#c33634'})
  }
  q.name=('激励副本 · '+q.name).slice(0,90)
  q.nominal33=false
  const t=validate(q),result=Lab32.dc(t,false)
  if(!result.ok)throw Error('激励副本未收敛')
  for(const [i,r]of a.rails.entries()){
   const reading=result.readings[fresh+'V'+i]
   if(!reading||!(Math.abs(reading.voltage-r.volts)<1e-6&&Math.abs(reading.current+r.amps)<1e-8))throw Error('独立电源校验失败')
  }
  return t
 }
 function equivalent(input,extended=true){
  const q=structuredClone(input)
  if(q.breadboard||q.eda||!q.parts.some(t=>['battery','current'].includes(t.type)))return {skip:'请先指定独立电源并切回原理图'}
  if([...q.parts,...q.wires].some(t=>t.id.startsWith('UNO43')))return {skip:'模型编号冲突'}
  const boards=q.parts.filter(Power33.known)
  if(boards.length!==1)return {skip:'非单 Uno'}
  const u=boards[0],groups=Power33.terminals(u)
  const before=Lab32.dc(validate(q),false)
  const pins=new Map(),links=[],branches=[]
  const g=groups[0][0]
  // Explicit port equivalent. No output drivers, USB, regulator or CPU execution.
  const add=(id,value,label)=>{
   const r={...template('resistor',label,null,value),id}
   for(const key of ['sch','bb','pcb'])r[key]=pos((u[key]?.x||0)+220*(branches.length%6),(u[key]?.y||0)+120*Math.floor(branches.length/6))
   branches.push(r)
   return id
  }
  const main=add('UNO43_MAIN',1000,'5 V 测试负载 1 kΩ')
  pins.set(g,main+':1');pins.set(groups[1][0],main+':0')
  function tie(a,b){links.push({id:'UNO43W'+links.length,bb:[],sch:[],pcb:[],a,b,color:'#303640'})}
  for(const [i,name]of u.pins.entries()){
   const k=u.id+':'+i
   if(pins.has(k))continue
   if(!q.wires.some(w=>w.a===k||w.b===k))continue
   const same=[...pins].find(([key])=>before.pinNet[key]===before.pinNet[k])
   if(same){pins.set(k,same[1]);continue}
   const j=groups.findIndex(a=>a.includes(k))
   const id=add('UNO43P'+i,j===2?3300:10000000,name+' · 等效测试端口')
   pins.set(k,id+':0')
   tie(id+':1',main+':1')
  }
  q.parts=q.parts.filter(t=>t!==u).concat(branches)
  for(const w of q.wires)for(const side of ['a','b'])w[side]=pins.get(w[side])||w[side]
  q.wires.push(...links)
  q.name='Uno 端口假设 · '+q.name.slice(0,50)
  // Optional static peripheral test loads. Keep exact connector order.
  const loads=[]
  for(const t of [...q.parts]){
   if(t.type!=='custom')continue
   const servo=t.moduleId==='3234DBDC80leg'&&t.pins.join('/')==='gnd/vcc/pulse'
   const sensor=['1000ABDD10011','2012BCEC1FBThermistorModuleID'].includes(t.moduleId)&&t.pins.join('/')==='pin 0/pin 1'
   const ldr=t.moduleId==='2010BBCD20113PhotocellModuleID'&&t.pins.join('/')==='pin 0/pin 1'
   const motor=t.moduleId==='1000FADF10011leg'&&t.pins.join('/')==='pin 1/pin 2'
   const piezo=t.moduleId==='8abf6496b5d466c7a1893c17a296a676'&&t.pins.join('/')==='pin1/pin2'
   const button=t.moduleId==='20A9BBEE34_ST'&&t.connectorIds?.length===4&&t.buses?.length===2&&
    t.buses.every(bus=>bus.length===2&&bus.every(id=>t.connectorIds.includes(id)))&&new Set(t.buses.flat()).size===4
   if(!servo&&!sensor&&(!extended||!ldr&&!motor&&!piezo&&!button))continue
   const r=add('UNO43L'+loads.length,servo?500:motor?100:button||piezo?10000000:10000,t.id+(motor?' · 零转速绕组假设':button?' · 释放态漏电':piezo?' · 直流漏电':servo?' · 静态负载':' · 传感器工作点'))
   loads.push(t.id)
   const port=servo?add('UNO43S'+loads.length,100000,t.id+' · 脉冲输入'):null
   const repl=button?t.connectorIds.map(k=>r+':'+t.buses.findIndex(bus=>bus.includes(k))):servo?[r+':1',r+':0',port+':0']:[r+':0',r+':1']
   repl.forEach((v,i)=>pins.set(t.id+':'+i,v))
   for(const w of q.wires)for(const side of ['a','b'])if(w[side].startsWith(t.id+':'))w[side]=pins.get(w[side])
   q.parts=q.parts.filter(x=>x!==t)
   q.parts.push(...branches.slice(servo?-2:-1))
   if(servo){tie(port+':1',r+':1');q.wires.push(links.at(-1))}
  }
  const after=Lab32.dc(validate(q),false)
  if(!after.ok)return {skip:'求解失败'}
  const map=new Map()
  for(const [k,v] of Object.entries(before.pinNet)){
   if(k.startsWith(u.id+':')&&!pins.has(k))continue
   const n=after.pinNet[pins.get(k)||k]
   if(!n||map.has(v)&&map.get(v)!==n)return {skip:'断网'}
   map.set(v,n)
  }
  if(new Set(map.values()).size!==map.size)return {skip:'并网'}
  for(const r of branches){
   const t=after.readings[r.id]
   if(!t||!Number.isFinite(t.current)||Math.abs(t.current-t.voltage/r.value)>1e-8)return extended?equivalent(input,false):{skip:'支路电流异常'}
  }
  return {q,loads,missing:after.unmodeled,ports:[...pins],current:after.readings[main].current}
 }
 return {solve,known,terminals,poweredCopy,equivalent}
})()
