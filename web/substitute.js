// Compare a replacement on a temporary circuit before changing the project.
const Substitute=(()=>{
 'use strict'
 const permitOld=()=>stored('showLegacyParts',false)===true
 const obsolete=p=>p.group==='obsolete'||byModule.get(p.moduleId)?.group==='obsolete'
 const ident=p=>p.moduleId||p.type
 const normalize=s=>String(s||'').replace(/\s+/g,'').toLowerCase()
 function props(p){return byModule.get(p.moduleId)?.props||p.props||{}}
 const packageOf=p=>props(p).package||({resistor:'THT',led:'5 mm [THT]'})[p.type]||''
 function sameFootprint(a,b){
  const key=p=>normalize(packageOf(p))
  if(!key(a)||key(a)!==key(b)||a.pins.length!==b.pins.length)return false
  const pitch=p=>normalize(props(p)['pin spacing']||(!p.moduleId&&p.type==='resistor'?'400 mil':''))
  return pitch(a)===pitch(b)
 }
 function candidates(p){
  const d=byModule.get(p.moduleId)
  const name=normalize(d?.family||p.type)
  const sku=normalize(d?.props?.chip||d?.props?.['part number'])
  return PARTS.filter(t=>{
   if(t.moduleId===p.moduleId||obsolete(t)||!t.pins.length||t.pins.length>256)return false
   if(sku)return sku===normalize(t.props?.chip||t.props?.['part number'])
   return name!=='custom'&&normalize(t.family)===name
  }).map(t=>fromRecord(t)).sort((a,b)=>Number(sameFootprint(p,b))-Number(sameFootprint(p,a))||Math.abs(p.pins.length-a.pins.length)-Math.abs(p.pins.length-b.pins.length))
 }
 function report(q,p,r,keep){
  const same=sameFootprint(p,r)
  const pins=p.pins.length===r.pins.length&&p.pins.every((label,i)=>normalize(label)===normalize(r.pins[i]))
  const compatible=p.type===r.type&&p.pins.length===r.pins.length&&(pins||p.type==='resistor')
  // Model only substitutions where the electrical parameters have a known meaning.
  const supported=['resistor','led','capacitor','inductor'].includes(p.type)
  const ok=!q.eda&&same&&compatible&&supported&&!obsolete(r)&&!p.buses?.length&&!r.buses?.length
  const details=[['库编号',ident(p),ident(r)],['名称',p.name,r.name],['封装',packageOf(p),packageOf(r)],['模型',p.type,r.type],
   ['脚数',p.pins.length,r.pins.length],['库标称值',caption(p),caption(r)],['应用值',caption(p),keep?caption(p):caption(r)]]
  for(const k of ['pin spacing','tolerance','power','current','voltage','type','variant','color','part number']){
   const a=props(p)[k],b=props(r)[k]
   if(a||b)details.push([k,a,b])
  }
  const issues=[]
  if(!same)issues.push('封装、脚数或脚距标注不一致或缺失')
  if(!compatible)issues.push('模型或引脚名称有差异')
  if(!supported||q.eda||p.buses?.length||r.buses?.length)issues.push('该类型、总线或外部底图仅供对照')
  let next,reading
  if(ok){
   const value=keep?p.value:r.value
   next={...structuredClone(r),id:p.id,bb:p.bb,pcb:p.pcb,sch:p.sch,value,placeLock:!!p.placeLock}
   const copy={...q,parts:q.parts.map(t=>t.id===p.id?next:t)}
   validate(copy)
   const a=Engine.analyze(conductive(q)),b=Engine.analyze(conductive(copy))
   const point=(model,id)=>model.ok&&!model.unmodeled.length?model.readings[id]:null
   const x=point(a,p.id),y=point(b,p.id)
   if(x&&y){
    reading=[x.current,y.current]
    for(const [label,k,u] of [['直流端电压','voltage','V'],['直流电流','current','A'],['耗散功率','power','W']])
     details.push([label,unit(x[k],u),unit(y[k],u)])
   }else issues.push('直流模型不全或回路不可解，暂缺读数')
   for(const i of b.issues)if(!a.issues.some(j=>j.id===i.id&&j.message===i.message))issues.push(i.id+' '+i.message)
  }
  return {same,pins,ok,next,reading,details,issues}
 }
 function stock(text,target,tolerance){
  if(!Number.isFinite(tolerance)||tolerance<0||tolerance>100||!text.trim()||text.length>16000)throw Error('请检查库存和容差 (0–100%)。')
  const rows=text.trim().split(/\r?\n/)
  if(rows.length>200)throw Error('每次最多 200 条库存。')
  return rows.map((line,i)=>{
   const [s,n,footprint='',...rest]=line.split(/[,，\t]/).map(t=>t.trim())
   if(!s||!n||rest.length||!Number.isSafeInteger(+n)||+n<0)throw Error('请核对库存第 '+(i+1)+' 行。')
   const value=parseUnit(s),err=(value/target.value-1)*100
   return {value,qty:+n,footprint,err}
  }).filter(t=>t.qty>0&&Math.abs(t.err)<=tolerance+1e-9&&(!t.footprint||normalize(t.footprint)===normalize(packageOf(target))))
    .sort((a,b)=>Math.abs(a.err)-Math.abs(b.err)||b.qty-a.qty)
 }
 function open(){
  const p=component()
  if(!p)return
  const list=candidates(p),dim=p.dimension8||{},isR=p.type==='resistor'
  modal(p.id+' · 选型与实物核对',`<div class="instrument" id="replace8">
   <div class="iband"><label>候选范围 <select id="range8"><option value="all">同型号 / 同系列</option><option value="package">只看同封装</option></select></label><select aria-label="替代件" id="sku8"></select></div>
   <div class="iband"><label><input type="checkbox" id="keep8" checked> 保留现有电气参数</label><small>通用模型仅依据标称值。封装名称相同仍须查数据表，复核脚序、极性和额定值。</small></div>
   <div id="diff8"></div>
   ${isR?'<details id="stock8"><summary>按手头电阻库存推荐阻值</summary><p>每行填写阻值、数量和可选封装，按标称偏差排序。缺封装信息时只建议阻值。</p><textarea rows="3" aria-label="库存清单" placeholder="330,4,THT&#10;345,10" id="stockText8"></textarea><div class="iband"><label>允许偏差 % <input id="tol8" type="number" value="5"></label><button id="find8">筛选</button></div><div id="offer8"></div></details>':''}
   <details id="dimension8"><summary>记录实物尺寸 · ${p.dimension8?'已核对':'未核对'}</summary>
   <div class="iband">${[['width','宽 mm'],['height','长 mm'],['pitch','脚距 mm']].map(([k,t])=>'<label>'+t+'<input type="number" step="any" id="'+k+'8" value="'+esc(dim[k]??'')+'"></label>').join('')}</div>
   <label>实物批号或测量依据 <input id="ref8" maxlength="96" value="${esc(dim.ref||'')}"></label>
   <p>核对结果随工程保存，不会自动改变焊盘、封装和制板输出。</p><button id="verify8">确认实测并记录</button></details>
   <small role="status" id="message8"></small></div>`)
  const sku=$('#sku8'),info=$('#diff8'),msg=$('#message8')
  const apply=fn=>{
   try{commit(fn);$('#modal').close()}
   catch(e){msg.textContent=e.message}
  }
  function preview(q,keep){
   if(!q){info.textContent='没有可比较的库内型号。可保留现有器件并记录实测尺寸。';return}
   const a=report(project,p,q,keep)
   const text=v=>esc(v??'—')
   const heading=['项目','当前','候选']
   const rows=[...a.details,...p.pins.map((name,i)=>['脚 '+(i+1)+' · '+analysis.pinNet[p.id+':'+i],name,q.pins[i]])]
   info.innerHTML='<div class="table8"><table><thead><tr>'+heading.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(([k,x,y])=>'<tr><td>'+text(k)+'</td><td>'+text(x)+'</td><td class="'+(x!==y?'diff8':'')+'">'+text(y)+'</td></tr>').join('')+'</tbody></table></div>'+
    '<p>'+text(a.issues.join(' · '))+'</p>'+(a.ok?'<button class="primary" id="apply8">应用 '+text(caption(a.next))+' · 可撤销</button>':'<small>仅对照，未更换元件。</small>')
   if(a.ok)$('#apply8').onclick=()=>apply(()=>{project.parts[project.parts.indexOf(p)]=a.next})
  }
  const show=()=>preview(list[+sku.value]&&sku.value!==''?list[+sku.value]:null,$('#keep8').checked)
  function options(){
   sku.innerHTML=list.map((q,i)=>$('#range8').value==='package'&&!sameFootprint(p,q)?'':`<option value="${i}">${esc(q.name+'  /  '+(packageOf(q)||'未标封装')+'  /  '+q.pins.length+'P')}</option>`).join('')
   show()
  }
  $('#range8').onchange=options;sku.onchange=show;$('#keep8').onchange=show
  if(isR)$('#find8').onclick=()=>{
   try{
    const rows=stock($('#stockText8').value,p,$('#tol8').valueAsNumber)
    $('#offer8').innerHTML=rows.map((t,i)=>`<button data-offer8="${i}">${unit(t.value,'Ω')} · ${t.err.toFixed(2)}% · ${t.qty} 件 · 预演</button>`).join('')||'暂无符合条件的电阻。'
    $('#offer8').onclick=e=>{
     const b=e.target.closest('[data-offer8]')
     if(!b)return
     const r=rows[+b.dataset.offer8]
     preview({...p,value:r.value},false)
     $('#diff8').scrollIntoView({block:'center'})
    }
   }catch(e){$('#offer8').textContent=e.message}
  }
  $('#verify8').onclick=()=>{
   const values=['width','height','pitch'].map(k=>$('#'+k+'8').valueAsNumber),ref=$('#ref8').value.trim()
   if(!ref||!values.every(v=>v>0&&v<=10000)){msg.textContent='请输入有效尺寸和测量依据。';return}
   const [width,height,pitch]=values
   apply(()=>{p.dimension8={width,height,pitch,ref,module:ident(p)}})
  }
  options()
 }
 return {open,permitOld,obsolete,candidates,report,stock}
})()
