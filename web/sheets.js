// A drawing set partitions component views. Electrical continuity is shared.
const Sheets=(()=>{
 'use strict'
 const page=p=>p.sheet13||'主图'
 function index(q){
  const parts=new Map(q.parts.map(p=>[p.id,p])),pages=[...new Set(q.parts.map(page))]
  const a=Engine.analyze(conductive(q))
  const nets=[]
  for(const net of a.nets){
   const groups=new Map(),names=new Set()
   for(const k of net.pins){
    const [id,i]=k.split(':'),p=parts.get(id),s=page(p)
    if(!groups.has(s))groups.set(s,[])
    groups.get(s).push(k)
    if(p.names13?.[i])names.add(p.names13[i])
   }
   if(groups.size>1)nets.push({id:net.id,title:[...names].join(' / ')||net.alias||net.id,groups,conflict:names.size>1})
  }
  return {parts,pages,nets}
 }
 function open(){
  if(!project.parts.length)throw Error('请先放置元件。')
  if(view!=='sch')changeView('sch')
  const q=project,trial=JSON.parse(JSON.stringify(q)),pos=pinPositions(trial,'sch')
  let active=page(component()||trial.parts[0]),focus='',entry=null
  modal('原理图　/　跨页网络',`<div id="panel10" class="instrument"><div id="tool11">
  <div id="tabs10"></div>
  <div class="split10"><div id="left10">
    <label>选择分配的元件<select id="assign13" size="5" multiple>${trial.parts.map(p=>`<option value="${p.id}" ${p.id===selected?'selected':''}>${p.id}　${esc(p.name)}</option>`).join('')}</select></label>
    <label>目标图纸<input maxlength="40" id="sheetName13" placeholder="输入图纸名或选择已有图纸" list="titles13"></label>
    <datalist id="titles13"></datalist><button id="move13" class="wide">分配到图纸</button>
    <label>跨页网络<select id="net13"></select></label>
    <label>网络显示名称<input maxlength="40" id="tag13"></label><button id="rename13" class="wide">标注此网络</button>
    <small>按实际引脚连通分组。同名网络不会自动短接。应用后可撤销。</small>
  </div><div id="right10"><div id="paper13"></div><div id="ports13" class="rows13"></div></div></div>
  <div class="bottom10"><span id="notice11" role="status"></span><button id="jump13">应用并定位</button><button class="primary" id="apply11">应用分图</button></div></div></div>`)
  const msg=$('#notice11'),net=$('#net13'),pick=$('#assign13')
  function render(){
   const {parts,pages,nets}=index(trial),visible=trial.parts.filter(p=>page(p)===active)
   const list=nets.filter(t=>t.groups.has(active))
   const entryNet=list.find(t=>t.id===focus)||list[0]
   entry=entryNet?.groups.get(active)[0]||''
   focus=entryNet?.id||''
   $('#jump13').disabled=!entry
   $('#tabs10').innerHTML=pages.map((name,i)=>`<button data-sheet13="${i}" class="${active===name?'on':''}">${esc(name)}</button>`).join('')
   for(const el of document.querySelectorAll('[data-sheet13]'))el.onclick=()=>{active=pages[+el.dataset.sheet13];render()}
   $('#titles13').innerHTML=pages.map(v=>`<option value="${esc(v)}"></option>`).join('')
   net.innerHTML=list.map(t=>`<option value="${t.id}" ${t.id===focus?'selected':''}>${esc(t.title)}　·　${t.id}</option>`).join('')
   net.disabled=$('#rename13').disabled=$('#tag13').disabled=!entry
   $('#tag13').value=entryNet?.title||''
   const local=k=>page(parts.get(k.split(':')[0]))===active
   const paths=trial.wires.filter(w=>local(w.a)&&local(w.b)),points=visible.map(p=>p.sch).concat(Object.entries(pos).filter(([k])=>local(k)).map(([,v])=>v),paths.flatMap(w=>w.sch))
   if(points.length>40000)throw Error('图纸规模过大。')
   const xs=points.map(p=>p.x),ys=points.map(p=>p.y)
   const x=Math.min(...xs)-105,y=Math.min(...ys)-96,w=Math.max(...xs)-x+105,h=Math.max(...ys)-y+96
   let art=''
   const oldPins=pins,oldLabels=labelPlan
   try{
    pins=pos;labelPlan=new Map()
    art=paths.map(t=>paintWire(t,'sch',true)).join('')+visible.map(t=>paintPart(t,'sch',true)).join('')
   }finally{pins=oldPins;labelPlan=oldLabels}
   for(const t of list)for(const k of t.groups.get(active)){
    const p=pos[k],c=t.id===focus?'#c8472d':'#1b6692'
    art+=dot(p.x,p.y,6,'none','stroke="'+c+'" stroke-width="2"')+label(p.x,p.y-12,t.title.slice(0,15),12,c)
   }
   $('#paper13').innerHTML=`<svg class="pcb10" style="background:#f5f7f8" viewBox="${x} ${y} ${w} ${h}">${art}</svg>`
   const ports=$('#ports13'),groups=entryNet?[...entryNet.groups]:[]
   ports.innerHTML=groups.map(([name,ids],i)=>`<div><div><b>${esc(name)}</b><p>${esc(ids.join('　'))}</p></div><button data-port13="${i}">${name===active?'当前页':'到此页'}</button></div>`).join('')
   for(const el of ports.querySelectorAll('[data-port13]'))el.onclick=()=>{active=groups[+el.dataset.port13][0];render()}
   msg.textContent=pages.length+' 张图纸　·　'+visible.length+' 个元件　·　'+list.length+' 个跨页网'+(entryNet?.conflict?'　源标签不一致，请核对':'')
  }
  net.onchange=()=>{focus=net.value;render()}
  $('#move13').onclick=()=>{
   const title=$('#sheetName13').value.trim(),ids=new Set(Array.from(pick.selectedOptions,o=>o.value))
   if(!title||!ids.size){msg.textContent='请选择元件并输入目标图纸名。';return}
   for(const p of trial.parts)if(ids.has(p.id))p.sheet13=title
   active=title;render()
  }
  $('#rename13').onclick=()=>{
   const name=$('#tag13').value.trim(),s=index(trial),n=s.nets.find(t=>t.id===focus)
   for(const k of [...n.groups.values()].flat()){
    const [id,i]=k.split(':'),p=s.parts.get(id)
    if(!p.names13)p.names13=Array(p.pins.length).fill('')
    p.names13[+i]=name
   }
   render()
  }
  function finish(jump){
   if(project!==q)return
   commit(()=>{project=trial})
   $('#modal').close()
   if(jump&&entry){
    const t=pos[entry]
    choose(entry.split(':')[0]);focusNet=analysis.pinNet[entry];cx=t.x;cy=t.y;hasFit=false;scale=Math.max(1,scale);draw()
   }
  }
  $('#jump13').onclick=()=>finish(true);$('#apply11').onclick=()=>finish(false)
  render()
 }
 return {index,open}
})()
