function benchEditor(){
 let list=structuredClone(Benches.config(project)),active=0
 modal('面包板　/　拼装与插孔清单',`<div class="instrument" id="panel10"><div id="tool11"><div class="split10">
 <div id="left10">
 <label>当前板<select id="board14"></select></label>
 <label>规格<select id="size14">${Object.entries(Benches.sizes).map(([k,a])=>`<option value="${k}">${a[0]}</option>`).join('')}</select></label>
 <div class="buttons13"><button id="swap14">替换此板</button><button id="remove14">移除末板</button></div>
 <div class="buttons13"><button id="right14">向右拼接</button><button id="down14">向下拼接</button></div>
 <div id="split14"></div>
 <p>板与板之间独立。点引脚或同组空孔接线，跨板供电需要跳线。替换或移除只改板体，元件保持原坐标。</p>
 <label><input type="checkbox" id="confirm14"> 已核对连接变化</label>
 </div><div id="right10"><div id="boards14"></div><div id="stats14"></div><div class="rows13" id="seats14"></div></div>
 </div><div class="bottom10"><span id="notice11" role="status"></span><button id="cut14">导出插孔表</button><button id="apply14" class="primary">应用拼装</button></div></div></div>`)
 const sel=$('#board14'),size=$('#size14'),status=$('#notice11'),confirm=$('#confirm14'),apply=$('#apply14')
 const signature=q=>Engine.analyze(conductive(q)).nets.map(n=>n.pins.slice().sort().join(' ')).sort().join('|')
 const prev=signature(project),prior=Benches.plan(project)
 let proposal
 function render(){
  const q={...structuredClone(project),breadboard:true,benches14:structuredClone(list)},b=list[active],cols=Benches.sizes[b.kind][1]
  delete q.railCuts
  // The proposal owns its plugs and virtual terminals. Cancelling the dialog
  // must leave the original project and its automatic hole assignments intact.
  let blocked=''
  if(JSON.stringify(list)!==JSON.stringify(Benches.config(project))){
   try{Physical37.preserve(project,q)}catch(e){blocked=e.message}
  }
  confirm.checked=false
  sel.innerHTML=list.map((o,i)=>`<option value="${i}">B${i+1}　${Benches.sizes[o.kind][0]}</option>`).join('')
  sel.value=active;size.value=b.kind
  $('#remove14').disabled=list.length===1
  $('#split14').innerHTML=Benches.sizes[b.kind][2]?Benches.railKeys(b.kind).map(j=>[rails9[j],j]).map(([y,j])=>`<label class="check11"><input type="checkbox" data-cut="${y}" ${b.cuts.includes(y)?'checked':''}>${railLabels9[j]}中断</label>`).join(''):''
  const p=Benches.plan(q),a=p.a
  const x=Math.min(...a.frames.map(t=>t.x)),y=Math.min(...a.frames.map(t=>t.y))
  const w=Math.max(...a.frames.map(t=>t.x+t.w))-x,h=Math.max(...a.frames.map(t=>t.y+t.h))-y
  const f=a.frames[active]
  $('#boards14').innerHTML=`<svg class="pcb10" viewBox="${x-12} ${y-12} ${w+24} ${h+24}">${a.art}${rect(f.x-4,f.y-4,f.w+8,f.h+8,10,'none','stroke="#158ed0" stroke-width="3"')}${[...p.used].map(([name,id])=>{const t=a.names.get(name);return dot(t.x,t.y,5,id.includes(':')?'#b67527':'#00816b')}).join('')}</svg>`
  $('#stats14').textContent=list.length+' 块　'+a.cells.size+' 孔　'+p.used.size+' 已用　'+p.issues.length+' 冲突'
  $('#seats14').innerHTML=Benches.ledger(q,p).slice(1,101).map(r=>`<div><b>${esc(r[0])}</b><div>${esc(r.slice(1).join('　'))}</div></div>`).join('')
  const lost=[...prior.bus.values()].flat().filter(id=>!p.socketFor(id)),changed=prev!==signature(q)||lost.length
  apply.disabled=!!blocked||p.issues.length>0||!!changed
  confirm.onchange=()=>apply.disabled=!!blocked||p.issues.length>0||!!changed&&!confirm.checked
  $('#cut14').disabled=!!blocked
  status.textContent=blocked||p.issues[0]?.message||(changed?'连接有变化，脱离插孔 '+lost.length+' 个引脚，请确认。':'现有器件网络保持一致。')
  proposal=q
 }
 function change(fn){
  const old=structuredClone(list),i=active
  try{fn();Benches.verify(list);render()}catch(e){active=i;list=old;render();status.textContent=e.message}
 }
 function add(down){
  change(()=>{
   const b={kind:size.value,x:0,y:0,cuts:Benches.defaultCuts(size.value)},a=Benches.frame(list[active]),f=Benches.frame(b)
   b.x=a.x-f.x+(down?0:a.w);b.y=a.y-f.y+(down?a.h:0)
   list.push(b);active=list.length-1
  })
 }
 $('#right14').onclick=()=>add(false);$('#down14').onclick=()=>add(true)
 $('#swap14').onclick=()=>change(()=>{list[active].kind=size.value;list[active].cuts=Benches.defaultCuts(size.value)})
 $('#remove14').onclick=()=>change(()=>{list.pop();active=Math.min(active,list.length-1)})
 $('#split14').onchange=e=>change(()=>{
  const b=list[active],y=+e.target.dataset.cut
  b.cuts=e.target.checked?[...b.cuts,y]:b.cuts.filter(t=>t!==y)
 })
 sel.onchange=()=>{active=+sel.value;render()}
 $('#cut14').onclick=()=>saveFile('contacts.csv',new Blob([csvText(Benches.ledger(proposal))],{type:'text/csv'})).catch(failure)
 apply.onclick=()=>{
  if(apply.disabled)return
  commit(()=>{project=structuredClone(proposal)})
  $('#modal').close();changeView('bb')
 }
 render()
}
