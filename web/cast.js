// Windows host. New projects, files, dialogs and edits are never broadcast automatically.
const CastView=(()=>{
 'use strict'
 let timer
 function indicator(info){
  clearTimeout(timer)
  $('#onAir13')?.remove()
  if(!info.url)return
  const b=document.createElement('button')
  b.id='onAir13';b.textContent='只读投屏 · 管理';b.onclick=()=>open().catch(failure)
  document.body.append(b)
  timer=setTimeout(()=>{b.remove();if($('#castStop13')){$('#modal').close();show('投屏已到期。')}},Math.max(0,Date.parse(info.until)-Date.now())+250)
 }
 async function open(){
  const cast=window.traceFiles?.cast
  if(!cast)throw Error('请从 Windows 安装版发起投屏。')
  let info=await cast()
  indicator(info)
  const image=await pngBlob(),url=URL.createObjectURL(image)
  modal('视图　/　只读投屏',`<div class="instrument" id="panel10"><div id="tool11">
   <div class="split10"><div id="left10">
    <label>共享范围<select id="host13"></select></label>
    <p>右侧为待发送图纸。只有点击开始或更新才会发送。接收端每 6 秒刷新，10 分钟自动结束。</p>
    <p>仅用于可信网络。HTTP 未加密，持有链接的人可以查看并保存这张图。关闭面板后投屏仍在运行。</p>
    <div id="share13"></div><p id="address13"></p>
   </div><div id="right10"><img id="castImage13" alt="待发送的图纸"></div></div>
   <div class="bottom10"><span role="status" id="notice11"></span><button id="castStop13">结束投屏</button><button id="castStart13" class="primary">开始投屏</button></div>
  </div></div>`)
  const img=$('#castImage13'),host=$('#host13'),note=$('#notice11'),start=$('#castStart13'),stop=$('#castStop13')
  img.onload=img.onerror=()=>URL.revokeObjectURL(url);img.src=url
  host.innerHTML=info.hosts.map(a=>`<option value="${esc(a)}">${a==='127.0.0.1'?'仅本机':'局域网 · '+esc(a)}</option>`).join('')
  function render(){
   const on=!!info.url
   indicator(info)
   stop.disabled=!on;host.disabled=on
   start.disabled=image.size>8388608
   start.textContent=on?'更新为此图':'开始投屏'
   $('#address13').textContent=info.url||''
   $('#share13').innerHTML=''
   if(on){
    host.value=new URL(info.url).hostname
    const qr=qrcode(0,'M');qr.addData(info.url);qr.make()
    $('#share13').innerHTML=qr.createSvgTag(3,12)
   }
   note.textContent=on?'结束于 '+new Date(info.until).toLocaleTimeString():start.disabled?'图纸超过 8 MiB':'尚未投屏'
  }
  async function send(end){
   start.disabled=stop.disabled=true
   try{
    if(end){await cast('stop');info={url:''}}
    else info=await cast(info.url?'update':host.value,image)
    render()
   }catch(e){render();if(e.name!=='AbortError')note.textContent=e.message}
  }
  start.onclick=()=>send(false);stop.onclick=()=>send(true)
  render()
 }
 return {open}
})()
