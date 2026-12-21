const Integrity=(()=>{
 'use strict'
 const F=Fixture,limit=F.valid
 const line=(a,b)=>({a,b})
 const sum=points=>Math.abs(points.reduce((s,a,i)=>{
  const b=points[(i+1)%points.length];return s+a.x*b.y-a.y*b.x
 },0))/2
 function band(b,v){
  const {w,h}=F.dims(b)
  limit(v.layer,'参考面层号',0,1,true)
  limit(v.axis,'方向',0,1,true)
  limit(v.width,'分割带宽度',.001,v.axis?h:w)
  limit(v.at,'分割中心',v.width/2,(v.axis?h:w)-v.width/2)
  return v.axis?{x:0,y:h-v.at-v.width/2,w,h:v.width}:{x:v.at-v.width/2,y:0,w:v.width,h}
 }
 function split(q,pins,v){
  const area=band(q.board,v),hits=[]
  for(const t of q.wires){
   if(t.unrouted||t.implicit||(t.layer||0)===v.layer)continue
   const path=Copper.points(t,pins).map(p=>F.point(q.board,p))
   const value=p=>v.axis?F.dims(q.board).h-p.y:p.x
   const lo=v.at-v.width/2,hi=v.at+v.width/2
   let a=Infinity,b=-Infinity
   for(const p of path){a=Math.min(a,value(p));b=Math.max(b,value(p))}
   if(a-.1778<=hi&&b+.1778>=lo)hits.push({id:t.id,cross:a<lo&&b>hi})
  }
  return {area,hits}
 }
 function loop(q,pins,lead,ret){
  const wire=id=>{
   const w=q.wires.find(t=>t.id===id&&!t.unrouted&&!t.implicit)
   if(!w)throw Error('请选择两条已布走线。')
   return Copper.clean(Copper.points(w,pins)).map(p=>F.point(q.board,p))
  }
  const a=wire(lead),b=wire(ret)
  if(lead===ret||a.length<2||b.length<2)throw Error('需要两条不同的走线。')
  if(a.length+b.length>1024)throw Error('回路折点过多。')
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
  if(d(a[0],b[0])+d(a.at(-1),b.at(-1))<d(a[0],b.at(-1))+d(a.at(-1),b[0]))b.reverse()
  const bridges=[line(a.at(-1),b[0]),line(b.at(-1),a[0])]
  const pts=[...a,...b].filter((p,i,l)=>!i||d(p,l[i-1])>1e-7)
  if(d(pts[0],pts.at(-1))<1e-7)pts.pop()
  const edges=pts.map((p,i)=>line(p,pts[(i+1)%pts.length]))
  for(let i=0;i<edges.length;i++)for(let j=i+2;j<edges.length;j++){
   if(!i&&j===edges.length-1)continue
   if(Engine.intersects(edges[i],edges[j],.0002))throw Error('投影回路交叉或重叠，请更换走线。')
  }
  const area=sum(pts)
  if(area<.000001)throw Error('无法围成投影面积。')
  return {area,pts,bridges,lead,ret}
 }
 function flex(t,r,allow,angle){
  limit(t,'总厚度',.001,50);limit(r,'内弯半径',0,5000);limit(allow,'允许应变百分数',.001,100);limit(angle,'弯角',.1,180)
  const neutral=r+t/2,arc=neutral*angle*Math.PI/180,strain=t*50/neutral
  return {strain,min:t*50/allow-t/2,arc,pass:strain<=allow+1e-9}
 }
 function alerts(q,pins){
  if(!q.board.split12)return []
  return split(q,pins,q.board.split12).hits.map(t=>({id:t.id,level:'warning',message:t.id+(t.cross?' 跨过':' 接近')+'对层参考面分割带。'}))
 }
 function open(tab='split'){
  if(view!=='pcb')changeView('pcb')
  const q=project,ctx=Copper.context(q),b=q.board,{w,h}=F.dims(b),pins=ctx.pins
  const v=b.split12||{at:+(w/2).toFixed(5),axis:0,layer:1,width:.5}
  const pool=q.wires.filter(t=>!t.unrouted)
  const ref=pool.find(t=>t.id===selected)||pool[0],peer=pool.find(t=>t!==ref)
  const opts=p=>pool.map(t=>`<option value="${t.id}" ${t===p?'selected':''}>${t.id}　${esc(t.a)} → ${esc(t.b)}</option>`).join('')
  const field=(k,t,n)=>`<label>${t}<input type="number" step="any" id="i-${k}" value="${n}"></label>`
  modal('PCB　/　走线与结构分析',`<div id="panel10" class="instrument"><div id="tool11">
  <div id="tabs10"><button data-int12="split">跨分割检查</button><button data-int12="loop">环路面积</button><button data-int12="flex">柔性弯折</button></div>
  <div class="split10"><div id="left10">
  <section data-page12="split">
   <label>参考面<select id="i-layer"><option value="1">底层 · 检查顶层信号</option><option value="0">顶层 · 检查底层信号</option></select></label>
   <label>分割方向<select id="i-axis"><option value="0">纵向 · 距左边</option><option value="1">横向 · 距下边</option></select></label>
   ${field('at','中心距离 / mm',v.at)}${field('width','分割带宽 / mm',v.width)}
   <p>以手工标记的贯通分割带检查对层铜线。保存后在 PCB 问题列表持续提醒。</p>
  </section>
  <section data-page12="loop">
   <label>去程<select id="i-lead">${opts(ref)}</select></label><label>回程<select id="i-ret">${opts(peer)}</select></label>
   <p>选择开关电流的两条路径。黄色虚线为自动配对的端点连线，代表假定的器件内通路。比较二维投影，未计算寄生电感。</p>
  </section>
  <section data-page12="flex">
  ${field('t','板厚 / mm',.15)}${field('r','内弯半径 / mm',3)}${field('allow','自定允许应变 / %',1)}${field('angle','弯角 / °',90)}
  <p>均匀板厚、中性面在中间的几何估算。示例参数需按材料和弯折次数核对。</p>
  </section>
  </div><div id="right10"><div id="chart12"></div><div id="result12"></div></div></div>
  <div class="bottom10"><span id="notice11" role="status"></span><button id="clear12">清除</button><button class="primary" id="apply11">保存</button></div>
  </div></div>`)
  const input=k=>$('#i-'+k),val=k=>input(k).valueAsNumber
  const apply=$('#apply11'),clear=$('#clear12'),status=$('#notice11'),chart=$('#chart12'),result=$('#result12')
  input('layer').value=v.layer;input('axis').value=v.axis
  let next=null
  function render(){
   next=null;apply.disabled=true;chart.textContent=result.textContent=status.textContent=''
   for(const e of document.querySelectorAll('[data-int12]'))e.classList.toggle('on',tab===e.dataset.int12)
   for(const e of document.querySelectorAll('[data-page12]'))e.hidden=tab!==e.dataset.page12
   clear.hidden=apply.hidden=tab==='flex'
   clear.disabled=tab==='loop'?!b.loop12:!b.split12
   apply.textContent=tab==='loop'?'记录为基线':'保存分割带'
   try{
    if(tab==='flex'){
     const t=val('t'),r=val('r'),angle=val('angle'),f=flex(t,r,val('allow'),angle)
     const outer=r+t,pad=outer*.15,pathAt=(radius,c,width)=>{
      const z=angle*Math.PI/180
      return path('M0 '+(-radius)+'A'+radius+' '+radius+' 0 0 1 '+radius*Math.sin(z)+' '+(-radius*Math.cos(z)),c,width)
     }
     const box=outer+pad
     chart.innerHTML=`<svg class="pcb10" viewBox="${-box} ${-box} ${2*box} ${2*box}">${pathAt(r+t/2,'#527d93',t)}${pathAt(outer,f.pass?'#5cdbc2':'#ff8267',outer*.01)}${dot(0,0,outer*.018,'#faf2da')}${path('M0 0V'+(-r),'#e9bd67',outer*.008)}${label(0,outer*.24,'R '+r,outer*.1,'#f0d28d')}</svg>`
     result.textContent='外表面应变 '+f.strain.toFixed(3)+' %　·　最小内弯半径 '+f.min.toFixed(3)+' mm　·　中性面弧长 '+f.arc.toFixed(3)+' mm'
     status.textContent=f.pass?'估算未超出所设上限':'超过所设应变上限，请增大内弯半径。'
     return
    }
    let art=rect(0,0,w,h,0,'#142e39','stroke="#c4a76a" stroke-width=".17"'),ids=[]
    if(tab==='split'){
     const split12={at:val('at'),width:val('width'),layer:+input('layer').value,axis:+input('axis').value}
     const {area:a,hits}=split(ctx.c,pins,split12)
     art+=rect(a.x,a.y,a.w,a.h,0,'#c98957','fill-opacity=".5"')
     ids=hits.map(t=>t.id)
     result.innerHTML=hits.slice(0,60).map(t=>`<button data-track12="${t.id}">${t.id}　${t.cross?'跨分割':'接近或进入'}</button>`).join('')
     for(const e of result.querySelectorAll('button'))e.onclick=()=>{$('#modal').close();choose(e.dataset.track12)}
     status.textContent='跨分割 '+hits.filter(t=>t.cross).length+' 条　·　接近或进入 '+hits.filter(t=>!t.cross).length+' 条'
     next={...b,split12}
    }else{
     const z=loop(ctx.c,pins,input('lead').value,input('ret').value)
     ids=[z.lead,z.ret]
     art+=`<polygon points="${z.pts.map(p=>p.x+','+p.y).join(' ')}" fill="#45cdb2" opacity=".32"/>`
     for(const {a,b} of z.bridges)art+=path(curve([a,b],0),'#ffda7d',.35,'stroke-dasharray=".6 .5"')
     const prior=b.loop12
     result.textContent='投影面积 '+z.area.toFixed(3)+' mm²'+(prior?'　·　基线 '+prior.lead+' / '+prior.ret+'　'+prior.area.toFixed(3)+' mm²　·　变化 '+((z.area/prior.area-1)*100).toFixed(2)+'%':'')
     next={...b,loop12:{lead:z.lead,ret:z.ret,area:z.area}}
     status.textContent='更换走线或移动折点后，可与所存基线对照。'
    }
    const focus=new Set(ids)
    for(const t of ctx.c.wires.filter(t=>!t.implicit&&!t.unrouted).sort((a,b)=>Number(focus.has(a.id))-Number(focus.has(b.id)))){
     const pts=Copper.points(t,pins).map(p=>F.point(b,p))
     art+=path(curve(pts,0),focus.has(t.id)?'#ff8369':'#527389',.3556)
    }
    for(const p of Object.values(pins)){const a=F.point(b,p);art+=dot(a.x,a.y,.76,'#d4ac6d')}
    chart.innerHTML=`<svg class="pcb10" viewBox="-2 -2 ${w+4} ${h+4}">${art}</svg>`
    apply.disabled=false
   }catch(e){status.textContent=e.message}
  }
  function finish(board){if(q!==project||!board)return;commit(()=>{project.board=board});$('#modal').close()}
  apply.onclick=()=>finish(next)
  clear.onclick=()=>{const copy={...b};delete copy[tab==='loop'?'loop12':'split12'];finish(copy)}
  for(const t of document.querySelectorAll('[data-int12]'))t.onclick=()=>{tab=t.dataset.int12;render()}
  $('#left10').oninput=render;render()
 }
 return {open,alerts,split,loop,band,flex}
})()
