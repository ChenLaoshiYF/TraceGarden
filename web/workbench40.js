const Settings40=(()=>{
 'use strict'
 const defaults={wireBar:true,altDelete:true,hit:17,wheel:100,invert:false,font:14,tab:2,board:'',showKits:true}
 const saved=stored('preferences40',{})
 const pref={...defaults}
 for(const k of Object.keys(defaults))if(typeof saved?.[k]===typeof defaults[k])pref[k]=saved[k]
 for(const [k,a,b] of [['wheel',40,200],['hit',10,30],['font',11,26],['tab',2,8]])pref[k]=Math.max(a,Math.min(b,Math.round(pref[k])))
 if(![2,4,8].includes(pref.tab))pref.tab=defaults.tab
 if(!FLASH40.some(t=>t[0]===pref.board))pref.board=''
 const get=k=>pref[k]
 const version='0.40.4'
 const addresses=Object.freeze({site:'https://chenlaoshiyf.github.io/TraceGarden/',update:'https://chenlaoshiyf.github.io/TraceGarden/#download',repo:'https://github.com/ChenLaoshiYF/TraceGarden',platformio:'https://docs.platformio.org/en/latest/core/installation/index.html'})
 async function link(key){
  if(!Object.hasOwn(addresses,key))return
  const url=addresses[key]
  try{
   if(window.traceBench)await window.traceBench.request(key)
   else if(window.traceFiles?.website)await window.traceFiles.website(key)
   else window.open(url,'_blank','noopener,noreferrer')
  }catch{
   const target=$('#settingsNote40')||$('#fwState40')
   if(target){target.textContent='请在系统浏览器打开 '+url;target.tabIndex=0;target.focus()}
   else show(url)
  }
 }
 function apply(){
  const css=document.documentElement.style
  css.setProperty('--codeSize40',pref.font+'px')
  css.setProperty('--codeLine40',Math.round(pref.font*1.62)+'px')
  css.setProperty('--tabs40',pref.tab)
 }
 function init(){
  apply()
  showGrid=stored('grid40',showGrid)!==false
  CodeAid40.init()
 }
 const sections=[['style','显示与画布','grid'],['wire','布线与选择','wire'],['code','代码与设备','code'],['about','关于与更新','help']]
 const checks=()=>({light10:document.body.classList.contains('light10'),grid40:showGrid,pattern15:document.body.classList.contains('pattern15'),ruler15:!!stored('ruler15',true),list15:document.body.classList.contains('list15')})
 function open(which='style'){
  const live=checks()
  const toggle=(key,label,help='')=>`<label class="settingPair40"><span>${label}${help?'<small>'+help+'</small>':''}</span><input type="checkbox" role="switch" data-setting40="${key}" ${(Object.hasOwn(live,key)?live[key]:pref[key])?'checked':''}></label>`
  const options=(key,label,items)=>`<label class="settingPair40"><span>${label}</span><select data-setting40="${key}">${items.map(([v,k])=>'<option value="'+v+'" '+(pref[key]===v?'selected':'')+'>'+esc(k)+'</option>').join('')}</select></label>`
  const range=(key,label,min,max,step,unit)=>`<label class="settingPair40"><span>${label}</span><span class="range40"><input type="range" data-setting40="${key}" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${pref[key]}"><output>${pref[key]+unit}</output></span></label>`
  modal('设置',`<div id="settings40" class="instrument">
  <aside aria-label="设置分类">${sections.map(([id,label,ic])=>'<button data-section40="'+id+'">'+icon(ic,17)+label+'</button>').join('')}</aside>
  <div class="settingsBody40">
   <section data-page40="style"><h3>显示与画布</h3>
    ${toggle('light10','浅色工作区','原理图纸张和 PCB 层色独立保留')}
    ${toggle('grid40','显示背景网格')}
    ${toggle('ruler15','显示标尺')}
    ${toggle('list15','元件库紧凑列表')}
    ${toggle('showKits','主页显示 STM32 / ESP32 快捷入口')}
    ${range('wheel','滚轮缩放速度',40,200,10,'%')}
    ${toggle('invert','反转滚轮缩放方向')}
   </section>
   <section data-page40="wire"><h3>布线与选择</h3>
    ${toggle('wireBar','选中导线后显示快捷条','单独拔下 A 或 B 端，保留线身和另一端')}
    ${toggle('altDelete','Alt + 单击快速删除导线','仅在没有接线起点时使用，锁定走线受保护')}
    ${range('hit','线身最小点击宽度',10,30,1,' px')}
    ${toggle('pattern15','用纹理区分导线颜色')}
    <h4>各视图默认走线</h4>
    ${[['bb','面包板'],['sch','原理图'],['pcb','PCB']].map(([k,l])=>'<label class="settingPair40"><span>'+l+'</span><select data-mode40="'+k+'">'+[['orth','直角'],['diag','45°'],['free','直线']].map(([v,n])=>'<option value="'+v+'" '+(Wiring.getMode(k)===v?'selected':'')+'>'+n+'</option>').join('')+'</select></label>').join('')}
    <p>拖线身改形状，拖插头换孔。右键打开操作菜单，Delete 删除，Ctrl+Z 撤销。接线中用 Backspace 撤回折点。</p>
   </section>
   <section data-page40="code"><h3>代码与设备</h3>
    ${range('font','代码字号',11,26,1,' px')}
    ${options('tab','Tab 空格数',[[2,'2 空格'],[4,'4 空格'],[8,'8 空格']])}
    <label class="settingPair40 settingBoard40"><span>工程主程序的默认开发板</span><select data-setting40="board">${Code40.options(pref.board,'每次手动选择')}</select></label>
    ${Compute51.settings()}
    <h4>本机工具链</h4>
    <p id="pioStatus40">${window.traceBench?'可手动检查 PlatformIO Core。首次编译会联网下载对应平台和编译器。':'本平台可编辑并导出 Arduino 与 PlatformIO 工程。需要本地编译或烧录时，请使用 Windows 安装版。'}</p>
    <div class="siteTools40">${window.traceBench?'<button id="probePio40">检查工具链</button>':''}<button data-link40="platformio">安装指南 ↗</button><button data-do="firmware40">编译与烧录</button></div>
    <p>项目只保存源代码。设备端口、编译目录和写入授权不会随工程传递。打开工程不会自动编译、打开串口或写入设备。</p>
   </section>
   <section data-page40="about"><div class="product40">${$('.brand svg')?.outerHTML||''}<div><h3>迹光 TraceGarden EDA</h3><span>版本 ${version} · ${window.traceBench?'Windows x64':window.TracePicker?'HarmonyOS / OpenHarmony':window.webkit?.messageHandlers?.tracegarden?'macOS':window.traceFiles?'Android':'本地编辑器'}</span></div></div>
    <div class="settingPair40"><span>开发者</span><strong>小陈同学 · 小余同学</strong></div>
    <h4>软件更新</h4>
    <p>前往迹光官网下载当前系统的安装包，保留一份可编辑工程后再升级。请先结束烧录并断开串口。</p>
    <div class="siteTools40"><button data-link40="update">更新下载 ↗</button><button data-link40="site">官网首页 ↗</button><button data-link40="repo">GitHub ↗</button></div>
    <p class="url40">${addresses.site}</p>
    <h4>软件与许可</h4><p>编辑器使用 Rust 计算核心。Fritzing 元件库、示例和第三方模块的来源与许可见随附的 NOTICE.md。封装、电气模型与仿真范围请查阅项目文档。</p>
   </section>
  </div>
  <div class="settingsFoot40"><button data-link40="update">官网与更新 ↗</button><span id="settingsNote40" role="status">设置保存在本机</span><button id="resetSettings40">恢复默认</button><button data-do="close">关闭</button></div>
  </div>`)
  const box=$('#settings40'),pages=box.querySelectorAll('[data-page40]'),nav=[...box.querySelectorAll('[data-section40]')]
  function page(key){
   which=key
   for(const el of pages)el.hidden=key!==el.dataset.page40
   for(const t of nav)t.setAttribute('aria-pressed',String(t.dataset.section40===key))
   box.querySelector('.settingsBody40').scrollTop=0
  }
  page(which)
  for(const [i,b] of nav.entries()){
   b.onclick=()=>page(b.dataset.section40)
   b.onkeydown=e=>{
    const s=['ArrowRight','ArrowDown'].includes(e.key)?1:['ArrowLeft','ArrowUp'].includes(e.key)?-1:0
    if(!s)return
    e.preventDefault()
    const next=nav[(i+s+nav.length)%nav.length];next.focus();next.click()
   }
  }
  for(const b of box.querySelectorAll('[data-link40]'))b.onclick=()=>link(b.dataset.link40)
  Compute51.bind()
  const probe=$('#probePio40')
  if(probe)probe.onclick=async()=>{
   probe.disabled=true
   const out=$('#pioStatus40')
   try{
    out.textContent='正在检查本机环境…'
    const r=await window.traceBench.request('status')
    out.textContent=r.log||'请检查 PlatformIO 安装。'
   }catch(e){out.textContent=e.message}
   finally{probe.disabled=false}
  }
  function special(k,v){
   if(checks()[k]===v)return
   if(k==='light10')Workspace.toggleTheme()
   else if(k==='grid40'){showGrid=v;storeLocal('grid40',v)}
   else if(k==='list15')$('#density15').click()
   else Studio.toggle(k)
  }
  function changed(){
   apply()
   const saved=storeLocal('preferences40',pref)
   const y=$('#catalog').scrollTop
   library();$('#catalog').scrollTop=y;refresh()
   $('#settingsNote40').textContent=saved?'已保存到本机':'存储空间不足，仅本次有效'
  }
  for(const el of box.querySelectorAll('[data-setting40]')){
   el.oninput=()=>{
    const k=el.dataset.setting40
    const v=el.type==='checkbox'?el.checked:typeof defaults[k]==='number'?Number(el.value):el.value
    if(el.type==='range')el.nextElementSibling.textContent=v+(k==='wheel'?'%':' px')
    if(Object.hasOwn(live,k))special(k,v)
    else pref[k]=v
    if(k==='board')Code40.bind('')
    if(el.type==='range'){apply();return}
    changed()
   }
   if(el.type==='range')el.onchange=changed
  }
  for(const el of box.querySelectorAll('[data-mode40]'))el.onchange=()=>{Wiring.setMode(el.dataset.mode40,el.value);changed()}
  $('#resetSettings40').onclick=()=>{
   Object.assign(pref,defaults)
   storeLocal('lagBackend51','auto');storeLocal('lagFast51','cpu');storeLocal('lagReport51',null)
   for(const k of Object.keys(live))special(k,['ruler15','grid40'].includes(k))
   for(const v of ['bb','sch','pcb'])Wiring.setMode(v,v==='pcb'?'diag':'orth')
   Code40.bind('');changed();open(which)
  }
 }
 return {get,init,link,open,version}
})()
// Contextual tools stay in screen coordinates at every canvas magnification.
const WireActions40=(()=>{
 const ui=$('#wireActions40')
 function caption(h,end,w){
  if(h?.loose39)return '悬空'
  if(h?.name)return h.name
  const [id,i]=w[end].split(':'),p=project.parts.find(p=>p.id===id)
  return p?id+' · '+p.pins[i]:w[end]
 }
 function sync(){
  const w=wire()
  ui.hidden=!w||!!routeStart||view==='code'||!['select','wire'].includes(tool)||!Settings40.get('wireBar')
  if(ui.hidden){ui.replaceChildren();return}
  const locked=w.pair10||w.routeLock,pair=view==='bb'&&project.breadboard&&plugs14?.ends.get(w.id)
  const names=['a','b'].map(e=>caption(pair?.[e],e,w))
  const end=(e,n)=>!locked&&pair?.[e]?.name&&!project.eda?
   '<button data-do="unplug'+e.toUpperCase()+'40" title="拔下 '+esc(names[n])+'，保留导线">拔 '+e.toUpperCase()+'</button>':''
  const label=names.join(' → ')
  ui.innerHTML='<b title="'+esc(label)+'">'+esc(w.id)+'</b><span title="'+esc(label)+'">'+esc(label)+'</span>'+
   end('a',0)+end('b',1)+(!locked&&w[view].length?'<button data-do="straight" title="移除所有折点">拉直</button>':'')+
   (locked?'<span class="locked40">已锁定</span>':'<button data-do="trash" title="删除这根线 · Del，Ctrl+Z 撤销">'+icon('trash',15)+'删除</button>')+
   '<button data-do="deselect40" title="取消选择" aria-label="取消选择">'+icon('close',13)+'</button>'
 }
 function remove(id){
  const w=project.wires.find(q=>q.id===id)
  if(!w||routeStart)return
  if(w.routeLock||w.pair10){show('线已锁定，请先解锁');return}
  selected=id;focusNet=''
  removeSelected()
 }
 function hitWidth(n){
  const floor=Settings40.get('hit')
  const touch=matchMedia('(pointer: coarse)').matches
  return Math.max(n,(touch?Math.max(26,floor):floor)/Math.max(.04,scale))
 }
 return {sync,remove,hitWidth}
})()

const KitShelf40=(()=>{
 const series=()=>cat==='STM32'?'STM32':cat==='ESP32'?'Espressif':''
 function open(key){
  cat=cat===key?'常用':key;family7='';pageSize=36;$('#query').value='';library();$('#catalog').scrollTop=0
 }
 function heading(){
  if(!series()&&(!Settings40.get('showKits')||cat!=='常用'||$('#query').value.trim()))return ''
  return '<div role="group" id="kits40" aria-label="常用开发板">'+['STM32','ESP32'].map((k,i)=>
   '<button data-do="'+(i?'esp40':'stm40')+'" aria-pressed="'+(cat===k)+'" title="筛选 '+k+' 系列">'+icon('parts15',14)+k+'</button>').join('')+
   '<button data-do="mcu14" title="核对引脚、搜索所有单片机">引脚表</button></div>'
 }
 function match(p,text){
  if(!p.mcu14||text.includes(':'))return false
  const norm=t=>t.toLowerCase().replace(/nucleo|[\s._-]+/g,'')
  const key=norm(text)
  return !!key&&(norm(p.name).includes(key)||p.pins.some(t=>norm(t).includes(key)))
 }
 function extent(p){
  const {x,y,r}=p.bb
  let w=85,h=65
  if(p.mcu14){
   const [lo,hi,a,b]=Controllers.bounds(p)
   w=Math.max(-lo+(p.mcu14==='Espressif'?38:0),hi)
   h=Math.max(-a,b)
  }else if(unoLayout39(p)){w=247;h=188}
  else if(p.external39||developmentBoard(p)){w=Math.max(160,p.pins.length*4);h=100}
  else if(p.anchor14){w=h=8}
  if(r%180)[w,h]=[h,w]
  return {left:x-w,right:x+w,top:y-h,bottom:y+h}
 }
 function station(p,frames){
  const left=Math.max(...frames.map(f=>f.x+f.w))+32,top=Math.min(...frames.map(f=>f.y))
  const occupied=project.parts.map(extent).filter(t=>t.right+32>=left)
  const {right:w,bottom:h}=extent({...p,bb:pos(0,0)})
  // Try either side of each previously placed accessory. A long row of modules
  // stays compact, without assuming a fixed height or a shared origin.
  const xs=new Set([left]),ys=new Set([top])
  for(const t of occupied){
   if(t.right+32>left)xs.add(t.right+32)
   if(t.bottom+30>top)ys.add(t.bottom+30)
  }
  let score=Infinity,best
  for(const x of xs){
   const tx=Math.ceil(x+w)
   if(tx-left>score)continue
   for(const y of ys){
    const ty=Math.ceil(y+h),cost=Math.hypot(tx-left,(ty-top)*1.13)
    if(cost>=score||occupied.some(t=>t.right+24>tx-w&&t.left-24<tx+w&&t.bottom+24>ty-h&&t.top-24<ty+h))continue
    score=cost;best=pos(tx,ty)
   }
  }
  return best
 }
 function newDeck(){
  const benches14=structuredClone(Benches.config(project))
  const edge=Math.max(...Benches.atlas(project).frames.map(f=>f.x+f.w),
   ...project.parts.filter(p=>Benches.accessory(p)).map(p=>extent(p).right+16))
  const deck={kind:'half',x:Math.ceil((edge+24-120)/16)*16,y:benches14[0].y,cuts:[]}
  benches14.push(deck);Benches.verify(benches14)
  return {...project,benches14}
 }
 function prompt(d){
  const full=Benches.config(project).length>=12
  modal('放置 '+d.name,'<p>需要跨中缝的两排空孔，每排 '+(d.pins.length/2)+' 孔。当前位置空间不足或下方有插头。</p>'+
   (full?'<p>当前已有 12 块板，请在拼装工具中调整布局。</p>':'<button class="primary wide" id="deck40">向右加一块 400 孔板并放置</button>')+
   '<button class="wide" data-do="benches">调整板型与拼装</button><button class="wide" data-do="close">返回画布</button>')
  const b=$('#deck40')
  if(b)b.onclick=()=>{
   try{$('#modal').close();addPart(d,null,true);show('已添加面包板和控制器 · Ctrl+Z 一起撤销')}
   catch(e){failure(e)}
  }
 }
 return {series,open,match,heading,extent,station,newDeck,prompt}
})()

// Search by the actual header reference, signal name, or electrical net.
// Restriction labels describe GPIO output mode only. Passive wiring is allowed.
const HeaderSearch40=(()=>{
 let lastId='',lastText=''
 const token=s=>String(s).toLowerCase().replace(/gpio/g,'io').replace(/[\s.:\-_/]+/g,'')
 function attach(p){
  const filter=$('#pinQuery40')
  if(!filter){lastId='';lastText='';return}
  const list=$('#headerList40')
  const rows=Array.from(list.querySelectorAll('button[data-focus]'))
  const items=rows.map((row,i)=>{
   const name=p.pins[i],code=Controllers.port(p,i),reason=Controllers.restriction(p,i)
   const aliases=[name,...name.split('/'),code,row.lastElementChild.textContent].map(token)
   const channel=token(name).match(/io(\d+)/)
   if(channel)aliases.push('io'+channel[1])
   row.title=code+'  '+name+(reason?'  ·  '+reason:'')+'  ·  单击高亮网络，双击居中'
   if(reason)row.dataset.note40=reason
   row.ondblclick=()=>locate(row)
   return {row,aliases}
  })
  function locate(row){
   const id=row.dataset.focus,point=pins[id]
   if(!point||view==='code')return
   focusNet=analysis.pinNet[id]
   cx=point.x;cy=point.y;scale=Math.max(scale,1.86);hasFit=false
   if(innerWidth<=1050)document.body.classList.remove('inspect')
   draw()
   show(row.title.split('  ·  单击')[0]+' · '+focusNet)
  }
  const id=p.id+'|'+p.moduleId
  if(id!==lastId){lastId=id;lastText=''}
  filter.value=lastText
  const found=$('#pinHits40')
  let active
  function run(){
   lastText=filter.value
   const key=token(filter.value)
   let count=0,exact
   active=null
   for(const {row,aliases} of items){
    const visible=!key||aliases.some(s=>s.includes(key))
    row.hidden=!visible
    if(!visible)continue
    if(!active)active=row
    if(!exact&&aliases.includes(key))exact=row
    count++
   }
   active=exact||active
   found.disabled=!active
   found.textContent=count?'定位 · '+count:'无匹配'
   list.scrollTop=0
  }
  filter.oninput=run
  filter.onkeydown=e=>{
   if(e.key==='Enter'&&active){e.preventDefault();e.stopPropagation();locate(active)}
   if(e.key==='Escape'&&filter.value){e.stopPropagation();e.preventDefault();filter.value='';run()}
  }
  found.onclick=()=>{if(active)locate(active)}
  run()
 }
 return {attach}
})()

// User-visible values are derived from the active solver result, even after resistor edits.
const ButtonBench40=(()=>{
 let hidden=false
 const bar=$('#buttonBench40')
 function showLab(){
  const wasHidden=bar.hidden
  bar.hidden=true
  if(!project.exercise40||!running||!['bb','sch'].includes(view)||routeStart||wire()||hidden)return
  const u=project.parts.find(p=>p.id==='U1'),q=u?.mcu14&&BUTTON40[u.moduleId]
  if(!q||q.name!==project.name)return
  const sw=project.parts.find(p=>p.id==='SW1'&&p.type==='switch')
  if(!sw)return
  const key=target=>q.wires.find(w=>w.b===target&&w.a.startsWith('U1:')).a
  const io=key('R1:1'),ref=key('SW1:1')
  const net=k=>analysis.pinNet[k],volt=k=>analysis.nets.find(n=>n.id===net(k))?.voltage
  const valid=analysis.ok&&['R1:1','R2:0'].every(k=>net(k)===net(io))&&net('BT1:1')===net(ref)&&[io,ref].every(k=>Number.isFinite(volt(k)))
  const text=valid?(volt(io)-volt(ref)).toFixed(3)+' V':'检查连接'
  bar.hidden=false
  $('#inputState40').textContent=u.pins[io.split(':')[1]]+'  '+text
  $('#inputState40').title=io+' 对 '+ref+' · 外部电路直流试算'
  const change=$('#toggleLoad40')
  change.textContent=sw.value?'SW1 已闭合':'SW1 已断开'
  change.setAttribute('aria-pressed',String(!!sw.value))
  change.onclick=()=>{
   commit(()=>{sw.value=sw.value?0:1;selected='SW1'})
  }
  $('#reveal40').onclick=()=>{focusNet=focusNet===net(io)?'':net(io);draw()}
  if(wasHidden&&hasFit)fit()
  $('#hideLoad40').onclick=()=>{bar.hidden=true;hidden=true;if(hasFit){fit();draw()}}
 }
 function reset(){hidden=false;bar.hidden=true}
 return {showLab,reset}
})()
