// A sketch can belong to the whole project or to a specific placed MCU. Ports,
// build evidence and machine-local paths are never serialized into a .tgarden.
const Code40=(()=>{
 const rows=FLASH40.map(([id,platform,protocol,mcu,name])=>Object.freeze({id,platform,protocol,mcu,name}))
 const byId=new Map(rows.map(t=>[t.id,t]))
 let scope='',binding=''
 function options(selected='',empty='选择开发板'){
  const group=[['ststm32','STM32 · ST-LINK'],['espressif32','ESP32 · 串口'],['atmelavr','Arduino · AVR']]
  return '<option value="">'+esc(empty)+'</option>'+group.map(([k,g])=>
   '<optgroup label="'+g+'">'+rows.filter(t=>t.platform.includes('/'+k+'@')).map(t=>
    '<option value="'+t.id+'" '+(selected===t.id?'selected':'')+'>'+esc(t.name)+'</option>').join('')+'</optgroup>').join('')
 }
 function ids(p){
  if(!p)return []
  const spec=Controllers.kit(p)
  if(spec)return spec.board?[spec.board]:[]
  if(Controllers.isNano(p))return ['nanoatmega328new','nanoatmega328']
  if(unoLayout39(p))return ['uno']
  return []
 }
 function part(){return project.parts.find(p=>p.id===scope&&Controllers.test(p))}
 function get(){const p=part();return p?p.sketch40??blank().code:project.code}
 function checkSketch(value){
  if(typeof value!=='string'||value.includes('\0'))throw Error('请使用纯文本 Arduino 草图。')
  if(part()&&value.length>524288)throw Error('器件草图最多 524288 个字符。可在工程主程序中打开大文件。')
 }
 function set(value){
  checkSketch(value)
  const p=part()
  if(p)p.sketch40=value;else project.code=value
 }
 function reset(){scope='';binding=''}
 function select(id){
  if(id!==scope){
   binding='';CodeAid40.close();$('#codeState40').textContent=''
  }
  scope=id;editStart=false;clearTimeout(editorTimer)
  selected=part()?.id||'';focusNet=''
  if(view!=='code')changeView('code');else refresh()
  $('#editor').focus({preventScroll:true})
 }
 function sync(){
  if(view!=='code')return
  const sel=$('#scope40'),p=part(),text=$('#editor')
  if(!p&&scope){scope='';binding=''}
  const opts=project.parts.filter(Controllers.test)
  sel.innerHTML='<option value="">工程 · sketch.ino</option>'+opts.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.id+' · '+p.name)+'</option>').join('')
  sel.value=scope;sel.title=sel.selectedOptions[0].textContent
  sel.onchange=()=>select(sel.value)
  if(text.value!==get()){text.value=get();text.scrollTop=0;text.scrollLeft=0}
  $('#boardCode40').textContent=byId.get(board())?.name||'选择烧录板'
 }
 function board(){
  const p=part(),known=ids(p)
  if(binding&&(!p||known.includes(binding)))return binding
  if(known.length===1)return known[0]
  const pref=Settings40.get('board')
  if(p)return known.includes(pref)?pref:''
  return byId.has(pref)?pref:''
 }
 function bind(id){binding=id;sync()}
 function loadExample(){
  const editor=$('#editor')
  if(get()!==HEART40){
   editStart=false;commit(()=>set(HEART40))
  }
  editor.focus({preventScroll:true});editor.setSelectionRange(0,0)
  show('已载入串口心跳 · 从工具栏撤销可恢复原代码')
 }
 function plan(t){return '[env:tracegarden]\nplatform = '+t.platform+'\nboard = '+t.id+'\nframework = arduino\nupload_protocol = '+t.protocol+'\nmonitor_speed = 115200\n'}
 function projectZip(t,source){
  const text='TraceGarden · '+t.name+'\n'+t.mcu+' · '+t.protocol+'\n\n在解压目录运行 pio run 编译。先核对芯片、板型、闪存、接口及接线。串口监视器默认 115200 8N1。\n不含密钥、设备端口、第三方库或已生成的固件。\n'
  return Fritzing.zip({'platformio.ini':plan(t),'src/main.ino':source,'README.txt':text},true)
 }
 return {select,reset,sync,get,set,checkSketch,part,loadExample,board,bind,ids,options,projectZip,byId,plan}
})()
const Firmware40=(()=>{
 const native=()=>window.traceBench
 const call=(op,args,log)=>native().request(op,args,log)
 let current=null,built=null,run=null,scanPromise=null,serial=null,consoleText='',lastLine='',lastJob=null
 const active=u=>current===u&&$('#modal').open&&!!$('#fw40')
 const valid=t=>!!t&&!!built&&t.id===built.board&&Code40.get()===built.code&&built.owner===(Code40.part()?.id||'')
 function drawLog(text){
  const box=$('#log40')
  if(!box)return
  box.textContent=text||'—'
  box.scrollTop=box.scrollHeight
 }
 function status(text,kind=''){
  const el=$('#fwState40')
  if(el){el.textContent=text;el.dataset.tone=kind}
 }
 function diagnostic(u){
  const button=$('#jumpError40')
  if(!button)return
  button.hidden=true
  const t=Code40.byId.get($('#fwBoard40').value)
  if(u.tab!=='log'||run||!lastJob||!t||t.id!==lastJob.board||Code40.get()!==lastJob.code||lastJob.owner!==(Code40.part()?.id||''))return
  const clean=lastLine.replace(/\u001b\[[0-9;]*m/g,'')
  const match=clean.match(/(?:^|[\\/\s])main\.ino:(\d+)(?::(\d+))?:\s*(?:fatal\s+)?error:\s*([^\n\r]+)/im)
  if(!match)return
  const row=+match[1],col=+(match[2]||1)
  if(!row||row>lastJob.code.split('\n').length)return
  button.hidden=false
  button.textContent='定位 '+row+' 行 '+col+' 列  ›  '+match[3]
  button.title=match[3]
  button.onclick=()=>{
   if(!active(u)||!lastJob||Code40.get()!==lastJob.code||lastJob.owner!==(Code40.part()?.id||''))return
   $('#modal').close()
   CodeAid40.line(row,col,true)
  }
 }
 function codeTab(u){
  if(!active(u))return
  for(const el of document.querySelectorAll('#fw40 [data-tab40]'))el.setAttribute('aria-pressed',String(u.tab===el.dataset.tab40))
  diagnostic(u)
  $('#serialBar40').hidden=u.tab!=='serial'
  drawLog(u.tab==='serial'?consoleText||'仅读取，不发送数据。连接串口可能使部分板卡复位。':u.tab==='source'?Code40.get():lastLine||'选择型号后编译。首次使用可能需要联网下载工具链，编译不写入设备。')
 }
 function selectedPort(u){return u.ports.find(p=>p.name===$('#fwPort40')?.value)}
 function state(u){
  if(!active(u))return
  const t=Code40.byId.get($('#fwBoard40').value),port=selectedPort(u)
  const st=t?.protocol==='stlink',ok=valid(t),local=!!native()
  const busy=!!run||u.loading
  $('#fwBoard40').disabled=busy||!!serial
  $('#fwPort40').disabled=busy||!local||!!serial
  $('#fwScan40').disabled=busy||!local||!!serial
  $('#fwBuild40').disabled=busy||!t||!local||!!serial||!Code40.get().trim()
  $('#fwCancel40').hidden=run?.op!=='compile'
  $('#fwUpload40').disabled=busy||!ok||!local||!port?.identity||!!serial||!!st!==(port?.name==='STLINK')
  $('#fwBinary40').disabled=busy||!ok||!local
  $('#fwZip40').disabled=!t
  $('#fwEdit40').disabled=run?.op==='upload'
  $('#fwConnect40').disabled=!local||busy||(!serial&&(!port?.identity||port.name==='STLINK'))
  $('#fwBaud40').disabled=!!serial
  $('#fwConnect40').textContent=serial?'断开':'连接'
  $('#fwTarget40').textContent=t?t.mcu.toUpperCase()+'  ·  '+(st?'SWD / ST-LINK':t.protocol+' / UART'):'尚未选择芯片'
  $('#fwSafety40').textContent=!local?'此平台支持编辑代码和导出 PlatformIO 工程。直接编译与写入需使用 Windows 安装版。':!t?'请按板上丝印核对型号。无法匹配时不会自动代选。':st?'只允许单个已识别的 ST-LINK。外接探针须先核对目标供电、SWD 和参考地。':'请选择设备实际串口，先断开监视器。写入会覆盖原固件，须在系统窗口另行确认。'
  $('#fwStamp40').textContent=ok?'SHA-256  '+built.proof.slice(0,16):'尚无匹配当前源码的固件'
  $('#fwStamp40').title=ok?built.proof:''
  $('#fwInfo40').textContent=t?t.platform+'  ·  '+t.id:''
  if(run)progress()
 }
 function progress(){
  if(!run||!current||!active(current))return
  const elapsed=Math.floor((Date.now()-run.at)/1000)
  let message=run.op==='compile'?'正在编译':'等待确认或写入中，请勿断开'
  if(run.op==='compile'){
   if(/Downloading|Installing|Unpacking/i.test(lastLine.slice(-330)))message='正在准备工具链，请保持联网'
   else if(Date.now()-run.updated>12000)message='工具暂未输出，可能在等待其他 PlatformIO 任务。可取消编译'
  }
  status(message+' · '+elapsed+' s','busy')
 }
 function ports(u){
  if(!active(u))return
  const t=Code40.byId.get($('#fwBoard40').value),st=t?.protocol==='stlink'
  const list=u.ports.filter(p=>u.tab==='serial'?p.name!=='STLINK':(p.name==='STLINK')===!!st)
  const el=$('#fwPort40'),old=el.value
  el.innerHTML='<option value="">'+(list.length?'请选择接口':st&&u.tab!=='serial'?'未检测到单个 ST-LINK':'无可用串口')+'</option>'+list.map(p=>'<option value="'+esc(p.name)+'">'+esc(p.title)+'</option>').join('')
  if(list.some(p=>p.name===old))el.value=old
  state(u)
 }
 async function scan(u){
  if(!native()||run||u.loading||serial)return
  u.loading=true;state(u)
  try{
   if(!scanPromise)scanPromise=call('ports').finally(()=>{scanPromise=null})
   u.ports=(await scanPromise).ports||[]
   if(active(u)){
    // A newly enumerated device on a reused COM number must be selected again.
    $('#fwPort40').value='';ports(u)
   }
  }catch(e){if(active(u))status(e.message,'error')}
  finally{u.loading=false;state(u)}
 }
 async function execute(u,op){
  if(!active(u)||run||u.loading||serial||!native())return
  const t=Code40.byId.get($('#fwBoard40').value),port=selectedPort(u),flash=op==='upload'
  if(!t||flash&&(!valid(t)||!port?.identity))return
  const job={op,owner:Code40.part()?.id||'',board:t.id,code:Code40.get()}
  if(new TextEncoder().encode(job.code).length>524288){status('单个草图超过 512 KiB。','error');return}
  if(!job.code.trim()){status('草图为空。','error');return}
  if(!flash)built=null
  job.at=job.updated=Date.now()
  run=job;lastJob=job;lastLine=flash?'核对设备和编译产物…':'准备工作目录…'
  u.tab='log';codeTab(u);state(u)
  $('#codeState40').textContent=flash?'准备写入':'正在编译'
  const timer=setInterval(progress,1000)
  let message='',tone='error'
  try{
   const result=await call(op,{board:job.board,code:job.code,...(flash?{proof:built.proof,port:port.name,identity:port.identity}:{})},tail=>{
    job.updated=Date.now();lastLine=tail;progress()
    if(current&&active(current)&&current.tab==='log')drawLog(lastLine)
   })
   lastLine=result.log||''
   if(result.ok){
    tone='ok'
    if(!flash)built={...job,proof:result.proof}
    message=flash?'烧录工具报告写入成功':'编译通过'
   }else message=result.cancelled?'已取消':flash?'写入失败':'编译失败或已取消'
  }catch(e){lastLine=message=e.message}
  finally{
   clearInterval(timer);run=null
   $('#codeState40').textContent=(job.owner?job.owner+' · ':'')+message
   if(current&&active(current)){
    state(current);status(message,tone);codeTab(current)
   }else show(message+' · 打开编译与烧录查看输出')
  }
 }
 async function binary(u){
  if(!valid(Code40.byId.get($('#fwBoard40').value))||run||u.loading)return
  u.loading=true;state(u)
  try{
   const source=built
   const result=await call('binary',{board:source.board,proof:source.proof,code:source.code})
   const entries={'README.txt':'TraceGarden · '+source.board+'\nSHA-256 (build manifest) '+source.proof+'\n\n请按对应工具的烧录布局使用。分区、引导程序和应用映像不能混用，单个 BIN 不等于整片闪存镜像。\n'}
   for(const f of result.files)entries[f.name]=Uint8Array.from(atob(f.bytes),v=>v.charCodeAt(0))
   await saveFile(source.board+'-firmware.zip',Fritzing.zip(entries))
  }catch(e){if(active(u)&&e.name!=='AbortError')status(e.message,'error')}
  finally{u.loading=false;state(u)}
 }
 async function stop(){
  const s=serial
  if(!s)return
  clearTimeout(s.timer);serial=null
  try{await call('serial-close')}catch{}
  if(current&&active(current)){state(current);status('串口已断开')}
 }
 async function start(u){
  if(serial)return stop()
  const port=selectedPort(u)
  if(!native()||!active(u)||!port||port.name==='STLINK'||u.loading||run)return
  u.loading=true;state(u)
  try{
   const baud=+$('#fwBaud40').value
   await call('serial-open',{baud,port:port.name,identity:port.identity})
   if(!active(u)){await call('serial-close');return}
   const s=serial={};consoleText=''
   status(port.name+' · '+baud+' 8N1','ok')
   async function read(){
    if(serial!==s||!active(u))return
    try{
     const r=await call('serial-read')
     if(serial!==s||!active(u))return
     if(r.text){
      consoleText=(consoleText+r.text).slice(-65536)
      if(u.tab==='serial')drawLog(consoleText)
     }
     s.timer=setTimeout(read,160)
    }catch(e){if(serial===s){await stop();if(active(u))status(e.message,'error')}}
   }
   read()
  }catch(e){if(active(u))status(e.message,'error')}
  finally{u.loading=false;state(u)}
 }
 function open(tab='log'){
  if(view!=='code'){
   const part=component()
   if(Controllers.test(part))Code40.select(part.id)
   else Code40.select('')
  }
  const p=Code40.part(),choices=Code40.ids(p)
  const opts=p?'<option value="">'+(choices.length?'请选择对应板卡':'此器件无匹配的烧录配置')+'</option>'+choices.map(id=>'<option value="'+id+'">'+esc(Code40.byId.get(id).name)+'</option>').join(''):Code40.options()
  const u=current={tab,ports:[],loading:false}
  modal('开发板　/　编译与烧录',`<div id="fw40" class="instrument">
   <section class="fwConfig40">
    <div class="fwCaption40">${esc(p?p.id+' · '+p.name:'工程主程序')}　·　Arduino C++</div>
    <label>目标板<select id="fwBoard40">${opts}</select></label>
    <strong id="fwTarget40"></strong><div id="fwInfo40"></div>
    <label>设备接口<div class="fwLine40"><select id="fwPort40" aria-label="设备接口"></select><button id="fwScan40" title="重新枚举端口">刷新</button></div></label>
    <p id="fwSafety40"></p>
    <div class="fwLine40"><button id="fwZip40">导出工程 ZIP</button><button id="fwBinary40">导出固件</button></div>
    <button id="fwInstall40">PlatformIO 安装指南 ↗</button>
   </section>
   <section class="fwConsole40">
    <div class="fwTabs40"><button data-tab40="log">构建输出</button><button data-tab40="source">当前源码</button><button data-tab40="serial">串口监视器</button></div>
    <div id="serialBar40" class="fwLine40" hidden><select id="fwBaud40" aria-label="波特率">${[9600,19200,38400,57600,115200,230400,460800,921600].map(n=>'<option '+(n===115200?'selected':'')+'>'+n+'</option>').join('')}</select><button id="fwConnect40">连接</button><button id="fwClear40">清空</button></div>
    <pre id="log40" tabindex="0"></pre>
    <button id="jumpError40" hidden></button>
    <div id="fwStamp40"></div>
   </section>
   <div class="fwBottom40">
    <span id="fwState40" role="status"></span><button id="fwEdit40">返回代码</button>
    <button id="fwCancel40" hidden>取消编译</button><button class="primary" id="fwBuild40">编译</button>
    <button id="fwUpload40">烧录到设备…</button>
   </div></div>`)
  const t=$('#fwBoard40')
  t.value=Code40.board()
  if(!t.value)t.selectedIndex=0
  t.onchange=()=>{Code40.bind(t.value);$('#fwPort40').value='';ports(u);codeTab(u);status('')}
  $('#fwPort40').onchange=()=>state(u)
  $('#fwBuild40').onclick=()=>execute(u,'compile')
  $('#fwUpload40').onclick=()=>execute(u,'upload')
  $('#fwScan40').onclick=()=>scan(u)
  $('#fwEdit40').onclick=()=>{$('#modal').close();$('#editor').focus()}
  $('#fwCancel40').onclick=()=>call('cancel').catch(e=>status(e.message,'error'))
  $('#fwBinary40').onclick=()=>binary(u)
  $('#fwInstall40').onclick=()=>Settings40.link('platformio')
  $('#fwZip40').onclick=()=>{
   const profile=Code40.byId.get(t.value)
   if(profile)saveFile(profile.id+'-source.zip',Code40.projectZip(profile,Code40.get())).catch(failure)
  }
  for(const b of document.querySelectorAll('[data-tab40]'))b.onclick=()=>{
   u.tab=b.dataset.tab40;codeTab(u);ports(u)
  }
  $('#fwConnect40').onclick=()=>start(u)
  $('#fwClear40').onclick=()=>{consoleText='';codeTab(u)}
  function dismiss(){
   if(active(u))return
   $('#modal').removeEventListener('close',dismiss)
   if(current===u){current=null;stop()}
  }
  $('#modal').addEventListener('close',dismiss)
  ports(u);codeTab(u)
  if(native()&&!run)scan(u)
  if(!native())status('本机工程导出模式')
  else if(!run&&valid(Code40.byId.get(t.value)))status('编译通过','ok')
 }
 return {open,busy:()=>!!run}
})()
