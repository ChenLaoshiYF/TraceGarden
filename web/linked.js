const Linked=(()=>{
 'use strict'
 function audit(q,a){
  const drivers=new Map(),rails=new Map(),bits=new Map(),issues=[]
  const add=(m,k,v)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(v)}
  const colors=['#bf3150','#8d51de','#cf7500','#007c91','#3462c6']
  let rail=0
  for(const p of q.parts){
   if(p.type==='battery'){
    const high=a.pinNet[p.id+':0'],low=a.pinNet[p.id+':1']
    rails.set(high,{color:colors[rail++%colors.length],label:p.id+' '+unit(p.value,'V')})
    if(!rails.has(low))rails.set(low,{color:'#647689',label:p.id+' −'})
   }
   p.pins.forEach((name,i)=>{
    const key=p.id+':'+i,n=a.pinNet[key]
    if(!n)return
    if((i===0&&['vcvs','battery'].includes(p.type))||/^(?:OUT|OUTPUT|DOUT|输出)(?:\d+|[+-])?$/i.test(name.trim()))add(drivers,n,key)
    const b=/^([A-Za-z_]+)(?:\[(\d+)\]|(\d+))$/.exec(name.trim())
    if(b)add(bits,p.id+':'+b[1].toUpperCase(),{key,n,bit:Number(b[2]??b[3])})
   })
  }
  for(const [n,list] of drivers)if(list.length>1)issues.push({pin:list[0],text:n+' 可能有输出冲突 · '+list.join(' / ')})
  const groups=[...bits].filter(([,a])=>a.length>=2).slice(0,128)
  for(let i=0;i<groups.length;i++){
   const [key,group]=groups[i],left=group.slice().sort((a,b)=>a.bit-b.bit)
   if(new Set(left.map(v=>v.n)).size!==left.length||left.some((v,j)=>v.bit!==left[0].bit+j))continue
   for(const [name,right] of groups.slice(i+1)){
    if(key.split(':')[0]===name.split(':')[0]||right.length!==left.length)continue
    const lines=new Map(right.map(v=>[v.n,v.bit]))
    if(lines.size===left.length&&left.every((v,j)=>lines.get(v.n)===left.at(-1-j).bit))
     issues.push({pin:left[0].key,text:'总线位序相反 · '+key+' ↔ '+name+' · '+left.length+' 位'})
   }
  }
  return {rails,issues}
 }
 function open(){
  const parts=project.parts.filter(p=>p.pins.length)
  if(!parts.length)throw Error('请添加有引脚的元件。')
  const {rails,issues}=audit(project,analysis)
  modal('交叉探查',`<div id="link6" class="instrument">
   <div class="iband"><select id="part6" aria-label="选择位号">${parts.map(p=>`<option value="${p.id}">${p.id}　${esc(p.name)}</option>`).join('')}</select>
   <button id="power6" aria-pressed="false">电源域着色</button><button id="zoom6" aria-pressed="false">聚焦元件</button>
   <button id="go6">返回编辑</button></div>
   <div id="linkedPanes"></div>
   <div id="rails6"></div><div id="pinTable6"></div>
   <div id="audit6">${issues.map(o=>`<button data-locate="${o.pin}">${esc(o.text)}</button>`).join('')}</div>
   <small>按电源正端、压控源正输出和 OUT / OUTPUT / DOUT / 输出脚名提示驱动冲突。位序检查限前 128 组连续编号总线。点击图形或引脚行联动。</small>
   <details><summary>本次编辑历史 · 所选位号</summary><div id="versions6"></div></details>
  </div>`)
  const pick=$('#part6'),panes=$('#linkedPanes'),list=$('#pinTable6')
  let key='',power=false,zoom=false
  function select(pin){
   key=pin
   const [id]=pin.split(':')
   pick.value=id
   const p=parts.find(o=>o.id===id),n=analysis.pinNet[key],prior=pins
   if(!p)return
   try{
    panes.innerHTML=['sch','pcb'].map(v=>{
     const full=bounds(v),at=p[v],w=v==='pcb'?154:350,h=w*.72
     const box=zoom?`${at.x-w/2} ${at.y-h/2} ${w} ${h}`:`${full.l} ${full.t} ${full.w} ${full.h}`
     const scene=renderScene(v,true)
     const overlay=Object.entries(pins).map(([k,t])=>{
      const net=analysis.pinNet[k],same=n===net,rail=power&&rails.get(net)
      const c=same?'#00b5dd':rail?.color,r=v==='pcb'?5:8
      return `<circle data-locate="${k}" cx="${t.x}" cy="${t.y}" r="${r}" fill="${c||'transparent'}" fill-opacity=".35" stroke="${c||'transparent'}" stroke-width="2"><title>${k} · ${net}</title></circle>`
     }).join('')
     return `<div><b>${vNames[v]}　/　${id}　·　${n}</b><svg class="cross6" viewBox="${box}">${scene}${overlay}</svg></div>`
    }).join('')
   }finally{pins=prior}
   for(const el of panes.querySelectorAll('[data-part]'))if(el.dataset.part===id)el.classList.add('target6')
   const nets=new Map(analysis.nets.map(t=>[t.id,t]))
   list.innerHTML=`<table><thead><tr><th>位号</th><th>脚号</th><th>名称</th><th>网络</th><th>直流电位</th><th>连接到</th></tr></thead><tbody>${p.pins.map((label,i)=>{
    const k=id+':'+i,t=nets.get(analysis.pinNet[k])
    return `<tr class="${k===key?'highlight6':''}" data-locate="${k}"><td>${id}</td><td>${i+1}</td><td>${esc(label)}</td><td>${t?.id||'—'}</td><td>${unit(t?.voltage,'V')}</td><td>${esc(t?.pins.filter(h=>h!==k).slice(0,20).join(' / '))}</td></tr>`
   }).join('')}</tbody></table>`
   list.querySelector('.highlight6')?.scrollIntoView({block:'nearest'})
   $('#rails6').innerHTML=power?[...rails].map(([n,r])=>`<span style="border-left:6px solid ${r.color}">${n}　${esc(r.label)}</span>`).join(''):''
   let prev='',log=[]
   const history=historyPast.slice().reverse()
   for(let i=0;i<=history.length;i++){
    const q=i?JSON.parse(history[i-1]):project
    if(q.name!==project.name)break
    const part=q.parts.find(t=>t.id===id)
    if(!part)break
    const s=[part.type,part.name,caption(part),'PCB '+part.pcb.x+','+part.pcb.y+' / '+part.pcb.r+'°',part.pins.join(', '),q.wires.filter(w=>[w.a,w.b].some(k=>k.startsWith(id+':'))).map(w=>w.a+'—'+w.b).join(' ')].join(' · ')
    if(prev!==s)log.push('<p>'+(i?'前 '+i+' 步':'当前')+'　'+esc(s)+'</p>')
    prev=s
   }
   $('#versions6').innerHTML=log.join('')
  }
  const first=parts.find(p=>p.id===selected)||parts[0]
  select(first.id+':0')
  pick.onchange=()=>select(pick.value+':0')
  $('#link6').onclick=e=>{
   const el=e.target.closest('[data-locate],[data-part]')
   if(el)select(el.dataset.locate||el.dataset.part+':0')
  }
  $('#power6').onclick=e=>{power=!power;e.currentTarget.setAttribute('aria-pressed',power);select(key)}
  $('#zoom6').onclick=e=>{zoom=!zoom;e.currentTarget.setAttribute('aria-pressed',zoom);select(key)}
  $('#go6').onclick=()=>{$('#modal').close();choose(pick.value);focusNet=analysis.pinNet[key];draw()}
 }
 return {audit,open}
})()
