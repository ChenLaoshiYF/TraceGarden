const Datum=(()=>{
 'use strict'
 const F=Fixture,num=n=>+n.toFixed(6)
 function validate(p){
  if(!Room.type(p))throw Error('元件不支持原点校正。')
  const a=p.datum12
  if(!a)throw Error('缺少原点参数。')
  F.valid(a.dx,'偏移 X',-500,500);F.valid(a.dy,'偏移 Y',-500,500)
  F.valid(a.gap,'开孔单边余量',0,100)
  if(a.saved!==undefined)for(const k of ['x','y','w','h'])F.valid(a.saved?.[k],'开孔基线',k==='x'||k==='y'?-1e7:.0001,1e7)
 }
 function origin(p){
  if(!p.datum12)return p.pcb
  const {dx,dy}=p.datum12,{x,y,r}=p.pcb
  const c=Math.cos(r*Math.PI/180),s=Math.sin(r*Math.PI/180)
  return {x:x+(dx*c+dy*s)/.254,y:y+(dx*s-dy*c)/.254}
 }
 function frame(board,p){
  const a=F.body(board,p),pt=F.point(board,origin(p)),r=p.datum12?.gap||0
  return {x:num(pt.x),y:num(board.h*.254-pt.y),w:a.w?num(a.w+2*r):0,h:a.h?num(a.h+2*r):0}
 }
 function changes(board,p){
  const s=p.datum12?.saved
  if(!s)return ''
  const t=frame(board,p)
  if(!t.w)return '开孔依据的本体尺寸已移除'
  return Object.entries({x:'中心 X',y:'中心 Y',w:'宽',h:'长'}).filter(([k])=>Math.abs(t[k]-s[k])>=.000001)
   .map(([k,name])=>name+' '+s[k]+' → '+t[k]+' mm').join('，')
 }
 function alerts(q){
  const list=[]
  for(const p of q.parts){
   const text=changes(q.board,p)
   if(text)list.push({level:'warning',id:p.id,message:p.id+' 开孔变更　'+text})
  }
  return list
 }
 function draw(board,p,active=false){
  const t=origin(p),f=frame(board,p)
  let s=''
  if(p.datum12?.saved){
   const a=p.datum12.saved
   s+=rect(board.x+(a.x-a.w/2)/.254,board.y+board.h-(a.y+a.h/2)/.254,a.w/.254,a.h/.254,0,'none','stroke="#ffc16b" stroke-width="1" stroke-dasharray="3 2"')
  }
  if(active&&f.w)s+=rect(t.x-f.w/.508,t.y-f.h/.508,f.w/.254,f.h/.254,0,'none','stroke="#89e9d2" stroke-width="1.3"')
  return s+dot(t.x,t.y,4,'none','stroke="#7fe2e5"')+path('M'+(t.x-8)+' '+t.y+'h16M'+t.x+' '+(t.y-8)+'v16','#78e4e4',1.1)
 }
 function open(){
  if(project.eda)throw Error('仅校正原生封装。')
  if(view!=='pcb')changeView('pcb')
  const q=project,b=q.board,parts=q.parts.filter(Room.type),pins=pinPositions(q,'pcb')
  if(!parts.length)throw Error('请先放置元件。')
  let p=parts.find(t=>t.id===selected)||parts[0],draft=null
  const field=(k,l)=>`<label>${l}<input id="d-${k}" type="number" step="any"></label>`
  modal('PCB　/　封装原点与开孔',`<div id="panel10" class="instrument"><div id="tool11">
   <div class="split10"><div id="left10">
   <label>元件<select id="d-ref">${parts.map(t=>`<option value="${t.id}" ${t===p?'selected':''}>${t.id}　${esc(t.name)}</option>`).join('')}</select></label>
   <div class="pair11">${field('dx','局部 X →')+field('dy','局部 Y ↑')}</div>
   <div class="pair11"><button id="d-first">对准首脚</button><button id="d-center">恢复中心</button></div>
   ${field('gap','开孔单边余量 / mm')}
   <label class="check11"><input type="checkbox" id="d-base">按此刻尺寸更新开孔基线</label>
   <p>青色十字为装配原点，偏移随元件旋转。点击图中焊盘也可对准。导出坐标表使用校正值，不移动实际焊盘。</p>
   <p>开孔按装配约束中的本体矩形外扩。金色虚线为已保存的外壳顶面开孔。</p>
   </div><div id="right10"><div id="d-art"></div><div id="result12"></div></div></div>
   <div class="bottom10"><span id="notice11"></span><button id="d-remove">移除校正及基线</button><button id="apply11" class="primary">应用到工程</button></div></div></div>`)
  const el=k=>$('#d-'+k),notice=$('#notice11'),apply=$('#apply11')
  function load(){
   for(const k of ['dx','dy','gap'])el(k).value=p.datum12?.[k]??0
   el('base').checked=false;el('remove').disabled=!p.datum12
   preview()
  }
  function snap(i){
   const v=localPins(p,'pcb')[i]||{x:0,y:0}
   el('dx').value=num(.254*v.x);el('dy').value=num(-.254*v.y)
   preview()
  }
  function preview(){
   draft=null;apply.disabled=true
   el('art').textContent=$('#result12').textContent=''
   try{
    const a={...p.datum12}
    for(const k of ['dx','dy','gap'])a[k]=el(k).valueAsNumber
    const trial={...p,datum12:a}
    validate(trial)
    const pt=origin(trial),f=frame(b,trial)
    const dims=F.dims(b)
    const pad=Math.max(26,Math.abs(pt.x-p.pcb.x)+20,Math.abs(pt.y-p.pcb.y)+20,f.w/.508+12,f.h/.508+12,...localPins(p,'pcb').map(v=>Math.max(Math.abs(v.x),Math.abs(v.y))+12))
    let art=dot(p.pcb.x,p.pcb.y,2,'#d6dee9')
    p.pins.forEach((pin,i)=>{
     const c=pins[p.id+':'+i]
     art+=`<g data-snap12="${i}" style="cursor:pointer">${dot(c.x,c.y,3.4,'#e5b372')}${dot(c.x,c.y,1.5,'#182d39')}${label(c.x,c.y+7,i+1,3.1,'#efdaba')}</g>`
    })
    el('art').innerHTML=`<svg class="pcb10" viewBox="${p.pcb.x-pad} ${p.pcb.y-pad} ${pad*2} ${pad*2}">${art}<g pointer-events="none">${draw(b,trial,true)}</g></svg>`
    for(const t of el('art').querySelectorAll('[data-snap12]'))t.onclick=()=>snap(+t.dataset.snap12)
    $('#result12').textContent='原点 X '+f.x+'　Y '+f.y+' mm　·　'+(f.w?'开孔 '+f.w+' × '+f.h+' mm':'请先录入本体尺寸再记录开孔')
    if(f.x<0||f.y<0||f.x>dims.w+1e-6||f.y>dims.h+1e-6)throw Error('装配原点超出板框。')
    if(el('base').checked){
     if(!f.w)throw Error('请先录入本体尺寸。')
     a.saved=f
    }
    notice.textContent=changes(b,trial)||(a.saved?'本次开孔尺寸和位置与基线一致':'未记录开孔基线')
    draft=trial;apply.disabled=false
   }catch(e){notice.textContent=e.message}
  }
  function finish(t){
   if(!t||project!==q)return
   commit(()=>{project.parts=project.parts.map(v=>v===p?t:v);selected=p.id});$('#modal').close()
  }
  el('ref').onchange=()=>{p=parts.find(t=>t.id===el('ref').value);load()}
  el('first').onclick=()=>snap(0);el('center').onclick=()=>snap(-1)
  $('#left10').oninput=e=>{if(e.target!==el('ref'))preview()}
  el('remove').onclick=()=>{const t={...p};delete t.datum12;finish(t)}
  apply.onclick=()=>finish(draft)
  load()
 }
 return {validate,open,origin,alerts,frame,changes,draw}
})()
