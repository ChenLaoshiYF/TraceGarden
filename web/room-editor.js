function roomEditor(){
 if(project.eda)throw Error('装配约束需要原生可编辑板图。')
 if(view!=='pcb')changeView('pcb')
 const F=Fixture,b=project.board,{w,h}=F.dims(b),all=project.parts.filter(Room.type)
 const q=project,n=v=>+v.toFixed(7)
 if(!all.length)throw Error('请先放置元件。')
 const initial=all.find(p=>p.id===selected)||all[0]
 let p=initial,tab='body',next=null
 const tabs={body:'本体与留空',plug:'插拔与线束',height:'板上限高',light:'导光柱'}
 const checks=(k,label,on)=>`<label class="check11"><input type="checkbox" id="r-${k}" ${on?'checked':''}>${label}</label>`
 const fields=(v,names)=>'<div class="pair11">'+Object.entries(names).map(([k,name])=>`<label>${name}<input type="number" id="r-${k}" step="any" value="${n(v[k])}"></label>`).join('')+'</div>'
 const opts=(labels,i)=>labels.map((l,j)=>`<option value="${j}" ${i===j?'selected':''}>${l}</option>`).join('')
 modal('PCB　/　装配约束',`<div class="instrument" id="panel10"><div id="tool11">
  <div id="tabs10">${Object.entries(tabs).map(([k,l])=>`<button data-room11="${k}">${l}</button>`).join('')}</div>
  <div class="split10"><div id="left10">
   <label>当前元件<select id="r-id">${all.map(t=>`<option value="${t.id}" ${p===t?'selected':''}>${t.id}　${esc(t.name)}</option>`).join('')}</select></label>
   <div id="body11"></div>
  </div>
  <div id="right10"><div id="plot11"></div><div id="note11"></div><div id="errors11"></div></div></div>
  <div class="bottom10"><span role="status" id="notice11"></span>
  <button id="delete11">移除元件约束</button><button id="apply11" class="primary">应用到工程</button></div>
 </div></div>`)
 const input=k=>$('#r-'+k),value=k=>input(k).value===''?NaN:Number(input(k).value)
 const apply=$('#apply11'),notice=$('#notice11')
 function load(){
  const r=p.room11||{...Room.cfg,width:p.dimension8?.width||5,depth:p.dimension8?.height||4}
  const t=F.point(b,p.pcb),at=r.lens||{x:Math.max(0,t.x),y:Math.max(0,h-t.y),tol:.2}
  const cap=b.cap11||{left:0,bottom:0,width:w,depth:h,z:8}
  $('#body11').innerHTML=`<section data-frame11="body">
   ${fields(r,{width:'本体宽',depth:'本体长',z:'安装高度',heat:'散热外扩',quiet:'晶振禁布外扩'})}
   <p>零值关闭对应留空。晶振区域禁止无关焊盘和非直连走线通过。</p></section>
  <section data-frame11="plug">
   <label>出线方向 · 随元件旋转<select id="r-dir">${opts(['右','下','左','上'],r.dir)}</select></label>
   ${fields(r,{travel:'插拔行程',cable:'线束外径',radius:'中心弯曲半径'})}
   <label>俯视转向<select id="r-turn">${opts(['逆时针 90°','顺时针 90°'],r.turn)}</select></label>
   <p>绿色为插拔区，黄色为弯折包围框。行程、外径和弯曲半径均为零时关闭。</p></section>
  <section data-frame11="height">
   ${checks('cap','启用板上限高区域',!!b.cap11)}
   ${fields({cx:cap.left,cy:cap.bottom,cw:cap.width,ch:cap.depth,cz:cap.z},{cx:'左边距',cy:'下边距',cw:'区域宽',ch:'区域长',cz:'最高允许'})}
   <p>蓝色区域对整板生效。未录入高度的器件须另行核对。</p></section>
  <section data-frame11="light">
   ${p.type==='led'?checks('lens','监视 LED 与光轴偏差',!!r.lens)+fields(at,{x:'光轴 X',y:'光轴 Y',tol:'最大偏差'})+'<button id="align11" class="wide">按当前 LED 中心对准导光柱</button>':'<p>请在上方选择 LED。</p>'}
   <p>坐标原点为板框左下角，X 向右、Y 向上。十字为光轴位置。</p></section>`
  if($('#align11'))$('#align11').onclick=()=>{
   input('lens').checked=true;input('x').value=n(t.x);input('y').value=n(h-t.y);preview()
  }
  $('#delete11').disabled=!p.room11
  preview()
 }
 function preview(){
  next=null;apply.disabled=true
  for(const e of document.querySelectorAll('[data-frame11]'))e.hidden=tab!==e.dataset.frame11
  for(const e of document.querySelectorAll('[data-room11]'))e.classList.toggle('on',tab===e.dataset.room11)
  $('#plot11').textContent='';$('#errors11').textContent='';$('#note11').textContent=''
  for(const k of ['cx','cy','cw','ch','cz'])input(k).disabled=!input('cap').checked
  try{
   const r=Object.fromEntries(Object.keys(Room.cfg).map(k=>[k,value(k)]))
   if(input('lens')?.checked)r.lens={x:value('x'),y:value('y'),tol:value('tol')}
   const board={...b}
   if(input('cap').checked){
    board.cap11={left:value('cx'),bottom:value('cy'),width:value('cw'),depth:value('ch'),z:value('cz')}
    Room.verifyCap(board)
   }else delete board.cap11
   const applyPart=tab!=='height'
   const part=applyPart?{...p,room11:r}:p
   if(applyPart)Room.verifyPart(part)
   const trial={...q,board,parts:q.parts.map(t=>t===p?part:t)},c=conductive(trial)
   const pins=pinPositions(c,'pcb')
   const {issues,missing,areas,shapes}=Room.run(c,pins)
   issues.push(...F.check(c,pins))
   const bounds=[{x:0,y:0},{x:w,y:h}]
   for(const a of areas)bounds.push({x:a.x-a.w/2,y:a.y-a.h/2},{x:a.x+a.w/2,y:a.y+a.h/2})
   const x=Math.min(...bounds.map(t=>t.x)),y=Math.min(...bounds.map(t=>t.y)),pad=12
   const viewBox=[b.x+x/.254-pad,b.y+y/.254-pad,(Math.max(...bounds.map(t=>t.x))-x)/.254+pad*2,(Math.max(...bounds.map(t=>t.y))-y)/.254+pad*2]
   let art=rect(b.x,b.y,b.w,b.h,0,'#18313d','stroke="#c7ac6a"')
   for(const t of c.wires)if(!t.unrouted&&!t.implicit)art+=path(curve(Copper.points(t,pins),0),t.layer?'#659eff':'#b96058',1.4)
   for(const t of Object.values(pins))art+=dot(t.x,t.y,3,'#dcac61')
   for(const a of F.holes(b))art+=dot(b.x+a.x/.254,b.y+a.y/.254,a.R/.254,'#131d2b','stroke="#c7ac6a"')
   art+=Room.overlay(c,pins,p.id)
   for(const a of shapes)art+=label(a.p.pcb.x,a.p.pcb.y-5,a.p.id,6,a.p===part?'#fce087':'#d8e3ec')
   $('#plot11').innerHTML=`<svg class="pcb10" viewBox="${viewBox.join(' ')}">${art}</svg>`
   $('#note11').textContent='已定义外形及高度 '+shapes.filter(a=>a.p.room11).length+' / '+shapes.length+'　·　区域内缺高度 '+missing+'　·　干涉 '+issues.length
   $('#errors11').innerHTML=issues.slice(0,20).map(t=>`<div>${esc(t.message)}</div>`).join('')
   notice.textContent=applyPart?'单位 mm　·　请核对实物尺寸，应用当前元件与限高设置':'仅应用整板限高设置'
   next=trial;apply.disabled=false
  }catch(e){notice.textContent=e.message}
 }
 function finish(out){
  if(!out||project!==q)return
  commit(()=>{project=out;selected=p.id});$('#modal').close();show('已更新装配约束。')
 }
 for(const e of document.querySelectorAll('[data-room11]'))e.onclick=()=>{tab=e.dataset.room11;preview()}
 $('#delete11').onclick=()=>{const t={...p};delete t.room11;finish({...q,parts:q.parts.map(a=>a===p?t:a)})}
 $('#left10').oninput=e=>{if(e.target!==input('id'))preview()}
 input('id').onchange=()=>{p=all.find(a=>a.id===input('id').value);load()}
 apply.onclick=()=>{preview();finish(next)}
 load()
}
