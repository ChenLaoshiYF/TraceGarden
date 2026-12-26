// Dimensions in mm. Body, untrimmed single lead, allowance per end for insertion and forming.
const LeadFit=(()=>{
 const packages={resistor:[6.5,28,7],diode:[3.4,25.4,7]}
 const cache=new Map()
 const angle=p=>p.flex37?Math.atan2(p.flex37[1],p.flex37[0])*180/Math.PI:0
 function measure(p,a,b){
  const spec=packages[p.type]
  if(!spec||p.pins.length!==2)throw Error('仅支持轴向电阻和轴向二极管。')
  const [status,span,mm,need,x,y,vertical]=Engine.contacts('form',[p.type==='resistor'?0:1,p.lead17??spec[1],a.x,a.y,b.x,b.y])
  return {status,span,mm,need,x,y,vertical:!!vertical}
 }
 function valid(p){
  if(!Object.hasOwn(packages,p.type)||!Number.isFinite(p.span17)||p.span17<1||p.span17>19.1||p.pins.length!==2)return false
  const max=packages[p.type][1],length=p.lead17??max
  if(!Number.isFinite(length)||length>max||length<=7)return false
  if(p.flex37!==undefined){
   if(!Array.isArray(p.flex37)||p.flex37.length!==2||!p.flex37.every(Number.isInteger)||Math.abs(Math.hypot(...p.flex37)/16-p.span17)>1e-9)return false
  }else if(!Number.isInteger(p.span17))return false
  // A WebView may have scripting enabled and Wasm disabled. It can display
  // imported geometry; forming a new lead always requires the Rust kernel.
  if(!window.Engine?.available)return true
  const key=p.type+' '+length+' '+p.span17
  if(cache.has(key))return cache.get(key)
  const ok=!measure(p,{x:0,y:0},{x:p.span17*16,y:0}).status
  if(cache.size>4096)cache.clear()
  cache.set(key,ok)
  return ok
 }
 function art(p){
  const d=p.span17*8,diode=p.type==='diode'
  const lead=path('M-'+d+' 0H'+d,'#636970',3.7)+path('M-'+d+' -.6H'+d,'#e5e9e9',1.7)
  const standing=!diode&&(Engine.available?measure(p,{x:0,y:0},{x:p.span17*16,y:0}).vertical:p.span17<=3)
  if(standing)return lead+dot(-d,0,7.7,'#695640')+dot(-d,0,6.9,'url(#ceramic)')+dot(-d,0,5,bands(p.value)[0]||'#885b25')+dot(-d,0,3.6,'url(#ceramic)')+path('M-'+d+' 0Q0 -5 '+d+' 0','#9da3a6',2.7)
  if(diode)return lead+rect(-12,-5.8,24,11.6,2,'#ac431f')+rect(6,-5.8,4,11.6,1,'#302625')+rect(-11,-4,22,2,1,'#ffffff80')
  return lead+rect(-20,-7.5,40,15,5,'url(#ceramic)')+bands(p.value).map((v,i)=>rect(-14+i*6.8,-7.5,3.2,15,.5,v)).join('')+rect(-17,-5,34,2,1,'#ffffff66')
 }
 // Assign each electrical node to one independent strip. A solution is a
 // certificate of zero jumpers. Failure of bounded search proves nothing.
 function fit(rows){
  const order=rows.slice().sort((a,b)=>b.nets.length-a.nets.length)
  const slots=new Map(),busy=new Set(),result=new Map()
  let steps=0
  function place(i){
   if(i===order.length)return true
   if(++steps>5500)return false
   const row=order[i],pins=row.nets,tri=pins.length===3
   const cols=Array.from({length:17},(_,j)=>j+1).sort((a,b)=>Math.abs(a-9)-Math.abs(b-9))
   const possible=n=>slots.has(n)?[slots.get(n)]:cols.filter(x=>![...slots.values()].includes(x))
   const choices=[]
   for(const a of possible(pins[0]))for(const b of possible(pins[1])){
    if(a===b)continue
    const d=Math.abs(b-a),c=2*b-a
    if(tri?(d!==1||!possible(pins[2]).includes(c)||a===c):!valid({type:row.type,pins,span17:d,lead17:row.lead}))continue
    const list=tri?[a,b,c]:[a,b]
    const score=tri?Math.abs(a-9)+(Math.sign(b-a)===(row.type==='npn'?1:-1)?0:5):Math.abs(d-6)+(d<=2?6:0)
    for(const y of (tri?[a<b?0:4]:d<=2?[3,1,2,0,4]:[2,1,3,0,4])){
     const used=[]
     for(let x=Math.min(...list);x<=Math.max(...list);x++)used.push(y*20+x)
     if(!used.some(k=>busy.has(k)))choices.push({list,y,used,score})
    }
   }
   for(const {list,y,used} of choices.sort((a,b)=>a.score-b.score)){
    const added=pins.filter(n=>!slots.has(n))
    pins.forEach((n,k)=>slots.set(n,list[k]))
    if(tri)used.push((4-y)*20+list[2])
    if(tri&&busy.has(used.at(-1)))continue
    used.forEach(k=>busy.add(k))
    result.set(row,{list,y})
    if(place(i+1))return true
    for(const k of added)slots.delete(k)
    used.forEach(k=>busy.delete(k))
    if(steps>5500)break
   }
   return false
  }
  if(!place(0))throw Error('当前引线长度或网络无法在单排铜条内找到零跳线方案。请检查输入或使用普通排板。')
  return result
 }
 function pair(rows){
  const n=rows.find(r=>r.type==='npn'),p=rows.find(r=>r.type==='pnp')
  if(!n||!p||n.nets[0]!==p.nets[0])return
  const hi=rows.find(r=>r.type==='diode'&&r.nets[0]===n.nets[1])
  const lo=rows.find(r=>r.type==='diode'&&r.nets[1]===p.nets[1])
  const load=rows.find(r=>r.type==='resistor'&&r.nets.includes(n.nets[0]))
  if(!hi||!lo||hi.nets[1]!==lo.nets[0]||!load)return
  for(const transistor of [n,p]){
   if(!rows.some(r=>r.type==='resistor'&&transistor.nets.slice(1).every(key=>r.nets.includes(key))))return
  }
  const g=load.nets.find(x=>x!==n.nets[0])
  if(new Set([...n.nets,...p.nets,hi.nets[1],g]).size!==7)return
  return {n,p,hi,lo,load,g}
 }
 function build(rows,options={}){
  if(!rows.length||rows.length>17)throw Error('紧凑排板支持 1–17 个器件。')
  for(const r of rows){
   if(!['npn','pnp','resistor','diode'].includes(r.type)||r.nets.length!==meta[r.type][3].length||r.nets.some(n=>!n.trim())||new Set(r.nets).size!==r.nets.length||!(parseUnit(r.value)>0))throw Error('请复核元件、数值及各引脚网络。')
  }
  const layout=fit(rows),ab=pair(rows),q=blank('纸图 · 零跳线'),nets=new Map(),count={}
  q.breadboard=true;q.benches14=[{kind:'mini',x:0,y:0,cuts:[]}]
  function put(id,t,name,value,bb,sch,keys){
   const i=q.parts.length,p={...template(t,name,null,value),id,bb,sch,pcb:pos(160+i%4*125,140+Math.floor(i/4)*110)}
   q.parts.push(p)
   keys.forEach((key,k)=>{
    if(!nets.has(key))nets.set(key,[])
    nets.get(key).push(id+':'+k)
   })
   return p
  }
  for(const [i,row] of rows.entries()){
   const {list,y}=layout.get(row),[a,b]=list,t=row.type,k=meta[t][1],tri=list.length===3
   const r=a<b?0:180
   const bb=pos(152+16*(tri?b:(a+b)/2),148+y*16+(tri?(r?29:-29):0),r)
   let id=row.ref
   if(!id||!/^[RDQ]\d{1,3}$/.test(id)||id[0]!==k||q.parts.some(p=>p.id===id)){
    do{id=k+(count[k]=(count[k]||0)+1)}while(q.parts.some(p=>p.id===id)||rows.some(r=>r.ref===id))
   }
   const sch=pos(Math.round(180+(row.x+row.w/2)*1.8),Math.round(60+(row.y+row.h/2)*1.5),tri?(row.ports?.[0][1]<row.y?180:0):row.axis==='y'?(row.reverse?270:90):row.reverse?180:0)
   const part=put(id,t,row.model,parseUnit(row.value),bb,sch,row.nets)
   if(tri)part.compact17=true
   if(!tri){part.span17=Math.abs(a-b);if(row.lead!=null)part.lead17=row.lead}
  }
  if(ab&&options.supply){
   const {n,p,hi,g}=ab,v=options.supply
   if((options.hz??1000)<=0||(options.vpp??1)<=0)throw Error("请输入正频率和峰峰值。")
   if(!Number.isFinite(v)||v<=0||v>60)throw Error('请核对正负电源幅值')
   put('VCC','battery','正电源',v,pos(580,350),pos(45,140,90),[n.nets[2],g])
   put('VEE','battery','负电源',v,pos(-5,125),pos(45,650,90),[g,p.nets[2]])
   put('GND','ground','公共地',0,pos(-5,350),pos(730,755),[g])
   put('VIN','battery','正弦输入',0,pos(580,85),pos(190,460,90),[hi.nets[1],g]).generator={...generatorDefault,hz:options.hz||1000,amplitude:(options.vpp||1)/2}
  }
  const ext=id=>['GND','VIN','VCC','VEE'].includes(id.split(':')[0])
  for(const ids of nets.values()){
   const inside=ids.filter(id=>!ext(id)),outside=ids.filter(ext)
   if(ids.length<2)throw Error(ids[0]+' 没有第二个端点，请补齐外接网络。')
   outside.sort((a,b)=>Number(b==='GND:0')-Number(a==='GND:0'))
   const anchor=outside[0]
   for(const b of [...inside.slice(0,1),...outside.slice(1)]){
    if(!anchor)break
    const color=({'VCC:0':'#cb3931','VEE:1':'#2267bc','VIN:0':'#008567'})[anchor]||'#303b49'
    q.wires.push({id:'w'+(q.wires.length+1),a:anchor,b,color,layer:0,bb:[],sch:[],pcb:[],unrouted:true})
   }
  }
  const plan=Benches.plan(q)
  if(plan.issues.length)throw Error(plan.issues[0].message)
  for(const w of q.wires){
   const {a,b}=plan.ends.get(w.id)
   const y=({'VCC:0':260,'VEE:1':55,'VIN:0':20})[w.a]
   if(w.a==='VEE:1'&&plan.a.names.get('B1.A'+b.col)?.group===b.group&&!plan.used.has('B1.A'+b.col)&&!plan.blocked.has('B1.A'+b.col)){
    w.seat14={b:'B1.A'+b.col}
   }
   if(y)w.bb=[{x:a.x,y},{x:b.x,y}]
   else if(b.name)w.bb=[{x:b.x,y:a.y}]
   else if(w.b==='VCC:1')w.bb=[{x:a.x,y:430},{x:480,y:430},{x:480,y:283},{x:b.x,y:283}]
   else if(w.b==='VEE:0')w.bb=[{x:-115,y:a.y},{x:-115,y:50},{x:b.x,y:50}]
   else if(b.x>400)w.bb=[{x:a.x,y:430},{x:718,y:430},{x:718,y:b.y}]
   else w.bb=[{x:b.x,y:a.y}]
  }
  const finalPlan=Benches.plan(q)
  if(finalPlan.issues.length)throw Error(finalPlan.issues[0].message)
  validate(q)
  const map=Engine.analyze(conductive(q)).pinNet,seen=new Set()
  for(const ids of nets.values()){
   const net=map[ids[0]]
   if(!net||seen.has(net)||ids.some(id=>map[id]!==net))throw Error('排板引入短路或断路，请检查端点。')
   seen.add(net)
  }
  return q
 }
 return {packages,valid,art,fit,build,pair,angle,measure}
})()
