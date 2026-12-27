// PCB editing uses board units internally. All public dimensions are in mm.
const Copper=(()=>{
 'use strict'
 const mm=.254,EPS=1e-6,gap=2.4
 const clone=q=>JSON.parse(JSON.stringify(q))
 const requireOk=(v,m)=>{if(!v)throw Error(m)}
 const finite=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max
 const same=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<EPS
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
 const at=(a,b,t)=>({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)})
 const pt=(axis,u,v)=>axis==='x'?{x:u,y:v}:{x:v,y:u}
 const normal=axis=>axis==='x'?'y':'x'
 const wire=(q,id)=>q.wires.find(w=>w.id===id)
 const points=(w,p)=>[p[w.a],...w.pcb,p[w.b]]
 const length=pts=>pts.slice(1).reduce((sum,p,i)=>sum+dist(pts[i],p),0)*mm
 const segments=pts=>pts.slice(1).map((b,i)=>({a:pts[i],b,i})).filter(s=>!same(s.a,s.b))
 function spans(w,pins){
  let layer=w.layer===1?1:0,pts=[pins[w.a]]
  const result=[]
  for(const p of w.pcb){
   pts.push(p)
   if(p.via38){result.push({layer,pts});pts=[p];layer=1-layer}
  }
  pts.push(pins[w.b]);result.push({layer,pts})
  return result
 }
 function layerSegments(w,pins){
  let layer=w.layer===1?1:0
  return segments(points(w,pins)).map(s=>{
   const out={...s,layer}
   if(s.b.via38)layer=1-layer
   return out
  })
 }
 const err=(s)=>{throw Error(s)}
 function clean(pts){
  const out=[]
  for(const p of pts){
   if(out.length&&same(p,out.at(-1)))continue
   while(out.length>1&&Math.abs(dist(out.at(-2),p)-dist(out.at(-2),out.at(-1))-dist(out.at(-1),p))<1e-8)out.pop()
   out.push({x:p.x,y:p.y})
  }
  return out
 }
 function context(q){
  const c=conductive(q),pins=pinPositions(q,'pcb'),a=Engine.analyze(c)
  requireOk(!q.eda,'外部底图请先转为原生可编辑电路。')
  requireOk(c.wires.length<=1024&&Object.keys(pins).length<=4096&&c.wires.reduce((n,w)=>n+w.pcb.length+1,0)<=8000,'请按区域处理大型板图。')
  const errors=Engine.check(c,pins,a)
  requireOk(!errors.some(e=>!e.id&&e.level==='error'),'板图检查未完成，请先修复工程。')
  return {q,c,pins,a,errors}
 }
 function clearance(ctx,changes){
  const list=ctx.c.wires.map(w=>changes.get(w.id)||w)
  const bad=Engine.check({...ctx.c,wires:list},ctx.pins,ctx.a).find(e=>!e.id||changes.has(e.id)||changes.has(e.related)||!ctx.errors.some(t=>t.id===e.id&&t.message===e.message))
  if(bad)err((bad.id||'')+' '+bad.message)
  for(const w of changes.values()){
   const path=clean(points(w,ctx.pins))
   requireOk(path.length>=2&&path.length<=514,'折点过多或端点重合。')
   const lines=segments(path)
   for(const [i,s] of lines.entries()){
    const next=lines[i+1]
    if(next&&Math.abs(dist(s.a,next.b)-Math.abs(dist(s.a,s.b)-dist(next.a,next.b)))<EPS)err('不能折返覆盖原走线。')
    for(let j=i+2;j<lines.length;j++){
     const t=lines[j]
     if(Engine.intersects(s,t,1e-4))err('走线出现自交。')
    }
   }
  }
  return changes
 }
 function result(ctx,changes){
  clearance(ctx,changes)
  const q={...ctx.q,wires:ctx.q.wires.map(w=>changes.get(w.id)||w)}
  return validate(q)
 }
 function mutable(w,allowPair=false){
  requireOk(w&&!w.derived,'请选择可编辑的走线。')
  requireOk(!w.pcb.some(p=>p.via38),'这条线跨越两层，请先在属性中移除布线，或重布该线。')
  requireOk(!w.routeLock||allowPair&&w.pair10,'该走线已锁定，请先解锁。')
 }
 const route=(w,pts)=>({...w,pcb:clean(pts).slice(1,-1),unrouted:false})
 // Plan a complete mounting pattern on a private candidate. Every group is
 // solved in a local mm frame. Never move a pin, via or locked segment.
 function avoidHoles(q){
  const ctx=context(q),holes=Fixture.holes(q.board),changes=new Map(),nets=new Set(q.wires.map(w=>w.id))
  requireOk(holes.length,'请先设置安装孔。')
  const before=Fixture.check(ctx.c,ctx.pins)
  if(!before.length)return {project:q,before,tracks:[],extra:0}
  const message=['','遇到固定走线、过孔或差分对','端部没有足够的折弯空间','不能留足螺柱净距','原走线间距不足']
  for(const h of holes){
   if(!before.some(e=>e.hole===h.id))continue
   for(const axis of ['x','y']){
    const v=normal(axis)
    const groups=new Map()
    for(const w0 of ctx.c.wires){
     const w=changes.get(w0.id)||w0
     if(w.implicit||w.unrouted)continue
     const fixed=!!(w.derived||!nets.has(w.id)||w.pair10||w.routeLock||w.pcb.some(p=>p.via38))
     for(const s of layerSegments(w,ctx.pins)){
      if(Math.abs(s.a[v]-s.b[v])>1e-8)continue
      const a=Fixture.point(q.board,s.a),b=Fixture.point(q.board,s.b)
      const x=a[axis]-h[axis],u=b[axis]-h[axis],y=a[v]-h[v]
      if(x*u>0)continue
      const sign=y< -1e-9?-1:1
      const key=(1+s.layer)*sign
      if(!groups.has(key))groups.set(key,[])
      groups.get(key).push({w,s,sign,raw:[x,u,Math.abs(y),1.4*mm,Number(fixed)]})
     }
    }
    const additions=new Map()
    for(const bank of groups.values()){
     if(!bank.some(t=>t.raw[2]<h.R+h.gap+.7*mm-EPS))continue
     requireOk(bank.length<=192,h.id+' 邻近平行走线超过 192 条。')
     // The native editor checks 2.4 board units centre to centre, with
     // 1.4 units of copper. Use the stricter one-unit edge spacing.
     const r=Engine.shove([h.R,h.gap,mm,bank.length,...bank.flatMap(t=>t.raw)])
     if(r[0])err(h.id+' · '+bank[r[1]].w.id+' '+message[r[0]]+'。')
     for(let j=2;j<r.length;j+=9){
      const {w,s,sign}=bank[r[j]],bend=[]
      for(let k=j+1;k<j+9;k+=2){
       bend.push(pt(axis,q.board[axis]+(h[axis]+r[k])/mm,q.board[v]+(h[v]+sign*r[k+1])/mm))
      }
      if(!additions.has(w))additions.set(w,[])
      additions.get(w).push([s.i,bend])
     }
    }
    for(const [w,added] of additions){
     const pcb=w.pcb.slice()
     for(const [i,bend] of added.sort((a,b)=>b[0]-a[0]))pcb.splice(i,0,...bend)
     changes.set(w.id,{...w,pcb})
    }
   }
  }
  const candidate=result(ctx,changes)
  const remaining=Fixture.check(conductive(candidate),ctx.pins)
  if(remaining.length)err(remaining[0].message+' 仅能推挤横向或纵向直线段。')
  let extra=0
  for(const [id,w] of changes)extra+=length(points(w,ctx.pins))-length(points(wire(q,id),ctx.pins))
  return {project:candidate,before,tracks:[...changes.keys()],extra}
 }
 function mainLine(s,axis){
  const n=normal(axis)
  return Math.abs(s.a[n]-s.b[n])<EPS&&Math.abs(s.a[axis]-s.b[axis])>EPS
 }
 // Moving a terminal segment leaves a stub at its pad. For an interior
 // segment its adjacent perpendicular legs remain orthogonal.
 function shiftSegment(pts,i,axis,value,shoulder=6){
  const n=normal(axis),a=pts[i],b=pts[i+1]
  const left=pts.slice(0,i),right=pts.slice(i+2)
  const useA=left.length&&Math.abs(left.at(-1)[axis]-a[axis])<EPS
  const useB=right.length&&Math.abs(right[0][axis]-b[axis])<EPS
  const p=useA?a:at(a,b,Math.min(.40,shoulder/dist(a,b)))
  const q=useB?b:at(b,a,Math.min(.40,shoulder/dist(a,b)))
  if(!useA)left.push(a,p)
  if(!useB)right.unshift(q,b)
  return clean([...left,{...p,[n]:value},{...q,[n]:value},...right])
 }
 // Walk the swept interval, including neighbours skipped by a fast mouse.
 // Every frame starts from the original project, never from the previous frame.
 function push(ctx,id,index,to){
  const {q,pins,a}=ctx,w=wire(q,id)
  mutable(w,true)
  if(w.pair10)return pair(ctx,id,w.pair10.peer,w.pair10.gap,w.pair10.name,to[w.pair10.axis==='x'?'y':'x']-w.pair10.offset)
  const orig=points(w,pins),s={a:orig[index],b:orig[index+1]}
  let axis=mainLine(s,'x')?'x':mainLine(s,'y')?'y':null
  const changes=new Map()
  let local=p=>p,world=p=>p
  if(!axis){
   const d=dist(s.a,s.b)
   requireOk(d>EPS,'请拖动有效线段。')
   // Use the segment's orthonormal frame. Pitch and clearance do not change.
   const c=(s.b.x-s.a.x)/d,h=(s.b.y-s.a.y)/d
   local=p=>({x:c*p.x+h*p.y,y:c*p.y-h*p.x})
   world=p=>({x:c*p.x-h*p.y,y:c*p.y+h*p.x})
   axis='x';to=local(to)
  }
  const frame=w=>points(w,pins).map(local)
  const n=normal(axis),sign=Math.sign(to[n]-local(s.a)[n])
  if(!sign)return q
  const jobs=[{w,i:index,value:to[n]}]
  const all=[]
  for(const line of ctx.c.wires){
   if(line.implicit||line.unrouted)continue
   for(const seg of layerSegments(line,pins)){
    if(seg.layer!==w.layer)continue
    const shifted={a:local(seg.a),b:local(seg.b),i:seg.i}
    if(mainLine(shifted,axis))all.push({...shifted,w:line})
   }
  }
  const seen=new Map([[id,jobs[0]]])
  for(const job of jobs){
   requireOk(jobs.length<=96,'推挤范围过大，请缩短拖动距离。')
   const p=frame(job.w),x=p[job.i],y=p[job.i+1]
   const from=x[n],low=Math.min(x[axis],y[axis]),high=Math.max(x[axis],y[axis])

   for(const t of all){
    if(t.w.id===job.w.id||a.pinNet[t.w.a]===a.pinNet[job.w.a])continue
    if((t.a[n]-from)*sign<EPS||(t.a[n]-job.value)*sign>=gap-EPS)continue
    if(Math.min(t.a[axis],t.b[axis])>high+gap||Math.max(t.a[axis],t.b[axis])<low-gap)continue
    const next=job.value+sign*(gap+.1),known=seen.get(t.w.id)
    if(known&&known.i===t.i&&(known.value-next)*sign>=-EPS)continue
    requireOk(!t.w.routeLock&&!t.w.derived&&!t.w.pcb.some(p=>p.via38),'推挤被固定走线 '+t.w.id+' 阻挡。')
    requireOk(!known||known.i===t.i,'邻线多处受压，请减小推挤范围。')
    const move={w:t.w,i:t.i,value:next}
    seen.set(t.w.id,move);jobs.push(move)
   }
  }
  const ordered=[...seen.values()].sort((l,r)=>sign*(l.value-r.value))
  for(const [i,job] of ordered.entries()){
   const p=frame(job.w),d=6+3*(ordered.length-i-1)
   changes.set(job.w.id,route(job.w,shiftSegment(p,job.i,axis,job.value,d).map(world)))
  }
  return result(ctx,changes)
 }
 function verifyPairs(q){
  let pins,nets
  const tags=new Set(),assigned=new Set()
  for(const w of q.wires)if(w.pair10!==undefined){
   const p=w.pair10,mate=wire(q,p?.peer),o=mate?.pair10
   requireOk(p&&w!==mate&&o&&o.peer===w.id&&p.name===o.name&&typeof p.name==='string'&&/^[A-Za-z][\w-]{0,23}$/.test(p.name)&&
    p.mid===o.mid&&(p.mid===undefined||finite(p.mid,-1e6,1e6))&&p.axis===o.axis&&['x','y'].includes(p.axis)&&p.gap===o.gap&&finite(p.gap,.254,25)&&
    w.routeLock&&mate.routeLock&&!w.unrouted&&!mate.unrouted&&w.layer===mate.layer&&
    typeof p.plus==='boolean'&&o.plus!==p.plus&&finite(p.offset,-51,51)&&Math.abs(p.offset+o.offset)<EPS&&Math.abs(Math.abs(p.offset)*2-p.gap/mm-1.4)<EPS,'差分对关联或间距无效，请先解除差分锁定。')
   if(!pins)pins=pinPositions(q,'pcb')
   requireOk([p.a,p.b].every(t=>t&&Number.isFinite(t.x)&&Number.isFinite(t.y))&&same(pins[w.a],p.a)&&same(pins[w.b],p.b),'差分端点已固定，移动器件前请先解锁。')
   if(p.tuning!==undefined){
    const z=p.tuning
    requireOk(z&&finite(z.pitch,8*mm,200)&&finite(z.height,.01,200)&&['auto','left','right'].includes(z.side)&&finite(z.target,.01,1e5)&&typeof z.matched==='boolean','差分补偿参数无效。')
   }
   if(p.plus){
    if(!nets)nets=Engine.analyze(conductive(q)).pinNet
    requireOk(nets[w.a]&&nets[mate.a]&&nets[w.a]!==nets[mate.a],'差分的正负网络不能短接。')
    requireOk(!tags.has(p.name.toUpperCase()),'差分对名称已占用。')
    tags.add(p.name.toUpperCase())
    for(const pin of [w.a,mate.a]){
     requireOk(!assigned.has(nets[pin]),'同一网络只能归入一组差分对。')
     assigned.add(nets[pin])
    }
    requireOk(w.pcb.length<=512&&mate.pcb.length<=512,'差分对折点过多。')
    const other=segments(points(mate,pins))
    for(const s of segments(points(w,pins)))for(const t of other)
     requireOk(!Engine.intersects(s,t,p.gap/mm+1.4),'差分线间距低于锁定值。')
   }
  }
 }
 function pair(ctx,id,peer,gapMm,name,position){
  const {q,pins,a}=ctx,x=wire(q,id),y=wire(q,peer)
  mutable(x,true);mutable(y,true)
  requireOk((!x.pair10&&!y.pair10)||(x.pair10?.peer===peer&&y.pair10?.peer===id),'请先解除旧差分对。')
  requireOk(x!==y&&a.pinNet[x.a]&&a.pinNet[y.a]&&a.pinNet[x.a]!==a.pinNet[y.a],'差分对需要两个不同的网络。')
  requireOk(x.layer===y.layer&&finite(gapMm,.254,25),'请选择同层走线，铜边间距 0.254 至 25 mm。')
  const axis=x.pair10?.axis||(Math.abs(pins[x.a].x-pins[x.b].x)>=Math.abs(pins[x.a].y-pins[x.b].y)?'x':'y')
  const n=normal(axis),sep=gapMm/mm+1.4
  const order=w=>[pins[w.a],pins[w.b]].sort((a,b)=>a[axis]-b[axis])
  const [s,t]=order(x),[u,v]=order(y)
  const sign=Math.sign(s[n]-u[n])
  requireOk(sign&&(t[n]-v[n])*sign>0,'两端极性顺序交叉，请重新选择配对端点。')
  const mid=position??x.pair10?.mid??(s[n]+u[n]+t[n]+v[n])/4
  const left=Math.max(s[axis],u[axis]),right=Math.min(t[axis],v[axis])
  const changes=new Map()
  for(const [w,start,end,offset] of [[x,s,t,sign*sep/2],[y,u,v,-sign*sep/2]]){
   const level=mid+offset
   const begin=left+Math.abs(start[n]-level)+6,finish=right-Math.abs(end[n]-level)-6
   requireOk(finish-begin>=8,'扇出空间不足，请缩小间距或拉开两端。')
   let path=[start,pt(axis,left+6,start[n]),pt(axis,begin,level),pt(axis,finish,level),pt(axis,right-6,end[n]),end]
   if(start!==pins[w.a])path.reverse()
   const r=route(w,path)
   r.routeLock=true
   r.pair10={name,mid,peer:w===x?peer:id,plus:w.pair10?.plus??(w===x),axis,offset,gap:gapMm,a:{...pins[w.a]},b:{...pins[w.b]}}
   changes.set(w.id,r)
  }
  let out=result(ctx,changes)
  // Recompute compensation after a coupled lane moves. A successful move
  // cannot silently erase an existing tuning or lower its accuracy.
  for(const w of [x,y].sort((a,b)=>Number(!!a.pair10?.tuning?.matched)-Number(!!b.pair10?.tuning?.matched))){
   const spec=w.pair10?.tuning
   if(!spec)continue
   const other=wire(out,w.pair10.peer),self=wire(out,w.id)
   const target=spec.matched?length(points(other,pins)):spec.target
   const delta=target-length(points(self,pins))
   if(Math.abs(delta)<.0001){self.pair10.tuning=spec;continue}
   requireOk(delta>0,'移动后超过目标长度，请先解除配对并重新布线。')
   out=tune(context(out),w.id,target,spec.pitch,spec.height,spec.side).out
  }
  return out
 }
 function release(q,id){
  const x=wire(q,id)
  requireOk(x?.pair10,'未选择差分对。')
  for(const w of [wire(q,x.pair10.peer),x]){
   delete w.pair10;w.routeLock=false
  }
 }
 function tune(ctx,id,target,pitch,height,side='auto'){
  const {q,pins}=ctx,w=wire(q,id)
  mutable(w,true)
  requireOk(!w.unrouted,'先完成当前走线。')
  const pts=clean(points(w,pins)),extra=(target-length(pts))/mm
  requireOk(finite(target,.01,100000)&&extra>.0001,'目标长度须大于当前走线长度。')
  requireOk(finite(pitch,8*mm,200)&&finite(height,.01,200),'节距至少 2.032 mm，最大振幅须在 0.01 至 200 mm 之间。')
  const ordered=segments(pts).sort((a,b)=>dist(b.a,b.b)-dist(a.a,a.b))
  let tried=0,why=''
  for(const {a,b,i} of ordered.slice(0,16)){
   const max=Math.min(64,Math.floor((dist(a,b)-10)*mm/pitch+.5))
   for(let c=1;c<=max;c++)for(const flip of side==='auto'?[false,true]:[side==='left']){
    const insert=Engine.meander(a,b,extra,pitch/mm,height/mm,c,flip)
    if(!insert.length)continue
    requireOk(++tried<=72,'未找到安全的补偿位置，请放宽振幅、减少补偿量或调整布线。')
    const path=[...pts.slice(0,i+1),...insert,...pts.slice(i+1)]
    try{
     const r=route(w,path)
     if(r.pair10){
      const matched=Math.abs(target-length(points(wire(q,r.pair10.peer),pins)))<.0001
      r.pair10={...r.pair10,tuning:{pitch,height,side,target,matched}}
     }
     requireOk(Math.abs(length(points(r,pins))-target)<.0001,'补偿精度超限。')
     const others=segments(pts).filter(s=>s.i!==i)
     for(const s of segments(insert))for(const t of others)if(Engine.intersects(s,t,gap))err('蛇形距原走线过近。')
     return {out:result(ctx,new Map([[w.id,r]])),turns:c,side:flip?'左':'右',actual:length(points(r,pins))}
    }catch(e){why=e.message}
   }
  }
  err('空间不足，未改动。'+(why||'试减小节距、提高振幅上限。'))
 }
 function rename(q,id,name){
  const current=wire(q,id)
  requireOk(current?.pair10,'当前走线没有配对。')
  requireOk(/^[A-Za-z][\w-]{0,23}$/.test(name),'请输入字母开头的信号名，最长 24 位。')
  const next={...q,wires:q.wires.map(w=>w===current||w.id===current.pair10.peer?{...w,pair10:{...w.pair10,name}}:w)}
  return validate(next)
 }
 function named(w){
  return w.pair10?w.pair10.name+(w.pair10.plus?'_P':'_N'):w.id
 }
 function partition(pts,fractions){
  const legs=segments(pts),total=length(pts)/mm,out=[[pts[0]]]
  let pos=0,j=0
  for(const {a,b} of legs){
   const d=dist(a,b)
   while(j<fractions.length&&fractions[j]*total<=pos+d+EPS){
    const p=at(a,b,Math.max(0,Math.min(1,(fractions[j++]*total-pos)/d)))
    if(!same(out.at(-1).at(-1),p))out.at(-1).push(p)
    out.push([p])
   }
   if(!same(out.at(-1).at(-1),b))out.at(-1).push(b)
   pos+=d
  }
  requireOk(j===fractions.length,'端点重合，无法插入过孔。')
  return out
 }
 function switched(ctx,w,shape,fractions,first){
  const out={...ctx.q,parts:[...ctx.q.parts],wires:ctx.q.wires.filter(t=>t.id!==w.id)}
  const occupied=new Set([...ctx.q.parts,...ctx.q.wires].map(x=>x.id))
  function uid(prefix){let i=1;while(occupied.has(prefix+i))i++;occupied.add(prefix+i);return prefix+i}
  const split={pcb:partition(shape,fractions)}
  for(const view of ['sch','bb']){
   const p=pinPositions(ctx.q,view)
   const path=[p[w.a],...w[view],p[w.b]]
   split[view]=length(path)<EPS?Array.from({length:fractions.length+1},()=>[path[0],path[0]]):partition(path,fractions)
  }
  const vias=[]
  for(let i=0;i<fractions.length;i++){
   const v={...template('junction'),id:uid('VIA'),name:'换层过孔',via10:true,placeLock:true}
   for(const view of ['bb','sch','pcb'])v[view]={...split[view][i+1][0],r:0}
   out.parts.push(v);vias.push(v)
  }
  const keys=[w.a,...vias.map(v=>v.id+':0'),w.b],tracks=[]
  for(let i=1;i<keys.length;i++){
   const piece={...w,id:i===1?w.id:uid('TW'),a:keys[i-1],b:keys[i],layer:(i-1+first)%2,unrouted:false}
   for(const view of ['bb','sch','pcb'])piece[view]=split[view][i-1].slice(1,-1)
   tracks.push(piece)
  }
  out.wires.splice(ctx.q.wires.findIndex(t=>t.id===w.id),0,...tracks)
  const c=conductive(out),pins=pinPositions(out,'pcb')
  const issues=Engine.check(c,pins)
  requireOk(!issues.length,'未通过板图检查。'+(issues[0]?.message||''))
  const now=Engine.analyze(c),ids=new Map(),inv=new Map()
  for(const [k,id] of Object.entries(ctx.a.pinNet)){
   const n=now.pinNet[k]
   requireOk(n&&(!ids.has(id)||ids.get(id)===n)&&(!inv.has(n)||inv.get(n)===id),'换层影响原网络，已取消。')
   ids.set(id,n);inv.set(n,id)
  }
  requireOk(vias.every(v=>now.pinNet[v.id+':0']===now.pinNet[w.a]),'过孔断开。')
  return {out:validate(out),vias,tracks,len:length(shape),layers:tracks.map(w=>w.layer?'B':'F').join(' → ')}
 }
 function alternatives(ctx,id,penalty=4,thickness=1.6){
  const w=wire(ctx.q,id)
  mutable(w)
  requireOk(finite(penalty,0,500)&&finite(thickness,.1,10),'请核对过孔惩罚和板厚。')
  const p=points(w,ctx.pins),start=p[0],end=p.at(-1),options=[]
  const paths=[p,[start,{x:start.x,y:end.y},end],[start,{x:end.x,y:start.y},end]]
  const unique=[...new Map(paths.map(ps=>{const pts=clean(ps);return [JSON.stringify(pts),pts]})).values()]
  for(const count of [0,1,2])for(const side of [w.layer,1-w.layer]){
   let best,why=''
   for(const path of unique){
    if(best&&length(path)>=best.len-EPS)continue
    if(path.length<2||path.length>512)continue
    const choices=count===2?[[.25,.75],[.18,.82],[.35,.65],[.1,.9]]:count===1?[[.5],[.33],[.67],[.2],[.8]]:[[]]
    for(const fs of choices)try{
     const o=switched(ctx,w,path,fs,side)
     o.physical=o.len+count*thickness
     o.score=o.physical+count*penalty
     best=o;break
    }catch(e){why=e.message}
   }
   options.push(best||{reason:why||'没有可行路径',count,side})
  }
  return options.sort((a,b)=>(a.score??Infinity)-(b.score??Infinity))
 }
 // Calculate actual coverage of a trace by the union of opposite-layer
 // reference-trace capsules. This is a geometric screen, not a field solver.
 function covered(a,b,ref,radius){
  const intervals=[]
  const add=(l,h)=>{l=Math.max(l,0);h=Math.min(h,1);if(h>l)intervals.push([l,h])}
  const x=b.x-a.x,y=b.y-a.y,d2=x*x+y*y
  for(const {a:u,b:v} of ref){
   const dx=v.x-u.x,dy=v.y-u.y,len=Math.hypot(dx,dy)
   let l=0,h=1
   function clip(c,k,min,max){
    if(Math.abs(k)<1e-10){if(c<min||c>max)h=-1;return}
    const p=(min-c)/k,q=(max-c)/k
    l=Math.max(l,Math.min(p,q));h=Math.min(h,Math.max(p,q))
   }
   if(len>EPS){
    clip((a.x-u.x)*dx+(a.y-u.y)*dy,x*dx+y*dy,0,len*len)
    clip((a.x-u.x)*dy-(a.y-u.y)*dx,x*dy-y*dx,-radius*len,radius*len)
    add(l,h)
   }
   for(const p of [u,v]){
    const t=((p.x-a.x)*x+(p.y-a.y)*y)/d2
    const d=(radius*radius-(a.x+t*x-p.x)**2-(a.y+t*y-p.y)**2)/d2
    if(d>0)add(t-Math.sqrt(d),t+Math.sqrt(d))
   }
  }
  intervals.sort((a,b)=>a[0]-b[0])
  const missing=[]
  let cursor=0
  for(const [l,h] of [...intervals,[1,1]]){
   if(l>cursor+EPS)missing.push({a:at(a,b,cursor),b:at(a,b,l),mm:(l-cursor)*Math.sqrt(d2)*mm})
   cursor=Math.max(cursor,h)
  }
  return missing
 }
 function returns(ctx,id,net,distance){
  const w=wire(ctx.q,id),n=ctx.a.pinNet
  requireOk(w&&!w.unrouted&&net&&net!==n[w.a]&&finite(distance,.1,100),'请选择已走线的信号、另一参考网络和有效距离。')
  const reference=ctx.c.wires.filter(t=>n[t.a]===net)
  requireOk(reference.length,'没有可检查的参考网络。')
  const tracks=reference.filter(t=>!t.unrouted&&!t.implicit)
  const ref=tracks.flatMap(t=>layerSegments(t,ctx.pins))
  const circuit=new Map()
  for(const t of tracks){
   for(const [a,b] of [[t.a,t.b],[t.b,t.a]]){
    if(!circuit.has(a))circuit.set(a,[])
    circuit.get(a).push(b)
   }
  }
  const visited=new Set()
  let groups=0
  for(const pin of Object.keys(n).filter(k=>n[k]===net))if(!visited.has(pin)){
   groups++
   const stack=[pin]
   while(stack.length){
    const k=stack.pop()
    if(visited.has(k))continue
    visited.add(k)
    for(const b of circuit.get(k)||[])stack.push(b)
   }
  }
  const signal=layerSegments(w,ctx.pins)
  requireOk(ref.length*signal.length<=240000,'请缩小检查区域。')
  const opposite=[ref.filter(t=>t.layer===1),ref.filter(t=>t.layer===0)]
  const gaps=signal.flatMap(t=>covered(t.a,t.b,opposite[t.layer],distance/mm))
  return {gaps,groups,open:reference.length-tracks.length,missing:gaps.reduce((s,g)=>s+g.mm,0),ref}
 }
 function acute(ctx){
  const corners=[],joints=new Map()
  function test(a,b,c,id){
   const dot=(a.x-b.x)*(c.x-b.x)+(a.y-b.y)*(c.y-b.y)
   const den=dist(a,b)*dist(c,b)
   if(den<EPS||dot<=EPS*den)return
   const deg=Math.acos(Math.min(1,dot/den))*180/Math.PI
   corners.push({id,p:b,deg})
  }
  for(const w of ctx.c.wires){
   if(w.unrouted||w.implicit)continue
   for(const {pts,layer} of spans(w,ctx.pins)){
   const ps=clean(pts)
   if(ps.length<2)continue
   for(let i=1;i<ps.length-1;i++)test(ps[i-1],ps[i],ps[i+1],w.id)
   for(const [pin,a,b] of [[w.a,ps[1],ps[0]],[w.b,ps.at(-2),ps.at(-1)]]){
    if(b.via38)continue
    const k=pin+'/'+layer
    if(!joints.has(k))joints.set(k,[])
    const group=joints.get(k)
    for(const other of group)test(other,b,a,w.id)
    group.push(a)
   }
  }
  }
  return corners.sort((a,b)=>a.deg-b.deg)
 }
 return {avoidHoles,context,mm,points,wire,spans,layerSegments,segments,length,clean,push,verifyPairs,pair,release,tune,named,rename,alternatives,returns,acute}
})()
