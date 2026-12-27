'use strict';
let historyPast=[],historyNext=[],cat='常用',favorites=[],myParts=[],pageSize=36,listed=[],toastTimer,currentBin=null;
const views=['bb','sch','pcb'];
const storeKey='tracegarden.01.';
function stored(k,otherwise){
 try{return JSON.parse(localStorage.getItem(storeKey+k))??otherwise}catch{return otherwise}
}
function storeLocal(k,v){try{localStorage.setItem(storeKey+k,JSON.stringify(v));return true}catch{return false}}
function show(t){
 const toast=$('#toast'),compact=$('#scopeNotice38')
 toast.hidden=true
 if(compact)compact.hidden=true
 const slot=compact&&innerHeight<=475?compact:toast
 slot.textContent=t;slot.hidden=false
 clearTimeout(toastTimer)
 toastTimer=setTimeout(()=>{slot.hidden=true},3200)
}
function modal(title,content){
 $('#modal').classList.toggle('cad11',content.includes('id="panel10"')||content.includes('class="work36"')||content.includes('id="trace36"')||content.includes('id="meter38"'));$('#modal h2').textContent=title;$('#content').innerHTML=content;$('#modal').classList.toggle('wideDialog',!!$('#content').querySelector('.instrument,#desk'));Studio.dialog(title);if(!$('#modal').open)$('#modal').showModal();$('#content').scrollTop=0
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
 cancelWire();if(!component()&&!wire())selected='';analyze();$('#editor').value=project.code;saveDraft();refresh()
}
function replace(q,id=''){
 validate(q);
 commit(()=>{project=q;Code40.reset();ButtonBench40.reset();layerVisible.fill(true);netLayer=0;selected=id;running=false;view='bb';tool='select';cancelWire();fit();$('#editor').value=q.code})
}
function changeView(v){
 view=v;tool='select';cancelWire();drag=null;analyze();fit();refresh()
}
function choose(id){
 selected=id;focusNet='';
 if(innerWidth>1050)document.body.classList.remove('collapsed');
 refresh()
}
function cancelWire(){Leads37.cancel();Wiring.reset();routeStart='';corners=[];focusNet=''}
function newID(prefix){
 let i=1;
 while(project.parts.some(p=>p.id===prefix+i)||project.wires.some(w=>w.id===prefix+i))i++;
 return prefix+i
}
function addPart(d,target,extend40=false){
 if(!d)return;
 if(view==='code')changeView('bb');
 const id=newID(d.mcu14?'U':d.scope?'XSC':d.generator?'XFG':meta[d.type][1]);
 const b=project.board,i=project.parts.length;
 const p=structuredClone(d);
 const next40=extend40?KitShelf40.newDeck():project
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
  if(v==='bb'&&p.dip14&&project.breadboard&&(!target||view!=='bb'||Controllers.rail(p))){
   const aim=extend40?next40.benches14.at(-1):null
   const slot=Benches.mount(p,aim?{x:aim.x+400,y:aim.y+236}:pt,target&&view==='bb'?48:Infinity,next40)
   if(!slot){
    if(!extend40&&Controllers.rail(p)&&!project.eda){KitShelf40.prompt(d);return false}
    throw Error('面包板中缝没有足够的连续空位，请拼接一块板或腾出孔位。')
   }
   p.bb={...slot,r:0};continue
  }
  if(v==='bb'&&p.header14&&project.breadboard&&(!target||view!=='bb')){
   const frames=Benches.atlas(project).frames
   p.bb=KitShelf40.station(p,frames);continue
  }
  const snapPt=view===v?snap(pt,p):{x:Math.round(pt.x/5)*5,y:Math.round(pt.y/5)*5};
  p[v]={...snapPt,r:0}
 }
 document.body.classList.remove('parts');
 commit(()=>{if(extend40)project.benches14=next40.benches14;project.parts.push(p);if(project.breadboard)Physical37.reconcile(JSON.parse(historyPast.at(-1)),project);selected=id;tool='select';cancelWire();if((extend40||p.header14)&&!target&&view==='bb')fit()})
}
function removeSelected(){
 if(routeStart){cancelWire();tool='select';refresh();show('已取消接线');return}
 if(!selected)return;
 const removed=wire()?.id
 if(project.wires.some(w=>w.routeLock&&(w.id===selected||[w.a,w.b].some(k=>k.startsWith(selected+':')))))throw Error('请先解除走线锁定。')
 if(wire()?.pair10||Traces.fixed(selected))throw Error('请先解除差分锁定。')
 commit(()=>{
  Physical37.remove(project,selected,view==='bb')
  selected='';focusNet='';cancelWire()
 })
 if(removed)show('已删除 '+removed+' · Ctrl+Z 撤销')
}
function turn(){
 const p=component();if(p&&view!=='code')commit(()=>{p[view].r=(p[view].r+90)%360;if(view==='bb')Physical37.reconcile(JSON.parse(historyPast.at(-1)),project)})
}
function libKey(p){return p.moduleId||p.type+'|'+p.name+'|'+p.value}
function library(){
 const text=$('#query').value.trim().toLowerCase();
 const tabs=currentBin?['常用','全部','收藏','分组']:['常用','全部','收藏'];
 $('#categories').innerHTML=tabs.map(k=>`<button class="${cat===k?'active':''}" data-cat="${k}">${k}</button>`).join('');
 let rows=[...myParts,...standard];
 if(cat==='分组'&&currentBin)rows=currentBin.parts;
 else if(cat!=='常用'||text)rows.push(...Controllers.library,...PARTS.filter(d=>(cat==='收藏'||text||d.group!=='obsolete')&&d.pins.length&&d.pins.length<=1200));
 const series=KitShelf40.series()
 if(series)rows=Controllers.library.filter(d=>d.mcu14===series)
 $('#catalog').classList.toggle('kitShelf40',!!series)
 if(cat==='收藏'&&currentBin)rows.push(...currentBin.parts.filter(p=>!byModule.has(p.moduleId)));
 if(cat==='收藏')rows=rows.filter(d=>favorites.includes(libKey(d)));
 if(!Substitute.permitOld())rows=rows.filter(p=>!Substitute.obsolete(p))
 if(family7&&cat==='全部')rows=rows.filter(p=>Catalog.group(p)[0]===family7)
 if(text)rows=rows.filter(Catalog.match(text));
 listed=rows.slice(0,pageSize).map(d=>d.type?d:fromRecord(d));
 $('#catalog').innerHTML=KitShelf40.heading()+Catalog.sidebar(family7,text)+`<div class="group"><span> ${series?cat+' · 开发板':text?'检索结果':cat==='分组'?esc(currentBin.name.slice(0,18)):cat==='常用'?'基础元件':cat==='全部'?'可添加元件':'我的收藏'}</span><span>${rows.length}</span></div><div class="tiles">`+listed.map((p,i)=>{
  const on=favorites.includes(libKey(p));
  return `<div class="tile" role="button" tabindex="0" draggable="true" data-add="${i}" title="${esc(p.name+' · '+p.pins.length+' 引脚'+(Controllers.kit(p)?.notes?' · '+Controllers.kit(p).notes:p.moduleId?' · 近似图形':''))}">${preview(p)}<span>${esc(p.name)}</span><small class="pinCount">${p.pins.length}P${series?(p.dip14?' · 跨缝':' · 外接'):''}</small><button class="star ${on?'active':''}" data-star="${i}" title="切换收藏">${icon('star',14,on)}</button></div>`
 }).join('')+'</div>'+(rows.length>pageSize?'<button class="wide" data-do="more">加载更多</button>':'')+
 (!listed.length?`<div class="muted" style="padding:18px 0">${esc(cat+(cat==='全部'&&family7?' · '+family7:'')+(text?' · “'+text+'”':''))} 中没有匹配元件。${Substitute.permitOld()?'':'当前隐藏停用型号。'}<button class="wide" data-do="clear15">清除条件并显示全部分类</button></div>`:'')+
 (series?'<p id="kitNote40">跨缝板可直接插入面包板，外接板放在板边。拖动可指定位置。单击当前系列返回常用。</p>':'')+
 (!series&&(text||cat==='全部')?' <p class="muted" style="margin-top:15px">Fritzing 元件库 · CC BY-SA 3.0<br>引脚与元数据，图形和封装为近似表示。旧版件仅在开启后可检索，新设置不改变已有工程。</p>':'')
}
function button(action,pic,title,active=false,disable=false){
 const toggle=['select','hand','wire','note','boxSelect','inkSettings','mesh'].includes(action)
 const label={trace32:'时序',usb32:'USB 试算',reg35:'稳压试算',select:'选择',wire:'布线',rotate:'旋转',trash:'删除'}[action]
 return `<button data-do="${action}" ${toggle?'aria-pressed="'+active+'"':''} class="${active?'active':''}" title="${title}" aria-label="${title}" ${disable?'disabled':''}>${icon(pic,18,active&&pic==='select')}${label?'<span class="caption31">'+label+'</span>':''}</button>`
}
function row(a,b){return `<div class="line"><span>${esc(a)}</span>${b}</div>`}
function field(a,id,value,more=''){return row(a,`<input aria-label="${esc(a)}" data-field="${id}" value="${esc(value)}" ${more}>`)}
function palette(p){return `<div class="colors">${colors.map(c=>`<button class="${p.color===c?'chosen':''}" style="--c:${c}" data-color="${c}" aria-label="${c}"></button>`).join('')}</div>`}
function details(){
 const p=component(),w=wire(),v=activeView();
 renderDock();
 let html='';
 if(p){
  const m=meta[p.type],d=byModule.get(p.moduleId);
  html=`<div id="insight15">${Studio.inspect(p)}</div>`;
  html+=field('位号','id',p.id,'maxlength="32"')+field(p.type==='note'?'文字':partTitle(p)!==p.name?'原库名称':'名称','name',p.name,'maxlength="200"');
  if(Controllers.test(p)){
   html+='<div class="partDev40"><button data-do="code40">代码 / 烧录</button><button data-do="pinout40">引脚表</button></div>'
   if(p.mcu14&&Object.hasOwn(BUTTON40,p.moduleId))html+='<button data-do="practice40" class="wide">同型号按键实验</button>'
   if(Controllers.kit(p))html+='<p class="pinHelp40">'+esc(Controllers.kit(p).notes)+'</p>'
  }
  if(Controllers.test(p))html+='<button class="wide primary" data-do="drive14">GPIO 负载试算 / 定位</button>'
  if(p.type==='switch')html+=row('状态',`<button data-do="toggleSwitch">${p.value?'闭合 · ON':'断开 · OFF'}</button>`);
  else if(['npn','pnp','vcvs'].includes(p.type))html+=field(m[5],'value',p.value)
  else if(m[4]&&!p.generator)html+=field(m[5],'value',caption(p));
  if(p.type==='resistor'){
   const code=rings15(p.value)
   html+='<div class="rescode15">'+(code?code.names.length+' 环示意　'+code.names.join(' · ')+'<small>倍率 × '+10**code.exponent+'　末环金色仅作示意</small>':'该数值没有精确的常用四色环或五色环表示')+'</div>'
  }
  if(v==='bb'&&LeadFit.packages[p.type]&&p.pins.length===2){
   const [body,limit]=LeadFit.packages[p.type],span=p.span17||6
   html+=field('跨距 · 格','span17',Number(span.toFixed(3)),'type="number" min="1" max="19" step="1"')+
    field('单侧引线 mm','lead17',p.lead17??limit,'type="number" min="1" max="'+limit+'" step="0.1"')+
    '<small>针距 '+(span*2.54).toFixed(2)+' mm · '+(span<=3&&p.type==='resistor'?'立装':'平放')+' · '+(p.type==='resistor'?'MRS25':'1N4148 DO-35')+'<br>本体 '+body+' mm，弯折和插入按每侧 7 mm 预留。输入整数跨距可拉直。</small>'
   if(project.breadboard&&Leads37.able(p)){
    html+='<div class="leadBtns37"><button data-do="leadA37">移动第 1 脚</button><button data-do="leadB37">移动第 2 脚</button></div><small>选一脚再点目标孔，或按住 Shift 拖脚。另一脚和线头不动。</small>'
   }
  }
  html+=Catalog.enter(p)
  if(p.pins.length&&!p.generator&&!p.scope&&p.type!=='junction')html+='<button data-do="substitute" class="wide">选型替代 · 库存与实测</button>'
  if(view==='pcb'&&Room.type(p))html+='<button class="wide" data-do="room11">外形与装配约束</button><button class="wide" data-do="datum">封装原点与开孔</button>'
  if(Substitute.obsolete(p))html+='<p class="muted">旧版器件 · 已保留原设计，请核对封装。</p>'
  if(p.opamp)html+=field('开环增益','gain7',p.opamp.gain)+field('增益带宽 Hz','gbw7',p.opamp.gbw)+'<button class="wide primary" data-do="signals">运放信号分析</button><p class="muted">仅用于交流、阶跃与时域。接好正负电源并以激励负端为参考。</p>'
  if(p.type==='pot')html+=field('滑臂位置 %','tap',Number(((p.tap??.5)*100).toFixed(6)),'type="number" min="0" max="100" step="0.1"')
  if(['npn','pnp'].includes(p.type))html+='<p class="muted">简化直流模型 · VCE / IC。导通拐点 0.65 V，饱和拐点 0.15 V。忽略反向放大与击穿。</p>'
  if(p.type==='pot')html+='<p class="muted">读数为滑臂相对 1 脚电压及该段电流。0% 靠近 1 脚。</p>'
  if(Meter.test(p)||Controllers.test(p))html+='<button data-do="rack" class="wide">多通道电表 / 联合仿真</button>'
  if(Meter.test(p)){
   html+=row('表盘功能','<select data-field="meter14">'+['voltmeter','ammeter','ohmmeter'].map(k=>'<option value="'+k+'" '+(p.type===k?'selected':'')+'>'+meta[k][0]+'</option>').join('')+'</select>')
   const spare=p.type==='ammeter'?1:2
   if(project.wires.some(w=>[w.a,w.b].includes(p.id+':'+spare)))html+='<p style="color:#eb9341">当前量程未使用 '+esc(p.pins[spare])+' 插孔，请检查表笔位置。</p>'
  }
  if(['ammeter','voltmeter'].includes(p.type))html+='<p class="muted">'+(p.type==='ammeter'?'A':'V')+' 相对 COM 测量，另一插孔不参与计算。</p>'
  if(p.pulse)html+='<p class="muted">脉冲源 · 直流设置只影响静态分析。信号分析使用原始脉冲参数。</p>'
  if(p.type==='ohmmeter')html+=row('1 V 测试源 · 电阻','<b>'+(!analysis.ok?'检查电源':unit(analysis.readings[p.id]?.ohms,'Ω'))+'</b>')
  if(p.type==='led')html+='<div class="block"><h3>发光颜色</h3>'+palette(p)+'</div>';
  if(p.type==='custom'&&!p.mcu14)html+='<button data-do="pins" class="wide">编辑引脚名称</button>';
  if(v==='pcb'&&p.pins.length)html+='<button data-do="holdPart" class="wide">'+(p.placeLock?'解除布局固定':'自动布局时固定')+'</button><button data-do="snapEdge" class="wide">吸附最近板边并固定</button>'
  if(v==='pcb' && p.pins.length && !project.eda)html+='<div id="edgeReadout"></div>';
  if(p.pins.length && !project.eda)html+='<button data-do="compare" class="wide">符号与封装对照</button>';
  if(running&&analysis.readings[p.id]){
   const z=analysis.readings[p.id];html+='<div class="block"><h3>直流工作点</h3>'+row('电压',`<b>${unit(z.voltage,'V')}</b>`)+row('电流',`<b>${unit(z.current,'A')}</b>`)+row('功率',`<b>${unit(z.power,'W')}</b>`)+'</div>'
  }
  if(p.pins.length)html+=`<div class="block"><h3>引脚与网络</h3>${p.mcu14?'<div id="pinSearch40"><input id="pinQuery40" type="search" aria-label="筛选引脚或网络" placeholder="引脚 / 排座 / 网络"><button id="pinHits40" title="居中显示第一个匹配引脚 · Enter">定位</button></div>':''}<div class="pinlist" ${p.mcu14?'id="headerList40"':''}>${p.pins.map((name,i)=>{
    const key=p.id+':'+i,net=analysis.pinNet[key],alias=analysis.nets.find(t=>t.id===net)?.alias;
    return `<button data-focus="${key}"><span><em>${esc(p.mcu14?Controllers.port(p,i):String(i+1))}</em>${esc(name)}</span><small>${esc(alias||net||'—')}</small></button>`
   }).join('')}</div></div>`;
  html+='<div class="block"><h3>'+vNames[v]+'布局</h3>'+(v==='pcb'
    ?field('X · mm','x',((p.pcb.x-project.board.x)*.254).toFixed(4))+field('Y · mm','y',((project.board.y+project.board.h-p.pcb.y)*.254).toFixed(4))
    :field('X','x',p[v].x)+field('Y','y',p[v].y))+row('旋转',`<button data-do="rotate">${icon('rotate',16)} ${p[v].r}°</button>`)+'</div>';
  html+='<button class="wide remove16" data-do="remove16">删除元件　Del</button>'
  if(d)html+=`<p class="muted">${esc(d.file)}<br>${esc(d.author)} · Fritzing contributors<br>CC BY-SA 3.0</p>`;
 }else if(w){
  const multi38=w.pcb.some(p=>p.via38),fixed38=w.routeLock||w.pair10||multi38
  const layer38=fixed38?'<b>'+(multi38?(w.layer?'底层起 · 双层':'顶层起 · 双层'):(w.layer?'底层':'顶层'))+'</b>':`<select data-field="layer"><option value="0">顶层</option><option value="1" ${w.layer?'selected':''}>底层</option></select>`
  const straight38=v==='pcb'&&fixed38?row('过孔数','<b>'+w.pcb.filter(p=>p.via38).length+'</b>'):row('折点',`<button data-do="straight">拉直 · ${w[v].length}</button>`)
  html=`<div class="parttitle">导线 ${w.id}<small>${w.a} → ${w.b} · ${analysis.pinNet[w.a]}</small></div><h3>面包板线色</h3>${palette(w)}<div class="block">`+row('PCB 层',layer38)+straight38+'</div><p class="muted">'+(v==='pcb'&&fixed38?(multi38?'金色小孔连接顶层与底层。可在图层栏单独检查每一面。':'走线已锁定。'):'双击导线添加折点，拖动圆点改变走向。')+'</p>'
  if(v==='bb'&&project.breadboard){
   const a=Benches.plan(project).ends.get(w.id)
   html+=row('实际插孔','<b>'+[a.a,a.b].map(h=>h?h.loose39?'悬空':h.name||'外接':'未落孔').join(' → ')+'</b>')
   for(const k of ['a','b']){
    const fixed=w.seat14?.[k],name=fixed||a[k]?.name
    if(name)html+=row('固定 '+name,`<input aria-label="固定 ${esc(name)}" type="checkbox" data-field="seat15${k}" ${fixed||!w.autoSeat37?.[k]?'checked':''}>`)
   }
   html+='<p class="muted">拖动插头换孔。移动元件时，插头留在原孔。手动解除固定仅允许同一铜条内让位。</p><button data-do="benches" class="wide">插孔清单 / 拼装</button>'
  }
  if(w[v].length)html+='<div class="block"><h3>折点坐标 · '+(v==='pcb'?'mm':'绘图单位')+'</h3>'+w[v].map((pt,i)=>{
   const x=v==='pcb'?(pt.x-project.board.x)*.254:pt.x,y=v==='pcb'?(project.board.y+project.board.h-pt.y)*.254:pt.y
   return row(String(i+1)+(v==='pcb'&&pt.via38?' · 过孔':''),'<code>'+Number(x.toFixed(4))+'　'+Number(y.toFixed(4))+'</code>')
  }).join('')+'</div>'
  html+='<button class="wide remove16" data-do="remove16">删除导线　Del</button>'
  if(v==='pcb')html=Traces.info(w)+html
  if(v==='pcb'&&!w.pair10)html+='<button data-do="holdNet" class="wide">'+(w.routeLock?'解除网络锁定':'自动布线时锁定整网')+'</button>'+(w.routeLock?'':'<button data-do="reroute" class="wide">只重布这条线</button><button data-do="ripup" class="wide">拆线并保留网络</button>')
 }else{
  html=`<div class="parttitle">${esc(project.name)}<small>${project.parts.length} 个对象 · ${project.wires.length} 条导线</small></div>`;
  if(view==='pcb')html+='<button data-do="shape36" class="wide primary">板形与铣槽</button><div class="block"><h3>双层板 · 毫米</h3>'+field('宽度','width',Number((project.board.w*.254).toFixed(3)))+field('高度','height',Number((project.board.h*.254).toFixed(3)))+row('顶层 / 底层','<b style="color:#c94242">红色</b> / <b style="color:#16739d">蓝色</b>')+'<button class="primary wide" data-do="route">双层自动布线</button><button class="wide" data-do="routeReview38">预览走线与孔数</button><button class="wide" data-do="routeKeep38">只补飞线 · 保留铜线</button></div>';
  if(view==='pcb'&&!project.eda){
   const fly=computed.wires.filter(t=>t.unrouted||t.implicit)
   const vias=computed.wires.reduce((n,t)=>n+(t.unrouted||t.implicit?0:t.pcb.filter(p=>p.via38).length),0)
   html+=row('待连接 / 换层孔','<b>'+fly.length+' / '+vias+'</b>')
   if(fly.length)html+='<p class="muted">飞线只标记待连接的两端。锁定铜线后可以从另一面绕过，必要时用过孔换层。</p>'
   else if(vias)html+='<p class="muted">红线在顶层，蓝线在底层。相交处没有焊盘或过孔，两条线就不导通。试着在图层栏逐层查看。</p>'
  }
  if(view==='bb')html+='<button class="wide primary" data-do="benches">面包板规格 / 拼装</button>'+row('面包板孔组导通',`<input type="checkbox" data-field="breadboard" ${project.breadboard?'checked':''}>`)+'<p class="muted">同列 a–e、f–j 分组导通。电源轨可分段，拼板请用跳线跨接。</p>';
  if(view==='bb'&&project.breadboard&&!project.benches14)for(const [i,y] of rails9.entries()){
   const split=project.railCuts?.includes(y)
   html+=row(railLabels9[i]+' 中断',`<input type="checkbox" data-field="rail${y}" ${split?'checked':''}>`)
   if(split)html+='<p class="muted">'+railInfo9(project,y,analysis).text+'</p>'
  }
  if(view==='code')html+='<p class="muted">代码随工程保存，可导入与导出 .ino。Windows 可通过 PlatformIO 编译和烧录。Ctrl+F 查找，Ctrl+G 跳行，Ctrl+/ 切换注释，Ctrl+Shift+B 打开编译面板。</p>';
  html+='<div class="block"><h3>网络</h3><div class="pinlist">'+analysis.nets.slice(0,160).map(n=>`<button data-focus="${n.pins[0]}"><span>${n.id} · ${n.pins.length} 脚</span><small>${running?unit(n.voltage,'V'):'查看'}</small></button>`).join('')+'</div></div><button class="wide" data-do="bom">查看物料清单</button>'
 }
 if(running)html='<div class="line"><button data-do="measure">直流读数</button><button data-do="sweep">'+icon('bolt',14)+' 参数扫描</button></div>'+html;
 if(project.breakout35)html=Seat35.inspector(project)+html
 if(p?.assembly36)html=Module36.panel(p)+html
 if(project.pdf34?.detail==='tabs')html='<p class="muted">局部端口图 · 图示端口名不等于封装脚序。型号或实物脚序不全，已停用排板。</p>'+html
 else if(project.pdf34)html='<button data-do="seat35" class="wide">面包板试排 · 比较跳线</button>'+html
 if(project.pdf34?.detail)html='<p class="muted">电荷泵局部图 · 两种轨名表示不同用法。未提取外围系统，不能直接装配。</p>'+html
 if(project.pdf34&&project.parts.some(t=>t.name==='328P-MUR'))html='<button data-do="auto43" class="wide primary">Nano 自动接线 · 双面包板</button><button data-do="nanoCarrier" class="wide primary">Nano 整板插接 · 另建工程</button><p class="muted">使用焊好排针的 Nano。随板保留内部原理图，接线前请核对版本。</p>'+html
 if(!p&&!w&&view!=='code'&&(view!=='bb'||!project.breadboard))html+='<button data-do="arrange" class="wide">自动整理当前布局</button>';
 if(!project.eda&&!p&&!w&&['sch','pcb'].includes(view))html+='<button data-do="partition" class="wide">'+(view==='sch'?'按信号流分列':'按电气分区重排并拆线')+'</button>'
 if(running){
  const records=project.workshop?.inspection?.records
  if(records){
   const live=analysis.nets.map(n=>{
    const rec=records[n.pins.slice().sort().join('|')]
    if(!rec||!n.pins.includes(rec.probe))return ''
    return row(rec.probe+' · '+n.id,'<b>'+esc(Number.isFinite(n.voltage)?unit(n.voltage,'V'):'无读数')+'</b>')
   }).join('')
   if(live)html='<section id="liveProbes"><b>固定探针 · 仿真电压</b>'+live+'</section>'+html
  }
  if(analysis.unmodeled.length)html='<div class="partialModel">部分模型 · '+analysis.unmodeled.length+' 个元件按开路处理</div>'+html
 }
 $('#details').innerHTML=html;HeaderSearch40.attach(p)
 const num=problems.filter(t=>t.level!=='info').length;
 $('#checker').innerHTML=`<button data-do="check" class="${num?'warn':''}">${icon('check')}${num?'检查 · '+num+' 项待处理':'检查 · 未发现异常'}${icon('right',15)}</button>`
}
function refresh(){
 Lab32.sync()
 $('#title').textContent=project.name;document.title=project.name+' · 迹光 TraceGarden';
 $('#views').innerHTML=Object.entries(vNames).map(([k,t])=>`<button data-view="${k}" aria-pressed="${view===k}" class="${view===k?'active':''}" title="${t}">${icon(k)}<span>${t}</span></button>`).join('');
 $('#run').setAttribute('aria-pressed',String(running));$('#run').innerHTML=icon(running?'stop':'play',15,true)+'<span>'+(running?'停止':'仿真')+'</span>';$('#run').classList.toggle('active',running);
 const sep='<b class="sep"></b>',p=component();
 $('#tools').innerHTML=['select','hand','wire','note'].map((t,i)=>button(t,t,['选择 V','平移 H','连线 W','注释 T'][i],tool===t)).join('')+sep+
 button('boxSelect','marquee','框选子电路 B',tool==='box')+button('inkSettings','pen','批注图层 P',tool==='ink')+sep+
 button('undo','undo','撤销 Ctrl+Z',false,!historyPast.length)+button('redo','redo','重做 Ctrl+Y',false,!historyNext.length)+sep+
 button('rotate','rotate','旋转 R',false,!p)+button('copy','copy','复制 Ctrl+D',false,!p)+button('trash','trash','删除 Del',false,!p&&!wire())+
 (view==='pcb'?sep+button('route','bolt','双层自动布线，保留布局，必要时换层')+Traces.sw():'')+sep+Wiring.routeLabel()+(project.lab32?sep+button('trace32','bolt','MCU 时序采样'):'')+(project.parts.some(Lab32.uno)?sep+button('usb32','bolt','Uno USB 负载试算'):'')+(project.parts.some(Reg35.known)?sep+button('reg35','bolt','5 V 稳压器外接电源试算'):'');
 $('#zoombar').innerHTML=button('outZoom','minus','缩小')+'<button id="percent" data-do="actual" title="原始大小"></button>'+button('inZoom','plus','放大')+sep+button('fit','fit','适合画布 0')+button('mesh','grid','显示网格',showGrid)+Studio.tools();
 $('#codepane').hidden=view!=='code';
 const physicalCount=project.parts.filter(q=>!['note','junction','ground'].includes(q.type)).length
 const pads=project.parts.filter(q=>q.type==='junction'&&!q.anchor14).length
 const kind=view==='pcb'&&!physicalCount&&pads?pads+' 焊盘':physicalCount+' 元件'
 $('#stats').textContent=kind+'   ·   '+project.wires.length+' 导线   ·   '+analysis.nets.length+' 网络'
 $('#hint').textContent=routeStart?'点导线分支 · 空格换向 · 退格撤点 · Esc 取消':running?(analysis.scenario?'Uno 标称供电假设 · ':'直流工作点 · ')+(analysis.ok?(analysis.unmodeled.length?'部分模型':'已求解'):'查看检查结果'):tool==='ink'?'批注 · Esc 退出 · Ctrl+Z 撤笔':tool==='box'?'框选元件中心 · 双指指定对角':tool==='note'?'点画布放置注释':tool==='hand'?'拖动画布平移':view==='pcb'?(populated15?'装配示意 · 近似外形':'双层板 · 顶层红 / 底层蓝'):'拖插头换孔 · 拖线身改形 · 滚轮缩放';
 Code40.sync();details();Workspace.render();Studio.details();WireActions40.sync();ButtonBench40.showLab();draw()
}
function action(key,ico,name,desc=''){
 return `<button class="action" data-do="${key}">${icon(ico)}${name}<small>${desc}</small></button>`
}
function menu(){
 const a=$('#file').getBoundingClientRect(),m=$('#popup');
 m.hidden=!m.hidden
 if(m.hidden)return
 const group=(title,items)=>'<div class="menu12">'+title+'</div>'+items.map(t=>action(...t)).join('')
 m.innerHTML=action('commands10','search','查找命令','Ctrl K')+
  (innerWidth<=1050?action('shape36','pcb','板形与铣槽')+action('lesson36','bolt','交互实验 · 分压与负载'):'')+
  group('工程',[['open','folder','打开 / 导入','Ctrl O'],['save','save','另存工程','Ctrl S'],['blank','plus','新建工程','Ctrl N'],['rename','edit','重命名'],['transfer','folder','文件迁移'],['versions','box','元件库版本与通知'],['letters','note','注释字体替换'],['merge','wire','三方合并'],['sheets','sch','跨页网络']])+
  group('设计',[['devices51','bolt','器件工作点','端子 / 外接试验'],['rack','grid','多通道电表 / 联合仿真'],['benches','bb','面包板规格与拼装'],['mcu14','box','单片机与开发板'],['traces','pcb','布线约束','差分 / 等长'],['integrity','pcb','分割 / 环路 / 弯折'],['modules','box','子电路库'],['inkSettings','pen','批注图层'],['linked','sch','交叉探查']])+
  (view!=='code'&&(view!=='bb'||!project.breadboard)?action('arrange','grid','自动整理当前布局'):'')+
  group('装配',[['assembly','list','溯源码与装配朗读'],['scan13','pcb','扫码查位号'],['step13','box','STEP 外壳'],['orient13','image','拍照核对方向'],['repair13','image','返修对照']])+
  group('制造',[...(innerWidth>1050?[['shape36','pcb','板形与铣槽','轮廓 / DXF / SVG']]:[]),['mechanical','pcb','板框与安装孔','治具 / 拼板'],['datum','pcb','封装原点与开孔'],['room11','box','外形与装配约束'],['strip','grid','条形洞洞板'],['films','pcb','制板文件比对'],['bom','list','物料清单']])+
  group('分析',[['instruments','bolt','示波器 / 信号源'],['signals','bolt','信号分析'],['desk','grid','工程分析'],['sweep','bolt','参数扫描']])+
  group('示例与帮助',[['settings40','gear40','设置','Ctrl ,'],['about40','help','关于与更新'],...(innerWidth>1050?[['lesson36','bolt','交互实验 · 分压与负载']]:[]),['example10','wire','双线布线练习'],['demo1','bb','双色指示灯'],['demo2','sch','电阻分压器'],['demo3','bolt','单灯回路'],['examples','folder','Fritzing 示例',EXAMPLES.length+' 份'],['help','help','使用指南与版本']])
 m.style.left=Math.max(4,Math.min(a.left,innerWidth-m.offsetWidth-6))+'px'
 m.style.top=(a.bottom+6)+'px'
 m.scrollTop=0
}
function showChecks(){
 modal('设计检查 · '+vNames[view],(project.eda?.rules51?action('rules51','pcb','原板设计规则','EAGLE · KiCad 项目规则'):'')+(problems.map(k=>`<div class="issue ${k.level}" data-jump="${esc(k.id||'')}">${esc(k.id||'')} ${esc(k.message)}</div>`).join('')||'<p>当前检查规则下未发现异常。</p>')+'<p>检查覆盖基础连通和直流模型。PCB 视图另检查板边、焊盘和走线间距。结果仅供设计预览。</p>')
}
function readouts(){
 const pack=project.parts.some(t=>t.type==='custom')?action('devices51','bolt','器件工作点','原接点与外接试验'):''
 modal(analysis.unmodeled.length?'直流工作点 · 部分模型':'直流工作点',pack+Object.entries(analysis.readings).map(([id,r])=>row(id,`<b>${'ohms' in r?(unit(r.ohms,'Ω')+' · '):''}${unit(r.voltage,'V')}　${unit(r.current,'A')}　${unit(r.power,'W')}</b>`)).join('')+'<p>双脚器件电流从第一脚流向第二脚。三极管显示 VCE / IC，电位器显示滑臂对 1 脚的电压和该段电流。二极管与 LED 使用近似模型，读数供学习参考。无模型的元件按开路处理。</p>'+action('check','check','查看设计检查'))
}
function changeField(key,input){
 const p=component(),w=wire(),text=input.value.trim();
 commit(()=>{
  if(key==='meter14'&&p&&Meter.test(p)&&['voltmeter','ammeter','ohmmeter'].includes(text)){
   const next=template(text)
   if(p.name===meta[p.type][0])p.name=next.name
   p.type=text;p.value=next.value;running=false
  }
  if((key==='span17'||key==='lead17')&&p&&LeadFit.packages[p.type]){
   const old=p.span17||6,first=pinPositions({parts:[p]},'bb')[p.id+':0']
   p.span17=old;p[key]=Number(text)
   if(key==='span17'){
    const turns=Math.round((p.bb.r+LeadFit.angle(p))/90)
    p.bb.r=(turns%4+4)%4*90;delete p.flex37
    const angle=p.bb.r*Math.PI/180
    p.bb.x=first.x+Math.round(Math.cos(angle)*p.span17*8)
    p.bb.y=first.y+Math.round(Math.sin(angle)*p.span17*8)
   }
   if(!LeadFit.valid(p))throw Error('超出引线长度或本体限制。电阻可立装 1–3 格或平放至少 4 格，二极管至少 3 格。')
   Physical37.reconcile(JSON.parse(historyPast.at(-1)),project)
   const plan=Benches.plan(project)
   if(plan.issues.length)throw Error(plan.issues[0].message)
  }
  if(key==='breadboard')project.breadboard=input.checked;
  if(key.startsWith('rail')){
   const y=Number(key.slice(4))
   project.railCuts=rails9.filter(n=>n===y?input.checked:project.railCuts?.includes(n))
  }
  if(key.startsWith('rail'))Physical37.reconcile(JSON.parse(historyPast.at(-1)),project)
  if(key==='width'||key==='height'){
   const n=Number(text);
   if(!(n>=5&&n<=2000))throw Error('板长宽范围 5–2000 mm。');
   if(project.board.profile36){
    const {w,h}=Profile36.size(project.board)
    project.board=Profile36.scale(project.board,key==='width'?n:w,key==='height'?n:h)
   }else project.board[key[0]]=n/.254
  }
  if(key==='name'&&p&&text)p.name=text;
  if((key==='gain7'||key==='gbw7')&&p?.opamp)p.opamp[key.slice(0,-1)]=parseUnit(text)
  if(key==='tap'&&p?.type==='pot'){
   if(!text||!(+text>=0&&+text<=100))throw Error('滑臂范围 0 至 100%')
   p.tap=Number(text)/100
  }
  if(key==='value'&&p){
   if(['npn','pnp','vcvs'].includes(p.type)){
    if(!text||!Number.isFinite(+text)||(p.type!=='vcvs'&&!(+text>=.1&&+text<=1e5)))throw Error('增益超出模型范围')
    p.value=+text
    }else if(['battery','current'].includes(p.type)){
    p.value=/^[+-]?0+(?:\.0+)?\s*[AV]?$/i.test(text)?0:(text[0]==='-'?-1:1)*parseUnit(text.replace(/^[+-]/,''))
   }else p.value=parseUnit(text)
  }
  if(key==='x'||key==='y'){
    const n=Number(text)
    if(!text||!Number.isFinite(n))throw Error('坐标须为有效数字。')
    const b=project.board
    p[activeView()][key]=activeView()!=='pcb'?n:key==='x'?b.x+n/.254:b.y+b.h-n/.254
    if(view==='bb')Physical37.reconcile(JSON.parse(historyPast.at(-1)),project)
  }
  if((key==='seat15a'||key==='seat15b')&&w){
   const k=key.at(-1),seat=Benches.plan(project).ends.get(w.id)[k]
   if(input.checked){
    if(!seat?.name)throw Error('请先连接到可用插孔。')
    w.seat14={...w.seat14,[k]:seat.name}
    if(w.autoSeat37)delete w.autoSeat37[k]
   }else{
    w.autoSeat37={...w.autoSeat37,[k]:true}
    if(w.seat14){
     delete w.seat14[k]
     if(!Object.keys(w.seat14).length)delete w.seat14
    }
   }
   Benches.guard(JSON.parse(historyPast.at(-1)),project)
  }
  if(key==='layer'&&w){if(w.pcb.some(p=>p.via38))throw Error('此线跨越两层，请先移除布线。');if(w.routeLock||w.pair10)throw Error('请先解除走线锁定。');w.layer=Number(text)}
  if(key==='id'&&p&&text!==p.id){
   if(!/^[a-z]\w*$/i.test(text)||text in Object.prototype||project.parts.concat(project.wires).some(q=>q.id===text))throw Error('位号须以字母开头，只含字母、数字和下划线，且不能重复。');
   for(const line of project.wires)for(const a of ['a','b'])if(line[a].startsWith(p.id+':'))line[a]=text+line[a].slice(p.id.length);
   p.id=selected=text;cancelWire()
  }
 })
}
function customPart(){
 const n=$('#customName').value.trim(),pins=$('#useTable').checked?importPinTable($('#customPins').value):$('#customPins').value.split(/[,，\n]/).map(s=>s.trim()).filter(Boolean);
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
 modal('迹光 TraceGarden · 工作区指南',`<h3>移动元件与换孔</h3><p>启用面包板孔组导通时，拔起元件会留下原孔上的跳线。拖线头可换插孔，拉线身只改形状。在元件属性里可以单独改引脚落孔。</p><h3>PCB 双层布线</h3><p>打开「布线 → 过孔换层练习」，选择「预览双层走线与孔数」。红线在顶层、蓝线在底层，中间的镀铜孔把两面接通。用「只补飞线」保护已有铜线。应用后仍需检查器件尺寸与制板规则。</p><h3>印刷电路图转面包板</h3><p>打开 PDF，或打开图片后选择 AI 印刷图。核对阻值、管型和网络编号后生成零跳线板。仅支持小型电阻、二极管及直立三极管组合。元件有遗漏时请勿照图通电。</p><h3>器件与视图</h3><p>右键元件或导线可直接删除，空白处右键可撤销。接线过程中右键先取消接线。键盘使用 Shift+F10。触屏可从属性底部删除。在元件库标题栏切换图形与列表。检查器内可切换实物、符号和焊盘。引脚列表显示已匹配的插孔。手选跳线孔默认固定，选中导线可分别解除两端固定。底栏可隐藏其他位号。按 F8 临时铺满画布，再按 F8 或 Esc 恢复。视图菜单可启用导线纹理。大画布提供刻度，面包板和 PCB 使用毫米，原理图使用绘图单位。</p><p>PCB 底栏的装配预览只为部分元件绘制近似外形，外接电源以接线端子表示。SVG 和 PNG 遵循所选显示方式，预览不会改动制板文件。</p><h3>制造与装配</h3><p>在制造菜单设置安装孔与外形，插拔和弯折按矩形包围框检查，限高以录入尺寸为准。打开矩形 DXF 后可预演板框尺寸。治具和拼板支持导出独立的 DXF 图纸。</p><h3>从一盏灯开始</h3>
 <p>点击或拖动左侧元件加入画布。可从引脚直接拖到另一引脚，拖到线中间建立分支。也可逐点连线，空白处添加折点，空格切换拐向，退格撤回一段。拖动已有线段改形。双击开关切换通断，双击导线增加折点。按 Esc 取消。</p>
 <p>面包板会合并同一孔组内的引脚。原理图与 PCB 共享连通关系，三种布局可独立移动。虚线表示孔组连接或待布线网络。PCB 视图点闪电图标自动布线。右侧勾选框控制铜线显示，点击层名选择新走线所在层。坐标以板框左下角为原点，单位为毫米。</p>
 <p>使用滚轮或双指缩放，空格拖动平移。窄屏点左上打开元件库，点右上打开检查器，点画布收起。点工程名可切换示例。草稿仅存本设备，重要工程请另存 .tgarden。</p>
 <p>V 选择　H 平移　W 接线　R 旋转　L 布线约束　Ctrl+K 查找命令　T 注释　B 框选　P 批注　0 适配<br>Ctrl+Z 撤销　Ctrl+Y 重做　Ctrl+D 复制　Ctrl+S 保存</p>
 <h3>模块与批注</h3><p>按 B 拖动矩形，或双指触摸两个对角，选中元件中心即可存为子电路或展开多路。按 P 书写，Esc 退出。手机可横向滑动工具栏，从工程名打开模块库和批注图层。面包板点击空白处后，在属性里按实物设置电源轨断点。</p><h3>测量与制板</h3><p>双击示波器或信号源进行测量。PCB 检查器可固定器件、锁定已布线网络、只拆一条线或只补未布线。锁定会阻止推挤与单线拖动。使用 L 打开差分对、等长、换层及回流检查。</p><h3>兼容范围</h3><p>支持 Fritzing、Multisim、KiCad、EAGLE、SPICE 等格式的部分内容。兼容导出和 PCB 文件均为实验预览，封装、符号与电气模型需要人工复核。此版尚不能直接用于生产制板。</p>
 <p>独立实现 · ${Engine.available?'Rust / WebAssembly 已加载':'Rust 核心未加载'}<br>元件元数据由 Fritzing 及各贡献者提供 · ${PARTS.length} 条定义 · CC BY-SA 3.0 · github.com/fritzing/fritzing-parts</p>`)
}
let pcbGrid=5
const layerVisible=[true,true,true]
function renderDock(){
 const dock=$('#layerdock')
 $('#quickRoute').hidden=view!=='pcb';
 dock.hidden=view!=='pcb'||!!project.eda
 $('#unitmode').textContent=view==='pcb'?'CAM   mm   /   左下原点':view==='code'?'INO':view==='bb'?'BB   /   2.54 mm':'SCH   /   逻辑网格'
 if(dock.hidden)return
 const rows=['顶层铜线','底层铜线','飞线'].map((title,i)=>{
  const n=computed.wires.filter(w=>w.implicit||w.unrouted?i===2:i<2&&((w.layer??0)===i||w.pcb.some(p=>p.via38))).length
  const active=i===netLayer
  return '<div class="layerRow '+(active?'current':'')+'"><input aria-label="显示'+title+'" type="checkbox" data-visible="'+i+'" '+(layerVisible[i]?'checked':'')+'><button data-copper="'+i+'" '+(i===2?'disabled':'')+' aria-pressed="'+active+'"><i></i>'+title+'<small>'+['F.Cu','B.Cu','Air'][i]+'</small></button><b>'+n+'</b></div>'
 }).join('')
 dock.innerHTML='<label>布线网格<select id="gridSize">'+[1,2,2.5,5,10].map(x=>'<option value="'+x+'" '+(pcbGrid===x?'selected':'')+'>'+(x*.254).toFixed(3)+' mm</option>').join('')+'</select></label>'+rows
 dock.onchange=e=>{
  if(e.target.id==='gridSize')pcbGrid=Number(e.target.value)
  else if(e.target.dataset.visible!==undefined){
   const i=Number(e.target.dataset.visible)
   layerVisible[i]=e.target.checked
   if(i===netLayer&&!layerVisible[i]){
    netLayer=1-i
    layerVisible[netLayer]=true
   }
  }
  renderDock();draw()
 }
 dock.onclick=e=>{
  const el=e.target.closest('[data-copper]')
  if(!el||el.disabled)return
  netLayer=Number(el.dataset.copper);layerVisible[netLayer]=true
  renderDock();draw()
 }
}
function updateEdge(){
 const el=$('#edgeReadout'),p=component()
 if(!el||!p||view!=='pcb')return
 const b=project.board, distances=[Infinity,Infinity,Infinity,Infinity]
 for(let i=0;i<p.pins.length;i++){
  const pt=pins[p.id+':'+i];if(!pt)continue
  const x=pt.x-b.x,y=pt.y-b.y
  ;[x,b.w-x,y,b.h-y].forEach((v,j)=>distances[j]=Math.min(distances[j],(v-3.4)*.254))
 }
 el.innerHTML='<b>铜盘至板边 · mm</b><div>'+distances.map((n,j)=>'<span class="'+(n<.25?'danger':'')+'">'+['左','右','上','下'][j]+' '+n.toFixed(2)+'</span>').join('')+'</div>'
}
function comparePart(){
 const p=component()
 if(!p||!p.pins.length||project.eda)return
 function figure(v){
  const pts=localPins(p,v)
  const x=Math.max(62,...pts.map(a=>Math.abs(a.x)+20))
  const y=Math.max(46,...pts.map(a=>Math.abs(a.y)+20))
  const pcb=v==='pcb'
  return '<section><b>'+vNames[v]+'</b><svg viewBox="'+[-x,-y,2*x,2*y].join(' ')+'">'+(pcb?footprint(p):symbolArt(p))+pts.map((a,i)=>dot(a.x,a.y,pcb?3.4:3,pcb?'#efbc5c':'#19759c')+label(a.x,a.y+(a.y>0?10:-6),String(i+1),7,pcb?'#fff':'#344e61')).join('')+'</svg></section>'
 }
 modal(esc(p.id)+' · 符号与封装对照','<div class="pair">'+figure('sch')+figure('pcb')+'</div><p>未旋转的局部坐标 · 通用封装，实物脚序须另行核对。</p>'+localPins(p,'pcb').map((a,i)=>row(esc((i+1)+' · '+p.pins[i]),'<small>'+esc(analysis.pinNet[p.id+':'+i]||'—')+'　'+(a.x*.254).toFixed(2)+', '+(-a.y*.254).toFixed(2)+' mm</small>')).join(''))
}

