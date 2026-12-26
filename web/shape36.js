const Shape36=(()=>{
 'use strict'
 const P=Profile36
 function resolve(q,a){
  const {w,h}=P.size(q.board)
  if(a.rings!==undefined&&(a.kind!==undefined||a.width!==undefined||a.height!==undefined||a.radius!==undefined))throw Error('自定义顶点与预设尺寸不可混用')
  if(!a.kind&&a.radius!==undefined)throw Error('请指定圆角或圆环')
  const b=a.rings!==undefined?P.make(q.board,a.rings):a.kind?P.make(q.board,P.preset(a.kind,a.width??w,a.height??h,a.radius??5)):
    a.width!==undefined||a.height!==undefined?P.scale(q.board,a.width??w,a.height??h):q.board
  return P.plan(q,b)
 }
 function apply(board){
  const result=P.plan(project,board)
  if(board.profile36&&JSON.stringify(board.profile36)===JSON.stringify(P.preset('rect',result.w,result.h))){
   board={...board};delete board.profile36
  }
  commit(()=>{project.board=board;selected='';cancelWire();running=false})
  changeView('pcb')
  show('已应用板形 · '+result.cutouts+' 处内铣槽 · '+result.issues.length+' 项检查提示')
 }
 function open(imported){
  if(project.eda)throw Error('请先将带外部封装的底图转换为可编辑工程')
  const original=project,base=project.board
  const b=imported?P.make(base,imported.rings):base
  const presets={current:'当前轮廓',rect:'矩形',round:'圆角矩形',ellipse:'圆 / 椭圆',ring:'圆环',hex:'六边形',l:'L 形',u:'U 形',slot:'中央开槽'}
  const number=(name,id,val)=>'<label>'+name+'<input id="'+id+'" type="number" value="'+val+'" step="any" min="0.01" max="2000"></label>'
  const toText=rs=>rs.map(r=>r.map(p=>p.join(', ')).join('\n')).join('\n\n')
  const read=()=>$('#pts36').value.trim().split(/\n[ \t]*\n+/).map(block=>block.split(/\n/).map(line=>line.trim().split(/[,，\s]+/).map(x=>x===''?NaN:Number(x))))
  modal('板形与铣槽 · mm','<section id="shape36" class="work36"><div class="controls36"><label>板框预设<select id="kind36">'+Object.entries(presets).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label>'+
  '<div class="fields36">'+number('宽','width36',P.size(b).w)+number('高','height36',P.size(b).h)+'</div>'+
  '<div id="rad36" hidden>'+number('圆角半径 / 环宽','radius36',5)+'</div>'+
  '<div class="pair36"><button id="scale36">应用尺寸</button><button id="undo36">退一步</button></div>'+
  '<details id="detail36" '+(innerWidth>760?'open':'')+'><summary>编辑顶点坐标</summary><label>X, Y · 空行分隔各圈<textarea id="pts36" spellcheck="false" rows="7"></textarea></label></details>'+
  '<div class="pair36"><button id="add36">新增铣槽</button><button id="clear36">恢复原形</button></div>'+
  '<p class="help36">左上为原点，向右、向下为正。拖动圆点改形，点边上的菱形插入顶点。也可以直接改坐标。导入请用“打开”选择 DXF 或 SVG。</p></div>'+
  '<div class="view36"><svg id="plot36" aria-label="板形、内铣槽与焊盘预览" role="img"></svg><div id="stats36"></div><div id="check36" role="status"></div>'+
  '<p>曲线按折线处理。应用只改板框，元件和走线留在原位。检查仅覆盖编辑器的焊盘及线段。</p>'+
  '<div class="actions36"><button id="svg36">导出 SVG</button><button id="dxf36">导出 DXF</button><button id="use36" class="primary">应用到 PCB</button></div></div></section>')
  const el=k=>$('#'+k+'36'),plot=el('plot'),pts=el('pts'),kind=el('kind'),msg=el('check')
  const h=[],save=()=>{if(h.at(-1)!==pts.value){h.push(pts.value);if(h.length>20)h.shift()}}
  let valid=null,drag=null
  function invalidate(e){
   valid=null;msg.textContent=e.message||String(e);msg.dataset.error='1'
   for(const k of ['svg','dxf','use'])el(k).disabled=true
   plot.style.opacity='.4';el('stats').textContent='当前输入无效，保留上一次预览'
  }
  function refresh(keepView=false){
   try{
    const rs=read()
    if(pts.value.length>80000)throw Error('坐标输入过长')
    const board=P.make(base,rs)
    const m=P.plan(project,board)
    valid=board
    for(const k of ['svg','dxf','use'])el(k).disabled=false
    el('undo').disabled=!h.length
    plot.style.opacity='1'
    const u=Math.max(m.w,m.h*1.55)/610
    if(!keepView)plot.setAttribute('viewBox',[-u*20,-u*20,m.w+u*40,m.h+u*40].join(' '))
    let svg='<path d="'+P.path(board.profile36)+'" fill-rule="evenodd" stroke="#6adfde" fill="#0c5a52" stroke-width="'+u*1.45+'"/>'
    const test=P.test(board),positions=pinPositions(project,'pcb')
    for(const w of conductive(project).wires.slice(0,1500)){
     const points=[positions[w.a],...w.pcb,positions[w.b]]
     if(!points.every(Boolean))continue
     const coords=points.map(p=>[(p.x-board.x)*.254,(p.y-board.y)*.254])
     const air=w.unrouted||w.implicit
     const bad=!air&&points.some((p,i)=>i&&!test.segment(points[i-1],p))
     svg+='<path d="M'+coords.map(p=>p.join(',')).join('L')+'" fill="none" stroke="'+(bad?'#ff725b':air?'#91a5b0':w.layer?'#83baff':'#ffd09e')+'" stroke-width="'+Math.max(.35,u*1.5)+'" '+(air?'stroke-dasharray="1.5 1"':'')+'/>'
    }
    for(const p of Object.values(positions).slice(0,1500)){
     const x=(p.x-board.x)*.254,y=(p.y-board.y)*.254
     svg+='<circle cx="'+x+'" cy="'+y+'" r=".86" fill="'+(test.segment(p)?'#e5c67a':'#fb7050')+'"/>'
    }
    if(m.vertices<=96){
     for(const [j,r] of board.profile36.entries())for(const [i,[[x,y],[X,Y]]] of P.pairs(r).entries()){
      const dx=(x+X)/2,dy=(y+Y)/2
      svg+='<path data-add="'+j+','+i+'" transform="translate('+dx+' '+dy+') scale('+u+')" fill="#b2d3dd" stroke="transparent" stroke-width="12" d="M0,-4L4,0L0,4L-4,0Z"/>'
     }
     for(const [j,r] of board.profile36.entries())for(const [i,[x,y]] of r.entries())svg+='<circle data-pt="'+j+','+i+'" cx="'+x+'" cy="'+y+'" r="'+u*5+'" fill="#fff" stroke="transparent" stroke-width="'+u*14+'"/>'
    }
    plot.innerHTML=svg
    el('stats').textContent=m.w.toFixed(2)+' × '+m.h.toFixed(2)+' mm　·　'+m.area.toFixed(2)+' mm²　·　边长合计 '+m.perimeter.toFixed(2)+' mm　·　'+m.cutouts+' 槽'
    msg.dataset.error=m.issues.length?'1':'0'
    msg.textContent=(imported?'导入忽略 '+imported.ignored+' 个非板框实体。':'')+(m.issues.length?m.issues.length+' 项检查提示　'+m.issues[0].id+' '+m.issues[0].message:'未检出焊盘或走线冲突')+'　'+m.unrouted+' 条飞线'+(m.vertices>96?'　密集轮廓请改左侧坐标':'')
    if(!keepView){el('width').value=m.w;el('height').value=m.h}
   }catch(e){invalidate(e)}
  }
  function set(rs,remember=true){
   if(remember)save()
   pts.value=toText(rs);refresh()
  }
  function resize(){
   try{
    const w=el('width').valueAsNumber,h=el('height').valueAsNumber,r=el('radius').valueAsNumber
    el('rad').hidden=!['round','ring'].includes(kind.value)
    set(kind.value==='current'?P.scale(P.make(base,read()),w,h).profile36:P.preset(kind.value,w,h,r))
   }catch(e){invalidate(e)}
  }
  kind.onchange=resize
  el('scale').onclick=resize
  for(const n of ['width','height','radius'])el(n).onchange=resize
  pts.onfocus=save
  pts.oninput=()=>{kind.value='current';el('rad').hidden=true;refresh()}
  el('undo').onclick=()=>{if(h.length){pts.value=h.pop();pts.oninput()}}
  el('clear').onclick=()=>{kind.value='current';el('rad').hidden=true;set(P.loops(b))}
  el('add').onclick=()=>{
   if(!valid)return
   const {w,h}=P.size(valid)
   const x=+((w*.44).toFixed(3)),y=+((h*.44).toFixed(3))
   set([...valid.profile36,[[x,y],[w-x,y],[w-x,h-y],[x,h-y]]])
   kind.value='current';el('rad').hidden=true
  }
  plot.onpointerdown=e=>{
   if(!valid||drag||!e.isPrimary||e.button!==0)return
   const hit=e.target.dataset.pt||e.target.dataset.add
   if(!hit)return
   const [j,i]=hit.split(',').map(Number),rs=structuredClone(valid.profile36)
   save();kind.value='current';el('rad').hidden=true
   if(e.target.dataset.add){
    const a=rs[j][i],z=rs[j][(i+1)%rs[j].length]
    rs[j].splice(i+1,0,[(a[0]+z[0])/2,(a[1]+z[1])/2]);set(rs,false);return
   }
   drag={j,i,rs,id:e.pointerId,old:pts.value}
   plot.setPointerCapture(e.pointerId)
  }
  plot.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId)return
   const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(plot.getScreenCTM().inverse())
   drag.rs[drag.j][drag.i]=[p.x,p.y].map(v=>Math.round(v*10)/10)
   pts.value=toText(drag.rs);refresh(true)
  }
  plot.onpointerup=plot.onpointercancel=plot.onlostpointercapture=e=>{
   if(!drag||drag.id!==e.pointerId)return
   if(!valid||e.type!=='pointerup')pts.value=drag.old
   else pts.value=toText(valid.profile36)
   drag=null;refresh()
  }
  for(const fmt of ['dxf','svg'])el(fmt).onclick=async()=>{
   try{
    if(!valid)return
    const s=fmt==='dxf'?Fixture.drawing(valid):P.svg(valid)
    await saveFile('TraceGarden-outline.'+fmt,new Blob([s],{type:fmt==='dxf'?'application/dxf':'image/svg+xml'}))
   }catch(e){msg.textContent=e.message}
  }
  el('use').onclick=()=>{
   if(!valid||original!==project)return
   try{apply(valid);$('#modal').close()}catch(e){invalidate(e)}
  }
  set(P.loops(b),false)
 }
 return {open,resolve,apply}
})()
