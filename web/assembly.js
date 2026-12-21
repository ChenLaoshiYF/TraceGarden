// Labels and image registration are processed entirely in memory.
const Assembly=(()=>{
 'use strict'
 const part=p=>Room.type(p)&&!['ground','junction','note','via'].includes(p.type)
 const identity=(q,p)=>[q.name,p.id,p.moduleId||p.type,p.value??null,partTitle(p)]
 function pack(q,p,batch){
  if(typeof batch!=='string'||batch.length>64)throw Error('批次不能超过 64 字符。')
  const data='TG1/'+encodeURIComponent(JSON.stringify([...identity(q,p),batch]))
  if(data.length>1450)throw Error('器件名称过长，无法制码。')
  return data
 }
 function unpack(q,data){
  let value
  try{if(data.length<=1450&&data.startsWith('TG1/'))value=JSON.parse(decodeURIComponent(data.slice(4)))}catch{}
  if(!Array.isArray(value)||value.length!==6||typeof value[5]!=='string'||value[5].length>64)throw Error('请使用 TraceGarden 物料标签。')
  const p=q.parts.find(t=>t.id===value[1]&&part(t))
  if(!p||!identity(q,p).every((v,i)=>v===value[i]))throw Error('工程、位号或规格不一致，已阻止跳转。')
  return {p,batch:value[5]}
 }
 function canvas(w,h){
  const c=document.createElement('canvas')
  c.width=w;c.height=h;return c
 }
 function label(q,p,batch){
  const code=qrcode(0,'M');code.addData(pack(q,p,batch));code.make()
  const count=code.getModuleCount(),step=Math.ceil(540/(count+8)),w=(count+8)*step
  const c=canvas(w,w+94),ctx=c.getContext('2d')
  ctx.fillStyle='#fff';ctx.fillRect(0,0,w,c.height);ctx.fillStyle='#000'
  for(let i=0;i<count;i++)for(let j=0;j<count;j++)if(code.isDark(i,j))ctx.fillRect((j+4)*step,(i+4)*step,step,step)
  ctx.textAlign='center';ctx.font='bold 28px sans-serif';ctx.fillText(p.id+'   '+caption(p),w/2,w+23,w-48)
  ctx.font='22px sans-serif';ctx.fillText((q.name+'   '+batch).trim(),w/2,w+62,w-48)
  return c
 }
 function scan(c){
  const r=jsQR(c.getContext('2d').getImageData(0,0,c.width,c.height).data,c.width,c.height)
  if(!r)throw Error('未找到可读二维码。请靠近标签并对焦。')
  return r.data
 }
 function frame(v){
  const w=v.videoWidth||v.naturalWidth,h=v.videoHeight||v.naturalHeight
  if(!w||!h)throw Error('没有可用图像。')
  const k=Math.min(1,2048/Math.max(w,h)),c=canvas(Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k)))
  c.getContext('2d').drawImage(v,0,0,c.width,c.height)
  return c
 }
 async function photo(f){
  if(!f||f.size>16*1024*1024||!/\.(png|jpe?g|webp)$/i.test(f.name))throw Error('请选择不超过 16 MiB 的 PNG、JPEG 或 WebP。')
  const url=URL.createObjectURL(f),i=new Image()
  try{i.src=url;await i.decode();return frame(i)}finally{URL.revokeObjectURL(url)}
 }
 function save(name,c){
  return new Promise((done,fail)=>c.toBlob(blob=>blob?saveFile(name+'.png',blob).then(done,fail):fail(Error('图像编码失败。'))))
 }
 function session(){
  const dlg=$('#modal'),body=$('#panel10'),note=$('#notice11'),v=$('#live13'),input=$('#photo13')
  let stream,serial=0,active=true,loaded,speaking=false
  const tell=s=>note.textContent=s
  const guard=f=>async(...a)=>{try{await f(...a)}catch(e){if(e.name!=='AbortError')tell(e.message||String(e))}}
  function stop(){
   serial++
   if(stream)stream.getTracks().forEach(t=>t.stop())
   stream=null
   if(v){v.srcObject=null;v.hidden=true}
   if(speaking){
    if(window.traceFiles?.speak)window.traceFiles.speak('').catch(()=>{})
    else window.speechSynthesis?.cancel()
    speaking=false
   }
  }
  function visibility(){if(document.hidden)stop()}
  function close(){
   if(!active)return
   active=false;stop();obs.disconnect()
   document.removeEventListener('visibilitychange',visibility);dlg.removeEventListener('close',close)
  }
  const obs=new MutationObserver(()=>{if(!body.isConnected||!dlg.open)close()})
  obs.observe($('#content'),{childList:true});obs.observe(dlg,{attributes:true,attributeFilter:['open']})
  dlg.addEventListener('close',close);document.addEventListener('visibilitychange',visibility)
  input.onchange=guard(async()=>{const f=input.files[0];input.value='';if(f)loaded(await photo(f))})
  const pick=guard(async fn=>{
   stop();loaded=fn
   if(window.traceFiles){const c=await photo(await window.traceFiles.open());if(active)fn(c)}
   else input.click()
  })
  const camera=guard(async fn=>{
   if(stream){if(v.readyState<2||v.videoWidth<16)throw Error('等待相机就绪。');const c=frame(v);stop();fn(c);return}
   if(!navigator.mediaDevices?.getUserMedia)throw Error('此设备不支持直接取景，请导入照片。')
   const token=++serial
   const video={facingMode:{ideal:'environment'},width:{ideal:1600}}
   let s
   try{s=await navigator.mediaDevices.getUserMedia({video,audio:false})}
   catch(e){
    // Some camera drivers briefly drop the device from enumeration after stop().
    if(!['NotFoundError','NotReadableError'].includes(e.name))throw e
    await new Promise(ok=>setTimeout(ok,700))
    if(!active||token!==serial)return
    try{s=await navigator.mediaDevices.getUserMedia({video,audio:false})}
    catch{throw Error('未找到可用相机。请关闭其他占用相机的程序，或导入照片。')}
   }
   if(!active||token!==serial){s.getTracks().forEach(t=>t.stop());return}
   stream=s;v.srcObject=s;v.hidden=false
   try{await v.play()}catch(e){stop();throw e}
   tell('取景中 · 再点一次相机即可拍摄并关闭取景。')
  })
  return {tell,guard,stop,pick,camera,readAloud:msg=>{speaking=true;return speak(msg)}}
 }
 const controls='<input id="photo13" type="file" accept="image/png,image/jpeg,image/webp" hidden><video id="live13" playsinline muted hidden></video>'
 function instruction(p,index){
  return `第 ${index+1} 步。安装 ${p.id}，${partTitle(p)}，${caption(p)===partTitle(p)?'':caption(p)+'，'}旋转 ${p.pcb.r||0} 度。核对首脚 ${p.pins[0]}。`
 }
 async function speak(msg){
  if(window.traceFiles?.speak)return window.traceFiles.speak(msg)
  const s=window.speechSynthesis
  const voice=s?.getVoices().find(v=>v.localService&&/^zh/i.test(v.lang))
  if(!voice)throw Error('未找到本机离线中文语音。请启用中文语音后重试。')
  s.cancel()
  const u=new SpeechSynthesisUtterance(msg)
  u.voice=voice;u.lang=voice.lang
  u.onerror=e=>{if(!['interrupted','canceled'].includes(e.error))show('语音输出失败 · '+e.error)}
  s.speak(u)
 }
 function open(scanMode=false){
  const q=project,parts=q.parts.filter(part)
  if(!parts.length)throw Error('请先放置要装配的元件。')
  let i=Math.max(0,parts.findIndex(p=>p.id===selected)),current
  modal('装配　/　物料追踪',`<div class="instrument" id="panel10"><div id="tool11">
   <div class="split10"><div id="left10">
    <label>装配顺序<select id="ref13">${parts.map((p,j)=>`<option value="${j}">${j+1}　${esc(p.id)}　${esc(partTitle(p))}</option>`).join('')}</select></label>
    <div class="buttons13"><button id="prev13">上一步</button><button id="next13">下一步</button></div>
    <p id="line13"></p>
    <div class="buttons13"><button id="say13">朗读本步</button><button id="stop13">停止</button></div>
    <label>供应商 / 批次<input id="batch13" maxlength="64" placeholder="选填，例如 LOT-2411"></label>
    <small>标签含工程名、位号、规格与批次。仅在本地解码，请勿公开敏感数据。</small>
   </div><div id="right10">
    <div class="buttons13"><button id="read13">读取标签图片</button><button id="cam13">相机 / 拍码</button></div>
    ${controls}<div id="code13"></div>
   </div></div>
   <div class="bottom10"><span id="notice11" role="status"></span><button id="save13">保存标签</button><button id="locate13" class="primary">定位 PCB</button></div>
  </div></div>`)
  const {guard,stop,tell,pick,camera,readAloud}=session(),field=$('#batch13')
  function render(){
   const p=parts[i];$('#ref13').value=i;$('#line13').textContent=instruction(p,i)
   $('#prev13').disabled=!i;$('#next13').disabled=i===parts.length-1
   $('#code13').innerHTML='';current=null
   try{current=label(q,p,field.value);$('#code13').append(current);tell(p.id+'　'+(field.value||'未填批次'))}catch(e){tell(e.message)}
   $('#save13').disabled=!current
  }
  function locate(){
   const p=parts[i]
   stop();$('#modal').close();changeView('pcb');choose(p.id);cx=p.pcb.x;cy=p.pcb.y;hasFit=false;scale=Math.max(scale,1);draw()
   show(p.id+'　'+(field.value||caption(p)))
  }
  function read(c){
   const {p,batch}=unpack(q,scan(c))
   i=parts.indexOf(p);field.value=batch;render()
   if(scanMode)locate()
  }
  $('#read13').onclick=()=>pick(read);$('#cam13').onclick=()=>camera(read)
  $('#prev13').onclick=()=>{stop();i--;render()};$('#next13').onclick=()=>{stop();i++;render()}
  $('#ref13').onchange=e=>{stop();i=+e.target.value;render()};field.oninput=render
  $('#say13').onclick=guard(()=>readAloud(instruction(parts[i],i)));$('#stop13').onclick=stop
  $('#save13').onclick=guard(()=>save('TG-'+parts[i].id,current));$('#locate13').onclick=locate
  render()
  if(scanMode)tell('拍码或读取图片，校验后自动跳转。')
 }
 return {open,part,label,scan,pack,unpack,canvas,controls,session,save,photo,speak,instruction}
})()
