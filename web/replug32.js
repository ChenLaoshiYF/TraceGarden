// Breadboard plug dragging changes electrical endpoints, not just the polyline.
const Replug32=(()=>{
 const opposite=k=>k==='a'?'b':'a'
 function handles(){
  if(!project.breadboard||!plugs14||!['wire','select'].includes(tool)||routeStart)return ''
  let out=''
  for(const w of project.wires){
   const ends=plugs14.ends.get(w.id)
   for(const end of ['a','b']){
    const h=ends?.[end]
    if(!h?.name&&!h?.loose39)continue
    if(h.loose39)out+=dot(h.x,h.y,6.5,'#f0b349','stroke="#422813" stroke-width="1.4"')+dot(h.x,h.y,3,'url(#steel)')
    const picked=drag?.kind==='plug32'&&drag.id===w.id&&end===drag.end
    out+='<circle class="plug32" data-plug32="'+end+'" data-wire="'+w.id+'" cx="'+h.x+'" cy="'+h.y+'" r="6.6" fill="transparent" stroke="'+(picked?'#f3b64b':selected===w.id?'#189fbb':'transparent')+'" stroke-width="1.6"><title>'+esc(h.name||'悬空线头')+' · 拖动插头换孔，拖线身改形状</title></circle>'
   }
  }
  return out
 }
 function target(at,s,layout){
  let h,best=10.8
  for(const t of layout.a.cells.values()){
   const d=Math.hypot(t.x-at.x,t.y-at.y)
   if(d<best){best=d;h=t}
  }
  if(!h)return {why:'请松在插孔内'}
  const ends=layout.ends.get(s.id),used=layout.used.get(h.name)
  let why=''
  if(h.name===ends[s.end]?.name)why='原插孔'
  else if(used)why='已占用 · '+used
  else if(layout.blocked.has(h.name))why='被元件遮挡'
  else if(ends[opposite(s.end)]?.group===h.group)why='两端已在同一铜条'
  return {h,why}
 }
 function moveTo(id,end,hole){
  const w=project.wires.find(w=>w.id===id)
  if(!project.breadboard||!w||!['a','b'].includes(end)||w.routeLock||w.pair10||project.eda)throw Error('当前导线无法换孔')
  const layout=Benches.plan(project),h=layout.a.names.get(hole),ends=layout.ends.get(id)
  if(!h||!ends[end]?.name&&!ends[end]?.loose39)throw Error('请指定面包板插头及有效孔号')
  const {why}=target(h,{id,end},layout)
  if(why)throw Error(why)
  const old=w[end],other=opposite(end),before=JSON.parse(JSON.stringify(project))
  const pin=layout.bus.get(h.group)?.find(id=>id!==old)||layout.bus.get(h.group)?.[0]
  if(pin===w[other])throw Error('两端已在同一铜条')
  commit(()=>{
   const same=ends[end].group===h.group
   if(!same){
    const dest=pin||Wiring.anchor('@'+h.name,h)
    w[end]=dest
    if(project.wires.some(z=>z!==w&&[z.a,z.b].includes(w.a)&&[z.a,z.b].includes(w.b)))throw Error('两端已有连线')
    w.unrouted=true;w.pcb=[];w.sch=[]
    const owner=old.split(':')[0]
    if(!project.wires.some(z=>z.a===old||z.b===old)&&!project.parts.some(p=>p.reference21===old))
     project.parts=project.parts.filter(p=>p.id!==owner||!p.anchor14)
   }
   if(w.autoSeat37)delete w.autoSeat37[end]
   w.seat14={...w.seat14,[end]:h.name}
   if(ends[other]?.name)w.seat14[other]=ends[other].name
   w.physical37=true
   Physical37.reconcile(before,project,{except:z=>z.id===id})
   if(Benches.plan(project).ends.get(id)?.[end]?.name!==hole)throw Error('插孔冲突，已恢复')
   selected=id;focusNet=''
  })
  show('已插入 '+hole+'　·　Ctrl+Z 撤销')
 }
 function start(d,at,e){
  if(!d.plug32||routeStart||view!=='bb'||!['select','wire'].includes(tool))return false
  const w=project.wires.find(t=>t.id===d.wire)
  if(!w)return false
  selected=w.id
  if(w.routeLock||w.pair10||project.eda){show('导线已锁定，不能换孔');return true}
  drag={kind:'plug32',id:w.id,end:d.plug32,start:at,from:plugs14.ends.get(w.id)[d.plug32],at}
  return true
 }
 function move(at){
  const s=drag
  if(!s.moved&&Math.hypot(at.x-s.start.x,at.y-s.start.y)*scale<3)return
  if(!s.moved)canvas.querySelector('[data-wire="'+s.id+'"]')?.nextElementSibling?.setAttribute('opacity','.17')
  s.moved=true;s.at=at
  const {h,why}=target(at,s,plugs14)
  const to=h||at,origin=plugs14.ends.get(s.id)[opposite(s.end)]
  const tone=why?'#ef834c':'#00b686'
  const g=document.createElementNS('http://www.w3.org/2000/svg','g')
  g.id='lift32';g.setAttribute('pointer-events','none')
  const line=origin?'M'+origin.x+' '+origin.y+' L'+to.x+' '+to.y:''
  g.innerHTML=path(line,tone,2.7,'stroke-dasharray="8 4"')+dot(to.x,to.y,7,tone,'fill-opacity=".25" stroke="'+tone+'" stroke-width="2"')+
    (h&&!why?plugs14.a.groups.get(h.group).map(p=>dot(p.x,p.y,3,tone,'fill-opacity=".6"')).join(''):'')
  $('#lift32')?.remove();canvas.appendChild(g)
  const hint=$('#liftHint32')||document.createElement('div')
  hint.id='liftHint32';hint.textContent=(s.from.name||'悬空')+' → '+(h?.name||'')+' '+(why||'松开接入')
  const rect=stage.getBoundingClientRect(),screen=canvas.getScreenCTM()
  if(screen){
   const pt=new DOMPoint(to.x,to.y).matrixTransform(screen)
   hint.style.left=Math.max(2,Math.min(rect.width-230,pt.x-rect.left+13))+'px'
   hint.style.top=Math.max(40,pt.y-rect.top-44)+'px'
  }
  hint.style.borderColor=tone;stage.appendChild(hint)
 }
 function finish(cancel,at){
  const s=drag;drag=null;$('#lift32')?.remove();$('#liftHint32')?.remove()
  if(!cancel&&s.moved){
   const {h,why}=target(at||s.at,s,plugs14)
   if(!why){try{moveTo(s.id,s.end,h.name);return}catch(e){show(e.message)}}
   else show(why+'　·　已恢复原连接')
  }else if(!cancel)show('按住插头拖到新孔 · 拖线身调整形状')
  refresh()
 }
 function unplug(id,end){
  const w=project.wires.find(w=>w.id===id)
  if(!project.breadboard||view!=='bb'||!w||!['a','b'].includes(end)||w.routeLock||w.pair10||project.eda)throw Error('当前导线不能拔下')
  const layout=Benches.plan(project),pair=layout.ends.get(id),from=pair?.[end]
  if(!from?.name)throw Error('请选择已插入面包板的一端')
  const old=w[end],other=opposite(end),before=structuredClone(project)
  const target=end==='a'?w.bb[0]:w.bb.at(-1),toward=target||pair[other]
  const others=[...layout.ends.values()].flatMap(t=>[t.a,t.b]).filter(Boolean)
  const candidates=[]
  for(const a of [-8,8,-24,24,-40,40])for(const b of [-8,8,-24,24,-40,40]){
   const x=from.x+a,y=from.y+b,d=Math.hypot(a,b)
   if(d<20||d>49)continue
   const clearance=Math.min(32,...others.map(pt=>Math.hypot(pt.x-x,pt.y-y)),...Object.values(pins).map(pt=>Math.hypot(pt.x-x,pt.y-y)))
   const forward=Math.hypot(x-toward.x,y-toward.y)
   candidates.push({x,y,priority:clearance*4-d-forward*.28})
  }
  const {x,y}=candidates.sort((a,b)=>b.priority-a.priority)[0]
  commit(()=>{
   const part=newID('JX')
   project.parts.push({...template('junction'),anchor14:true,freeEnd39:true,id:part,bb:pos(x,y),sch:pos(x,y),pcb:pos(x,y)})
   w[end]=part+':0'
   w.seat14={...w.seat14};delete w.seat14[end]
   if(pair[other]?.name)w.seat14[other]=pair[other].name
   if(!Object.keys(w.seat14).length)delete w.seat14
   if(w.autoSeat37)delete w.autoSeat37[end]
   w.unrouted=true;w.pcb=[];w.sch=[];w.physical37=true
   if(!project.wires.some(z=>z.a===old||z.b===old)&&!project.parts.some(p=>p.reference21===old))
    project.parts=project.parts.filter(p=>p.id!==old.split(':')[0]||!p.anchor14)
   Physical37.reconcile(before,project,{except:z=>z.id===id})
   selected=id;focusNet='';tool='select';cancelWire()
  })
  show('已拔下 '+from.name+' · 拖动黄色线头重新插入，Ctrl+Z 撤销')
 }
 return {handles,start,move,finish,moveTo,unplug}
})()
