'use strict';
function encodeBytes(buffer){
 const bytes=new Uint8Array(buffer),parts=[];
 for(let i=0;i<bytes.length;i+=24576)parts.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
 return parts.join('')
}
async function saveFile(name,blob){
 if(window.traceFiles)await window.traceFiles.save(name,blob);
 else{
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 show((window.traceFiles?'已保存 ':'已请求下载 ')+name)
}
// Reconstruction is opt-in. Keep logical PCB routes in the initial undo step.
function assemblyReport39(assembly){
 if(!assembly)return ''
 if(!assembly.project)return '<p><strong>仅打开逻辑图</strong> · '+esc(assembly.reason)+'。请参照原图检查后再布线。</p>'
 const {details:d,changes}=assembly
 const rows=changes.map(t=>[t.wire||t.board,t.end?.toUpperCase(),t.reason,t.from+' → '+t.to].filter(Boolean).map(s=>esc(String(s))).join(' · '))
 return '<section><strong>按原图插孔装配</strong><p>'+d.boards+' 块面包板 · '+d.pins+' 只落板引脚 · '+d.jumpers+' 根跳线 · '+d.loose+' 个悬空端</p>'+
 (rows.length?'<details open><summary>请核对 '+rows.length+' 处调整</summary><ol>'+rows.map(s=>'<li>'+s+'</li>').join('')+'</ol></details>':'<p>未建议换孔。请检查封装方向和引脚跨度。</p>')+
 '<p>副本按实际插孔导通，不继承 PCB 走线。撤销一次可回到导入的逻辑图。</p>'+
 '<button type="button" class="primary wide" id="applyAssembly39">'+(rows.length?'接受调整并打开装配副本':'打开原孔装配副本')+'</button>'+
 '<button class="wide" data-do="close">保留逻辑图和原有走线</button></section>'
}
async function importFile(file){
 if(!file)return;
 if(file.size>16*1024*1024)throw Error('文件超过 16 MiB。');
 if(/\.(zip|gtp|gbp)$/i.test(file.name))return filmEditor(file)
 if(/\.(step|stp)$/i.test(file.name))return Step.open(Step.parse(await file.text()))
 if(/\.dxf$/i.test(file.name)){
  const text=await file.text()
  let rect
  if(/(?:^|[\r\n])\s*(?:BOARD_)?CUTOUT[ \t]*(?:$|[\r\n])/i.test(text))return Shape36.open(Contours36.dxf(text))
  try{rect=Fixture.read(text)}catch{return Shape36.open(Contours36.dxf(text))}
  return Tooling.open('board',rect)
 }
 if(/\.svg$/i.test(file.name))return Shape36.open(Contours36.svg(await file.text()))
 if(/\.fzbz?$/i.test(file.name)){
  const bin=await Fritzing.bin(file);
  if(!bin.parts.length)throw Error('此分组中没有可解析的带引脚元件。');
  family7='';currentBin=bin;cat='分组';pageSize=36;$('#query').value='';library();$('#catalog').scrollTop=0;
  document.body.classList.add('parts');document.body.classList.remove('inspect');
  show('临时分组 · '+bin.parts.length+' 个元件 · 跳过 '+bin.missing+' 项');return
 }
 if(/\.pdf$/i.test(file.name))return PrintScan.open(file)
 if(/\.(png|jpg|jpeg|webp)$/i.test(file.name))return scanImage(file);
 if(/\.ino$/i.test(file.name)){
  const code=await file.text()
  if(view!=='code')Code40.reset()
  Code40.checkSketch(code)
  commit(()=>{Code40.set(code);$('#editor').value=code})
  changeView('code');return
 }
 if(/\.fzpz?$/i.test(file.name)){
  const p=await Fritzing.part(file);registerPart(p);show('已导入引脚定义 · 图形和封装为近似表示');return
 }
 if(/\.fzz?$/i.test(file.name)){
  const {project:q,warnings,assembly}=await Fritzing.read(file,{physical:true});
  if(file.size<=8*1024*1024){
   q.original={ext:file.name.toLowerCase().endsWith('.fzz')?'fzz':'fz',data:encodeBytes(await file.arrayBuffer())};
   warnings.unshift('原文件副本已保留在 .tgarden 工程内。通过导出菜单可找回未经转换的文件。')
  }else warnings.unshift('原文件超过 8 MiB，工程中未保留原件，请自行保管。');
  if(q.sourceInfo)warnings.unshift(q.sourceInfo.format+' · 版本 / Schema '+q.sourceInfo.version+(q.sourceInfo.pathAlerts?' · 路径提示 '+q.sourceInfo.pathAlerts+' 处':''));
  q.breadboard=false;replace(q);
  if(warnings.length)modal('选择导入方式',assemblyReport39(assembly)+`<p>${q.parts.length} 个对象 · ${q.wires.length} 条导线</p>`+warnings.slice(0,20).map(s=>`<p>${esc(s)}</p>`).join('')+'<button class="wide" data-do="arrange">重新自动排板</button>'+(assembly?.project?'':'<button class="wide" data-do="close">保留导入坐标</button>'));
  if(assembly?.project)$('#applyAssembly39').onclick=()=>{
   try{
    const next=assembly.project
    if(q.original)next.original=q.original
    replace(next)
    $('#modal').close()
    show('已打开装配副本 · '+assembly.details.boards+' 块面包板 · 撤销可回到逻辑图')
   }catch(e){failure(e)}
  }
  return
 }
 if(Formats.supports(file.name)&&(!/\.json$/i.test(file.name)||JSON.parse(await file.text()).version!==1)){
  const {project:q,warnings,view:v}=await Formats.read(file);
  const ext=file.name.split('.').pop().toLowerCase();
  if(file.size<=8*1024*1024)q.original={ext,data:encodeBytes(await file.arrayBuffer())};
  if(q.sourceInfo)warnings.unshift(q.sourceInfo.format+' · 版本 / Schema '+q.sourceInfo.version+(q.sourceInfo.pathAlerts?' · 路径提示 '+q.sourceInfo.pathAlerts+' 处':''));
  q.breadboard=false;replace(q);changeView(v||'pcb');
  modal('转换报告 · '+ext.toUpperCase(),'<p>'+q.parts.length+' 个对象 · '+q.wires.length+' 条逻辑线。封装与层信息需复核。编辑后可能不再显示原始走线。</p>'+warnings.slice(0,24).map(t=>'<p>'+esc(t)+'</p>').join(''));return
 }
 const q=JSON.parse(await file.text());
 if(q.version!==1)throw Error('无法识别版本，请打开迹光 .tgarden 或 Fritzing 工程。');
 replace(q);show('已打开 '+project.name)
}
function csvText(rows){
 const encode=s=>'"'+String(s).replace(/^[\s]*[=+\-@]/,v=>"'"+v).replaceAll('"','""')+'"';
 return '\ufeff'+rows.map(a=>a.map(encode).join(',')).join('\r\n')
}
function bomRows(){
 const parts=new Map();
 for(const p of project.parts)if(!['note','ground','junction'].includes(p.type)){
  const key=[partTitle(p),caption(p),p.moduleId,p.type==='led'?p.color:''].join('/');
  if(!parts.has(key))parts.set(key,[[],partTitle(p),caption(p),p.moduleId||'',p.type==='led'?p.color:'']);
  parts.get(key)[0].push(p.id)
 }
 return [['位号','数量','名称','规格','元件 ID','颜色'],...[...parts.values()].map(([ids,...other])=>[ids.join(', '),ids.length,...other])]
}
function spice(){
 const ground=project.parts.find(p=>p.type==='ground')||project.parts.find(p=>p.type==='battery');
 if(!ground)throw Error('请先放置接地或电源。');
 const g=analysis.pinNet[ground.id+':'+(ground.type==='ground'?0:1)];
 const net=k=>analysis.pinNet[k]===g?'0':analysis.pinNet[k];
 const lines=['* TraceGarden DC export / LEDs approximated with piecewise linear sources'];
 for(const p of project.parts){
  if(['note','ground','junction'].includes(p.type))continue;
  const a=net(p.id+':0'),b=net(p.id+':1'),v=p.value;
  if(p.type==='battery'&&p.pulse){
   const m=p.pulse
   const params=[m.low,m.high,m.delay,m.rise,m.fall,m.width,m.period]
   if(m.cycles)params.push(m.cycles)
   lines.push(['V'+p.id,a,b,'DC',v,'PULSE('+params.join(' ')+')'].join(' '))
  }else if(['npn','pnp'].includes(p.type)){
   const model='TG_'+p.id
   lines.push(['Q'+p.id,net(p.id+':2'),b,a,model].join(' '),'.model '+model+' '+p.type.toUpperCase()+' (BF='+v+')')
  }else if(p.type==='vcvs')lines.push(['E'+p.id,a,b,net(p.id+':2'),net(p.id+':3'),v].join(' '))
  else if(p.type==='pot'){
   lines.push(['R'+p.id+'_A',a,b,Math.max(.001,v*(p.tap??.5))].join(' '),['R'+p.id+'_B',b,net(p.id+':2'),Math.max(.001,v*(1-(p.tap??.5)))].join(' '))
  }else if(['ammeter','voltmeter'].includes(p.type))lines.push(['R'+p.id,net(p.id+(p.type==='ammeter'?':2':':1')),a,v].join(' '))
  else if(['led','diode'].includes(p.type))lines.push(`B${p.id} ${a} ${b} I=max(0,(v(${a},${b})-${v})/1)`);
  else if(p.type==='switch')lines.push(`R${p.id} ${a} ${b} ${v?'.001':'1e12'}`);
  else{
   const prefix=({current:'I',battery:'V',resistor:'R',capacitor:'C',inductor:'L'})[p.type];
   if(!prefix)throw Error(p.id+' 暂无 SPICE 模型，已取消导出。');
   lines.push(`${prefix}${p.id} ${a} ${b} ${v}`)
  }
 }
 return lines.concat(['.op','.end','']).join('\n')
}
async function pngBlob(){
 const img=new Image(),uri=URL.createObjectURL(new Blob([exportArt()],{type:'image/svg+xml'}));
 try{
  img.src=uri;await img.decode();const c=document.createElement('canvas');
  const rate=Math.min(2.5,4096/Math.max(img.width,img.height));
  c.width=Math.max(1,img.width*rate);c.height=Math.max(1,img.height*rate);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  return await new Promise((ok,bad)=>c.toBlob(b=>b?ok(b):bad(Error('图像过大，请导出 SVG。'))))
 }finally{URL.revokeObjectURL(uri)}
}
async function exportFile(kind,returnBlob=false){
 let name=project.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,72),blob;
 if(project.eda&&['outline_dxf','outline_svg'].includes(kind)&&!project.board.profile36)throw Error('没有已核对的闭合板框')
 switch(kind){
  case 'cleanCopy':{
   const {original, ...clean}=project
   name+='-detached.tgarden';blob=new Blob([JSON.stringify(clean,null,2)],{type:'application/json'});break
  }
  case 'save':name+='.tgarden';blob=new Blob([JSON.stringify(project,null,2)],{type:'application/json'});break;
  case 'csv':name+='-BOM.csv';blob=new Blob([csvText(bomRows())],{type:'text/csv'});break;
  case 'net':name+='-nets.json';blob=new Blob([JSON.stringify(analysis,null,2)],{type:'application/json'});break;
  case 'outline_svg':name+='-outline.svg';blob=new Blob([Profile36.svg(project.board)],{type:'image/svg+xml'});break
  case 'outline_dxf':name+='-outline.dxf';blob=new Blob([Fixture.drawing(project.board)],{type:'application/dxf'});break
  case 'svg':name+='-'+activeView()+'.svg';blob=new Blob([exportArt()],{type:'image/svg+xml'});break;
  case 'png':name+='-'+activeView()+'.png';blob=await pngBlob();break;
  case 'ino':name+=(Code40.part()?'-'+Code40.part().id:'')+'.ino';blob=new Blob([Code40.get()],{type:'text/plain'});break;
  case 'cir':name+='.cir';blob=new Blob([spice()],{type:'text/plain'});break;
  case 'fzz':
   if(project.board.profile36&&(project.board.profile36.length>1||Math.abs(Profile36.metrics(project.board.profile36).area-project.board.w*project.board.h*.254*.254)>1e-5))throw Error('FZZ 输出不支持异形板框，建议使用原生工程或 KiCad PCB')
   name+='.fzz';blob=await Fritzing.write(project);break;
  case 'original':name+='-original.'+project.original.ext;blob=new Blob([Uint8Array.from(atob(project.original.data),c=>c.charCodeAt(0))]);break;
  case 'fzpz':name+='-'+component().id+'.fzpz';blob=await Fritzing.writePart(component());break;
  case 'kicad_pcb':case 'kicad_sch':case 'netlist':{
   let ext=kind==='netlist'?'net':kind;name+='.'+ext;blob=await Formats.write(project,ext);break
  }
  case 'tht':
  case 'fab':{
   if(project.eda)throw Error('导入工程存在非标准焊盘或图层，无法安全使用简化生产输出。');
   const positions=pinPositions(project,'pcb');
   if(!project.parts.some(p=>p.pins.length))throw Error('没有可导出的焊盘。');
   if(computed.wires.some(w=>w.unrouted||w.implicit))throw Error('请先在 PCB 视图自动布线或显式连接所有飞线。');
   const findings=Engine.check(computed,positions,analysis);
   if(findings.length)throw Error('请先在 PCB 视图修复布局问题。'+findings[0].message);
   name+=kind==='tht'?'-THT-CAM.zip':'-PCB-PREVIEW.zip';blob=await Fab.write(computed,positions,kind==='tht');break
  }
 }
 if(returnBlob===true)return blob
 await saveFile(name,blob)
}
function exportsDialog(){
 modal('导出',(project.eda?.rules51?action('rules51','pcb','原板设计规则','EAGLE · KiCad 项目规则'):'')+action('save','save','迹光工程','.tgarden')+action('svg','image','当前图纸','SVG')+action('png','image','高清图片','PNG')+action('csv','list','物料清单','CSV')+action('net','wire','网表与直流读数','JSON')+action('ino','code','Arduino 源码','.ino')+
 (project.original?action('original','folder','还原导入时的原件','不含修改')+action('cleanCopy','save','另存无原件副本','仍含代码与笔记'):'')+
 '<p>以下为实验性转换。符号和封装为近似表示，请在目标软件中复核，禁止直接投产。</p>'+
 action('copy51','pcb','KiCad 板图迁移','原文件生成副本')+action('kicad_pcb','pcb','KiCad 电路板','.kicad_pcb')+action('kicad_sch','sch','KiCad 原理图','.kicad_sch')+action('netlist','wire','KiCad 网表','.net')+action('cir','bolt','SPICE 直流网表','.cir')+action('fzz','folder','Fritzing 工程','.fzz')+(component()?.pins.length?action('fzpz','box','选中元件','.fzpz'):'')+action('fab','pcb','Gerber 与钻孔预览','ZIP')+action('tht','pcb','双层通孔 CAM · 1 mm 孔','ZIP')+'<p>限轴向电阻 10.16 mm、LED 2.54 mm、电源端子 5.08 mm、接地测试孔。输出前请确认实物引脚与孔径，打样前须独立复核。</p>')
}
function examples(){
 modal('Fritzing 示例 · '+EXAMPLES.length+' 份',`<p>上游原始工程，由 Fritzing 及各贡献者提供。载入后可撤销。部分元件、封装和走线将简化。</p><input id="findDemo" placeholder="搜索示例名"><div id="demos"></div>`);
 const list=()=>$('#demos').innerHTML=EXAMPLES.map(([n],i)=>n.toLowerCase().includes($('#findDemo').value.toLowerCase())?`<button class="action" data-demo="${i}">${icon('folder',15)}${esc(n.split('/').at(-1))}</button>`:'').join('');
 list();$('#findDemo').oninput=list
}
async function openDemo(i){
 const [n,d]=EXAMPLES[i];
 await importFile(new File([Uint8Array.from(atob(d),c=>c.charCodeAt(0))],n.split('/').at(-1)))
}
function localRoute(target){
 const moves=w=>target?w.id===target:!!w.unrouted||!!w.implicit
 const wires=computed.wires.map(w=>({...w,routeLock:w.routeLock||(!moves(w)&&!w.implicit)}))
 const result=Engine.route({...computed,wires},pinPositions(project,'pcb'))
 if(result.error)throw Error(result.error)
 const solved=computed.wires.filter(w=>moves(w)&&!w.routeLock&&result.routes[w.id])
 if(!solved.length){show('未找到可增量布线的通路，现有走线已保留');return}
 commit(()=>{
  for(const w of solved){
   const r=result.routes[w.id]
   if(w.derived)(project.busRoutes??={})[[w.a,w.b].sort().join('|')]=r
   else Object.assign(w,r,{unrouted:false})
  }
 })
 show('已局部布线 '+solved.length+' 条，其余走线保持原位。请复核净距。')
}
function route(){
 if(!Engine.available)throw Error('Rust 计算核心不可用。');
 const q=Engine.route(computed,pinPositions(project,'pcb'));
 if(q.error)throw Error(q.error);
 commit(()=>{
  project.busRoutes={};
  for(const w of computed.wires){
   if(w.routeLock)continue;
   const route=q.routes[w.id];
   if(w.derived){
    if(route)project.busRoutes[[w.a,w.b].sort().join('|')]=route;
   }else if(route)Object.assign(w,route,{unrouted:false});
   else w.unrouted=true
  }
 });
 show(`自动布线 · ${Object.keys(q.routes).length} 条成功 · ${q.failed.length} 条未完成`)
}
