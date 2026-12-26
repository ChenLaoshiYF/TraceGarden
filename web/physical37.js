// Physical edit transaction. Capture the *realised* positions once, including
// legacy implicit sockets. Only the Rust contact solver decides which plugs
// remain electrically attached to the original pin on release.
const Physical37=(()=>{
 const keys=['a','b']
 function snapshot(q){
  if(!q.breadboard)return null
  const pins=pinPositions(q,'bb')
  return {layout:Benches.plan(q,pins),pins}
 }
 function preserve(old,q,{except,prior}={}){
  if(!old.breadboard||!q.breadboard||!old.wires.length)return 0
  if(!Engine.available)throw Error('等待面包板计算核心载入。')
  const {layout,pins}=prior||snapshot(old)
  const next=Benches.plan({...q,wires:[]})
  const priorLines=new Map(old.wires.map(w=>[w.id,w]))
  const list=[]
  const input=[next.a.cells.size,0]
  for(const h of next.a.cells.values())input.push(h.strip,next.used.has(h.name)?1:next.blocked.has(h.name)?2:0)
  for(const w of q.wires){
   const prev=priorLines.get(w.id)
   if(!prev)continue
   const pair=layout.ends.get(w.id)
   for(const k of keys){
    const plug=pair?.[k]
    if(!plug?.name||prev[k]!==w[k]||except?.(w,k))continue
    // Never transfer a plug to a different physical socket after resizing.
    const candidate=Benches.contact(next.a,plug)
    const h=candidate?.index===plug.index?candidate:null
    const owner=next.socketFor(w[k])
    // Only an explicit user release permits same-strip auto allocation.
    // Moving the previous owner to a different strip must still disconnect.
    if(w.autoSeat37?.[k]===true&&!w.seat14?.[k]&&h&&owner?.group===h.group)continue
    list.push({w,k,plug,h,prev})
    input.push(h?.slot||next.a.slots.length,owner?.slot||0)
   }
  }
  if(!list.length)return 0
  input[1]=list.length
  const decisions=Engine.contacts('move',input)
  const ids=new Set([...q.parts,...q.wires].map(p=>p.id))
  let counter=0,changed=0
  const shaped=new Set()
  const parted=new Map()
  for(const [i,{w,k,h,plug,prev}] of list.entries()){
   const decision=decisions[i]
   if(decision<0){
    const why=decision===-3?'与已插好的线头冲突':decision===-4?'元件外壳会压住线头':'原插孔不在板上'
    throw Error(plug.name+' · '+why+'，请先移动 '+w.id+' 的插头。')
   }
   if(!shaped.has(w)){
    if(!w.physical37&&pairComplete(layout.ends.get(w.id))){
     const path=Benches.points(prev,layout,pins)
     w.bb=path.slice(1,-1)
     w.physical37=true
    }
    shaped.add(w)
   }
   w.seat14={...w.seat14,[k]:h.name}
   if(decision===1)continue
   if(w.routeLock||w.pair10)throw Error(w.id+' 关联受保护的 PCB 走线，请先解除锁定。')
   // A lead can share its strip with several plugs. Reuse one terminal per
   // strip, leaving distinct physical seat14 addresses for every wire end.
   let id=parted.get(h.group)
   if(!id){
    do{id='JX'+(++counter)}while(ids.has(id))
    ids.add(id)
    q.parts.push({...template('junction'),anchor14:true,temporary37:true,id,bb:pos(h.x,h.y),sch:pos(h.x,h.y),pcb:pos(h.x,h.y)})
    parted.set(h.group,id)
   }
   if(w.autoSeat37)delete w.autoSeat37[k]
   w[k]=id+':0'
   w.unrouted=true;w.pcb=[];w.sch=[]
   changed++
  }
  if(changed)delete q.busRoutes
  rejoin(q,next)
  return changed
 }
 // Retire automatic terminals when a real lead comes back. A temporary
 // junction isn't a component or a PCB pad. Never fold a named, shared,
 // referenced or locked junction into an unrelated part.
 function rejoin(q,layout){
  const virtual=new Set(q.parts.filter(p=>p.anchor14).map(p=>p.id+':0'))
  const keep=new Set(q.parts.map(p=>p.reference21).filter(Boolean))
  const retired=new Set()
  for(const p of q.parts){
   if(!p.anchor14||p.temporary37!==true)continue
   const key=p.id+':0',h=layout.socketFor(key)
   if(!h||keep.has(key))continue
   const owners=layout.bus.get(h.group)?.filter(id=>!virtual.has(id))
   if(owners?.length!==1)continue
   const pin=owners[0],edges=q.wires.filter(w=>w.a===key||w.b===key)
   if(edges.some(w=>w.routeLock||w.pair10||w.a===pin||w.b===pin||!w.unrouted))continue
   if(edges.some(w=>q.wires.some(z=>z!==w&&[z.a,z.b].includes(pin)&&[z.a,z.b].includes(w.a===key?w.b:w.a))))continue
   for(const w of edges)w[w.a===key?'a':'b']=pin
   retired.add(p)
  }
  if(retired.size){q.parts=q.parts.filter(p=>!retired.has(p));delete q.busRoutes}
 }
 function pairComplete(pair){return !!(pair.a&&pair.b)}
 function reconcile(old,q,opts){
  const changed=preserve(old,q,opts)
  Benches.guard(old,q)
  return changed
 }
 function remove(q,id,physical){
  const p=q.parts.find(p=>p.id===id)
  if(physical&&q.breadboard&&p&&!p.anchor14){
   const prior={...q,parts:q.parts.slice(),wires:q.wires.map(w=>({...w}))}
   q.parts=q.parts.filter(t=>t!==p)
   preserve(prior,q)
  }else if(p)q.parts=q.parts.filter(t=>t!==p)
  q.wires=q.wires.filter(w=>w.id!==id&&!keys.some(k=>w[k].startsWith(id+':')))
  const refs=new Set(q.wires.flatMap(w=>[w.a,w.b]))
  for(const t of q.parts)if(t.reference21)refs.add(t.reference21)
  q.parts=q.parts.filter(t=>!t.anchor14||refs.has(t.id+':0'))
 }
 // Only move the lifted body. Keep wires and the whole background mounted.
 function preview(s,p){
  if(!p||view!=='bb'||!s.seated37)return false
  const body=canvas.querySelector('[data-lift37="'+p.id+'"]')
  if(!body)return false
  const {layout,pins}=s.seated37,dx=p.bb.x-s.x,dy=p.bb.y-s.y
  body.setAttribute('transform','translate('+dx+' '+dy+')')
  const group=document.getElementById('pending')
  if(!group)return true
  let marks='',conflict='',count=0
  for(let i=0;i<p.pins.length;i++){
   const pt=pins[p.id+':'+i]
   if(!pt)continue
   const x=pt.x+dx,y=pt.y+dy,h=Benches.contact(layout.a,{x,y}),occupant=h&&layout.used.get(h.name)
   const busy=occupant&&!occupant.startsWith(p.id+':')
   if(h&&!busy)count++
   if(busy&&!conflict)conflict=h.name+' 已占用'
   const color=busy?'#dc383f':h?'#008264':'#ad6500'
   marks+=dot(x,y,6,'none','stroke="'+color+'" stroke-width="2"')
   if(busy)marks+=path('M'+(x-4)+' '+(y-4)+'l8 8m0 -8l-8 8',color,2)
  }
  group.innerHTML=marks
  const info=$('#liftHint32')||document.createElement('div')
  info.id='liftHint32'
  info.textContent=conflict||(!count?'已提起 · 线头留在原孔':count+'/'+p.pins.length+' 脚对孔 · 松开插入')
  info.style.borderColor=conflict?'#dc383f':count===p.pins.length?'#008264':'#ad6500'
  info.style.left='12px';info.style.top='40px'
  if(!info.parentNode)stage.appendChild(info)
  return true
 }
 return {snapshot,preserve,reconcile,remove,preview}
})()
