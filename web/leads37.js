// Pull one axial lead without lifting the other. The menu and Shift-drag
// share this transaction with the MCP edit operation. No live changes while
// hovering, so a cancelled gesture cannot change the netlist or the undo list.
const Leads37=(()=>{
 let pendingLead=null
 const able=p=>p&&Object.hasOwn(LeadFit.packages,p.type)&&p.pins.length===2&&!p.adapter18&&!p.assembly36
 function prepare(q,id,pin,layout=Benches.plan(q)){
  const p=q.parts.find(t=>t.id===id)
  if(!q.breadboard||q.eda||!able(p)||![0,1].includes(pin))throw Error('请在面包板选择轴向电阻或二极管。')
  if(p.placeLock||q.wires.some(w=>(w.routeLock||w.pair10)&&[w.a,w.b].some(t=>t.startsWith(id+':'))))throw Error(id+' 已锁定，无法移动引脚。')
  const fixed=layout.socketFor(id+':'+(1-pin)),from=layout.socketFor(id+':'+pin)
  if(!fixed)throw Error('请先把另一脚插到面包板上。')
  return {p,id,pin,fixed,from,layout}
 }
 function measure(s,h){
  const {fixed,p,pin,layout}=s
  if(!h)throw Error('请选择目标插孔')
  if(h.group===fixed.group)throw Error(h.name+' 与另一脚已在同一铜条')
  const busy=layout.used.get(h.name)
  if(busy&&busy!==s.id+':'+pin)throw Error(h.name+' 被 '+busy+' 占用')
  const cover=layout.covers.get(h.name)
  if(cover&&cover!==s.id)throw Error(h.name+' 被 '+cover+' 遮挡')
  const a=pin?fixed:h,b=pin?h:fixed
  const spec=LeadFit.measure(p,a,b)
  if(spec.status===3)throw Error(h.name+' 单侧需 '+spec.need.toFixed(1)+' mm，超出引线长度')
  if(spec.status)throw Error(h.name+' 跨度太小，无法容纳元件本体')
  return {...spec,a,b}
 }
 function form(q,id,pin,hole,s=prepare(q,id,pin)){
  const h=s.layout.a.names.get(hole)
  if(h&&s.from?.name===h.name)throw Error('已在 '+hole)
  const {a,b,span,x,y}=measure(s,h)
  const p=q.parts.find(t=>t.id===id)
  const dx=b.x-a.x,dy=b.y-a.y
  const straight=(dx===0||dy===0)&&Number.isInteger(span)
  p.span17=span
  if(straight)delete p.flex37
  else p.flex37=[dx,dy]
  p.bb=pos(x,y,straight?(dx>0?0:dy>0?90:dx<0?180:270):0)
  const points=pinPositions({parts:[p]},'bb')
  if(Benches.contact(s.layout.a,points[id+':'+pin])?.name!==hole||
     Benches.contact(s.layout.a,points[id+':'+(1-pin)])?.name!==s.fixed.name)throw Error('引线没有对齐目标孔。')
  return p
 }
 function closest(s,at){
  let d=11,h=null
  for(const t of s.layout.a.cells.values()){
   const r=Math.hypot(t.x-at.x,t.y-at.y)
   if(r<d){d=r;h=t}
  }
  return h
 }
 function hint(text,ok=true){
  const el=$('#leadInfo37')||document.createElement('div')
  el.id='leadInfo37';el.setAttribute('role','status')
  el.textContent=text;el.classList.toggle('bad',!ok)
  if(!el.parentNode)stage.appendChild(el)
 }
 function cancel(){
  pendingLead=null
  $('#leadInfo37')?.remove();$('#leadGhost37')?.remove()
  delete stage.dataset.lead37
 }
 function arm(pin,id=selected){
  const s=prepare(project,id,pin,plugs14)
  cancelWire()
  document.body.classList.remove('inspect','parts')
  tool='select';selected=id
  pendingLead=s;stage.dataset.lead37='true'
  canvas.focus({preventScroll:true})
  hint(id+' · 第 '+(pin+1)+' 脚　点目标孔，另一脚固定在 '+s.fixed.name+'　Esc 取消')
 }
 function preview(at){
  const s=pendingLead
  if(!s)return false
  const h=closest(s,at),to=h||at
  let msg,color='#15bda6'
  try{
   const result=measure(s,h)
   msg=s.id+'  '+s.fixed.name+' → '+h.name+'   '+result.mm.toFixed(2)+' mm · '+(result.vertical?'立装':'平放')
   hint(msg)
  }catch(e){hint(e.message,false);color='#ea6d50'}
  const g=document.createElementNS('http://www.w3.org/2000/svg','g')
  g.id='leadGhost37';g.setAttribute('pointer-events','none')
  g.innerHTML=path('M'+s.fixed.x+' '+s.fixed.y+' L'+to.x+' '+to.y,color,3,'stroke-dasharray="5 3"')+
   dot(s.fixed.x,s.fixed.y,6,'none','stroke="'+color+'" stroke-width="2"')+
   (h?s.layout.a.groups.get(h.group).map(t=>dot(t.x,t.y,5,color,'fill-opacity=".37"')).join(''):'')+
   dot(to.x,to.y,7,'none','stroke="'+color+'" stroke-width="2"')
  $('#leadGhost37')?.remove()
  canvas.appendChild(g)
  return true
 }
 function finish(at){
  const s=pendingLead
  if(!s)return false
  cancel()
  try{
   if(!project.parts.includes(s.p)||view!=='bb')throw Error('工程已变化，请重新选择引脚。')
   const h=closest(s,at)
   const old=structuredClone(project),q=structuredClone(project)
   form(q,s.id,s.pin,h?.name,s)
   const detached=Physical37.reconcile(old,q)
   validate(q)
   commit(()=>{project=q;selected=s.id;focusNet=''})
   show(h.name+' 已插入 · '+s.fixed.name+' 保持原位'+(detached?' · 原线头留在原孔':''))
  }catch(e){show(e.message);refresh()}
  return true
 }
 function down(e,d,at){
  if(pendingLead)return finish(at)
  if(!e.shiftKey||!d.pin||view!=='bb'||tool!=='select'||routeStart||!project.breadboard)return false
  const [id,which]=d.pin.split(':')
  if(!able(project.parts.find(p=>p.id===id)))return false
  arm(+which,id)
  drag={kind:'lead37'}
  return true
 }
 return {able,form,arm,cancel,down,finish,preview,get active(){return !!pendingLead}}
})()