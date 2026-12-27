'use strict';
let noteAt=null,spaceDown=false,editorTimer,editStart=false;
function setup(){
 Workspace.init();Studio.modes();Settings40.init()
 for(const i of document.querySelectorAll('i[data-icon]'))i.outerHTML=icon(i.dataset.icon);
 favorites=stored('stars',[]);myParts=stored('parts',[]);
 const draft=stored('draft',null);
 try{
  if(draft){project=validate(draft);selected='';$('#editor').value=project.code}
  analyze()
 }catch{project=demo();analyze();show('暂存工程无法恢复，已打开示例。')}
 $('#state').textContent=draft?'本机草稿':'本地示例';
 $('#editor').value=project.code;
 library();fit();refresh();Revisions.signal()
 new ResizeObserver(()=>{if(hasFit)fit();draw()}).observe(stage)
}
async function act(k){
 const p=component(),w=wire();
 if(k!=='menu')$('#popup').hidden=true;
 if($('#modal').open&&k!=='acceptText'&&k!=='makePart')$('#modal').close();
 if(k.startsWith('glyph-'))return addPart(template(k.slice(6)));
 if(Leads37.active)Leads37.cancel()
 const actions={
  settings40:()=>Settings40.open(),about40:()=>Settings40.open('about'),
  firmware40:()=>Firmware40.open(),serial40:()=>Firmware40.open('serial'),heartbeat40:Code40.loadExample,
  findCode40:()=>CodeAid40.open(),lineCode40:()=>CodeAid40.open(true),
  practice40:()=>Controllers.practice(p),code40:()=>Code40.select(p?.id||''),pinout40:()=>Controllers.catalogue(p?.moduleId),
  stm40:()=>KitShelf40.open('STM32'),esp40:()=>KitShelf40.open('ESP32'),
  unplugA40:()=>Replug32.unplug(selected,'a'),unplugB40:()=>Replug32.unplug(selected,'b'),
  deselect40:()=>{selected='';focusNet='';refresh();canvas.focus({preventScroll:true})},
  leadA37:()=>Leads37.arm(0),leadB37:()=>Leads37.arm(1),
  style10:Workspace.toggleTheme,toggleInspector:Workspace.toggleInspector,commands10:Workspace.find,example10:Traces.example,
  clear15:()=>{cat='全部';family7='';$('#query').value='';library()},
  focus15:()=>Studio.toggle(k),pattern15:()=>Studio.toggle(k),mount15:()=>Studio.toggle(k),ruler15:()=>Studio.toggle(k),ref15:()=>Studio.toggle(k),mcu14:Controllers.catalogue,rack: Rack.open,drive14:Controllers.probe,benches:benchEditor,cast13:CastView.open,step13:()=>Step.open(),orient13:()=>Photos.open(true),repair13:()=>Photos.open(),assembly:()=>Assembly.open(),scan13:()=>Assembly.open(true),sheets:Sheets.open,merge:Merge.open,letters:Lettering.open,versions:()=>Revisions.open(),legacy13:()=>Revisions.open("aliases"),watch13:()=>Revisions.open("watch"),datum:Datum.open,integrity:()=>Integrity.open(),loop12:()=>Integrity.open("loop"),flex12:()=>Integrity.open("flex"),strip:stripEditor,films:()=>filmEditor(),room11:roomEditor,mechanical:()=>Tooling.open(),panel11:()=>Tooling.open('panel'),traces:()=>Traces.open(),timing:()=>Traces.open('tune'),via:()=>Traces.open('via'),returns:()=>Traces.open('return'),push:Traces.toggle,
  ink:Review.arm,inkSettings:Review.options,modules:Modules.library,boxSelect:()=>{if(view==='code')changeView('sch');document.body.classList.remove('inspect','parts');cancelWire();tool='box';refresh();show('拖动框选，或双指指定对角')},
  resistors:()=>{family7='电阻与电位器';cat='全部';$('#query').value='';pageSize=36;library();$('#catalog').scrollTop=0},flipRoute:Wiring.flipSide,repeatWire:Wiring.toggle,linked:Linked.open,transfer:Transfer.open,signals:()=>Signals.open(),instruments:()=>Signals.open('scope'),demoGen:()=>{replace(Signals.bench(),'XSC1');changeView('sch');Signals.open('scope')},demoRC:()=>{replace(Signals.example(),'C1');changeView('sch');Signals.open()},desk:openDesk,compare:comparePart,
  lab,optimize:suggestLayout,useLayout,
  programs:()=>{
   modal('程序示例 · '+PROGRAMS.length+' 份','<p>来自 Fritzing Creator Kit。选择名称查看源码。PDE 为 Processing 程序，仅供阅读。导入 INO 将替换当前代码，可撤销。</p><select id="programs">'+PROGRAMS.map(([path],i)=>'<option value="'+i+'">'+(path.includes('kit-de')?'DE':'EN')+' · '+esc(path.split('/').at(-1))+'</option>').join('')+'</select><textarea readonly id="sourcePreview" rows="12" style="margin-top:10px;font:12px/1.6 Consolas,monospace"></textarea><button class="primary wide" data-do="useProgram">使用此 INO 程序</button>');
   const loadSource=()=>{
    const [name,raw]=PROGRAMS[$('#programs').selectedIndex];
    const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
    let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{text=new TextDecoder('windows-1252').decode(bytes)}
    $('#sourcePreview').value=text;$('#sourcePreview').scrollTop=0;$('[data-do=useProgram]').disabled=!name.endsWith('.ino')
   };
   $('#programs').onchange=loadSource;loadSource()
  },
  useProgram:()=>commit(()=>{Code40.set($('#sourcePreview').value);$('#editor').value=Code40.get()}),
  bins:()=>modal('Fritzing 元件箱 · '+BINS.length,'<p>选择一个元件箱，在「分组」中查看可用定义。未匹配的动态元件和辅助对象会跳过。</p><div id="demos">'+BINS.map(([name],i)=>'<button class="action" data-bin="'+i+'">'+icon('box',15)+esc(name.replace(/\.fzb$/i,''))+'</button>').join('')+'</div>'),
  sweep:()=>Sweep.open(project,selected),
  partition:()=>{
   let note
   commit(()=>{cancelWire();note=Layout.partition(project,view);fit()})
   show(note)
  },
  auto43:Seat35.automatic,
  seat35:Seat35.dialog,
  seatsCSV:()=>saveFile('TraceGarden-孔位表.csv',new Blob([csvText(Seat35.summary(project))],{type:'text/csv'})),
  shape36:()=>Shape36.open(),lesson36:()=>Lesson36.open(),
  trace36:()=>Module36.open(p),
  pins36:()=>saveFile(p.id+'-模块接点.csv',new Blob([csvText(Module36.rows(Module36.report(project,p)))],{type:'text/csv'})),
  sheet36:()=>{
   Module36.inspect(p)
   const q=structuredClone(p.assembly36)
   replace(q);changeView('sch')
   show('已展开独立副本 · 撤销可返回模块工程，外部连线保持原样')
  },
  nanoCarrier:()=>{
   replace(Eagle34.carrier(project),'U1')
   show('USB 朝左 · 双排 30 孔 · 选中模块可查内部网络与各针空孔。')
  },
  arrange:()=>{
   let result;
   commit(()=>{cancelWire();result=Layout.arrange(project,view);fit()});
   show(result.message)
  },
  pins:()=>modal('编辑 '+p.id+' 引脚','<p>按引脚编号修改名称，保留原有连线和编号。修改仅作用于该实例。</p>'+p.pins.map((name,i)=>'<label class="line"><span>'+(i+1)+'</span><input data-index="'+i+'" maxlength="90" value="'+esc(name)+'"></label>').join('')+'<button data-do="applyPins" class="wide primary">应用</button>'),
  applyPins:()=>commit(()=>{p.pins=Array.from(document.querySelectorAll('#content [data-index]'),(el,i)=>el.value.trim()||String(i+1))}),
  blank:()=>replace(blank()),demo1:()=>replace(demo(),'D1'),demo2:()=>replace(demo(2),'R2'),demo3:()=>replace(demo(3),'D1'),
  copy:()=>{
   if(!p||p.anchor14)return
   if(view==='bb'&&p.dip14){addPart(p);return}
   const a=p[activeView()]
   for(const [dx,dy] of [[48,64],[-48,64],[48,-64],[-48,-64],[112,0],[-112,0],[0,160],[0,-160]]){
    const pt={x:a.x+dx,y:a.y+dy}
    if(project.parts.some(t=>Math.abs(t[activeView()].x-pt.x)<48&&Math.abs(t[activeView()].y-pt.y)<48))continue
    if(view==='bb'&&project.breadboard){
     const q=structuredClone(project)
     q.parts.push({...p,id:newID('COPY'),bb:{...snap(pt,p),r:0}})
     try{Benches.guard(project,q)}catch{continue}
    }
    addPart(p,pt);return
   }
   throw Error('附近没有合适的位置。请先腾出空间。')
  },rotate:turn,trash:removeSelected,remove16:removeSelected,
  undo:()=>undo(),redo:()=>undo(true),fit:()=>{fit();draw()},inZoom:()=>zoom(1.25),outZoom:()=>zoom(.8),actual:()=>zoom(1/scale),
  devices51:Devices51.panel,trace32:Lab32.scope,usb32:Lab32.power,reg35:Reg35.panel,duplex32:async()=>{replace(validate(structuredClone(DUPLEX32)));await Lab32.scope()},
  mesh:()=>{showGrid=!showGrid;storeLocal('grid40',showGrid);refresh()},check:showChecks,rules51:()=>Rules51.panel(),copy51:()=>Rules51.copyPanel(),measure:readouts,help,menu,export:exportsDialog,examples,
  route:()=>Route38.run(),routeKeep38:()=>Route38.run({keep:true}),routeNoVia38:()=>Route38.run({drill:false}),routePack38:()=>Route38.run({arrange:true}),
  run:()=>{
   if(!Engine.available)throw Error('当前环境未启用 WebAssembly。');
   running=!running;refresh();
   if(running){
    if(analysis.scenario)show(analysis.scenario+(analysis.loads.length?'':' · 无负载电流'));
    else if(!analysis.ok||!Object.keys(analysis.readings).length)showChecks();
    else if(innerWidth<=1050||view==='code')readouts();
    else show(analysis.unmodeled.length?'部分模型 · '+analysis.unmodeled.length+' 个元件按开路处理':'直流仿真已启动 · 改动会实时重算')
   }
  },
  toggleSwitch:()=>{if(p?.type==='switch')commit(()=>p.value=p.value?0:1)},
  substitute:Substitute.open,markings:Recognition.markings,
  holdPart:()=>commit(()=>{p.placeLock=!p.placeLock}),
  snapEdge:()=>commit(()=>Layout.edgeSnap(project,p)),
  holdNet:()=>{
   const group=project.wires.filter(t=>analysis.pinNet[t.a]===analysis.pinNet[w.a])
   if(group.some(t=>t.pair10))throw Error('请从布线约束中解除差分锁定。')
   const lock=!w.routeLock
   if(lock&&group.some(t=>t.unrouted))throw Error('请先完成这个网络的 PCB 走线。')
   commit(()=>{for(const t of group)t.routeLock=lock})
  },
  ripup:()=>{if(!w.routeLock)commit(()=>{w.unrouted=true;w.pcb=[]})},
  reroute:()=>localRoute(w.id),fillTraces:()=>Route38.run({keep:true,drill:false}),
  routeReview38:()=>Route38.run({},false,true),lesson38:Route38.lesson,
  packReview38:()=>Route38.run({arrange:true,grow:true},false,true),
  straight:()=>{if(view==='pcb'&&w?.pcb.some(p=>p.via38))throw Error('跨层走线不能直接拉直，请先移除布线。');if(w?.routeLock&&view==='pcb')throw Error('走线已锁定。');if(w)commit(()=>{w[activeView()]=[];if(view==='pcb')w.unrouted=false})},
  inspectClose:()=>{document.body.classList.remove('inspect');if(innerWidth>1050)document.body.classList.add('collapsed')},
  partsToggle:()=>{document.body.classList.remove('inspect');document.body.classList.toggle('parts')},
  inspectToggle:()=>{document.body.classList.remove('collapsed','parts');document.body.classList.toggle('inspect')},
  more:()=>{pageSize+=36;library()},rename:()=>{noteAt=null;openInput('重命名工程',project.name)},
  acceptText:()=>{
   const t=$('#entry').value.trim();if(!t)return;$('#modal').close();
   if(noteAt){addPart(template('note',t),noteAt);noteAt=null}
   else commit(()=>project.name=t)
  },
  newpart:()=>modal('新建元件','<p>按引脚顺序输入名称，用逗号分隔。将生成通用双排封装，可导出为 FZPZ。</p><input id="customName" maxlength="90" placeholder="元件名"><label><input type="checkbox" id="useTable"> 解析数据表（每行脚号、名称，用逗号或 Tab 分隔，连续编号从 1 开始）</label><textarea id="customPins" rows="4" style="margin-top:10px" placeholder="VCC, IN, OUT, GND"></textarea><button class="wide primary" data-do="makePart">添加到元件库与画布</button>'),
  makePart:()=>{customPart();$('#modal').close()},
  open:async()=>{if(window.traceFiles)await importFile(await window.traceFiles.open());else $('#pick').click()},
  bom:()=>modal('物料清单',bomRows().slice(1).map(([ids,n,name,val])=>row(ids,`<b>${esc(name)} · ${esc(val)} × ${n}</b>`)).join('')+action('csv','out','导出 CSV'))
 };
 if(['select','hand','wire','note'].includes(k)){tool=k;cancelWire();refresh()}
 else if(['kicad_pcb','kicad_sch','netlist','original','cleanCopy','save','csv','net','svg','png','ino','cir','fzz','fzpz','fab','tht'].includes(k))await exportFile(k);
 else if(Object.hasOwn(actions,k))await actions[k]()
}
function runAction(k){act(k).catch(failure)}
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-do],[data-view],[data-cat],[data-star],[data-add],[data-color],[data-focus],[data-jump],[data-demo],[data-bin]');
 if(!e.target.closest('#file'))$('#popup').hidden=true;
 if(!t)return;
 const d=t.dataset;
 try{
  if(d.do)runAction(d.do);
  else if(d.view){document.body.classList.remove('parts','inspect');if(d.view==='code'&&view!=='code'&&Controllers.test(component()))Code40.select(component().id);else changeView(d.view)}
  else if(d.cat){family7='';cat=d.cat;pageSize=36;$('#query').value='';library();$('#catalog').scrollTop=0}
  else if(d.star!==undefined){
   const k=libKey(listed[d.star]);favorites=favorites.includes(k)?favorites.filter(a=>a!==k):[...favorites,k];storeLocal('stars',favorites);library()
  }else if(d.add!==undefined)addPart(listed[d.add]);
  else if(d.color)commit(()=>{(component()||wire()).color=d.color});
  else if(d.focus){const f=analysis.pinNet[d.focus];focusNet=focusNet===f?'':f;draw();if(running){const n=analysis.nets.find(n=>n.id===f);show(f+' · '+unit(n?.voltage,'V'))}}
  else if(d.jump){$('#modal').close();choose(d.jump)}
  else if(d.demo!==undefined){$('#modal').close();openDemo(d.demo).catch(failure)}
  else if(d.bin!==undefined){$('#modal').close();const [n,data]=BINS[d.bin];importFile(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],n)).catch(failure)}
 }catch(err){failure(err)}
});
$('#query').oninput=()=>{pageSize=36;library();$('#catalog').scrollTop=0};
$('#details').onchange=e=>{if(e.target.dataset.field)try{changeField(e.target.dataset.field,e.target)}catch(err){failure(err)}};
$('#pick').onchange=e=>{importFile(e.target.files[0]).catch(failure);e.target.value=''};
$('#editor').oninput=e=>{
 try{Code40.checkSketch(e.target.value)}catch(error){
  e.target.value=Code40.get();failure(error);return
 }
 if(!editStart){snapState();editStart=true}
 Code40.set(e.target.value);$('#codeState40').textContent='';saveDraft();clearTimeout(editorTimer);editorTimer=setTimeout(()=>editStart=false,500)
};
// ArkWeb may swallow the custom DataTransfer payload before drop. Keep
// mouse and pen placement inside this document, preserving touch scrolling.
if(window.TracePicker){
 const shelf=$('#catalog')
 let pick=null,skipClick=false
 const over=e=>document.elementFromPoint(e.clientX,e.clientY)?.closest('#canvas')===canvas
 const far=e=>Math.hypot(e.clientX-pick.x,e.clientY-pick.y)>=5
 function clearPick(){
  const old=pick
  if(!old)return
  pick=null
  old.ghost?.remove()
  old.tile.draggable=true
  if(old.tile.hasPointerCapture(old.id))old.tile.releasePointerCapture(old.id)
  return old
 }
 shelf.addEventListener('pointerdown',e=>{
  skipClick=false
  const tile=e.target.closest('[data-add]')
  if(!tile||e.target.closest('[data-star]')||e.button!==0||e.pointerType==='touch'||!e.isPrimary)return
  clearPick()
  pick={tile,part:listed[tile.dataset.add],id:e.pointerId,x:e.clientX,y:e.clientY}
  tile.draggable=false
  tile.setPointerCapture(e.pointerId)
  e.preventDefault()
 })
 shelf.addEventListener('pointermove',e=>{
  if(!pick||pick.id!==e.pointerId||(!pick.ghost&&!far(e)))return
  if(!pick.ghost){
   const badge=document.createElement('div')
   badge.style.cssText='position:fixed;z-index:9999;pointer-events:none;transform:translate(-50%,-50%);width:16px;height:16px;border-radius:50%;border:2px solid currentColor;box-shadow:0 0 0 1px #12202b'
   const label=document.createElement('span')
   label.textContent=pick.part.name
   label.style.cssText='position:absolute;left:16px;top:14px;background:#142435;padding:4px 9px;white-space:nowrap;border:1px solid currentColor;border-radius:3px;font:12px sans-serif'
   badge.append(label);document.body.append(badge);pick.ghost=badge
  }
  const valid=over(e),pt=clientPt(e),grid=valid?snap(pt,pick.part):pt
  Object.assign(pick.ghost.style,{left:(e.clientX+(grid.x-pt.x)*scale)+'px',top:(e.clientY+(grid.y-pt.y)*scale)+'px',color:valid?'#64e4ee':'#ffad62'})
 })
 shelf.addEventListener('pointerup',e=>{
  if(!pick||pick.id!==e.pointerId)return
  const moved=pick.ghost||far(e),item=clearPick()
  if(!moved)return
  skipClick=true
  if(over(e))try{addPart(item.part,clientPt(e))}catch(err){failure(err)}
 })
 shelf.addEventListener('click',e=>{
  if(skipClick&&e.detail){skipClick=false;e.preventDefault();e.stopImmediatePropagation()}
 },true)
 for(const name of ['pointercancel','lostpointercapture'])shelf.addEventListener(name,e=>{
  if(pick?.id===e.pointerId){skipClick=true;clearPick()}
 })
 window.addEventListener('blur',clearPick)
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&pick){skipClick=true;clearPick();e.stopImmediatePropagation()}
 },true)
}
$('#catalog').ondragstart=e=>{
 const tile=e.target.closest('[data-add]');if(tile)e.dataTransfer.setData('text/trace-index',tile.dataset.add)
};
stage.ondragover=e=>e.preventDefault();
stage.ondrop=e=>{
 e.preventDefault();
 if(e.dataTransfer.files.length)importFile(e.dataTransfer.files[0]).catch(failure);
 else{const k=e.dataTransfer.getData('text/trace-index');if(k!=='')try{addPart(listed[k],clientPt(e))}catch(err){failure(err)}}
};
const touches=new Map();
function pinch(){
 const [a,b]=touches.values();
 return {mid:{clientX:(a.clientX+b.clientX)/2,clientY:(a.clientY+b.clientY)/2},d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
}
function stopDrag(cancel=false){
 if(drag?.kind==='lead37'){Leads37.cancel();drag=null;refresh();return}
 if(drag?.kind==='plug32'){Replug32.finish(cancel);return}
 if(drag?.seated37)$('#liftHint32')?.remove()
 if(drag?.problem&&!cancel)show('已撤回移动 · '+drag.problem)
 if(drag?.moved&&drag.kind!=='pan'&&drag.prev){
  if(!cancel&&view==='bb'&&drag.kind==='move'){
   try{
    const count=Physical37.reconcile(JSON.parse(drag.prev),project,{prior:drag.seated37})
    validate(project)
    if(count)show('线头留在原孔 · '+count+' 个插头已与原引脚分开')
   }catch(e){cancel=true;show('已撤回 · '+e.message)}
  }
  if(cancel)project=JSON.parse(drag.prev);
  else{historyPast.push(drag.prev);if(historyPast.length>65)historyPast.shift();historyNext=[];saveDraft()}
  analyze()
 }
 drag=null;refresh()
}
let lastTap={};
// Legacy Android WebViews can start scrolling the parent of a nested SVG and
// deliver pointercancel despite touch-action:none. Only the canvas owns drags.
for(const type of ['touchstart','touchmove'])canvas.addEventListener(type,e=>{
 if(e.cancelable)e.preventDefault()
},{passive:false})
canvas.addEventListener('pointerdown',e=>{
 if(e.button===2)return;
 e.preventDefault();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
 $('#popup').hidden=true;
 touches.set(e.pointerId,e);
 if(tool==='box'&&touches.size===2&&drag?.kind==='box'){Modules.move(clientPt(e));return}
 if(touches.size>1){stopDrag(true);cancelWire();return}
 if(innerWidth<=1050&&(document.body.classList.contains('parts')||document.body.classList.contains('inspect'))){document.body.classList.remove('parts','inspect');return}
 const at=clientPt(e),el=e.target.closest('[data-pin],[data-wire],[data-bend],[data-part]'),d={...el?.dataset};
 if(d.wire&&!d.plug32)d.wire=Wiring.nearestWire(d.wire,at);
 pointer=at;
 const now=performance.now(),key=d.part||d.wire||'',double=key&&key===lastTap.key&&now-lastTap.time<360&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<7;
 lastTap={key,time:now,x:e.clientX,y:e.clientY};
 try{
  if(e.button===1||tool==='hand'||spaceDown){
   drag={kind:'pan',cx,cy,x:e.clientX,y:e.clientY};return
  }
  if(tool==='ink'){Review.begin(at);return}
  if(tool==='box'){Modules.begin(at);return}
  if(d.wire&&e.altKey&&!routeStart&&Settings40.get('altDelete')&&['select','wire'].includes(tool)){
   WireActions40.remove(d.wire);return
  }
  if(Leads37.down(e,d,at))return
  if(Replug32.start(d,at,e))return
  if(Wiring.down(e,d,at))return
  if(tool==='note'){noteAt=at;openInput('添加注释');return}
  if(d.bend!==undefined&&wire()){
   drag={kind:'bend',start:at,obj:wire()[view][+d.bend],prev:JSON.stringify(project)};return
  }
  if(d.wire){
   choose(d.wire);
   if(view==='pcb'&&wire()?.routeLock&&!wire().pair10){show('走线已锁定。');return}
   if(view==='pcb'&&wire()?.pcb.some(b=>b.via38)){show('选中换层线 · 属性中可重布、锁定或拆除。');return}
   if(double&&view==='pcb'&&wire()?.pair10){runAction('traces');return}
   if(double&&wire()){
    const w=wire(),pts=view==='bb'?Benches.points(w,plugs14,pins):[pins[w.a],...w[view],pins[w.b]];
    let dist=Infinity,index=0;
    for(let i=1;i<pts.length;i++){
     const a=pts[i-1],b=pts[i],dx=b.x-a.x,dy=b.y-a.y;
     const t=Math.max(0,Math.min(1,((at.x-a.x)*dx+(at.y-a.y)*dy)/(dx*dx+dy*dy||1)));
     const delta=Math.hypot(at.x-a.x-t*dx,at.y-a.y-t*dy);if(delta<dist){index=i-1;dist=delta}
    }
    commit(()=>{w[view].splice(index,0,snap(at));if(view==='pcb')w.unrouted=false})
   }else if(wire()){
    const s=Wiring.segment(wire(),at)
    drag=view==='pcb'&&!project.eda?Traces.begin(wire(),s):s
   }
   return
  }
  if(d.part){
   choose(d.part);const p=component();
   if(view==='pcb'&&Traces.fixed(p.id)){show('差分端点已固定。');return}
   if(double&&(p.generator||p.scope)){runAction('instruments');return}
   if(double&&p.type==='switch'){runAction('toggleSwitch');return}
   const seated37=view==='bb'&&project.breadboard&&!Benches.accessory(p)?Physical37.snapshot(project):null
   drag={kind:'move',start:at,x:p[view].x,y:p[view].y,obj:p[view],prev:JSON.stringify(project),seated37};return
  }
  choose('');drag={kind:'pan',cx,cy,x:e.clientX,y:e.clientY}
 }catch(err){failure(err)}
});
function applyDragPoint(e,a){
 const dx=a.x-drag.start.x,dy=a.y-drag.start.y
 if(!drag.moved&&Math.hypot(dx,dy)*scale<4)return false
 const target=drag.kind==='move'?{x:drag.x+dx,y:drag.y+dy}:a
 const pt=e.altKey?{x:Math.round(target.x),y:Math.round(target.y)}:snap(target,component())
 if(drag.ctx){Traces.shift(drag,pt);return true}
 if(drag.kind==='segment')Wiring.shift(drag,pt)
 else Object.assign(drag.obj,pt)
 drag.moved=true
 return true
}
canvas.onpointermove=e=>{
 if(touches.has(e.pointerId)){
  if(drag?.kind==='ink'){Review.move(clientPt(e));return}
  if(drag?.kind==='box'){touches.set(e.pointerId,e);Modules.move(clientPt(e));return}
  if(touches.size===2){
   let prev=pinch();touches.set(e.pointerId,e);let next=pinch(),a=clientPt(prev.mid);
   if(prev.d>2&&next.d>2){zoom(next.d/prev.d,a);const b=clientPt(next.mid);cx+=a.x-b.x;cy+=a.y-b.y;draw()}
   return
  }
  touches.set(e.pointerId,e)
 }
 const a=clientPt(e);pointer=a;
 $('#coordinates').textContent=view==='pcb'?`X ${((a.x-project.board.x)*.254).toFixed(2)}   Y ${((project.board.h-a.y+project.board.y)*.254).toFixed(2)} mm`:`X ${Math.round(a.x)}   Y ${Math.round(a.y)}`;
 if(Leads37.active&&(!drag||drag.kind==='lead37')){Leads37.preview(a);return}
 if(drag?.kind==='plug32'){Replug32.move(a);return}
 if(!drag){if(routeStart)Wiring.move(e,a);return}
 if(drag.kind==='pan'){
  cx=drag.cx-(e.clientX-drag.x)/scale;cy=drag.cy-(e.clientY-drag.y)/scale;hasFit=false
 }else{
  if(!applyDragPoint(e,a))return
  if(drag.kind==='move'&&drag.seated37&&Physical37.preview(drag,component()))return
 }
 draw()
};
canvas.onpointerup=e=>{
 if(e.button===2)return
 if(drag?.kind==='ink'&&touches.has(e.pointerId)){
  touches.delete(e.pointerId);try{Review.move(clientPt(e));Review.finish()}catch(err){failure(err)}return
 }
 if(drag?.kind==='box'&&touches.has(e.pointerId)){
  touches.set(e.pointerId,e);Modules.move(clientPt(e));touches.clear();
  try{Modules.finish()}catch(err){failure(err)}return
 }
 if(drag?.kind==='lead37'){touches.delete(e.pointerId);drag=null;Leads37.finish(clientPt(e));return}
 if(drag?.kind==='plug32'){touches.delete(e.pointerId);Replug32.finish(false,clientPt(e));return}
 // On slow touch devices the release can be several holes past the last move.
 if(drag?.kind==='move'&&touches.has(e.pointerId)){
  try{pointer=clientPt(e);applyDragPoint(e,pointer)}
  catch(err){touches.delete(e.pointerId);stopDrag(true);failure(err);return}
 }
 touches.delete(e.pointerId);try{Wiring.up(e);if(drag)stopDrag();else if(e.pointerType!=='mouse')draw()}catch(err){cancelWire();failure(err)}};
canvas.onpointercancel=e=>{touches.delete(e.pointerId);if(routeStart){cancelWire();tool='select';refresh()}if(drag)stopDrag(true)};
// Right click targets the hit object, even when the previous selection was different.
const context16=document.createElement('div')
context16.id='context16';context16.hidden=true;context16.setAttribute('role','menu')
document.body.appendChild(context16)
function dismiss16(){context16.hidden=true}
function menu16(x,y,id){
 const p=project.parts.find(t=>t.id===id),w=project.wires.find(t=>t.id===id)
 if(!p&&!w)id=''
 selected=id;focusNet='';tool='select';refresh()
 const items=[],add=(k,label,key='',disabled=false)=>items.push(`<button role="menuitem" data-command="${k}" ${disabled?'disabled':''}>${label}<kbd>${key}</kbd></button>`)
 let title='画布'
 if(p||w){
  const links=p?project.wires.filter(l=>[l.a,l.b].some(s=>s.startsWith(id+':'))):[w]
  const locked=links.some(l=>l.pair10||l.routeLock)
  title=id+'　'+(p?p.name:w.a+' → '+w.b)
  add('properties','属性')
  if(p){
   if(p.type==='switch')add('toggleSwitch',p.value?'断开开关':'闭合开关')
   if(Controllers.test(p)){add('code40','编辑代码 / 烧录');add('pinout40','查看引脚表')}
   if(p.scope||p.generator)add('instruments','仪器设置')
   if(view==='bb'&&project.breadboard&&Leads37.able(p)){
    add('leadA37','移动第 1 脚','Shift + 拖脚',locked)
    add('leadB37','移动第 2 脚','Shift + 拖脚',locked)
   }
   add('rotate','旋转 90°','R',locked)
   if(!p.anchor14)add('copy','复制元件','Ctrl+D')
  }else{
   if(view==='pcb'&&!w.pair10)add('holdNet',w.routeLock?'解除网络锁定':'锁定网络')
   if(view==='bb'&&project.breadboard&&!project.eda){
    const pair=plugs14.ends.get(w.id)
    for(const end of ['a','b'])if(pair?.[end]?.name)add('unplug'+end.toUpperCase()+'40','拔下 '+end.toUpperCase()+' · '+esc(pair[end].name),'',locked)
   }
   add('straight','拉直导线','',locked||!w[view].length)
  }
  add('trash',locked?'请先解除走线锁定':p?'删除元件'+(links.length?view==='bb'&&project.breadboard?' · 已插线头留孔':'及 '+links.length+' 根连线':''):'删除导线','Del',locked)
 }else{
  add('wire','开始接线','W');add('note','添加注释','T');add('fit','适合画布','0')
 }
 add('undo','撤销','Ctrl+Z',!historyPast.length)
 add('redo','重做','Ctrl+Y',!historyNext.length)
 context16.innerHTML='<strong>'+esc(title)+'</strong>'+items.join('')
 context16.hidden=false
 context16.style.left=Math.max(4,Math.min(x,innerWidth-context16.offsetWidth-5))+'px'
 context16.style.top=Math.max(4,Math.min(y,innerHeight-context16.offsetHeight-5))+'px'
 context16.querySelector('button:enabled').focus({preventScroll:true})
 context16.onclick=e=>{
  const k=e.target.closest('button:enabled')?.dataset.command
  if(!k)return
  dismiss16();canvas.focus({preventScroll:true})
  if(selected!==id)return
  if(k==='properties'){document.body.classList.remove('collapsed','parts');document.body.classList.add('inspect');$('#details').scrollTop=0;return}
  runAction(k)
 }
}
canvas.oncontextmenu=e=>{
 if(Leads37.active){e.preventDefault();Leads37.cancel();if(drag)stopDrag(true);return}
 e.preventDefault()
 if(drag){stopDrag(true);return}
 if(routeStart||!['select','wire'].includes(tool)){cancelWire();tool='select';refresh();return}
 const d=e.target.closest('[data-pin],[data-wire],[data-bend],[data-part]')?.dataset
 const id=d?.pin?.split(':')[0]||d?.part||(d?.wire?(d.plug32?d.wire:Wiring.nearestWire(d.wire,clientPt(e))):d?.bend!==undefined?selected:'')
 menu16(e.clientX,e.clientY,id)
}
document.addEventListener('pointerdown',e=>{if(!context16.contains(e.target))dismiss16()},true)
window.addEventListener('blur',dismiss16)
window.addEventListener('resize',dismiss16)
document.addEventListener('wheel',e=>{if(!context16.contains(e.target))dismiss16()},true)
document.addEventListener('keydown',e=>{
 if(context16.hidden){
  if((e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')&&!$('#modal').open&&view!=='code'&&!e.target.closest('input,textarea,select')){
   e.preventDefault();e.stopPropagation()
   const r=canvas.getBoundingClientRect();menu16(r.x+r.width/2,r.y+r.height/2,selected)
  }
  return
 }
 if(e.key==='Escape'||e.key==='Tab'){dismiss16();canvas.focus();e.preventDefault();e.stopPropagation();return}
 if(['ArrowDown','ArrowUp'].includes(e.key)){
  const a=[...context16.querySelectorAll('button:enabled')]
  a[(a.indexOf(document.activeElement)+(e.key==='ArrowDown'?1:-1)+a.length)%a.length].focus()
  e.preventDefault();e.stopPropagation();return
 }
 if(!['Enter',' '].includes(e.key))dismiss16()
},true)
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-Math.max(-180,Math.min(180,e.deltaY))*.0017*Settings40.get('wheel')/100*(Settings40.get('invert')?-1:1)),clientPt(e))},{passive:false});
document.addEventListener('keydown',e=>{
 const k=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
 if($('#modal').open){if(k==='enter'&&e.target.id==='entry')runAction('acceptText');return}
 if(drag?.kind==='plug32'||drag?.kind==='lead37'){if(k==='escape')stopDrag(true);e.preventDefault();return}
 if(k==='escape'&&Route38.cancel()){e.preventDefault();return}
 if(Leads37.active&&k==='escape'){Leads37.cancel();e.preventDefault();return}
 if(ctrl&&k===','){e.preventDefault();runAction('settings40');return}
 if(ctrl&&e.shiftKey&&k==='b'){e.preventDefault();runAction('firmware40');return}
 if(ctrl&&k==='s'){e.preventDefault();runAction('save');return}
 if(view==='code'&&e.target.id==='editor'&&(k==='f8'||k==='escape'&&document.body.classList.contains('full15'))){e.preventDefault();Studio.toggle('focus15');return}
 if(e.target.matches('input,textarea,select')){if(k==='enter'&&e.target.tagName==='INPUT')e.target.blur();return}
 if(e.target.matches('[data-add]')&&k==='enter'){e.target.click();return}
 if(k==='f8'){e.preventDefault();Studio.toggle('focus15');return}
 if(k==='escape'&&document.body.classList.contains('full15')&&!routeStart&&!drag){Studio.toggle('focus15');return}
 if(k==='escape'){cancelWire();tool='select';if(drag)stopDrag(true);$('#popup').hidden=true;document.body.classList.remove('inspect','parts');refresh();return}
 if(routeStart&&k==='delete'){e.preventDefault();cancelWire();tool='select';refresh();return}
 if(routeStart&&(k==='backspace'||ctrl&&k==='z')){e.preventDefault();Wiring.back();return}
 if(routeStart&&k===' '){e.preventDefault();Wiring.flipSide();return}
 if(ctrl){
  const a=({s:'save',o:'open',n:'blank',d:'copy',z:e.shiftKey?'redo':'undo',y:'redo'})[k];
  if(a){e.preventDefault();runAction(a)}return
 }
 if(k==='/'){e.preventDefault();if(innerWidth<=860)document.body.classList.add('parts');$('#query').focus();return}
 if(view==='code')return;
 if(k===' '&&!e.target.closest('button')){spaceDown=true;e.preventDefault()}
 const a=({l:'traces',p:'ink',b:'boxSelect',r:'rotate',delete:'trash',backspace:'trash',h:'hand',v:'select',w:'wire',t:'note','0':'fit','+':'inZoom','-':'outZoom'})[k];
 if(a){e.preventDefault();runAction(a)}
});
document.addEventListener('keyup',e=>{if(e.key===' ')spaceDown=false});
window.onblur=()=>spaceDown=false;
setup();
if(!Engine.available)Engine.ready.then(ok=>{
 if(!ok){show('当前系统无法加载计算核心，电路可编辑，仿真与自动布线不可用');return}
 analyze();refresh()
});
