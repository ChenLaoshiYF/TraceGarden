// Compare primitives in mm with the lower-left datum used by CAM. No automatic alignment.
const Film=(()=>{
 'use strict'
 const roles={gtl:'顶层铜',gbl:'底层铜',gts:'顶层阻焊开窗',gbs:'底层阻焊开窗',gko:'板框',drl:'电气钻孔',npth:'安装孔',gto:'顶层丝印',gbo:'底层丝印',gtp:'顶层钢网',gbp:'底层钢网'}
 const defaults={'-npth.drl':'npth','-f_cu.gbr':'gtl','-b_cu.gbr':'gbl','-edge_cuts.gbr':'gko','-f_silkscreen.gbr':'gto','-b_silkscreen.gbr':'gbo','-f_paste.gbr':'gtp','-b_paste.gbr':'gbp','-f_mask.gbr':'gts','-b_mask.gbr':'gbs','.gm1':'gko'}
 const ext=name=>name.toLowerCase().split('.').at(-1)
 const number=n=>Math.round(n*1e6)
 const unit=p=>({x:p.x*.254,y:p.y*.254})
 const plane=(b,p)=>({x:(p.x-b.x)*.254,y:(p.y-b.y-b.h)*.254})
 const pt=p=>number(p.x)+':'+number(p.y)
 function role(name,custom={}){
  const key=name.toLowerCase()
  const matched=o=>Object.keys(o).filter(end=>end&&key.endsWith(end)&&Object.hasOwn(roles,o[end])).sort((a,b)=>b.length-a.length)[0]
  const a=matched(custom),b=matched(defaults)
  return a?custom[a]:b?defaults[b]:Object.hasOwn(roles,ext(name))?ext(name):''
 }
 function circle(p,w,id=''){return {kind:'round',points:[p],w,h:w,id}}
 function line(a,b,w,id=''){return {kind:'line',points:[a,b],w,h:w,id}}
 function expected(q,layer,drill=1){
  const b=q.board,pins=pinPositions(q,'pcb'),{w,h}=Fixture.dims(b)
  if(layer==='npth')return Fixture.holes(b).map(t=>circle({x:t.x,y:t.y-h},2*t.r,t.id))
  if(layer==='gko'){
   const vs=[{x:0,y:0},{x:w,y:0},{x:w,y:-h},{x:0,y:-h}]
   return vs.map((v,i)=>line(v,vs[(i+1)%4],.1,'板框 '+(i+1)))
  }
  const diameter=layer==='drl'?drill:['gts','gbs'].includes(layer)?1.8272:1.7272
  const out=Object.entries(pins).map(([k,v])=>circle(plane(b,v),diameter,k))
  if(layer==='gtl'||layer==='gbl'){
   const side=layer==='gbl'?1:0
   for(const t of q.wires){
    if(t.implicit||t.unrouted||(t.layer||0)!==side)continue
    const pts=Copper.points(t,pins).map(p=>plane(b,p))
    for(let i=1;i<pts.length;i++)if(pt(pts[i])!==pt(pts[i-1]))out.push(line(pts[i-1],pts[i],.3556,t.id))
   }
  }
  return out
 }
 async function parse(text,layer){
  if(!Object.hasOwn(roles,layer))throw Error('请先指定图层。')
  const suffix=layer==='npth'?'drl':['gtp','gbp'].includes(layer)?'gbr':layer
  const {project,approximations}=await Formats.read(new File([text],'check.'+suffix))
  if(/(?:^|[*%])\s*G0?[23](?=[XYIJD*])/im.test(text))throw Error('请先将圆弧展平为直线。')
  if(approximations.length)throw Error('制造图存在简化。'+approximations[0])
  return project.eda.images.map(z=>{
   if(!z.dark||z.hole||z.kind==='region'||(z.kind==='line'&&z.points.length!==2))throw Error('仅支持正绘直线与实心闪光。区域、弧段、减铜和带孔光圈请先展平。')
   return {kind:z.kind==='drill'?'round':z.kind,points:z.points.map(unit),w:z.w*.254,h:z.h*.254}
  })
 }
 function signature(z){
  return [z.kind,number(z.w),number(z.h),...z.points.map(pt).sort()].join('/')
 }
 function difference(target,actual){
  const map=new Map(),matching=[],extra=[]
  for(const item of target){
   const k=signature(item)
   if(!map.has(k))map.set(k,[])
   map.get(k).push(item)
  }
  for(const z of actual){
   const found=map.get(signature(z))?.pop()
   if(found)matching.push(found)
   else extra.push(z)
  }
  return {matching,extra,missing:Array.from(map.values()).flat()}
 }
 function overlaps(pad,k,d){
  const p=pad.points[0],a=k.points[0],b=k.points[1]||a,clear=pad.w/2+d
  if(k.kind==='rect'){
   const x=Math.max(0,Math.abs(p.x-a.x)-k.w/2),y=Math.max(0,Math.abs(p.y-a.y)-k.h/2)
   return Math.hypot(x,y)<clear-1e-8
  }
  if(k.kind==='oval'){
   const x=Math.max(k.w-k.h,0)/2,y=Math.max(k.h-k.w,0)/2
   return Engine.intersects({a:p,b:p},{a:{x:a.x-x,y:a.y-y},b:{x:a.x+x,y:a.y+y}},clear+Math.min(k.w,k.h)/2)
  }
  return Engine.intersects({a:p,b:p},{a,b},clear+k.w/2)
 }
 function silk(pads,actual,d){
  Fixture.valid(d,'丝印与焊盘间距',0,5)
  if(actual.length*pads.length>2000000)throw Error('请按区域检查丝印。')
  const extra=[],matching=[],missing=new Set()
  for(const a of actual){
   const conflicts=pads.filter(p=>overlaps(p,a,d))
   if(conflicts.length){for(const p of conflicts)missing.add(p);extra.push(a)}
   else matching.push(a)
  }
  return {matching,extra,missing:[...missing]}
 }
 function ratio(a,thickness){
  const {w,h,kind}=a
  if(kind==='line')throw Error('钢网仅检查圆形、矩形或长圆闪光，请将绘制线条转换为开口。')
  const d=Math.min(w,h),l=Math.abs(w-h)
  const area=kind==='rect'?w*h:d*l+Math.PI*d*d/4
  const perimeter=kind==='rect'?2*(w+h):Math.PI*d+2*l
  return area/(perimeter*thickness)
 }
 function stencil(actual,thickness,min){
  Fixture.valid(thickness,'钢网厚度',.001,3);Fixture.valid(min,'面积比阈值',.01,100)
  const extra=[],matching=[]
  for(const a of actual){
   const r=ratio(a,thickness)
   ;(r<min?extra:matching).push({...a,ratio:r})
  }
  return {matching,extra:extra.sort((a,b)=>a.ratio-b.ratio),missing:[]}
 }
 function inspect(q,role,images,params){
  const {dx,dy,drill,thickness,min,clear}=params
  Fixture.valid(dx,'水平对位',-5000,5000);Fixture.valid(dy,'垂直对位',-5000,5000)
  const list=images.map(a=>({...a,points:a.points.map(p=>({x:p.x+dx,y:p.y-dy}))}))
  const paste=['gtp','gbp'].includes(role),ink=['gto','gbo'].includes(role)
  if(paste)return {mode:'paste',...stencil(list,thickness,min)}
  const target=expected(q,role,drill)
  if(ink)return {mode:'silk',...silk(target,list,clear)}
  return {mode:'diff',...difference(target,list)}
 }
 return {roles,role,parse,expected,inspect,ratio}
})()
function filmEditor(start){
 if(project.eda)throw Error('请先选择原生设计稿。')
 if(view!=='pcb')changeView('pcb')
 const F=Film,c=conductive(project),saved=stored('mapping12',{}),templates=new Map()
 if(saved&&typeof saved==='object')for(const [s,v] of Object.entries(saved))if(s.length<=80&&Object.hasOwn(F.roles,v))templates.set(s,v)
 const options=Object.entries(F.roles).map(([v,l])=>`<option value="${v}">${l}</option>`).join('')
 const input=(id,l,value)=>`<label>${l}<input id="${id}12" type="number" step="any" value="${value}"></label>`
 modal('制造　/　制板文件比对',`<div class="instrument" id="panel10"><div id="tool11">
 <div class="split10"><div id="left10"><input type="file" hidden id="input12" multiple accept=".zip,.gbr,.gbl,.gtl,.gbs,.gts,.drl,.gko,.gm1,.gto,.gbo,.gtp,.gbp">
 <button class="wide primary" id="pick12">载入 Gerber、钻孔或 CAM ZIP</button>
 <label>制造文件<select id="layers12"></select></label><label>对应设计层<select id="type12"><option value="">指定图层</option>${options}</select></label>
 <details><summary>图层名映射模板</summary><label>文件名后缀<input id="suffix12" maxlength="80"></label>
 <button class="wide" id="map12">记住此后缀与对应层</button><div id="custom12"></div></details>
 <div class="pair11">${input('dx','对位 X →',0)}${input('dy','对位 Y ↑',0)}</div>
 <div id="drill12"><label>通孔直径<select id="bore12"><option value="1">1 mm · 通孔 CAM</option><option value=".8">0.8 mm · 几何预览</option></select></label></div>
 <div id="silk12">${input('space','丝印与焊盘净距',.1)}</div>
 <div id="paste12"><div class="pair11">${input('thick','钢网厚度',.12)}${input('limit','面积比下限',.66)}</div></div>
 <small>单位 mm　·　以板框左下角为原点<br>只对照当前层。检测值须按工厂工艺设置。</small>
 </div><div id="right10"><div id="film12"></div><div id="legend12"></div><div id="issues12"></div></div></div>
 <div class="bottom10"><span id="notice11" role="status"></span><button id="reset12">显示全部</button><button id="csv12">导出 CSV</button></div>
 </div></div>`)
 const field=k=>$('#'+k+'12'),v=k=>field(k).valueAsNumber,notice=$('#notice11'),layers=field('layers'),type=field('type'),art=field('film'),list=field('issues')
 let pool=[],images=[],selection=null,seq=0,rows=[],differences=[],batch=0
 const panel=$('#film12')
 const alive=()=>panel.isConnected&&$('#modal').open
 const busy=v=>{for(const el of [type,layers,field('pick'),field('suffix'),field('map'),...field('custom').children])el.disabled=v}
 const warn=e=>{if(e.name!=='AbortError')notice.textContent=e.message}
 function clear(){
  field('csv').disabled=field('reset').disabled=true;notice.textContent=''
  list.textContent=art.textContent=field('legend').textContent='';rows=[];differences=[]
 }
 function draw(result,focus=null){
  const {w,h}=Fixture.dims(c.board),all=[...result.matching,...result.extra,...result.missing]
  let l=0,t=-h,r=w,b=0
  for(const a of all)for(const p of a.points){
   l=Math.min(l,p.x-a.w/2);r=Math.max(r,p.x+a.w/2);t=Math.min(t,p.y-a.h/2);b=Math.max(b,p.y+a.h/2)
  }
  if(focus){
   const a=focus.points[0],z=focus.points.at(-1)
   l=Math.min(a.x,z.x)-4;r=Math.max(a.x,z.x)+4;t=Math.min(a.y,z.y)-4;b=Math.max(a.y,z.y)+4
  }
  function shape(a,color){
   const p=a.points[0],z=a.points.at(-1)
   if(a.kind==='line')return `<line x1="${p.x}" y1="${p.y}" x2="${z.x}" y2="${z.y}" stroke="${color}" stroke-width="${a.w}" stroke-linecap="round"/>`
   return rect(p.x-a.w/2,p.y-a.h/2,a.w,a.h,a.kind==='rect'?0:Math.min(a.h,a.w)/2,color)
  }
  const pad=Math.max(.4,Math.max(r-l,b-t)*.05)
  art.innerHTML=`<svg class="pcb10" viewBox="${l-pad} ${t-pad} ${r-l+2*pad} ${b-t+2*pad}">${rect(0,-h,w,h,0,'#172e3c','stroke="#93a4b6" stroke-width=".12"')}${result.matching.map(a=>shape(a,'#638493')).join('')}<g opacity=".77">${result.missing.map(a=>shape(a,'#fac657')).join('')}${result.extra.map(a=>shape(a,'#ff594b')).join('')}</g>${focus?dot(focus.points[0].x,focus.points[0].y,1.5,'none','stroke="#fff" stroke-width=".12"'):''}</svg>`
 }
 function update(){
  clear()
  if(!images.length)return
  try{
   const params={dx:v('dx'),dy:v('dy'),drill:+field('bore').value,thickness:v('thick'),min:v('limit'),clear:v('space')}
   const result=F.inspect(c,type.value,images,params)
   const {mode,extra,missing,matching}=result
   const names=mode==='diff'?['多出','缺少','相符']:mode==='silk'?['干涉丝印','涉及焊盘','其他丝印']:['低于阈值','','通过']
   draw(result)
   field('legend').innerHTML=[extra,missing,matching].map((arr,i)=>names[i]?`<span>${names[i]} ${arr.length}</span>`:'').join('')
   differences=[...extra,...missing]
   rows=[['文件','图层','结果','位号或线号','图元','X_mm','Y_mm','宽_mm','长_mm','面积比','对位X_mm','对位Y_mm']]
   const append=(arr,kind)=>{
    for(const a of arr)rows.push([selection.name,type.value,kind,a.id||'',a.kind,a.points[0].x.toFixed(6),(-a.points[0].y).toFixed(6),a.w.toFixed(6),a.h.toFixed(6),a.ratio?.toFixed(4)||'',params.dx,params.dy])
   }
   append(extra,names[0]);append(missing,names[1]);append(matching,names[2])
   list.innerHTML=rows.slice(1,1+Math.min(differences.length,50)).map((a,i)=>`<button class="wide" data-find12="${i}">${a[2]}　${esc(a[3])}　X ${(+a[5]).toFixed(3)}　Y ${(+a[6]).toFixed(3)}　${a[9]}</button>`).join('')
   for(const btn of list.querySelectorAll('button'))btn.onclick=()=>draw(result,differences[+btn.dataset.find12])
   field('reset').onclick=()=>draw(result)
   field('reset').disabled=field('csv').disabled=false
   notice.textContent=mode==='diff'?'按单个图元核对至 0.000001 mm。分段变化也计入差异。':mode==='silk'?'按本工程圆形焊盘筛查正绘丝印。':'面积比为开口面积除以孔壁面积。阈值由用户指定。'
  }catch(e){warn(e)}
 }
 async function parse(){
  clear();images=[]
  const id=++seq,k=type.value
  field('drill').hidden=k!=='drl';field('paste').hidden=!['gtp','gbp'].includes(k);field('silk').hidden=!['gto','gbo'].includes(k)
  if(!selection||!k){notice.textContent=selection?'请指定该文件的图层。':'载入文件进行单层复核。';return}
  try{
   const out=await F.parse(selection.text,k)
   if(id!==seq||!alive())return
   images=out;update()
  }catch(e){if(id===seq&&alive())warn(e)}
 }
 function select(){
  selection=pool[layers.selectedIndex]
  const name=selection?.name.toLowerCase()||''
  type.value=F.role(name,Object.fromEntries(templates))
  const match=name.match(/(-[^.-]+\.gbr|\.[^.]+)$/)
  field('suffix').value=match?.[0]||''
  return parse()
 }
 async function add(files){
  if(!files?.length||!files[0]||!alive())return
  const ticket=++batch
  ++seq;pool=[];images=[];selection=null;layers.innerHTML='';type.value=''
  clear();busy(true);notice.textContent='正在读取制造图…'
  try{
   if(files.length>128||Array.from(files).reduce((n,f)=>n+(f?.size||0),0)>24*1024*1024)throw Error('请选择合计不超过 24 MiB 的 128 份以内图层。')
   const next=[]
   for(const f of files){
    if(!f)return
    if(next.length>128||next.reduce((n,a)=>n+a.text.length,0)>24*1024*1024)throw Error('批量输入过大。')
    if(f.size>16*1024*1024)throw Error('请选择 16 MiB 内的文件。')
    if(f.name.toLowerCase().endsWith('.zip'))next.push(...await Fritzing.films(f))
    else next.push({name:f.name,text:await f.text()})
   }
   if(!next.length||next.length>128||next.reduce((n,a)=>n+a.text.length,0)>24*1024*1024)throw Error('请提供 1 至 128 个制造图层，总计不超过 24 MiB。')
   if(ticket!==batch||!alive())return
   pool=next
   layers.innerHTML=pool.map((a,i)=>`<option value="${i}">${esc(a.name)}</option>`).join('')
   field('dx').value=field('dy').value='0';await select()
  }catch(e){
   if(ticket!==batch||!alive())return
   clear();++seq;pool=[];images=[];selection=null;layers.innerHTML='';warn(e)
  }finally{if(ticket===batch&&alive())busy(false)}
 }
 function mapping(){
  field('custom').innerHTML=Array.from(templates).map(([s,k],i)=>`<button data-delete12="${i}" class="wide">×　${esc(s)}　→　${F.roles[k]}</button>`).join('')
  for(const btn of field('custom').querySelectorAll('button'))btn.onclick=()=>{
   templates.delete(Array.from(templates.keys())[+btn.dataset.delete12]);saveMap()
  }
 }
 function saveMap(){storeLocal('mapping12',Object.fromEntries(templates));mapping();select()}
 field('map').onclick=()=>{
  const s=field('suffix').value.trim().toLowerCase()
  if(!selection||!selection.name.toLowerCase().endsWith(s)||!s||!type.value||templates.size>=80&&!templates.has(s)){notice.textContent='请指定当前文件的后缀和目标层。模板最多 80 条。';return}
  templates.set(s,type.value);saveMap()
 }
 layers.onchange=select;type.onchange=parse
 for(const k of ['dx','dy','bore','space','thick','limit'])field(k).oninput=update
 field('pick').onclick=async()=>{
  try{if(window.traceFiles)await add([await window.traceFiles.open()]);else field('input').click()}catch(e){warn(e)}
 }
 field('input').onchange=async e=>{await add(e.target.files);e.target.value=''}
 field('csv').onclick=()=>saveFile('CAM-check.csv',new Blob([csvText(rows)],{type:'text/csv'})).catch(warn)
 mapping();parse()
 if(start)return add([start])
}
