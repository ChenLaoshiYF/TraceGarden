// Desktop tool windows and context commands share the existing editor actions.
const Workspace=(()=>{
 'use strict'
 let pane='parts',popup='',term=''
 const groups={
  '文件':[['blank','新建工程','Ctrl N'],['open','打开 / 导入','Ctrl O'],['examples','示例工程'],['save','保存工程','Ctrl S'],['transfer','文件迁移'],['versions','个人元件库版本'],['legacy13','旧编号映射'],['watch13','物料关注与通知'],['letters','注释字体替换'],['merge','三方合并'],['sheets','跨页网络'],['export','导出']],
  '编辑':[['undo','撤销','Ctrl Z'],['redo','重做','Ctrl Y'],['rotate','旋转','R'],['copy','复制','Ctrl D'],['trash','删除','Del'],['boxSelect','框选子电路','B'],['modules','子电路库'],['inkSettings','批注图层','P']],
  '视图':[['fit','适合画布','0'],['actual','实际尺寸'],['mesh','显示网格'],['focus15','临时全屏画布','F8'],['pattern15','切换导线纹理'],['linked','交叉探查'],['toggleInspector','属性面板'],['style10','切换明暗主题'],...(window.traceFiles?.cast?[["cast13","只读投屏"]]:[])],
  '布线':[['benches','面包板规格与拼装'],['mcu14','单片机与开发板'],['drive14','GPIO 负载试算'],['firmware40','编译与烧录','Ctrl Shift B'],['serial40','串口监视器'],['wire','手动接线','W'],['flipRoute','切换转角','Space'],['repeatWire','连续接线'],['traces','差分对与间距','L'],['timing','等长补偿'],['via','过孔与换层'],['returns','回流与锐角'],['integrity','跨分割检查'],['loop12','开关环路面积'],['flex12','柔性板弯折'],['route','双层自动布线'],['routeReview38','预览双层走线与孔数'],['routeKeep38','保留铜线补齐飞线'],['routeNoVia38','自动布线 · 不加过孔'],['routePack38','重排元件并布线 · 保持板框'],['packReview38','预览重排 · 允许扩大矩形板框'],['fillTraces','快速补线 · 不换层'],['example10','双线布线练习'],['lesson38','过孔换层练习']],
  '分析':[['lesson36','交互实验 · 分压与负载'],['run','直流仿真'],['instruments','示波器 / 信号源'],['signals','信号分析'],['sweep','参数扫描'],['desk','工程分析'],['lab','本地智能工具'],['open','纸质图转面包板 · 选照片'],['check','设计检查']],
  '制造':[['shape36','板形与铣槽'],['mechanical','板框与安装孔'],['panel11','拼板与治具'],['room11','外形与装配约束'],['films','制板文件比对'],['strip','条形洞洞板'],['datum','封装原点与开孔'],['bom','物料清单'],['check','制板前检查'],['export','导出选项'],['tht','通孔 CAM'],['fab','几何预览包']],
  '装配':[['assembly','溯源码与装配朗读'],['scan13','扫码查位号'],['step13','STEP 外壳'],['orient13','拍照核对方向'],['repair13','返修对照']],
  '帮助':[['settings40','设置','Ctrl ,'],['about40','关于与更新'],['help','工作区指南'],['commands10','查找命令','Ctrl K']]
 }
 const panes=[['parts','box','元件库'],['tree','tree10','工程结构'],['nets','wire','网络导航'],['issues','check','设计检查']]
 const menu=$('#menu10'),aside=$('#side10'),rail=$('#rail10')
 const title=()=>panes.find(t=>t[0]===pane)[2]
 function theme(){
  document.body.classList.toggle('light10',stored('light10',false)===true)
 }
 function toggleTheme(){
  document.body.classList.add('themeSwap31')
  storeLocal('light10',!document.body.classList.contains('light10'));theme();draw()
  requestAnimationFrame(()=>requestAnimationFrame(()=>document.body.classList.remove('themeSwap31')))
 }
 function toggleInspector(){
  if(innerWidth>1050)document.body.classList.toggle('collapsed')
  else document.body.classList.toggle('inspect')
 }
 function choosePane(k,force=false){
  const collapse=!force&&pane===k&&!document.body.classList.contains('fold10')
  document.body.classList.toggle('fold10',collapse)
  term='';pane=k
  $('#library').classList.toggle('alternate10',pane!=='parts')
  aside.hidden=pane==='parts'
  render()
  if(pane!=='parts')$('#search10').value=''
 }
 function rows(){
  if(pane==='parts')return
  let data=[]
  if(pane==='tree'){
   data=project.parts.map(p=>[p.id,caption(p),p.id,selected===p.id])
   data.push(...project.wires.map(w=>[Copper.named(w),w.a+' → '+w.b,w.id,w.id===selected]))
  }else if(pane==='nets'){
   data=analysis.nets.map(n=>{
    const pair=project.wires.find(t=>t.pair10&&analysis.pinNet[t.a]===n.id)
    return [(pair?Copper.named(pair)+' / ':'')+n.id,n.pins.join('　'),n.id,n.id===focusNet]
   })
  }else data=problems.map(t=>[t.id||'检查',t.message,t.id||'',false])
  const filtered=data.filter(t=>(t[0]+' '+t[1]).toLowerCase().includes(term))
  const body=$('#list10')
  body.innerHTML=`<div class="count10">${filtered.length} / ${data.length}</div>`+filtered.slice(0,800).map(([name,desc,id,active])=>
   `<button title="${esc(desc)}" class="${active?'current':''}" data-key10="${esc(id)}"><b>${esc(name)}</b><span>${esc(desc)}</span></button>`).join('')+
   (filtered.length?'':'<p class="muted">当前列表为空</p>')
 }
 function render(){
  document.body.dataset.workspace=view
  const bad=problems.filter(t=>t.level!=='info').length
  $('#total10').textContent=bad?String(bad):''
  for(const btn of rail.querySelectorAll('[data-pane10]'))btn.classList.toggle('on',pane===btn.dataset.pane10&&!document.body.classList.contains('fold10'))
  if(pane!=='parts'){$('#section10').textContent=title();rows()}
  const context=$('#context10')
  context.innerHTML=view==='pcb'?cmd('traces','wire','差分对')+cmd('timing','sch','等长')+cmd('via','pcb','换层')+cmd('returns','check','回流')+cmd('routeKeep38','bolt','补线'):
   view==='code'?cmd('findCode40','search','查找')+cmd('lineCode40','code','跳转到行'):
   (view==='bb'?cmd('benches','bb','拼装')+cmd('mcu14','parts15','控制器'):'')+cmd('linked','sch','交叉探查')+cmd('modules','box','子电路库')+cmd('examples','folder','示例')
 }
 function cmd(key,pic,text){return `<button data-do="${key}">${icon(pic,15)}${text}</button>`}
 function items(g){
  return g.map(([k,name,key])=>`<button data-do="${k}"><span>${esc(name)}</span><kbd>${key||''}</kbd></button>`).join('')
 }
 function hide(){popup='';$('#fly10').hidden=true;for(const el of menu.children)el.classList.remove('on')}
 function open(el){
  const label=el.textContent
  if(popup===label){hide();return}
  hide();popup=label;el.classList.add('on')
  const fly=$('#fly10')
  fly.innerHTML=items(groups[label])
  fly.style.left=Math.min(innerWidth-240,el.getBoundingClientRect().left)+'px'
  fly.hidden=false
 }
 function find(){
  modal('查找命令',`<input type="search" id="find10" placeholder="输入命令、功能或快捷键" autocomplete="off"><div id="results10"></div>`)
  const el=$('#find10'),box=$('#results10')
  el.oninput=()=>{box.innerHTML=items(Object.values(groups).flat().filter(x=>x.join(' ').toLowerCase().includes(el.value.toLowerCase())))}
  el.onkeydown=e=>{if(e.key==='Enter')box.querySelector('button')?.click()}
  el.oninput();el.focus()
 }
 function init(){
  window.addEventListener('resize',()=>{
   if(innerWidth>860)document.body.classList.remove('parts')
   if(innerWidth>1050)document.body.classList.remove('inspect')
  })
  theme()
  menu.innerHTML=Object.keys(groups).map(k=>'<button>'+k+'</button>').join('')
  for(const el of menu.children){
   el.onclick=()=>open(el)
   el.onmouseenter=()=>{if(popup&&popup!==el.textContent)open(el)}
  }
  rail.innerHTML=panes.map(([k,i,t])=>`<button data-pane10="${k}" title="${t}" aria-label="${t}">${icon(i,19)}${k==='issues'?'<small id="total10"></small>':''}</button>`).join('')+
   '<button data-do="commands10" title="查找命令 Ctrl K">'+icon('search',19)+'</button><button data-do="style10" title="切换明暗主题">'+icon('sun10',18)+'</button>'
  for(const b of rail.querySelectorAll('[data-pane10]'))b.onclick=()=>choosePane(b.dataset.pane10)
  $('#list10').onclick=e=>{
   const b=e.target.closest('[data-key10]')
   if(!b)return
   const id=b.dataset.key10
   if(pane==='nets'){focusNet=focusNet===id?'':id;draw();rows()}
   else if(id){
    choose(id)
    const p=component()?.[view]||pins[wire()?.a]
    if(p&&view!=='code'){cx=p.x;cy=p.y;hasFit=false;draw()}
   }
  }
  $('#search10').oninput=e=>{term=e.target.value.trim().toLowerCase();rows()}
  document.addEventListener('click',e=>{if(!menu.contains(e.target))hide()})
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape')hide()
   if($('#modal').open)return
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();find()}
   if(e.key==='/'&&!e.target.matches('input,textarea,select')&&innerWidth>860){choosePane('parts',true);$('#query').focus()}
  })
  for(const grip of document.querySelectorAll('.grip10')){
   const right=grip.dataset.dock==='right'
   const key=right?'--inspector10':'--library10'
   function size(w){
    document.body.style.setProperty(key,Math.min(450,Math.max(230,w))+'px')
   }
   const last=stored(key,null)
   if(Number.isFinite(last))size(last)
   grip.onpointerdown=e=>{e.preventDefault();grip.setPointerCapture(e.pointerId)}
   grip.onpointermove=e=>{if(grip.hasPointerCapture(e.pointerId))size(right?innerWidth-e.clientX:e.clientX-42)}
   grip.onpointerup=()=>storeLocal(key,parseInt(document.body.style.getPropertyValue(key)))
   grip.ondblclick=()=>{document.body.style.removeProperty(key);storeLocal(key,null)}
  }
 }
 return {init,render,toggleTheme,toggleInspector,find}
})()
