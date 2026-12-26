const Traces=(()=>{
 'use strict'
 const C=Copper,fmt=x=>Math.abs(x)<.0005?'0.000':x.toFixed(3)
 let pushing=stored('push10',true)!==false
 const sw=()=>`<button id="push10" data-do="push" title="拖动横竖线段时自动推挤同层邻线" aria-pressed="${pushing}" class="${pushing?'active':''}">推挤</button><button id="tune10" data-do="traces" title="布线约束与检查 L">布线约束</button>`
 function begin(w,s){
  if(w.routeLock&&!w.pair10){show('走线已锁定，请先解锁。');return null}
  if(w.pcb.some(p=>p.via38)){show('这条线已换层。可在右侧单独重布或移除布线。');return null}
  if(!w.pair10&&!pushing)return s
  s.ctx=C.context(JSON.parse(s.prev))
  return s
 }
 function shift(s,pt){
  try{
   const next=C.push(s.ctx,s.w.id,s.j,pt)
   s.moved=next!==s.ctx.q
   s.problem=''
   project=next
   const count=project.wires.filter((w,i)=>w!==s.ctx.q.wires[i]).length
   $('#hint').textContent=(s.w.pair10?'差分联动':'推挤 '+Math.max(0,count-1)+' 条邻线')+' · '+fmt(C.length(C.points(C.wire(project,s.w.id),s.ctx.pins)))+' mm'
  }catch(e){
   project=s.ctx.q;s.moved=false;s.problem=e.message;$('#hint').textContent='未移动 · '+s.problem
  }
  computed=conductive(project)
 }
 function fixed(id){
  return project.wires.some(w=>w.pair10&&[w.a,w.b].some(k=>k.startsWith(id+':')))
 }
 function info(w){
  const d=C.length(C.points(w,pinPositions(project,'pcb')))
  const changes=w.pcb.filter(p=>p.via38).length
  return `<section class="track10"><b>${esc(C.named(w))}</b><span>${w.unrouted?'飞线':fmt(d)+' mm'}</span>
  ${w.pair10?`<small>配对 ${esc(w.pair10.peer)}　铜边 ${fmt(w.pair10.gap)} mm</small>`:''}
  ${changes?'<small>'+changes+' 个过孔 · 0.4 mm 钻孔 · 起始'+(w.layer?'底层':'顶层')+'</small>':''}
  <button class="wide primary" data-do="traces">差分对　等长　换层</button></section>`
 }
 function preview(q,focus=[],mark=[],aux=[]){
  const b=q.board,pins=pinPositions(q,'pcb')
  const select=new Set(focus),p=14
  let art=rect(b.x,b.y,b.w,b.h,1,'#182e38','stroke="#96794f"')
  if(b.profile36){
   const d=Profile36.world(b).map(r=>'M'+r.map(p=>p.x+' '+p.y).join('L')+'Z').join(' ')
   art='<path d="'+d+'" fill="#182e38" stroke="#b99c65" stroke-width=".8" fill-rule="evenodd"/>'
  }
  const lines=conductive(q).wires.filter(t=>!t.implicit&&!t.unrouted)
  let drills=''
  const pieces=[]
  for(const t of lines)for(const span of C.spans(t,pins)){
   pieces.push({...span,bright:select.has(t.id)})
  }
  // Separating the two levels keeps a crossing visually distinct from a via.
  pieces.sort((a,b)=>Number(a.bright)-Number(b.bright)||b.layer-a.layer)
  for(const {layer,pts,bright} of pieces){
   const d=curve(pts,0)
   if(bright)art+=path(d,'#182e38',3.8)
   art+=path(d,bright?(layer?'#629aff':'#ff7867'):'#597381',bright?1.8:1,'opacity="'+(bright?1:.57)+'"')
   const last=pts.at(-1)
   if(last.via38)drills+=dot(last.x,last.y,2.35,'#ffc766')+dot(last.x,last.y,1.05,'#182e38')
  }
  art+=drills
  for(const s of aux)art+=path(curve([s.a,s.b],0),'#50d6be',2)
  for(const x of Object.values(pins))art+=dot(x.x,x.y,3,'#edb969')+dot(x.x,x.y,1.3,'#101b2a')
  for(const s of mark){
   if(s.b)art+=path(curve([s.a,s.b],0),'#ffd754',3,'stroke-dasharray="5 2"')
   else art+=dot(s.x,s.y,6,'none','stroke="#ffd754" stroke-width="2"')
  }
  return `<svg class="pcb10" viewBox="${b.x-p} ${b.y-p} ${b.w+p*2} ${b.h+p*2}">${art}</svg>`
 }
 const button=(k,title)=>`<button data-trace10="${k}">${title}</button>`
 function open(tab='pair'){
  if(view!=='pcb')changeView('pcb')
  const ctx=C.context(project),q=project,a=ctx.a,p=ctx.pins
  const pool=q.wires
  if(!pool.length)throw Error('请先连线，或选择布线练习工程。')
  let chosen=wire()||pool.find(w=>!w.unrouted)||pool[0],next=null

  const L=w=>C.length(C.points(w,p))
  const list=(entries,preferred)=>entries.map(w=>`<option value="${w.id}" ${w.id===preferred?'selected':''}>${esc(C.named(w))} · ${esc(w.a)} → ${esc(w.b)}　${w.unrouted?'未布':fmt(L(w))+' mm'}</option>`).join('')
  modal('PCB　/　布线约束',`<div class="instrument" id="panel10">
  <div id="tabs10">${button('pair','差分对')}${button('tune','等长补偿')}${button('via','换层比较')}${button('return','回流与锐角')}</div>
  <div class="split10"><div id="left10"><label>当前走线<select id="lead10">${list(pool,chosen.id)}</select></label>
  <div id="fields10"></div></div><div id="right10"><div id="screen10"></div><div id="read10"></div></div></div>
  <div class="bottom10"><span id="message10" role="status"></span><button id="apply10" class="primary">应用到板图</button></div></div>`)
  const f=$('#fields10'),screen=$('#screen10'),read=$('#read10'),msg=$('#message10'),apply=$('#apply10')
  function set(nextQ,message,tracks=[chosen.id],marks=[],aux=[]){
   next=nextQ;apply.disabled=!next;msg.textContent=message
   screen.innerHTML=preview(next||q,tracks,marks,aux)
  }
  function jump(w,at){
   $('#modal').close();choose(w.id)
   cx=at.x;cy=at.y;scale=Math.min(12,Math.max(4,scale));hasFit=false;draw()
   $('#pending').innerHTML=dot(at.x,at.y,9,'none','stroke="#ffe45b" stroke-width="1.5"')
  }
  const field=(label,k,val,step='.1')=>`<label>${label}<input type="number" id="${k}10" step="${step}" value="${val}"></label>`
  const val=k=>$('#'+k+'10').valueAsNumber
  function render(){
   const w=chosen,mate=w.pair10
   const peers=pool.filter(t=>t!==w&&a.pinNet[t.a]!==a.pinNet[w.a]).sort((x,y)=>Number(y.layer===w.layer)-Number(x.layer===w.layer)||Math.abs(L(w)-L(x))-Math.abs(L(w)-L(y)))
   const closest=mate?.peer||peers[0]?.id
   for(const el of document.querySelectorAll('[data-trace10]'))el.classList.toggle('on',el.dataset.trace10===tab)
   apply.hidden=tab==='return'
   const peerField=`<label>另一走线<select id="peer10">${list(peers,closest)}</select></label>`
   let form=''
   if(tab==='pair'){
    form=peerField+`<label>信号名 · 自动追加 _P 和 _N<input maxlength="24" id="tag10" value="${esc(mate?.name||'DATA')}"></label>`+field('铜边间距 / mm','gap',mate?.gap??.508,'.001')+
     `<p>同层、同向的两路走线。中段锁定间距，端部向焊盘扇出。拖动中段可联动两线。重新成对布线会重建两条路径。</p>${mate?'<button id="rename10">仅改两网名称</button><button id="release10">解除差分锁定</button>':''}`
   }else if(tab==='tune'){
    form=peerField+`<button id="match10">自动给短线补齐长度</button>`+field('目标总长 / mm','target',fmt(Math.max(L(w)+5,L(C.wire(q,closest)||w))),'.001')+
    field('节距 / mm','pitch',4)+field('振幅上限 / mm','height',4)+`<label>绕行方向 · 从起点看向终点<select id="detour10"><option value="auto">自动避让</option><option value="left">左侧</option><option value="right">右侧</option></select></label><p>测量当前两端之间的中心线，不含分支和垂直过孔。差分线向外补偿并检查最小间距。</p>`
   }else if(tab==='via'){
    form=field('每孔附加代价 / mm','price',4)+field('板厚 / mm','thickness',1.6)+`<p>比较原路径和直角候选。代价等于铜长加孔数乘以板厚与附加代价之和。焊盘可从两面接入，新增过孔按 1 mm 通孔、1.7272 mm 焊盘处理。</p>`
   }else{
    const refs=[...new Set(ctx.c.wires.map(t=>a.pinNet[t.a]))].filter(n=>n!==a.pinNet[w.a])
    const names=new Map(a.nets.map(t=>[t.id,t.pins.slice(0,3).join(' · ')]))
    const ground=ctx.c.parts.find(t=>t.type==='ground'||t.type==='battery')
    const initial=ground&&a.pinNet[ground.id+':'+(ground.type==='battery'?1:0)]
    form=`<label>回流参考网络<select id="ref10">${refs.map(n=>`<option value="${esc(n)}" ${n===initial?'selected':''}>${esc(n+'  '+names.get(n))}</option>`).join('')}</select></label>`+
    field('参考线搜索半径 / mm','radius',2)+`<p>按显式走线查通断，绿色为对层参考铜线，黄色为缺少邻近参考线的区段或锐角。未建模铺铜、电磁场及阻抗。</p>`
   }
   f.innerHTML=form+'<button class="wide" id="preview10">重新计算</button>'
   if(mate&&tab==='pair'){
    $('#peer10').disabled=true
    $('#rename10').onclick=()=>{
     try{
      const out=C.rename(project,w.id,$('#tag10').value.trim())
      commit(()=>{project=out})
      $('#modal').close();show('正负网络已改名，保留原走线。')
     }catch(e){msg.textContent=e.message}
    }
    $('#release10').onclick=()=>{commit(()=>C.release(project,w.id));$('#modal').close();show('已解除两条走线的差分锁定。')}
   }
   if(tab==='tune')$('#match10').onclick=()=>{
    const other=C.wire(q,$('#peer10').value)
    if(other&&!other.unrouted&&!w.unrouted){
     if(Math.abs(L(other)-L(w))<.0001){set(null,'两条走线已等长。',[w.id,other.id]);return}
     if(L(other)<L(w)){
      const keep=['pitch10','height10','detour10'].map(id=>[id,$('#'+id).value])
      chosen=other
      $('#lead10').value=other.id
      render()
      for(const [id,v] of keep)$('#'+id).value=v
      $('#peer10').value=w.id
     }
     $('#target10').value=Math.max(L(w),L(other)).toFixed(7)
     calc()
    }
    else msg.textContent='对照线需要先完成布线。'
   }
   f.onchange=calc
   f.oninput=()=>{next=null;apply.disabled=true;msg.textContent='参数已变更，请重新计算。'}
   $('#preview10').onclick=calc;calc()
  }
  function calc(){
   const w=chosen,peer=$('#peer10')?.value
   read.innerHTML=''
   try{
    if(tab==='pair'){
     const tag=$('#tag10').value.trim()
     const out=w.pair10&&w.pair10.gap===val('gap')?
       (tag===w.pair10.name?q:C.rename(q,w.id,tag)):C.pair(ctx,w.id,peer,val('gap'),tag)
     const one=C.wire(out,w.id),two=C.wire(out,peer)
     set(out===q?null:out,(out===q?'当前走线 · ':'')+'中段铜边间距 '+fmt(val('gap'))+' mm · 已检查两线最小间距',[w.id,peer])
     read.innerHTML=row(esc(C.named(one)),fmt(L(one))+' mm')+row(esc(C.named(two)),fmt(L(two))+' mm')+row('长度差',fmt(Math.abs(L(one)-L(two)))+' mm')
    }else if(tab==='tune'){
     const r=C.tune(ctx,w.id,val('target'),val('pitch'),val('height'),$('#detour10').value)
     set(r.out,r.turns+' 个蛇形单元 · '+r.side+'侧 · 补偿 '+fmt(r.actual-L(w))+' mm')
     read.innerHTML=row('原长',fmt(L(w))+' mm')+row('补偿后',fmt(r.actual)+' mm')+row('目标偏差',fmt(r.actual-val('target'))+' mm')
    }else if(tab==='via'){
     const plans=C.alternatives(ctx,w.id,val('price'),val('thickness'))
     read.innerHTML='<div class="candidates10"><div>层序列　 /　 过孔　 /　 总长 mm　 /　 代价 mm</div>'+plans.map((o,i)=>o.out?
      `<button data-option10="${i}"><b>${o.layers}</b><span>${o.vias.length} 孔</span><span>${fmt(o.physical)}</span><span>${fmt(o.score)}</span></button>`:
      `<small>${o.side?'B':'F'} 起 · ${o.count} 孔　${esc(o.reason)}</small>`).join('')+'</div>'
     const options=read.querySelectorAll('[data-option10]')
     for(const b of options)b.onclick=()=>{
      const o=plans[Number(b.dataset.option10)]
      set(o.out,'新增 '+o.vias.length+' 个换层孔 · 走线 '+fmt(o.len)+' mm · F 顶层 / B 底层',o.tracks.map(t=>t.id),o.vias.map(v=>v.pcb))
      for(const other of options)other.classList.toggle('on',other===b)
     }
     if(options.length)options[0].click()
     else set(null,'没有通过全板检查的方案，请先处理检查项。')
    }else{
     const angles=C.acute(ctx),marks=angles.map(t=>t.p)
     let summary='',gaps=[],ref=[]
     try{
      const result=C.returns(ctx,w.id,$('#ref10').value,val('radius'))
      gaps=result.gaps;ref=result.ref
      summary=`参考网络分为 ${result.groups} 组 · 未布 ${result.open} 条 · 缺少对层参考 ${fmt(result.missing)} mm`
     }catch(e){summary=e.message}
     set(null,summary,[w.id],marks.concat(gaps),ref)
     read.innerHTML='<b>全板锐角 '+angles.length+' 处　/　当前回流风险区段 '+gaps.length+'</b>'+
      angles.slice(0,30).map((t,i)=>`<button class="wide" data-angle10="${i}">定位 ${esc(t.id)}　${t.deg.toFixed(1)}°</button>`).join('')+
      gaps.slice(0,30).map((t,i)=>`<button class="wide" data-gap10="${i}">定位缺口 ${i+1}　${fmt(t.mm)} mm</button>`).join('')
     for(const b of read.querySelectorAll('[data-angle10]'))b.onclick=()=>{
      const t=angles[+b.dataset.angle10];jump(C.wire(q,t.id)||w,t.p)
     }
     for(const b of read.querySelectorAll('[data-gap10]'))b.onclick=()=>jump(w,gaps[+b.dataset.gap10].a)
    }
   }catch(e){set(null,e.message)}
  }
  for(const b of document.querySelectorAll('[data-trace10]'))b.onclick=()=>{tab=b.dataset.trace10;render()}
  $('#lead10').onchange=e=>{chosen=C.wire(q,e.target.value);render()}
  apply.onclick=()=>{
   if(!next||q!==project)return
   try{
    commit(()=>{project=next;selected=chosen.id;cancelWire();tool='select'})
    $('#modal').close();show('布线已更新，可用 Ctrl+Z 撤销。')
   }catch(e){msg.textContent=e.message}
  }
  render()
 }
 function example(){
  const q=blank('双线布线练习')
  q.breadboard=false;q.board={x:50,y:50,w:360,h:170}
  q.parts=[100,360].map((x,i)=>({...template('custom','双针测试端',['N','P']),id:'J'+(i+1),pcb:pos(x,135),sch:pos(x*1.8,225,90),bb:pos(x*1.8,230)}))
  q.wires=[1,0].map((j,i)=>({a:'J1:'+j,b:'J2:'+j,id:'D'+(i+1),bb:[],sch:[],pcb:[],color:i?'#368dda':'#bf4c44',layer:0}))
  replace(q,'D1');changeView('pcb')
  show('按 L 设置间距，拖动配对中段可同时移动两条线。')
 }
 return {open,example,preview,begin,shift,fixed,sw,info,toggle:()=>{pushing=!pushing;storeLocal('push10',pushing);refresh();show(pushing?'自动推挤已开启':'自由移动，请检查净距')}}
})()
