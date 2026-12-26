// FZ/FZZ assembly adapter. No file paths, scripts, or artwork from a sketch
// are evaluated. Physical data comes exclusively from breadboardView.
const FzSeat39=(()=>{
 'use strict'
 const boards=new Map([
  ['0152b316-ca6e-11ee-a6fa-8be78db221f8BreadboardModuleID','f400'],
  ['13f88e58b86d08d73d112f0fb05e6968','f400'],
  ['Breadboard-RSR03MB102-ModuleID','f830'],['BreadboardModuleID','f840'],
  ['MiniBreadboardModuleID','mini'],['HalfBreadboardModuleID','f420'],
  ['HalfMinusBreadboardModuleID','f270'],['TinyBreadboardModuleID','f200']
 ])
 // Fritzing's barrel plug has two CAD GND identifiers. Only this part
 // has coincident connector0terminal and connector2terminal in the
 // original breadboard SVG and a documented internal bus between them.
 const barrel=p=>p.moduleId==='d8f570d723ea4d14f9b61b34575a9699'&&
   p.pins?.length===3&&p.connectorIds?.join(',')==='connector0,connector1,connector2'&&
   p.buses?.some(g=>Array.isArray(g)&&g.length===2&&g.includes('connector0')&&g.includes('connector2'))
 function alias(p,i){
  return i===2&&barrel(p)&&p.foot39?.[0]?.every((n,k)=>n===p.foot39?.[2]?.[k])
 }
 // Offsets from the Fritzing core and obsolete BB connector centres.
 const heads=new Map([["arduino_Uno_Rev3(fix)",[265.465,189,{"0":[124,152],"1":[140,152],"2":[156,152],"3":[172,152],"4":[188,152],"5":[204,152],"39":[205,-24],"40":[221,-24],"41":[205,-8],"42":[221,-8],"43":[205,8],"44":[221,8],"45":[-65,-131],"46":[-65,-115],"47":[-81,-131],"48":[-81,-115],"49":[-97,-131],"50":[-97,-115],"51":[66,-152],"52":[50,-152],"53":[34,-152],"54":[18,-152],"55":[2,-152],"56":[-14,-152],"57":[-30,-152],"58":[-46,-152],"59":[-62,-152],"60":[-78,-152],"61":[204,-152],"62":[188,-152],"63":[172,-152],"64":[156,-152],"65":[140,-152],"66":[124,-152],"67":[108,-152],"68":[92,-152],"84":[-4,152],"85":[12,152],"86":[28,152],"87":[44,152],"88":[60,152],"89":[76,152],"90":[92,152],"91":[-20,152]}]],["ArduinoUnoR3",[265.23,185.04,{"0":[-49,-152],"1":[-33,-152],"2":[-17,-152],"3":[-1,-152],"4":[15,-152],"5":[31,-152],"6":[47,-152],"7":[63,-152],"8":[95,-152],"9":[111,-152],"10":[127,-152],"11":[143,-152],"12":[159,-152],"13":[175,-152],"14":[191,-152],"15":[207,-152],"16":[15,152],"17":[31,152],"18":[47,152],"19":[63,152],"20":[79,152],"21":[95,152],"22":[127,152],"23":[143,152],"24":[159,152],"25":[175,152],"26":[191,152],"27":[207,152],"28":[-17,152],"29":[-1,152],"30":[-81,-152],"31":[-65,-152]}]],["EDGY_motor_control",[94.5,108,{"0":[-64,80],"1":[-48,80],"2":[-32,80],"3":[0,80],"4":[32,80],"5":[48,80],"6":[64,80],"7":[64,16],"8":[64,0],"9":[41,-67],"10":[19,-67],"11":[-19,-67],"12":[-41,-67],"13":[-64,0],"14":[-64,16]}]]])
 function docked(q,positions){
  const edges=[],coords=[]
  if(q.breadboard)for(const p of q.parts)if(p.docks39){
   for(const [i,target] of p.docks39){
    const pin=p.id+':'+i,a=positions[pin],b=positions[target]
    if(!a||!b)continue
    edges.push([pin,target]);coords.push(a.x,a.y,b.x,b.y)
   }
  }
  if(!edges.length)return []
  const result=Engine.contacts('dock',[edges.length,...coords])
  return edges.filter((_,i)=>result[i]===1)
 }
 function bindHeader(p,g,translate){
  const spec=heads.get(p.moduleId)
  if(!spec||!g)return
  const [width,height,coords]=spec
  const u=p.connectorIds.map(k=>coords[k.slice(9)])
  if(u.some(t=>!t)||new Set(u.map(t=>t.join(','))).size!==u.length)return
  const tx=g.querySelector('transform'),v=(k,d=0)=>Number(attr(tx,k)||d)
  const x=Number(attr(g,'x'))+width*v('m11',1)/2+height*v('m21')/2+v('m31')
  const y=Number(attr(g,'y'))+width*v('m12')/2+height*v('m22',1)/2+v('m32')
  const at=translate({x:x*100/90,y:y*100/90})
  p.bb=pos(at.x,at.y,p.bb.r)
  p.foot39=u.map(t=>[...t])
 }
 function clients(q,direct,places){
  if(!direct.length)return
  const table=new Map(q.parts.map(t=>[t.id,t]))
  const coordinates=pinPositions(q,'bb')
  for(const [a,b] of direct){
   const get=id=>table.get(id.split(':')[0])
   const score=id=>heads.has(get(id).moduleId)?5000:get(id).pins.length
   const [target,pin]=score(a)>score(b)?[a,b]:[b,a]
   const [id,lead]=pin.split(':'),p=get(pin),host=get(target)
   if(places.has(host.id)||!heads.has(host.moduleId))fail('直接插接的排母封装待查',target)
   if(!places.has(id))places.set(id,[])
   const list=places.get(id)
   if(list[Number(lead)])fail('已占用的排针',pin)
   list[Number(lead)]=coordinates[target]
   if(!p.docks39)p.docks39=[]
   p.docks39.push([Number(lead),target])
   delete p.external39
  }
 }
 const names=(a,b)=>a+':'+b
 const attr=(el,k)=>el?.getAttribute(k)||''
 function fail(reason,where=''){throw Error(reason+(where?' · '+where:''))}
 function input(rows,pins,segments){
  const holders=[],segmentsByKey=new Map(segments.map(v=>[v.from,v]))
  const wire=new Map(),endpoints=new Map(),edges=new Set(),contacts=new Map()
  for(const {index,el,moduleId} of rows.values()){
   if(!boards.has(moduleId)&&moduleId!=='WireModuleID')continue
   const g=el.querySelector(':scope > views > breadboardView > geometry')
   if(!g)continue
   if(boards.has(moduleId)){
    holders.push({index,kind:boards.get(moduleId),g})
   }else if((Number(attr(g,'wireFlags'))&64)!==0){
    const a=names(index,'connector0'),b=names(index,'connector1')
    const link=segmentsByKey.get(a)
    if(!link)fail('跳线缺少面包板坐标',index)
    endpoints.set(a,endpoints.size);endpoints.set(b,endpoints.size)
    wire.set(index,link)
   }
  }
  if(!holders.length)return null
  const ids=new Set(holders.map(b=>b.index)),attached=new Set()
  const addresses=new Map()
  const pairs=[],direct=[],via=new Map(),origin=new Map()
  for(const row of rows.values()){
   const key=pins.get(names(row.index,row.refs.values().next().value))
   const g=row.el.querySelector(':scope > views > breadboardView > geometry')
   if(key&&g)origin.set(key.split(':')[0],{g,index:row.index})
   if(row.moduleId==='ViaModuleID'&&g)via.set(names(row.index,'connector0'),g)
  }
  for(const row of rows.values()){
   if(row.moduleId==='WireModuleID'&&!wire.has(row.index))continue
   for(const c of row.el.querySelectorAll(':scope > views > breadboardView > connectors > connector')){
    const a=names(row.index,attr(c,'connectorId'))
    for(const e of c.querySelectorAll(':scope > connects > connect')){
     const j=attr(e,'modelIndex'),cid=attr(e,'connectorId'),other=rows.get(j)
     if(other?.moduleId==='WireModuleID'&&!wire.has(j))continue
     const b=names(j,cid),key=a<b?a+'|'+b:b+'|'+a
     if(edges.has(key))continue
     if(edges.size>=100000)fail('实物连接数超出限制')
     edges.add(key)
     if(ids.has(row.index)){attached.add(row.index);addresses.set(a,[row.index,attr(c,'connectorId')])}
     if(ids.has(j)){attached.add(j);addresses.set(b,[j,cid])}
     if(endpoints.has(a)||endpoints.has(b))pairs.push([a,b])
     else if(ids.has(row.index)||ids.has(j)){
      const [hole,part]=ids.has(row.index)?[a,b]:[b,a]
      const id=pins.get(part)
      if(!id)fail('插孔指向未知器件脚',part)
      if(contacts.has(id)&&contacts.get(id)!==hole)fail('同一引脚连接多个孔',id)
      contacts.set(id,hole)
     }else if(pins.has(a)&&pins.has(b))direct.push([pins.get(a),pins.get(b)])
    }
   }
  }
  if(!attached.size)return null
  const active=holders.filter(h=>attached.has(h.index))
  if(active.length>12)fail('超过 12 块面包板')
  const plugs=[],index=new Map(endpoints)
  const key=v=>{
   if(!index.has(v)){
    if(!pins.has(v)&&!addresses.has(v)&&!via.has(v))fail('跳线接到未知端子',v)
    const [i,cid]=v.split(':')
    if(cid==='connector2'&&rows.get(i)?.moduleId==='d8f570d723ea4d14f9b61b34575a9699'){
     // This plug exposes one negative lug under two names in its BB view.
     const alt=names(i,'connector0')
     if(pairs.some(pair=>pair.includes(alt)))return key(alt)
    }
    index.set(v,index.size);plugs.push(v)
   }
   return index.get(v)
  }
  // An end can reference both a real socket and a separate external
  // terminal. Do not collapse it into one wire. Keep the explicit socket
  // and list the extra contact as a proposed jumper requiring review.
  const activeLinks=new Map(),bridges=[]
  for(const [from,to] of pairs){
   if(endpoints.has(from)&&endpoints.has(to))continue
   const [which,dest]=endpoints.has(from)?[from,to]:[to,from]
   if(!activeLinks.has(which))activeLinks.set(which,new Set())
   activeLinks.get(which).add(dest)
  }
  const filtered=pairs.filter(([a,b])=>endpoints.has(a)&&endpoints.has(b))
  for(const [which,dests] of activeLinks){
   const targets=[...dests]
   const hole=targets.find(t=>addresses.has(t))
   if(hole&&targets.length===2&&targets.some(t=>pins.has(t))){
    filtered.push([which,hole])
    bridges.push({a:hole,b:targets.find(t=>pins.has(t)),color:'#364a58',track:[],added39:'原图端子分支'})
   }else for(const dest of targets)filtered.push([which,dest])
  }
  const links=filtered.flatMap(([a,b])=>[key(a),key(b)])
  let decoded
  try{decoded=Engine.contacts('cables',[wire.size,plugs.length,filtered.length,...links])}
  catch{fail('跳线有分支、环路或一个插头接向多个端子')}
  const chain=[],list=Array.from(wire.values())
  for(let pos=0;pos<decoded.length;){
   const a=plugs[decoded[pos++]-1],b=plugs[decoded[pos++]-1],n=decoded[pos++]
   const track=[]
   let color
   for(let j=0;j<n;j++){
    const k=decoded[pos++],s=list[Math.abs(k)-1]
    if(!j){track.push(k>0?s.start:s.end);color=s.color}
    track.push(k>0?s.end:s.start)
   }
   chain.push({a,b,track,color})
  }
  chain.push(...bridges)
  return {active,direct,origin,via,omitted:holders.length-active.length,addresses,chain,contacts,segments:wire.size}
 }
 function benches(data,q){
  const plan=[],moves=[]
  for(const h of data.active){
   const {kind,g}=h
   if(g.querySelector('transform'))fail('面包板带旋转或镜像',h.index)
   const x=Number(attr(g,'x')),y=Number(attr(g,'y'))
   if(!Number.isFinite(x)||!Number.isFinite(y))fail('面包板位置无效')
   const [dx,dy]=kind==='mini'?[9.15,13.57]:kind==='f270'?[48,29.25]:kind==='f200'?[13.65,18]:[13.65,45]
   plan.push({kind,profile39:true,cuts:Benches.defaultCuts(kind),x:Math.round((x+dx)*16/9)-168,y:Math.round((y+dy)*16/9)-148})
  }
  const dx=24-Math.min(...plan.map(b=>b.x)),dy=16-Math.min(...plan.map(b=>b.y))
  for(const b of plan){b.x+=dx;b.y+=dy}
  for(const [i,b] of plan.entries()){
   try{Benches.verify(plan.slice(0,i+1))}
   catch(e){
    if(!i||!e.message.includes('外壳相交'))throw e
    const old=b.x
    const boundary=Math.max(...plan.slice(0,i).map(z=>Benches.frame(z)).map(f=>f.x+f.w))
    b.x+=Math.ceil(boundary+16-Benches.frame(b).x)
    moves.push({board:'B'+(i+1),from:old,to:b.x,reason:'原图外壳相交，整板平移'})
   }
  }
  q.benches14=plan
  q.breadboard=true
  const a=Benches.atlas(q),sockets=new Map()
  for(const h of a.cells.values())sockets.set(names(data.active[h.index].index,h.source39),h)
  for(const [name] of data.addresses)if(!sockets.has(name))fail('板型没有对应插孔',name)
  return {a,sockets,moves,translate:t=>({x:Math.round(t.x*1.6)+dx,y:Math.round(t.y*1.6)+dy})}
 }
 function partition(old,q){
  const common=old.parts.flatMap(p=>p.pins.map((_,i)=>p.id+':'+i))
  const encode=pr=>{
   const ids=new Map(common.map((id,i)=>[id,i]))
   for(const p of pr.parts)for(let i=0;i<p.pins.length;i++){
    const key=p.id+':'+i
    if(!ids.has(key))ids.set(key,ids.size)
   }
   const wires=conductive(pr).wires
   return [ids.size-common.length,wires.length,...wires.flatMap(w=>[ids.get(w.a),ids.get(w.b)])]
  }
  const v=Engine.contacts('verify',[common.length,...encode(old),...encode(q)])
  return {common,v}
 }
 // A GroundModuleID in the schematic is a reference annotation, not a
 // jumper or a fifth rail. Attach to one real pin. A split return must
 // still fail the independent all-terminal comparison below.
 function references(raw,q){
  const flags=q.parts.filter(p=>p.type==='ground'&&p.moduleId==='GroundModuleID')
  if(!flags.length)return 0
  const {common,v}=partition(raw,q),nonGround=new Map()
  const markers=new Set(flags.map(p=>p.id+':0'))
  for(const [i,id] of common.entries()){
   if(!markers.has(id)&&!nonGround.has(v[i]))nonGround.set(v[i],id)
  }
  let count=0
  for(const p of flags){
   const id=p.id+':0',key=common.indexOf(id),ref=nonGround.get(v[key])
   if(!ref||q.wires.some(w=>w.a===id||w.b===id))continue
   p.reference21=ref;count++
  }
  return count
 }
 function verify(old,q){
  const {common,v}=partition(old,q)
  const changed=common.filter((p,i)=>v[i]!==v[i+common.length])
  if(changed.length)fail('原图网络与装配不一致',changed.slice(0,5).join('、'))
  return {terminals:common.length,nets:new Set(v.subarray(0,common.length)).size}
 }
 // Auxiliary terminals are distinct from spring contacts. The red probe
 // has one tip in the board. MIDI shield tabs and screw terminals are
 // not extra pins that can silently short a breadboard row.
 const auxiliary={
  'c04a5dd707ca537800655cb3aa4b2048':{base:3,coords:{6:[32,-70],7:[16,-70],8:[-16,-70],9:[-32,-70]}},
  EDGY_motor_control:{base:0,coords:{9:[104,-148],10:[83,-148],11:[44,-148],12:[23,-148]}},
  'multimeter_straight-red-probe_1':{base:0,coords:{1:[0,-128],2:[0,-5]}}
 }
 const aux=(p,i)=>p.aux39?.includes(i)===true
 function validAux(p){
  const spec=Object.hasOwn(auxiliary,p.moduleId)&&auxiliary[p.moduleId]
  if(!spec||!Array.isArray(p.aux39)||!p.foot39||!Array.isArray(p.connectorIds))return false
  const positions=Object.keys(spec.coords).map(n=>p.connectorIds.indexOf('connector'+n))
  return positions.length===p.aux39.length&&positions.every((i,j)=>i>=0&&p.aux39[j]===i)
 }
 function partial(p,targets){
  const spec=Object.hasOwn(auxiliary,p.moduleId)&&auxiliary[p.moduleId]
  if(!spec)return
  const index=n=>p.connectorIds.indexOf('connector'+n)
  const base=targets[index(spec.base)]
  if(!base)return
  p.aux39=[]
  for(const [n,[x,y]] of Object.entries(spec.coords)){
   const i=index(n)
   if(i<0||targets[i])fail('接线端子与原图落孔不一致',p.id)
   targets[i]={x:base.x+x,y:base.y+y}
   p.aux39.push(i)
  }
 }
 function place(p,targets){
  partial(p,targets)
  if(targets.length!==p.pins.length||!p.pins.every((_,i)=>targets[i]))fail('只有部分引脚落孔',p.id)
  if(['resistor','diode'].includes(p.type)&&p.pins.length===2){
   const [a,b]=targets,fit=LeadFit.measure(p,a,b)
   if(fit.status)fail('跨距超出引线规格',p.id)
   p.span17=fit.span;p.flex37=[b.x-a.x,b.y-a.y]
   p.bb=pos((a.x+b.x)/2,(a.y+b.y)/2)
   return
  }
  const packet=localPins(p,'bb').flatMap(({x,y},i)=>[x,y,targets[i].x,targets[i].y])
  const v=Engine.contacts('pose',[targets.length,...packet])
  p.bb={x:v[0],y:v[1],r:v[2]}
  if(v.length>3)p.foot39=targets.map((_,i)=>[v[3+2*i],v[4+2*i]])
 }
 function reconstruct(raw,data,pins){
  const q=structuredClone(raw)
  q.wires=[];delete q.busRoutes
  const {a,sockets,translate,moves}=benches(data,q)
  const places=new Map(),occupied=new Map()
  for(const [key,source] of data.contacts){
   const [id,i]=key.split(':'),target=sockets.get(source)
   const prior=occupied.get(target.name)
   if(prior&&!(prior.split(':')[0]===id&&[prior.split(':')[1],i].sort().join(',')==='0,2'&&barrel(q.parts.find(p=>p.id===id))))fail('原图有器件共孔',target.name+' '+key+' / '+prior)
   occupied.set(target.name,key)
   if(!places.has(id))places.set(id,[])
   places.get(id)[Number(i)]=target
  }
  for(const p of q.parts){
   const src=data.origin.get(p.id)
   if(src)p.index39=src.index
   if(places.has(p.id))continue
   p.bb={...translate(p.bb),r:p.bb.r}
   if(p.type!=='note')p.external39=true
   if(src)bindHeader(p,src.g,translate)
  }
  clients(q,data.direct,places)
  for(const p of q.parts)if(places.has(p.id))place(p,places.get(p.id))
  const layout=Benches.plan(q)
  for(const [id,src] of data.contacts){
   if(layout.landed.get(id)?.name!==sockets.get(src).name)fail('器件脚未能落到源孔',id)
  }
  if(layout.issues.length)fail(layout.issues[0].message)
  const used=new Set(q.parts.map(p=>p.id))
  let seq=0
  const unique=prefix=>{
   while(used.has(prefix+(++seq))){}
   const id=prefix+seq
   used.add(id);return id
  }
  const endpoints=[],anchors=new Map(),changes=moves,viaKeys=new Map()
  function endpoint(src,point){
   if(!src){
    const id=unique('JT'),at=translate(point)
    q.parts.push({...template('junction'),anchor14:true,freeEnd39:true,id,bb:pos(at.x,at.y),sch:pos(at.x,at.y),pcb:pos(at.x,at.y)})
    return {pin:id+':0'}
   }
   if(data.via.has(src)){
    if(!viaKeys.has(src)){
     const id=unique('JT'),at=translate(point)
     viaKeys.set(src,id+':0')
     q.parts.push({...template('junction'),anchor14:true,freeEnd39:true,id,bb:pos(at.x,at.y),sch:pos(at.x,at.y),pcb:pos(at.x,at.y)})
     changes.push({from:src,to:id,reason:'PCB 过孔不属于面包板，线头待复核'})
    }
    return {pin:viaKeys.get(src)}
   }
   const h=sockets.get(src)
   if(!h){
    if(!pins.has(src))fail('未知端子',src)
    return {pin:pins.get(src)}
   }
   let pin=layout.bus.get(h.group)?.[0]||anchors.get(h.group)
   if(!pin){
    const id=unique('JX')
    q.parts.push({...template('junction'),anchor14:true,temporary37:true,id,bb:pos(h.x,h.y),sch:pos(h.x,h.y),pcb:pos(h.x,h.y)})
    pin=id+':0';anchors.set(h.group,pin)
   }
   return {h,pin}
  }
  for(const path of data.chain){
   const {color,track}=path
   const start=endpoint(path.a,track[0]),end=endpoint(path.b,track.at(-1))
   const w={id:unique('W'),color,bb: track.slice(1,-1).map(translate),sch:[],pcb:[],layer:0,unrouted:true,physical37:true,seat14:{}}
   if(path.added39)changes.push({wire:w.id,from:start.h?.name||start.pin,to:end.h?.name||end.pin,reason:path.added39})
   for(const [k,ep] of [['a',start],['b',end]]){
    w[k]=ep.pin
    if(ep.h){
     w.seat14[k]=ep.h.name
     endpoints.push([w,k,ep.h])
    }
   }
   q.wires.push(w)
  }
  const marks=references(raw,q)
  validate(q)
  let result=Benches.plan(q)
  // A wire drawn into an occupied hole in the original must not displace
  // a lead or another explicit plug. Release only the rejected ends. The
  // Rust allocator searches that same spring strip for free contacts.
  if(result.issues.length){
   for(const [w,k,h] of endpoints)if(!result.ends.get(w.id)?.[k])delete w.seat14[k]
   result=Benches.plan(q)
  }
  if(result.issues.length)fail(result.issues[0].message)
  for(const w of q.wires)for(const k of ['a','b']){
   const real=result.ends.get(w.id)[k]
   const origin=endpoints.find(row=>row[0]===w&&row[1]===k)?.[2]
   if(origin&&real?.group!==origin.group)fail('端子改变了铜条',origin.name)
   if(!real?.name)continue
   if(origin?.name!==real.name)changes.push({wire:w.id,end:k,from:origin?.name||w[k],to:real.name,reason:origin?'同条让孔':'引脚另占插孔'})
   w.seat14[k]=real.name
  }
  validate(q)
  result=Benches.plan(q)
  if(result.issues.length)fail(result.issues[0].message)
  const copper=verify(raw,q)
  const details={...copper,marks,direct:data.direct.length,loose:q.parts.filter(p=>p.freeEnd39).length,aliases:q.parts.filter(p=>alias(p,2)).length,boards:data.active.length,omitted:data.omitted,pins:data.contacts.size,plugs:endpoints.length,
     jumpers:q.wires.length,segments:data.segments,packages:q.parts.filter(p=>p.foot39).length}
  return {project:q,mode:changes.length?'repaired':'exact',details,changes}
 }
 function prepare(raw,rows,pins,segments){
  try{
   const data=input(rows,pins,segments)
   if(!data)return null
   return reconstruct(raw,data,pins)
  }catch(e){return {mode:'review',reason:e.message}}
 }
 return {prepare,verify,alias,aux,validAux,docked,heads}
})()
