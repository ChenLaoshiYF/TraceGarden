'use strict';
let historyPast=[],historyNext=[],cat='常用',favorites=[],myParts=[],pageSize=36,listed=[],toastTimer,currentBin=null;
const views=['bb','sch','pcb'];
const storeKey='tracegarden.01.';
function stored(k,otherwise){
 try{return JSON.parse(localStorage.getItem(storeKey+k))??otherwise}catch{return otherwise}
}
function storeLocal(k,v){try{localStorage.setItem(storeKey+k,JSON.stringify(v));return true}catch{return false}}
function show(t){$('#toast').textContent=t;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3200)}
function modal(title,content){
 $('#modal h2').textContent=title;$('#content').innerHTML=content;$('#modal').showModal();$('#content').scrollTop=0
}
function failure(e){
 if(e.name==='AbortError')return;
 modal('操作未完成',`<p>${esc(e.message||e)}</p>`)
}
function saveDraft(){
 const ok=storeLocal('draft',project);
 $('#state').textContent=ok?'草稿已存本机':'请另存工程';$('#state').classList.toggle('dirty',!ok)
}
function snapState(){
 const prev=JSON.stringify(project);historyPast.push(prev);
 while(historyPast.length>65||historyPast.length>1&&historyPast.reduce((n,a)=>n+a.length,0)>16000000)historyPast.shift();
 historyNext=[]
}
function commit(fn){
 snapState();
 try{fn();validate(project);analyze()}catch(e){
  project=JSON.parse(historyPast.pop());analyze();cancelWire();refresh();throw e
 }
 saveDraft();refresh()
}
function undo(redo=false){
 const from=redo?historyNext:historyPast,to=redo?historyPast:historyNext;
 if(!from.length)return;
 to.push(JSON.stringify(project));project=JSON.parse(from.pop());
 cancelWire();selected='';analyze();$('#editor').value=project.code;saveDraft();refresh()
}
function replace(q,id=''){
 validate(q);
 commit(()=>{project=q;selected=id;running=false;view='bb';tool='select';cancelWire();fit();$('#editor').value=q.code})
}
function changeView(v){
 view=v;tool='select';cancelWire();drag=null;analyze();fit();refresh()
}
function choose(id){
 selected=id;focusNet='';
 if(innerWidth>1050)document.body.classList.remove('collapsed');
 refresh()
}
function cancelWire(){routeStart='';corners=[];focusNet=''}
function newID(prefix){
 let i=1;
 while(project.parts.some(p=>p.id===prefix+i)||project.wires.some(w=>w.id===prefix+i))i++;
 return prefix+i
}
function addPart(d,target){
 if(!d)return;
 if(view==='code')changeView('bb');
 const id=newID(meta[d.type][1]);
 const b=project.board,i=project.parts.length;
 const p=structuredClone(d);
 p.id=id;
 for(const v of views){
  const center=v==='pcb'?{x:b.x+b.w/2,y:b.y+b.h/2}:{x:400,y:240};
  let pt=target&&view===v?target:view===v?{x:cx,y:cy}:center;
  if(!target||v!==view)for(let n=0;n<200;n++){
   const r=Math.ceil(Math.sqrt(n)),a=n*2.4;
   const span=v==='pcb'?24:53;
   let cand={x:pt.x+Math.cos(a)*span*r,y:pt.y+Math.sin(a)*span*r};
   if(!project.parts.some(q=>Math.abs(q[v].x-cand.x)<1.8*span&&Math.abs(q[v].y-cand.y)<span*1.2)){pt=cand;break}
  }
  const snapPt=view===v?snap(pt,p):{x:Math.round(pt.x/5)*5,y:Math.round(pt.y/5)*5};
  p[v]={...snapPt,r:0}
 }
 document.body.classList.remove('parts');
 commit(()=>{project.parts.push(p);selected=id;tool='select';cancelWire()})
}
function removeSelected(){
 if(!selected)return;
 commit(()=>{
  project.parts=project.parts.filter(p=>p.id!==selected);
  project.wires=project.wires.filter(w=>w.id!==selected&&![w.a,w.b].some(k=>k.startsWith(selected+':')));
  selected='';cancelWire()
 })
}
function turn(){
 const p=component();if(p&&view!=='code')commit(()=>p[view].r=(p[view].r+90)%360)
}
function libKey(p){return p.moduleId||p.type+'|'+p.name+'|'+p.value}
function library(){
 const text=$('#query').value.trim().toLowerCase();
 const tabs=currentBin?['常用','全部','收藏','分组']:['常用','全部','收藏'];
 $('#categories').innerHTML=tabs.map(k=>`<button class="${cat===k?'active':''}" data-cat="${k}">${k}</button>`).join('');
 let rows=[...myParts,...standard];
 if(cat==='分组'&&currentBin)rows=currentBin.parts;
 else if(cat!=='常用'||text)rows.push(...PARTS.filter(d=>(cat==='收藏'||text||d.group!=='obsolete')&&d.pins.length&&d.pins.length<=1200));
 if(cat==='收藏'&&currentBin)rows.push(...currentBin.parts.filter(p=>!byModule.has(p.moduleId)));
 if(cat==='收藏')rows=rows.filter(d=>favorites.includes(libKey(d)));
 if(text)rows=rows.filter(p=>[p.name,p.type,p.moduleId,p.family,p.file,...(p.tags||[])].join(' ').toLowerCase().includes(text));
 listed=rows.slice(0,pageSize).map(d=>d.type?d:fromRecord(d));
 $('#catalog').innerHTML=`<div class="group"><span>${text?'检索结果':cat==='分组'?esc(currentBin.name.slice(0,18)):cat==='常用'?'基础元件':cat==='全部'?'可添加元件':'我的收藏'}</span><span>${rows.length}</span></div><div class="tiles">`+listed.map((p,i)=>{
  const on=favorites.includes(libKey(p));
  return `<div class="tile" role="button" tabindex="0" draggable="true" data-add="${i}" title="${esc(p.name+' · '+p.pins.length+' 引脚'+(p.moduleId?' · 近似图形':''))}">${preview(p)}<span>${esc(p.name)}</span><button class="star ${on?'active':''}" data-star="${i}" title="切换收藏">${icon('star',14,on)}</button></div>`
 }).join('')+'</div>'+(rows.length>pageSize?'<button class="wide" data-do="more">加载更多</button>':'')+
 (!listed.length?'<div class="muted" style="padding:18px 0">暂无元件，试试搜索型号或点星标收藏。</div>':'')+
 (text||cat==='全部'?' <p class="muted" style="margin-top:15px">Fritzing 元件库 · CC BY-SA 3.0<br>引脚与元数据，图形和封装为近似表示。旧版件可通过搜索查找。</p>':'')
}
function button(action,pic,title,active=false,disable=false){
 return `<button data-do="${action}" class="${active?'active':''}" title="${title}" aria-label="${title}" ${disable?'disabled':''}>${icon(pic,18,active&&pic==='select')}</button>`
}
function row(a,b){return `<div class="line"><span>${esc(a)}</span>${b}</div>`}
function field(a,id,value,more=''){return row(a,`<input aria-label="${esc(a)}" data-field="${id}" value="${esc(value)}" ${more}>`)}
function palette(p){return `<div class="colors">${colors.map(c=>`<button class="${p.color===c?'chosen':''}" style="--c:${c}" data-color="${c}" aria-label="${c}"></button>`).join('')}</div>`}
function details(){
 const p=component(),w=wire(),v=activeView();
 let html='';
 if(p){
  const m=meta[p.type],d=byModule.get(p.moduleId);
  html=`<div class="hero">${preview(p,true)}</div><div class="parttitle">${esc(p.name)}<small>${esc(p.id)} · ${esc(d?.family||m[6])}${d?' · 近似封装':''}</small></div>`;
  html+=field('位号','id',p.id,'maxlength="32"')+field(p.type==='note'?'文字':'名称','name',p.name,'maxlength="200"');
  if(p.type==='switch')html+=row('状态',`<button data-do="toggleSwitch">${p.value?'闭合 · ON':'断开 · OFF'}</button>`);
  else if(m[4])html+=field(m[5],'value',caption(p));
  if(p.type==='led')html+='<div class="block"><h3>发光颜色</h3>'+palette(p)+'</div>';
  if(p.type==='custom')html+='<button data-do="pins" class="wide">编辑引脚名称</button>';
  if(running&&analysis.readings[p.id]){
   const z=analysis.readings[p.id];html+='<div class="block"><h3>直流工作点</h3>'+row('电压',`<b>${unit(z.voltage,'V')}</b>`)+row('电流',`<b>${unit(z.current,'A')}</b>`)+row('功率',`<b>${unit(z.power,'W')}</b>`)+'</div>'
  }
  if(p.pins.length)html+=`<div class="block"><h3>引脚与网络</h3><div class="pinlist">${p.pins.map((name,i)=>{
    const key=p.id+':'+i,net=analysis.pinNet[key];
    return `<button data-focus="${key}"><span><em>${i+1}</em>${esc(name)}</span><small>${net||'—'}</small></button>`
   }).join('')}</div></div>`;
  html+='<div class="block"><h3>'+vNames[v]+'布局</h3>'+field('X','x',p[v].x)+field('Y','y',p[v].y)+row('旋转',`<button data-do="rotate">${icon('rotate',16)} ${p[v].r}°</button>`)+'</div>';
  if(d)html+=`<p class="muted">${esc(d.file)}<br>${esc(d.author)} · Fritzing contributors<br>CC BY-SA 3.0</p>`;
 }else if(w){
  html=`<div class="parttitle">导线 ${w.id}<small>${w.a} → ${w.b} · ${analysis.pinNet[w.a]}</small></div><h3>面包板线色</h3>${palette(w)}<div class="block">`+row('PCB 层',`<select data-field="layer"><option value="0">顶层</option><option value="1" ${w.layer?'selected':''}>底层</option></select>`)+row('折点',`<button data-do="straight">拉直 · ${w[v].length}</button>`)+'</div><p class="muted">双击导线添加折点，拖动圆点改变走向。</p>'
 }else{
  html=`<div class="parttitle">${esc(project.name)}<small>${project.parts.length} 个对象 · ${project.wires.length} 条导线</small></div>`;
  if(view==='pcb')html+='<div class="block"><h3>双层板 · 毫米</h3>'+field('宽度','width',Number((project.board.w*.254).toFixed(3)))+field('高度','height',Number((project.board.h*.254).toFixed(3)))+row('顶层 / 底层','<b style="color:#c94242">红色</b> / <b style="color:#16739d">蓝色</b>')+'<button class="primary wide" data-do="route">双层自动布线</button></div>';
  if(view==='bb')html+=row('面包板孔组导通',`<input type="checkbox" data-field="breadboard" ${project.breadboard?'checked':''}>`)+'<p class="muted">同列 a–e、f–j 分组导通，四条横向电源轨各自导通。移动元件会更新网络。</p>';
  if(view==='code')html+='<p class="muted">代码随工程保存，可导入与导出 .ino。此版本不编译或烧录固件。</p>';
  html+='<div class="block"><h3>网络</h3><div class="pinlist">'+analysis.nets.slice(0,160).map(n=>`<button data-focus="${n.pins[0]}"><span>${n.id} · ${n.pins.length} 脚</span><small>${running?unit(n.voltage,'V'):'查看'}</small></button>`).join('')+'</div></div><button class="wide" data-do="bom">查看物料清单</button>'
 }
 if(running)html='<div class="line"><button data-do="measure">直流读数</button><button data-do="sweep">'+icon('bolt',14)+' 参数扫描</button></div>'+html;
 if(!p&&!w&&view!=='code'&&(view!=='bb'||!project.breadboard))html+='<button data-do="arrange" class="wide">自动整理当前布局</button>';
 $('#details').innerHTML=html;
 const num=problems.filter(t=>t.level!=='info').length;
 $('#checker').innerHTML=`<button data-do="check" class="${num?'warn':''}">${icon('check')}${num?'检查 · '+num+' 项待处理':'检查 · 未发现异常'}${icon('right',15)}</button>`
}
function refresh(){
 $('#title').textContent=project.name;document.title=project.name+' · 迹光 TraceGarden';
 $('#views').innerHTML=Object.entries(vNames).map(([k,t])=>`<button data-view="${k}" class="${view===k?'active':''}" title="${t}">${icon(k)}<span>${t}</span></button>`).join('');
 $('#run').innerHTML=icon(running?'stop':'play',15,true)+'<span>'+(running?'停止':'仿真')+'</span>';$('#run').classList.toggle('active',running);
 const sep='<b class="sep"></b>',p=component();
 $('#tools').innerHTML=['select','hand','wire','note'].map((t,i)=>button(t,t,['选择 V','平移 H','连线 W','注释 T'][i],tool===t)).join('')+sep+
 button('undo','undo','撤销 Ctrl+Z',false,!historyPast.length)+button('redo','redo','重做 Ctrl+Y',false,!historyNext.length)+sep+
 button('rotate','rotate','旋转 R',false,!p)+button('copy','copy','复制 Ctrl+D',false,!p)+button('trash','trash','删除 Del',false,!p&&!wire())+
 (view==='pcb'?sep+button('route','bolt','双层自动布线'):'');
 $('#zoombar').innerHTML=button('outZoom','minus','缩小')+'<button id="percent" data-do="actual" title="原始大小"></button>'+button('inZoom','plus','放大')+sep+button('fit','fit','适合画布 0')+button('mesh','grid','显示网格',showGrid);
 $('#codepane').hidden=view!=='code';
 $('#stats').textContent=project.parts.filter(q=>q.type!=='note').length+' 元件   ·   '+project.wires.length+' 导线   ·   '+analysis.nets.length+' 网络';
 $('#hint').textContent=routeStart?'点空白加折点 · 点引脚完成':running?'直流工作点 · '+(analysis.ok?'已求解':'查看检查结果'):tool==='note'?'点画布放置注释':tool==='hand'?'拖动画布平移':view==='pcb'?'双层板 · 顶层红 / 底层蓝':'点引脚连线 · 滚轮缩放';
 details();draw()
}
function action(key,ico,name,desc=''){
 return `<button class="action" data-do="${key}">${icon(ico)}${name}<small>${desc}</small></button>`
}
function menu(){
 const a=$('#file').getBoundingClientRect(),m=$('#popup');
 m.hidden=!m.hidden;m.style.left=Math.min(a.left,innerWidth-235)+'px';m.style.top=(a.bottom+8)+'px';
 m.innerHTML=action('blank','plus','新建工程','Ctrl+N')+action('open','folder','打开 / 导入','Ctrl+O')+action('save','save','另存工程','Ctrl+S')+action('rename','edit','重命名')+action('bom','list','物料清单')+action('sweep','bolt','参数扫描')+(view!=='code'&&(view!=='bb'||!project.breadboard)?action('arrange','grid','自动整理当前布局'):'')+'<hr>'+action('demo1','bb','双色指示灯','示例 1')+action('demo2','sch','电阻分压器','示例 2')+action('demo3','bolt','单灯回路','示例 3')+action('examples','folder','Fritzing 示例',EXAMPLES.length+' 份')+'<hr>'+action('help','help','使用指南与版本')
}
function showChecks(){
 modal('设计检查 · '+vNames[view],(problems.map(k=>`<div class="issue ${k.level}" data-jump="${esc(k.id||'')}">${esc(k.id||'')} ${esc(k.message)}</div>`).join('')||'<p>当前检查规则下未发现异常。</p>')+'<p>检查覆盖基础连通和直流模型。PCB 视图另检查板边、焊盘和走线间距。结果仅供设计预览。</p>')
}
function readouts(){
 modal('直流工作点',Object.entries(analysis.readings).map(([id,r])=>row(id,`<b>${unit(r.voltage,'V')}　${unit(r.current,'A')}　${unit(r.power,'W')}</b>`)).join('')+'<p>电流正方向为第一脚到第二脚。二极管与 LED 使用近似模型，读数供学习参考。无模型的元件按开路处理。</p>'+action('check','check','查看设计检查'))
}
function changeField(key,input){
 const p=component(),w=wire(),text=input.value.trim();
 commit(()=>{
  if(key==='breadboard')project.breadboard=input.checked;
  if(key==='width'||key==='height'){
   const n=Number(text);
   if(!(n>=5&&n<=2000))throw Error('板长宽范围 5–2000 mm。');
   project.board[key[0]]=n/.254
  }
  if(key==='name'&&p&&text)p.name=text;
  if(key==='value'&&p)p.value=parseUnit(text);
  if(key==='x'||key==='y')p[activeView()][key]=Number(text);
  if(key==='layer'&&w)w.layer=Number(text);
  if(key==='id'&&p&&text!==p.id){
   if(!/^[a-z]\w*$/i.test(text)||text in Object.prototype||project.parts.concat(project.wires).some(q=>q.id===text))throw Error('位号须以字母开头，只含字母、数字和下划线，且不能重复。');
   for(const line of project.wires)for(const a of ['a','b'])if(line[a].startsWith(p.id+':'))line[a]=text+line[a].slice(p.id.length);
   p.id=selected=text;cancelWire()
  }
 })
}
function customPart(){
 const n=$('#customName').value.trim(),pins=$('#customPins').value.split(/[,，\n]/).map(s=>s.trim()).filter(Boolean);
 if(!n||!pins.length||pins.length>256)throw Error('请填写元件名和 1–256 个引脚。');
 const p=template('custom',n,pins);registerPart(p)
}
function registerPart(p){
 myParts.unshift(p);storeLocal('parts',myParts);cat='常用';$('#query').value='';library();addPart(p)
}
function openInput(title,value=''){
 modal(title,`<input id="entry" maxlength="100" autocomplete="off" value="${esc(value)}"><button class="wide primary" data-do="acceptText">确定</button>`);
 $('#entry').select()
}
function help(){
 modal('迹光 TraceGarden · 0.2 工程预览版',`<h3>从一盏灯开始</h3>
 <p>点击或拖动左侧元件加入画布。点一个引脚开始接线，在空白处添加折点，再点另一引脚完成。双击开关切换通断，双击导线增加折点。按 Esc 取消。</p>
 <p>面包板会合并同一孔组内的引脚。原理图与 PCB 共享连通关系，三种布局可独立移动。虚线表示孔组连接或待布线网络。PCB 视图点闪电图标自动布线。</p>
 <p>使用滚轮或双指缩放，空格拖动平移。窄屏点左上打开元件库，点右上打开检查器，点画布收起。点工程名可切换示例。草稿仅存本设备，重要工程请另存 .tgarden。</p>
 <p>V 选择　H 平移　W 接线　R 旋转　T 注释　0 适配<br>Ctrl+Z 撤销　Ctrl+Y 重做　Ctrl+D 复制　Ctrl+S 保存</p>
 <h3>兼容范围</h3><p>支持导入 .fz / .fzz / .fzp / .fzpz，兼容导出和 PCB 文件均为实验预览，封装、符号与电气模型需要人工复核。此版尚不能直接用于生产制板。</p>
 <p>独立实现 · ${Engine.available?'Rust / WebAssembly 已加载':'Rust 核心未加载'}<br>元件元数据由 Fritzing 及各贡献者提供 · ${PARTS.length} 条定义 · CC BY-SA 3.0 · github.com/fritzing/fritzing-parts</p>`)
}
