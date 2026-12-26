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
   if(!ports.length)throw Error('没有外接电源轨，需 GPIO 激励或额外电源')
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
   issues.unshift({id:b.id,level:'warning',message:profile+'。'+rails.map(s=>s.volts+' V / '+Number((s.amps*1000).toPrecision(4))+' mA').join('，')+(loads.length?'':'。无可测负载电流')})
   return {...base,nets:solvedNets,ok:a.ok,readings,issues,unmodeled:a.unmodeled.filter(id=>id!==b.id),scenario:profile,rails,loads,partialModel:b.id}
  }catch(e){return reject(e.message)}
 }
 return {solve,known,terminals}
})()
