// Pointer and click routing share one preview, one geometry and one undo step.
const Wiring=(()=>{
 'use strict'
 const labels={orth:'直角',diag:'45°',free:'直线'}
 const modes={bb:'orth',sch:'orth',pcb:'diag',...stored('routing',{})}
 let firstHole=null
 let flip=false,press=null,guide=null,repeat=false,turns=[]
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
 const near=(a,b)=>dist(a,b)<.00001
 const mode=()=>Object.hasOwn(labels,modes[view])?modes[view]:'orth'
 function trim(path){
  const result=[]
  for(const t of path){
   const p=result.at(-1),a=result.at(-2)
   if(p&&near(p,t))continue
   if(a&&Math.abs(dist(a,p)+dist(p,t)-dist(a,t))<.000001)result.pop()
   result.push({x:t.x,y:t.y})
  }
  return result
 }
 function legs(a,b,style=mode(),reverse=flip){
  if(!a||!b||style==='free'||a.x===b.x||a.y===b.y)return []
  if(style==='orth')return [reverse?{x:a.x,y:b.y}:{x:b.x,y:a.y}]
  const dx=b.x-a.x,dy=b.y-a.y,s=Math.min(Math.abs(dx),Math.abs(dy))
  if(Math.abs(dx)===Math.abs(dy))return []
  return [reverse?{x:a.x+Math.sign(dx)*s,y:a.y+Math.sign(dy)*s}:{x:b.x-Math.sign(dx)*s,y:b.y-Math.sign(dy)*s}]
 }
 function projectOn(pts,at){
  let result={d:Infinity}
  for(let j=1;j<pts.length;j++){
   const a=pts[j-1],b=pts[j],x=b.x-a.x,y=b.y-a.y
   const t=Math.max(0,Math.min(1,((at.x-a.x)*x+(at.y-a.y)*y)/(x*x+y*y||1)))
   const target={x:a.x+x*t,y:a.y+y*t},d=dist(at,target)
   if(d<result.d)result={j:j-1,d,target}
  }
  return result
 }
 function pathOf(w){return view==='bb'?Benches.points(w,plugs14,pins):[pins[w.a],...w[view],pins[w.b]]}
 function socket(at,enabled){
  if(!enabled||!project.breadboard||view!=='bb'||!plugs14)return
  const {a,used,blocked,bus}=plugs14
  let best,d=8.4
  for(const h of a.cells.values()){
   const n=dist(at,h)
   if(n<d){best=h;d=n}
  }
  if(!best||used.has(best.name)||blocked.has(best.name))return
  const pin=bus.get(best.group)?.[0]
  return {pin:pin||'@'+best.name,target:best,hole:best}
 }
 function anchor(id,h){
  if(id[0]!=='@')return id
  const uid=newID('JX'),j={...template('junction'),anchor14:true,id:uid,bb:pos(h.x,h.y),sch:pos(h.x,h.y),pcb:pos(h.x,h.y)}
  project.parts.push(j)
  return uid+':0'
 }
 function magnet(at,touch=false,branch=false){
  const slot=socket(at,branch||tool==='wire')
  if(slot)return slot
  let hit=null,r=(touch?21:12)/scale
  for(const k in pins){
   if(k===routeStart)continue
   const d=dist(pins[k],at)
   if(d<r){r=d;hit={pin:k,target:pins[k]}}
  }
  if(hit||!branch||project.eda?.view==='pcb')return hit
  r=(touch?12:7)/scale
  for(const w of project.wires){
   if(w.routeLock||w.a===routeStart||w.b===routeStart||view==='pcb'&&(w.unrouted||w.layer!==netLayer))continue
   const pts=pathOf(w);if(!pts.length)continue
   const p=projectOn(pts,at)
   if(p.d<r&&dist(p.target,pins[w.a])>5&&dist(p.target,pins[w.b])>5){r=p.d;hit={...p,wire:w}}
  }
  return hit
 }
 function origin(){return firstHole||pins[routeStart]}
 function shape(target){
  return trim([origin(),...corners,...legs(corners.at(-1)||origin(),target),target])
 }
 function preview(){
  if(!routeStart||!origin())return ''
  const to=guide?.target||snap(pointer),pts=shape(to)
  const c=guide?'#059c79':'#1179dc',r=9/scale
  const mm=pts.slice(1).reduce((s,p,i)=>s+dist(p,pts[i]),0)*(view==='pcb'?.254:2.54/16)
  const group=firstHole||plugs14?.socketFor(routeStart)
  const highlight=view==='bb'&&group?plugs14.a.groups.get(group.group).filter(h=>!plugs14.used.has(h.name)&&!plugs14.blocked.has(h.name)).map(h=>dot(h.x,h.y,5,'#159d8f','opacity=".8"')).join(''):''
  return highlight+path(curve(pts,view==='bb'?9:0),c,3/scale,'stroke-dasharray="'+(6/scale)+' '+(3/scale)+'"')+
   dot(to.x,to.y,r,c+'25','stroke="'+c+'" stroke-width="'+(2/scale)+'"')+
   label(to.x,to.y-18/scale,(guide?.wire?'T 接 · '+guide.wire.id:guide?.hole?.name||guide?.pin||labels[mode()])+(view==='sch'?'':'  '+mm.toFixed(1)+' mm'),13/scale,view==='pcb'?'#fff':'#114e79')
 }
 function reset(){
  press=null;guide=null;turns=[];flip=false;firstHole=null
 }
 function routeLabel(){
  return `<select id="wireMode" title="走线模式 · 空格切换转角" aria-label="走线模式">${Object.entries(labels).map(([v,k])=>`<option value="${v}" ${v===mode()?'selected':''}>${k}</option>`).join('')}</select>`+
   `<button data-do="flipRoute" title="切换转角 · 空格" aria-label="切换转角">${icon('bend',16)}</button><button data-do="repeatWire" aria-pressed="${repeat}"  class="${repeat?'active':''}" title="连续接线，自动以上次终点为起点">${icon('loopWire',16)}连续</button>`
 }
 function branch(hit){
  const w=hit.wire,id=newID('JX')
  const node={...template('junction'),id},other={...w,id:newID('w'),a:id+':0'}
  for(const v of views){
   const ps=v===view?pins:pinPositions(project,v),pts=[ps[w.a],...w[v],ps[w.b]]
   if(v==='bb'&&view==='bb')pts.splice(0,pts.length,...pathOf(w))
   let j=hit.j,target=hit.target
   if(v!==view){
    const lens=pts.slice(1).map((t,i)=>dist(t,pts[i]))
    let remaining=lens.reduce((a,b)=>a+b,0)/2
    j=0
    while(j<lens.length-1&&remaining>lens[j])remaining-=lens[j++]
    const t=remaining/(lens[j]||1)
    target={x:pts[j].x+(pts[j+1].x-pts[j].x)*t,y:pts[j].y+(pts[j+1].y-pts[j].y)*t}
   }
   node[v]={...target,r:0}
   other[v]=trim([target,...pts.slice(j+1)]).slice(1,-1)
   w[v]=trim([...pts.slice(0,j+1),target]).slice(1,-1)
  }
  if(w.seat14){
   other.seat14=w.seat14.b?{b:w.seat14.b}:{}
   delete w.seat14.b
  }
  w.b=id+':0'
  if(view!=='pcb')w.unrouted=other.unrouted=true
  project.parts.push(node);project.wires.push(other)
  return w.b
 }
 function finish(hit){
  if(!routeStart||!hit)return
  const a=routeStart,k=hit.pin,chosen=shape(hit.target).slice(1,-1)
  if(a===k){cancelWire();refresh();return}
  if(k&&project.wires.some(w=>w.a===a&&w.b===k||w.a===k&&w.b===a)){
   show('这两个引脚已直接相连');cancelWire();refresh();return
  }
  let end
  if(firstHole&&hit.hole?.group===firstHole.group){cancelWire();refresh();show('两孔已由同一铜条连通');return}
  commit(()=>{
   const begin=anchor(a,firstHole)
   end=k?anchor(k,hit.hole):branch(hit)
   const w={id:newID('w'),a:begin,b:end,bb:[],sch:[],pcb:[],color:colors[project.wires.length%colors.length],layer:netLayer,unrouted:view!=='pcb'}
   if(firstHole||hit.hole)w.seat14={...(firstHole?{a:firstHole.name}:{}),...(hit.hole?{b:hit.hole.name}:{})}
   w[view]=chosen;project.wires.push(w)
   if(project.breadboard){
    const prev=JSON.parse(historyPast.at(-1))
    if(view==='bb')Physical37.reconcile(prev,project)
    else Benches.guard(prev,project)
   }
   selected=w.id;cancelWire();tool='select'
  })
  if(repeat)start(end)
  if(view==='pcb'){
   const issue=problems.find(p=>p.id===selected||p.message.includes(' '+selected+' '))
   if(issue)show('请复核 '+issue.message)
  }
 }
 function start(pin,e,hole){
  firstHole=hole||null
  routeStart=pin;corners=[];turns=[];focusNet=analysis.pinNet[pin];tool='wire'
  guide=null;pointer=origin()
  press=e?{id:e.pointerId,x:e.clientX,y:e.clientY}:null
  refresh()
 }
 function down(e,d,at){
  // A visible cable wins over an empty breadboard socket behind it.
  if(!routeStart&&(d.wire||d.bend!==undefined)&&!e.shiftKey){
   const slot=d.wire&&socket(at,true)
   if(slot&&dist(slot.target,at)<=4.6){
    // At low zoom, the selection halo can reach an adjacent hole. An exact
    // socket click wins there, while the painted trace itself still wins on top.
    const w=project.wires.find(w=>w.id===d.wire)
    if(w&&projectOn(pathOf(w),slot.target).d>9){start(slot.pin,e,slot.hole);return true}
   }
   return false
  }
  const touch=(!e.pointerType||e.pointerType==='touch')
  const hit=socket(at,!!routeStart||tool==='wire'||!d.part&&!d.wire&&tool==='select'&&!Object.hasOwn(d,'bend'))||(d.pin?{pin:d.pin,target:pins[d.pin]}:magnet(at,touch,!!routeStart))
  if(routeStart){
   if(hit)finish(hit)
   else{
    turns.push(corners.slice())
    corners=shape(snap(at)).slice(1)
    guide=null;pending()
   }
   return true
  }
  if(hit?.pin&&(d.pin||tool==='wire'||(!d.part&&!d.wire&&!Object.hasOwn(d,'bend')))){
   start(hit.pin,e,hit.hole);return true
  }
  return false
 }
 function move(e,at){
  if(!routeStart)return
  guide=magnet(at,(!e.pointerType||e.pointerType==='touch'),true)
  pending()
 }
 function up(e){
  if(!press||press.id!==e.pointerId)return
  const origin=press;press=null
  if(!routeStart||Math.hypot(origin.x-e.clientX,origin.y-e.clientY)<5)return
  guide=magnet(clientPt(e),(!e.pointerType||e.pointerType==='touch'),true)
  if(guide)finish(guide)
  else show('点引脚或导线完成接线，Esc 取消')
 }
 function flipSide(){flip=!flip;pending()}
 function back(){
  if(turns.length){corners=turns.pop();guide=null;pending()}
  else {cancelWire();tool='select';refresh()}
 }
 function nearestWire(key,at){
  if(project.eda)return key
  if(view!=='pcb'){
   if(view==='sch'&&project.pdf34)return key
   let best=Infinity
   const original=key
   for(const w of project.wires){
    const pts=pathOf(w)
    if(!pts.length||pts.some(t=>!t))continue
    const d=projectOn(pts,at).d
    if(d<best-.00001||w.id===original&&d<=best+.00001){best=d;key=w.id}
   }
   return key
  }
  const target=project.wires.find(w=>w.id===key)
  if(!target)return key
  let best=projectOn([pins[target.a],...target.pcb,pins[target.b]],at).d
  for(const w of project.wires){
   if(w===target||w.layer!==target.layer||!!w.unrouted!==!!target.unrouted)continue
   const d=projectOn([pins[w.a],...w.pcb,pins[w.b]],at).d
   if(d<best-.00001){best=d;key=w.id}
  }
  return key
 }
 function segment(w,at){
  const pts=pathOf(w),{j}=projectOn(pts,at)
  const a=pts[j],b=pts[j+1]
  return {kind:'segment',prev:JSON.stringify(project),start:at,pts,j,w,horizontal:Math.abs(b.x-a.x)>=Math.abs(b.y-a.y)}
 }
 function shift(s,pt){
  const {j,w,pts,horizontal}=s,a=pts[j],b=pts[j+1]
  const delta=horizontal?{x:0,y:pt.y-a.y}:{x:pt.x-a.x,y:0}
  const offset=p=>({x:p.x+delta.x,y:p.y+delta.y})
  const before=pts.slice(0,Math.max(1,j)),after=pts.slice(Math.min(j+2,pts.length-1))
  w[view]=trim([...before,offset(a),offset(b),...after]).slice(1,-1)
  if(view==='pcb')w.unrouted=false
 }
 document.addEventListener('change',e=>{if(e.target.id==='wireMode'){
  modes[view]=e.target.value;storeLocal('routing',modes);canvas.focus({preventScroll:true});pending()
 }})
 return {anchor,down,move,up,reset,preview,flipSide,back,routeLabel,nearestWire,segment,shift,legs,
  getMode:k=>Object.hasOwn(labels,modes[k])?modes[k]:'orth',
  setMode:(k,v)=>{if(views.includes(k)&&Object.hasOwn(labels,v)){modes[k]=v;storeLocal('routing',modes)}},
  toggle:()=>{repeat=!repeat;refresh();show(repeat?'连续接线已开启 · Esc 结束':'单次接线')}}
})()
