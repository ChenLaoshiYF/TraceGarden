// Transactional PCB routing. Physical paths, holes, traces and the independent
// clearance sweep come from Rust. This adapter owns snapshots and editor state.
const Route38=(()=>{
 const clone=q=>JSON.parse(JSON.stringify(q))
 const routeKey=w=>[w.a,w.b].sort().join('|')
 const locked=w=>!!(w.routeLock||w.pair10)
 const missing=w=>w.implicit||w.unrouted
 function measure(q){
  const c=conductive(q),pins=pinPositions(c,'pcb'),a=Engine.analyze(c)
  const issues=Engine.check(c,pins,a)
  const remaining=c.wires.filter(missing).map(w=>w.id)
  let vias=0,length=0,corners=0
  for(const w of c.wires){
   if(missing(w))continue
   let prev=pins[w.a]
   for(const t of [...w.pcb,pins[w.b]]){
    if(!prev||!t)throw Error('缺少焊盘 '+w.id)
    if(t.via38)vias++
    length+=Math.hypot(t.x-prev.x,t.y-prev.y)*.254
    prev=t
   }
   corners+=w.pcb.length
  }
  const stats={open:remaining.length,checks:issues.length,vias,mm:+length.toFixed(3),bends:corners-vias}
  return {stats,issues,remaining,a,c,pins}
 }
 function compare(before,now){
  if(now.checks>before.checks||now.open>before.open)return false
  if(now.checks<before.checks||now.open<before.open)return true
  const cost=s=>s.mm+24*s.vias+1.5*s.bends
  return cost(now)<cost(before)-.001
 }
 function merged(source,connections,result,keep){
  const q=clone(source),byId=new Map(q.wires.map(w=>[w.id,w]))
  if(!keep)q.busRoutes={}
  for(const w of connections){
   if(keep&&!missing(w))continue
   const shape=result.routes[w.id]
   if(w.derived){
    if(shape){if(!q.busRoutes)q.busRoutes={};q.busRoutes[routeKey(w)]=shape}
   }else if(!locked(w)){
    const dest=byId.get(w.id)
    if(shape)Object.assign(dest,shape,{unrouted:false})
    else{dest.pcb=[];dest.unrouted=true}
   }
  }
  return validate(q)
 }
 function eligible(q,arrange){
  if(q.eda)throw Error('此工程含自定义焊盘或导入铜层，请先转为支持的可编辑封装。')
  if(q.breadboard&&q.parts.some(p=>p.anchor14))throw Error('还有悬空线头。请先接好或拔下对应跳线。')
  if(!q.wires.length&&!conductive(q).wires.length)throw Error('没有可布线的网络。')
  if(q.wires.some(w=>locked(w)&&missing(w)))throw Error('已锁的走线缺失，请先检查锁定状态。')
  if(arrange&&(q.board.profile36||q.board.mount11||q.board.cap11||q.board.split12||q.board.loop12||q.board.sheet11||Layout.frozen(q).size||q.wires.some(locked))){
   throw Error('有固定器件、锁线、差分、异形边界或机械约束。请保留现有布局布线。')
  }
 }
 function verify(original,trial,before,after,arrange){
  if(!Engineering.compare(before.a,after.a).equivalent)throw Error('候选改变了引脚网络。')
  const b=trial.board,u=original.board
  if(!arrange&&JSON.stringify(b)!==JSON.stringify(u))throw Error('板框发生变化。')
  if(arrange&&(b.x!==u.x||b.y!==u.y||b.w<u.w||b.h<u.h))throw Error('重排不能移动原点或缩小板框。')
  if(!arrange&&JSON.stringify(trial.parts)!==JSON.stringify(original.parts))throw Error('元件位置发生变化。')
  const old=new Map(original.wires.map(w=>[w.id,w]))
  for(const w of trial.wires){
   const u=old.get(w.id)
   if(!u||w.a!==u.a||w.b!==u.b||JSON.stringify([w.bb,w.sch,w.seat14])!==JSON.stringify([u.bb,u.sch,u.seat14]))throw Error('跨视图连接被改变。')
   if(locked(u)&&JSON.stringify(u)!==JSON.stringify(w))throw Error(w.id+' 锁线发生变化。')
  }
  if(original.wires.length!==trial.wires.length)throw Error('连线数量发生变化。')
 }
 async function plan(source,{passes=24,drill=true,arrange=false,grow=false,keep=false,signal}={}){
  if(!Number.isInteger(passes)||passes<1||passes>24||![drill,arrange,grow,keep].every(v=>typeof v==='boolean'))throw Error('布线选项无效。')
  if(arrange&&keep)throw Error('增量布线应保留元件位置。')
  await Engine.ready
  if(!Engine.available)throw Error('请重新打开应用，Rust 核心未加载。')
  if(signal?.aborted)throw Error('已取消布线。')
  const q=validate(clone(source))
  eligible(q,arrange)
  const before=measure(q)
  let initial=q,expanded=false
  if(arrange){
   if(q.parts.length>128||q.wires.length>128)throw Error('超过 128 个对象或 128 条线时请先分区。')
   initial=Engineering.repair(clone(q)).copy
   expanded=initial.board.w>q.board.w||initial.board.h>q.board.h
   if(!grow&&expanded)throw Error('重新排布需增大矩形板框。保留原布局或明确允许扩大后再试。')
  }
  const basis=arrange?measure(initial):before
  const circuit=basis.c
  const request={...circuit,wires:circuit.wires.map(w=>(locked(w)||keep&&!missing(w))?{...w,routeLock:true}:w)}
  let best=initial,info=basis,engine='existing'
  function consider(result,method){
   if(result.error)throw Error(result.error)
   const copy=merged(initial,circuit.wires,result,keep)
   const check=measure(copy)
   verify(q,copy,before,check,arrange)
   if(keep)for(const w of circuit.wires.filter(w=>!missing(w))){
    const other=check.c.wires.find(t=>t.id===w.id)
    if(!other||JSON.stringify(w)!==JSON.stringify(other))throw Error(w.id+' 已有路径改变。')
   }
   if(compare(info.stats,check.stats)){best=copy;info=check;engine=method}
  }
  // Keep a valid existing zero-via board. Simple layouts have a fast path.
  if(info.stats.open||info.stats.checks||info.stats.vias){
   const quick=Engine.route(request,basis.pins)
   if(!quick.error)consider(quick,'rust-orthogonal')
  }
  if(info.stats.open||info.stats.checks){
   const result=await Engine.routeAdvanced(request,basis.pins,{passes,drill,signal})
   consider(result,'rust-layers')
  }
  if(signal?.aborted)throw Error('已取消布线。')
  const saved=validate(clone(best)),after=measure(saved)
  verify(q,saved,before,after,arrange)
  if(JSON.stringify(after.stats)!==JSON.stringify(info.stats))throw Error('重读时走线统计发生变化。')
  const ok=after.stats.checks===0&&compare(before.stats,after.stats)
  const reason=ok?'可以应用':after.stats.checks?'存在净距、焊盘或板框问题，原件保留':'没有找到更优走线，原件保留'
  return {q:saved,ok,engine,reason,expanded,before:before.stats,after:after.stats,remaining:after.remaining,issues:after.issues}
 }
 let job=null
 function cancel(){
  if(!job)return false
  job.abort()
  return true
 }
 async function run(options={},apply=true,review=false){
  if(job||drag||routeStart||Leads37.active)throw Error('请先结束当前操作。')
  const old=JSON.stringify(project),ctrl=new AbortController()
  job=ctrl
  const hint=document.createElement('div')
  hint.id='job38';hint.setAttribute('role','status')
  hint.innerHTML='<span>双层布线 · 计算中</span><button type="button">取消</button>'
  hint.querySelector('button').onclick=cancel
  if(apply||review)stage.appendChild(hint)
  try{
   const {q,...report}=await plan(project,{...options,signal:ctrl.signal})
   if(ctrl.signal.aborted)throw Error('已取消布线。')
   if(old!==JSON.stringify(project)||drag||routeStart||Leads37.active||$('#modal').open)throw Error('工程或操作状态已改变，候选已丢弃。')
   const start=report.before,end=report.after
   if(review){inspect(q,report,old,options);return}
   if(apply&&report.ok){
    commit(()=>{project=q;layerVisible.fill(true);if(options.arrange&&view==='pcb')fit()})
    show('飞线 '+start.open+' → '+end.open+'  ·  '+end.vias+' 孔  ·  '+end.mm.toFixed(1)+' mm  ·  '+(end.open?'仍有未布线连接':'可撤销'))
   }else if(apply)show(report.reason+' · '+(report.issues[0]?.message||('余 '+end.open+' 根飞线')))
   const routes=Object.fromEntries(conductive(q).wires.filter(w=>!missing(w)).map(w=>[w.id,{layer:w.layer,pcb:w.pcb}]))
   return {...report,applied:apply&&report.ok,routes}
  }catch(e){if((apply||review)&&ctrl.signal.aborted){show('已取消，原走线保留。');return {applied:false,canceled:true}}throw e}finally{hint.remove();job=null}
 }
 function lesson(){
  const q=blank('换层练习 · 越过两道铜线')
  q.breadboard=false
  q.board={x:50,y:50,w:100,h:100}
  for(const [index,[x,y]] of [[30,5],[30,95],[70,5],[70,95],[10,50],[90,50]].entries()){
   q.parts.push({...template('junction'),id:'J'+(index+1),pcb:pos(50+x,50+y),sch:pos(120+x*4,60+y*3),bb:pos(120+x*4,60+y*3)})
  }
  q.wires=[0,1,2].map(i=>({id:'W'+(i+1),a:'J'+(2*i+1)+':0',b:'J'+(2*i+2)+':0',layer:i===1?1:0,pcb:[],sch:[],bb:[],color:['#dc4735','#3172ca','#b89735'][i],routeLock:i!==2,unrouted:i===2}))
  replace(validate(q));changeView('pcb')
  show('红、蓝两条纵线已锁定。试试只补飞线，观察横线在哪里换层。')
 }
 function inspect(q,report,old,options){
  const {before:b,after:a,ok,issues,remaining}=report
  const paths=conductive(q).wires
  const pins=pinPositions(q,'pcb')
  const from=JSON.parse(old)
  const variants=paths.filter(w=>!missing(w))
  const spans=variants.map(w=>w.id)
  const open=paths.filter(missing).map(w=>({a:pins[w.a],b:pins[w.b]}))
  const dim=x=>[x.board.w,x.board.h].map(v=>(v*.254).toFixed(2)).join(' × ')
  const changeDim=dim(q)!==dim(from)
  const rows=[['未布线',b.open,a.open],['净距与边界问题',b.checks,a.checks],['自动换层孔',b.vias,a.vias],['线长 / mm',b.mm.toFixed(2),a.mm.toFixed(2)],['折角',b.bends,a.bends]]
  const intro=changeDim?'板框将从 '+dim(from)+' mm 扩为 '+dim(q)+' mm':options.arrange?'重新排布 · 保留板框':'保留元件位置与板框'
  const title=ok?(a.open?'仍有 '+a.open+' 根飞线，尚不能制板':'可应用 · 复核铜线和焊盘'):'保留原走线'
  const detail=issues[0]?.message||(!ok?report.reason:a.vias?'过孔让两层铜线导通。孔径 0.40 mm，铜盘 0.8128 mm。':'未新增换层孔。')
  modal('双层布线 · 候选检查','<section id="review38"><div class="summary38"><b>'+title+'</b><small>'+intro+'</small></div>'+
   Traces.preview(q,spans,open)+'<div class="key38"><span>顶层 F.Cu</span><span>底层 B.Cu</span><span>待布线</span></div>'+
   '<table><thead><tr><th>项目</th><th>当前</th><th>候选</th></tr></thead><tbody>'+
    rows.map(([k,x,y])=>'<tr><th>'+k+'</th><td>'+x+'</td><td>'+y+'</td></tr>').join('')+'</tbody></table>'+
   '<p>'+esc(detail)+(remaining.length?' · '+esc(remaining.slice(0,8).join('、'))+(remaining.length>8?'…':''):'')+'</p>'+
   '<div class="apply38"><button type="button" id="discard38">保留原图</button><button id="apply38" class="primary" '+(ok?'':'disabled')+'>应用候选</button></div></section>')
  $('#discard38').onclick=()=>$('#modal').close()
  $('#apply38').onclick=()=>{
   if(!ok||old!==JSON.stringify(project)||drag||Leads37.active||routeStart){show('工程已变动，请重新预览。');$('#modal').close();return}
   $('#modal').close()
   try{
    commit(()=>{project=q;layerVisible.fill(true)})
    if(view!=='pcb')changeView('pcb')
    else if(options.arrange)fit()
    show('已应用 · '+a.vias+' 个换层孔 · '+(a.open?'待布 '+a.open+' 根':'可撤销'))
   }catch(error){failure(error)}
  }
 }
 return {measure,plan,run,lesson,cancel,get active(){return !!job}}
})()
