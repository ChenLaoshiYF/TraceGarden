const Modules=(()=>{
 'use strict'
 const copy=item=>JSON.parse(JSON.stringify(item))
 const planes=['bb','sch','pcb'],id=k=>k.split(':')[0]
 const pick=(q,v,a,b)=>q.parts.filter(p=>p[v].x>=Math.min(a.x,b.x)&&p[v].x<=Math.max(a.x,b.x)&&p[v].y>=Math.min(a.y,b.y)&&p[v].y<=Math.max(a.y,b.y))
 function stats(q,v){
  const points=[...q.parts.map(p=>p[v]),...Object.values(pinPositions(q,v)),...q.wires.flatMap(w=>w[v])]
  const box={l:Infinity,t:Infinity,r:-Infinity,b:-Infinity}
  for(const {x,y} of points){box.l=Math.min(box.l,x);box.r=Math.max(box.r,x);box.t=Math.min(box.t,y);box.b=Math.max(box.b,y)}
  return points.length?box:{l:0,t:0,r:0,b:0}
 }
 function collect(q,ids){
  if(q.eda)throw Error('外部底图可框选评审。制作子电路请先使用原生工程。')
  const chosen=q.parts.filter(p=>ids.has(p.id)),cross=new Set()
  const cropped=blank('子电路')
  cropped.breadboard=false;cropped.code=''
  cropped.parts=copy(chosen)
  // Isolate reference symbols so that cloning does not tie channels together.
  for(const p of cropped.parts){
   if(p.type==='ground'){p.type='junction';p.name='隔离参考点';p.originGround=true}
   delete p.placeLock
  }
  if(!chosen.length||chosen.length>150)throw Error('请选择 1 至 150 个元件。')
  const c=conductive(q),a=Engine.analyze(c),keys=new Set(chosen.map(t=>t.id))
  const unique=()=>{
   let i=1
   while(keys.has('branch'+i))i++
   keys.add('branch'+i);return 'branch'+i
  }
  // Only paths wholly inside the selection can be carried over.
  for(const w of c.wires){
   const x=ids.has(id(w.a)),y=ids.has(id(w.b))
   if(x!==y)cross.add(x?w.a:w.b)
   if(x&&y)cropped.wires.push({id:unique(),a:w.a,b:w.b,bb:copy(w.bb),sch:copy(w.sch),pcb:[],layer:w.layer||0,color:w.color||colors[0],unrouted:true})
  }
  const isolated=Engine.analyze(cropped)
  // Preserve connectivity between selected terminals sharing a net whose
  // drawing passed through a non-selected pin. No links back to that pin.
  for(const net of a.nets){
   const groups=new Map()
   for(const k of net.pins)if(ids.has(id(k)))groups.set(isolated.pinNet[k],k)
   const [first,...others]=groups.values()
   for(const other of others)cropped.wires.push({id:unique(),a:first,b:other,layer:0,color:'#367aae',bb:[],sch:[],pcb:[],unrouted:true})
  }
  validate(cropped)
  return {circuit:cropped,ports:[...cross].sort()}
 }
 function expand(q,unit,prefix,start,count){
  if(q.eda)throw Error('不能直接修改外部工程底图。')
  validate(unit)
  if(!/^[a-z][a-z0-9_]{0,11}$/i.test(prefix)||![start,count].every(Number.isInteger)||start<0||start>9999||count<1||count>32)throw Error('前缀以字母开头，起始编号 0–9999，通道数 1–32。')
  if(!unit.parts.length||unit.parts.length>150||q.parts.length+count*unit.parts.length>1000||q.wires.length+count*unit.wires.length>5000)throw Error('通道展开后将超出元件或导线上限。')
  const out=copy(q),used=new Set([...q.parts,...q.wires].map(t=>t.id))
  const original=Engine.analyze(conductive(q))
  const truth=Engine.analyze(conductive(unit))
  const mapping=new Map(),expected=new Map(),created=[]
  for(const net of original.nets)for(const k of net.pins)expected.set(k,'old.'+net.id)
  const bounds=planes.map(v=>[v,stats(q,v),stats(unit,v)])
  for(let i=0;i<count;i++){
   const channel=prefix+(start+i)+'_',shift={}
   for(const [v,b,u] of bounds){
    const gap=v==='pcb'?60:200,edge=v==='pcb'?q.board.x+35:155
    const x=v==='bb'&&q.breadboard?Math.max(930,b.r+gap):q.parts.length?b.r+gap:edge
    const y=v==='pcb'?Math.max(q.board.y+35,b.t):q.parts.length?b.t:100
    shift[v]=pt=>({x:pt.x+x-u.l+i*(u.r-u.l+gap),y:pt.y+y-u.t})
   }
   for(const source of unit.parts){
    const p=copy(source),old=p.id
    p.id=channel+old
    if(used.has(p.id)||p.id.length>100)throw Error('位号冲突或过长 '+p.id+'，请换起始编号。')
    used.add(p.id);created.push(p.id)
    for(const v of planes)Object.assign(p[v],shift[v](p[v]))
    for(let j=0;j<p.pins.length;j++){
     const k=old+':'+j,dst=p.id+':'+j
     mapping.set(k,dst);expected.set(dst,channel+truth.pinNet[k])
    }
    out.parts.push(p)
   }
   for(const w of unit.wires){
    const key=channel+w.id
    if(used.has(key)||key.length>100)throw Error('导线编号冲突，请换前缀。')
    used.add(key)
    out.wires.push({...w,id:key,a:mapping.get(w.a),b:mapping.get(w.b),bb:w.bb.map(shift.bb),sch:w.sch.map(shift.sch),pcb:[],unrouted:true,routeLock:false})
   }
  }
  const area=stats(out,'pcb')
  out.board.w=Math.max(out.board.w,area.r-out.board.x+35)
  out.board.h=Math.max(out.board.h,area.b-out.board.y+35)
  validate(out)
  const actual=Engine.analyze(conductive(out)),forward=new Map(),inverse=new Map()
  for(const [pin,k] of expected){
   const n=actual.pinNet[pin]
   if(!n||forward.has(k)&&forward.get(k)!==n||inverse.has(n)&&inverse.get(n)!==k)
    throw Error('展开后出现断网或跨通道误接，已取消。')
   forward.set(k,n);inverse.set(n,k)
  }
  return {out,created}
 }
 const saved=()=>{const a=stored('modules9',[]);return Array.isArray(a)?a.slice(0,24):[]}
 function insert(record){
  const q=validate(record.circuit)
  modal('复用子电路 · '+q.name,`<div class="instrument">
  <p>${q.parts.length} 个元件 · ${q.wires.length} 条内部连线。外接端 ${esc(record.ports.join('、')||'无')}。每份使用独立位号和网络，原接地符号改为独立参考点。需要共地时请手动连接。</p>
  <div class="iband"><label>位号前缀 <input maxlength="12" id="prefix9" value="CH"></label>
  <label>起始序号 <input id="first9" type="number" value="1"></label><label>通道数 <input id="count9" type="number" value="1"></label></div>
  <p>在现有电路右侧展开，必要时向右或向下扩板。保留原理图和面包板内部连线。新增 PCB 走线需重新布设。请复核外接端、极性和参考点。</p>
  <div class="iband"><button id="add9" class="primary">展开到工程</button><button data-do="modules">返回模块库</button></div>
  <small id="problem9" role="alert"></small></div>`)
  $('#add9').onclick=()=>{
   try{
    const {out,created}=expand(project,q,$('#prefix9').value.trim(),$('#first9').valueAsNumber,$('#count9').valueAsNumber)
    commit(()=>{project=out;selected=created[0];tool='select';cancelWire()})
    $('#modal').close();changeView('sch')
    show('已放置 '+created.length+' 个元件，跨通道隔离已检查。')
   }catch(e){$('#problem9').textContent=e.message}
  }
 }
 function library9(){
  const modules=saved()
  modal('子电路库 · 本机',`<p>按 B 或选择框选工具，拖出包含元件中心的矩形。双指可指定对角。跨界导线会列为外接端，原工程与程序不会存入模块库。</p>
  <button class="primary wide" data-do="boxSelect">框选子电路</button>${modules.map((r,i)=>`<div class="line"><span>${esc(r.circuit.name)} · ${r.circuit.parts.length} 个元件</span><button data-unit9="${i}">展开</button><button data-remove9="${i}">移除</button></div>`).join('')}`)
  for(const btn of document.querySelectorAll('[data-unit9]'))btn.onclick=()=>insert(modules[+btn.dataset.unit9])
  for(const btn of document.querySelectorAll('[data-remove9]'))btn.onclick=()=>{
   if(btn.textContent==='移除'){btn.textContent='确认移除';return}
   modules.splice(+btn.dataset.remove9,1)
   if(storeLocal('modules9',modules))library9()
  }
 }
 function inspect(a,b){
  const items=pick(project,view,a,b)
  tool='select';refresh()
  if(!items.length){show('框内没有元件中心，请扩大选区。');return}
  const ids=new Set(items.map(p=>p.id)),nets=analysis.nets.filter(n=>n.pins.some(k=>ids.has(id(k))))
  const info=items.map(p=>p.id+' · '+caption(p))
  modal('选区评审 · '+items.length+' 个元件',`<p>${nets.length} 个网络，${analysis.unmodeled.filter(k=>ids.has(k)).length} 个无直流模型的元件。选区随元件中心判断。</p>
  <p>${esc(info.slice(0,40).join('　'))} ${info.length>40?'…':''}</p>
  <p>跨界网络　${esc(nets.filter(n=>n.pins.some(k=>!ids.has(id(k)))).map(n=>n.id).join('、')||'无')}</p>
  <label>模块名 <input id="unitName9" maxlength="60" value="${esc(items[0].id+' 等 '+items.length+' 件')}"></label>
  <button class="wide primary" id="saveUnit9">存入本机模块库</button><button id="repeat9" class="wide">直接展开多份</button>
  <button class="wide" data-do="modules">管理模块</button><small role="alert" id="problem9"></small>`)
  function action9(save){
   try{
    const record=collect(project,ids)
    record.circuit.name=$('#unitName9').value.trim()||'子电路'
    if(save){
     const modules=saved()
     if(modules.length>=24||JSON.stringify(record).length>400000||!storeLocal('modules9',[record,...modules]))throw Error('库已满或模块过大，未保存。')
     library9()
    }else insert(record)
   }catch(e){$('#problem9').textContent=e.message}
  }
  $('#saveUnit9').onclick=()=>action9(true)
  $('#repeat9').onclick=()=>action9(false)
 }
 function begin(at){
  drag={kind:'box',start:at,end:at}
 }
 function move(at){
  if(touches.size===2){
   const [a,b]=touches.values()
   drag.start=clientPt(a);drag.end=clientPt(b)
  }else drag.end=at
  const a=drag.start,b=drag.end,overlay=$('#pending')
  overlay.innerHTML=rect(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.abs(b.x-a.x),Math.abs(b.y-a.y),0,'#1574b91a','stroke="#167fd3" vector-effect="non-scaling-stroke" stroke-dasharray="6 3"')
 }
 function finish(){
  const {start,end}=drag;drag=null
  inspect(start,end)
 }
 return {pick,collect,expand,library:library9,begin,move,finish}
})()
