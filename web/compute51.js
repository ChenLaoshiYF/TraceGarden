// Local channel-delay analysis. The backend selection is independent of screen
// size. Schematic voltages, MCU execution and all FFTs stay on the Rust path.
const Compute51=(()=>{
 'use strict'
 const backends=['auto','cpu','gpu','npu']
 const names={cpu:'Rust · CPU',gpu:'WebGL 2',npu:'WebNN · 请求 NPU',auto:'自动选择'}
 const prefs=()=>backends.includes(stored('lagBackend51','auto'))?stored('lagBackend51','auto'):'auto'
 const elapsed=t=>Math.round((performance.now()-t)*100)/100
 const expect=(ok,reason)=>{if(!ok)throw Error(reason)}
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 const cap=()=>({threads:Math.max(1,navigator.hardwareConcurrency||1),webgl:typeof WebGL2RenderingContext!=='undefined',webnn:!!navigator.ml?.createContext&&typeof MLGraphBuilder==='function'})
 // Pack one normalized row per channel, then the reference. A single texel
 // represents a single sample. Split long sums into 256-sample partials
 // to avoid large dynamic loops and bound single-precision rounding error.
 let pipeline
 function glProgram(){
  if(pipeline&&!pipeline.gl.isContextLost())return pipeline
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false})
  expect(gl,'WebGL 2 上下文不可用')
  const program=gl.createProgram()
  function stage(type,src){
   const sh=gl.createShader(type)
   gl.shaderSource(sh,src);gl.compileShader(sh)
   if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){
    const message=gl.getShaderInfoLog(sh)
    gl.deleteShader(sh);gl.deleteProgram(program);throw Error('WebGL 2 着色器未通过检查 · '+message.slice(0,120))
   }
   gl.attachShader(program,sh);gl.deleteShader(sh)
  }
  stage(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}')
  stage(gl.FRAGMENT_SHADER,`#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D sig;
uniform int n, count, blockCount, radius;
out highp uvec4 encoded;
float pointAt(int offset){
 return texelFetch(sig,ivec2(offset%1024,offset/1024),0).r;
}
void main(){
 int y=int(gl_FragCoord.y),row=y/blockCount;
 int offset=(y%blockCount)*256;
 int shift=int(gl_FragCoord.x)-radius;
 vec4 sums=vec4(0.);
 for(int k=0;k<256;k++){
  int t=offset+k;
  int r=t-shift;
  if(t<n && r>=0 && r<n)sums[k%4]+=pointAt(row*n+t)*pointAt(count*n+r);
 }
 uint u=floatBitsToUint((sums.x+sums.y)+(sums.z+sums.w));
 encoded=uvec4(u&255u,(u>>8)&255u,(u>>16)&255u,u>>24);
}`)
  gl.linkProgram(program)
  expect(gl.getProgramParameter(program,gl.LINK_STATUS),'WebGL 2 着色器链接失败')
  gl.useProgram(program)
  gl.disable(gl.DITHER);gl.disable(gl.BLEND)
  const uniforms=Object.fromEntries(['n','count','blockCount','radius','sig'].map(k=>[k,gl.getUniformLocation(program,k)]))
  pipeline={gl,uniforms}
  return pipeline
 }
 function gpu(rows,ref,radius){
  const {gl,uniforms:u}=glProgram()
  const n=ref.length,count=rows.length,blockCount=Math.ceil(n/256),bins=2*radius+1,h=count*blockCount
  const height=Math.ceil(n*(count+1)/1024),packed=new Float32Array(1024*height)
  expect(Math.max(1024,bins,h,height)<=gl.getParameter(gl.MAX_TEXTURE_SIZE),'图形纹理容量受限')
  rows.forEach((row,i)=>packed.set(row,n*i));packed.set(ref,count*n)
  const src=gl.createTexture(),dst=gl.createTexture(),fb=gl.createFramebuffer()
  try{
   gl.bindTexture(gl.TEXTURE_2D,dst)
   gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8UI,bins,h)
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,dst,0)
   expect(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE,'图形缓冲不可用')
   gl.activeTexture(gl.TEXTURE0)
   gl.bindTexture(gl.TEXTURE_2D,src)
   for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,1024,height,0,gl.RED,gl.FLOAT,packed)
   for(const [name,v] of Object.entries({sig:0,n,count,blockCount,radius}))gl.uniform1i(u[name],v)
   gl.viewport(0,0,bins,h)
   gl.drawArrays(gl.TRIANGLES,0,3)
   const bytes=new Uint8Array(bins*h*4),view=new DataView(bytes.buffer)
   gl.readPixels(0,0,bins,h,gl.RGBA_INTEGER,gl.UNSIGNED_BYTE,bytes)
   expect(!gl.isContextLost()&&gl.getError()===gl.NO_ERROR,'图形任务被中断')
   const sums=new Float64Array(count*bins)
   for(let i=0;i<h;i++)for(let j=0;j<bins;j++)sums[Math.floor(i/blockCount)*bins+j]+=view.getFloat32(4*(i*bins+j),true)
   return sums
  }finally{
   gl.bindFramebuffer(gl.FRAMEBUFFER,null)
   gl.deleteTexture(src);gl.deleteTexture(dst);gl.deleteFramebuffer(fb)
  }
 }
 // WebNN implementations may choose a different hardware backend. This
 // records an NPU request, never a claim of physical device assignment.
 async function neural(rows,ref,radius){
  expect(cap().webnn,'系统未开放 WebNN')
  const n=ref.length,bins=2*radius+1,count=rows.length
  const ctx=await navigator.ml.createContext({deviceType:'npu'})
  let graph
  const tensors=[]
  try{
   const tile=Math.min(bins,Math.max(1,Math.floor(1048576/n)))
   const shape=(a,b)=>({dataType:'float32',shape:[a,b]})
   const M=shape(count,n),N=shape(n,tile),O=shape(count,tile)
   const builder=new MLGraphBuilder(ctx)
   const result=builder.matmul(builder.input('signals',M),builder.input('reference',N))
   graph=await builder.build({correlation:result})
   for(const desc of [{...M,writable:true},{...N,writable:true},{...O,readable:true}])tensors.push(await ctx.createTensor(desc))
   const [input,shifted,output]=tensors
   const samples=new Float32Array(n*count),data=new Float32Array(n*tile)
   rows.forEach((v,i)=>samples.set(v,n*i))
   ctx.writeTensor(input,samples)
   const dots=new Float64Array(count*bins)
   for(let base=0;base<bins;base+=tile){
    for(let i=0;i<n;i++)for(let j=0;j<tile;j++){
     const k=i+radius-base-j
     data[i*tile+j]=k>=0&&k<n?ref[k]:0
    }
    ctx.writeTensor(shifted,data)
    ctx.dispatch(graph,{signals:input,reference:shifted},{correlation:output})
    const values=new Float32Array(await ctx.readTensor(output))
    expect(values.length===tile*count,'WebNN 返回尺寸不匹配')
    for(let i=0;i<count;i++)dots.set(values.subarray(i*tile,i*tile+Math.min(tile,bins-base)),i*bins+base)
   }
   return dots
  }finally{
   for(const t of tensors)t.destroy?.()
   graph?.destroy?.();ctx.destroy?.()
  }
 }
 async function invoke(backend,rows,ref,radius){
  if(backend==='gpu')return gpu(rows,ref,radius)
  if(backend==='npu'){
   let timer
   const guard=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('WebNN 响应超时')),6500)})
   try{return await Promise.race([neural(rows,ref,radius),guard])}
   finally{clearTimeout(timer)}
  }
  return Engine.correlate(rows,ref,radius)
 }
 function normalized(values){
  if(!values.every(Number.isFinite))return null
  const mean=values.reduce((a,b)=>a+b,0)/values.length
  const x=Float64Array.from(values,v=>v-mean)
  let sum=0,peak=0
  for(const v of x){sum+=v*v;peak=Math.max(peak,Math.abs(v))}
  const norm=Math.sqrt(sum)
  if(!Number.isFinite(norm)||peak<=Number.EPSILON*Math.max(Math.abs(mean),1e-100)*32)return null
  for(let i=0;i<x.length;i++)x[i]/=norm
  return x
 }
 function best(row,radius){
  let index=radius
  // Prefer the closest lag if equidistant periodic peaks have equal height.
  for(let i=0;i<row.length;i++){
   const delta=Math.abs(row[i])-Math.abs(row[index])
   if(delta>1e-6||(Math.abs(delta)<=1e-6&&Math.abs(i-radius)<Math.abs(index-radius)))index=i
  }
  return index
 }
 function verify(result,rows,ref,radius){
  const width=2*radius+1
  expect(result.length===rows.length*width&&result.every(v=>Number.isFinite(v)&&Math.abs(v)<=1.0001),'关联矩阵越界')
  for(let i=0;i<rows.length;i++){
   const row=result.subarray(i*width,(i+1)*width)
   for(const j of new Set([0,radius,best(row,radius),2*radius])){
    const lag=j-radius
    let check=0
    for(let k=Math.max(0,lag);k<Math.min(ref.length,ref.length+lag);k++)check+=rows[i][k]*ref[k-lag]
    expect(Math.abs(check-row[j])<=1e-4,'关联矩阵抽检与双精度计算不符')
   }
  }
 }
 async function compute(rows,ref,radius,requested=prefs()){
  expect(backends.includes(requested),'未知计算后端')
  const work=rows.length*ref.length*(2*radius+1)
  const recommendation=stored('lagFast51','cpu')
  let backend=requested==='auto'?work>=1000000&&['gpu','npu'].includes(recommendation)?recommendation:'cpu':requested
  const start=performance.now()
  let result,warning=''
  try{
   result=await invoke(backend,rows,ref,radius)
   if(backend!=='cpu')verify(result,rows,ref,radius)
  }catch(e){
   if(backend==='cpu')throw e
   warning=names[backend]+' · '+String(e.message).slice(0,120)+'，已改用 Rust'
   backend='cpu'
   result=await invoke(backend,rows,ref,radius)
  }
  return {result,backend,requested,warning,ms:elapsed(start)}
 }
 async function bench(onChange=()=>{}){
  const n=4096,r=64
  const input=Array.from({length:10},(_,k)=>normalized(Float64Array.from({length:n},(_,i)=>Math.sin(.174*(i-k))+Math.cos(.619*(i+k))*.15+((i+k)%97===0?.11:0))))
  const ref=input[0],measurements=[]
  let oracle
  for(const backend of ['cpu','gpu','npu']){
   onChange(names[backend]+' · 正在计算…')
   await wait(12)
   try{
    const cold=performance.now()
    const out=await invoke(backend,input,ref,r)
    const setup=elapsed(cold)
    if(backend==='cpu')oracle=out
    expect(out.length===oracle.length,'尺寸不符')
    let maxError=0
    for(let i=0;i<out.length;i++)maxError=Math.max(maxError,Math.abs(oracle[i]-out[i]))
    expect(maxError<=1e-4,'误差超出容差')
    const costs=[]
    for(let i=0;i<(backend==='npu'?1:3);i++){
     const t=performance.now()
     const record=await invoke(backend,input,ref,r)
     if(backend!=='cpu')verify(record,input,ref,r)
     costs.push(elapsed(t))
    }
    const ms=costs.sort((a,b)=>a-b)[Math.floor(costs.length/2)]
    measurements.push({backend,ok:true,setup,ms,maxError})
   }catch(e){measurements.push({backend,ok:false,reason:String(e.message).slice(0,140)})}
  }
  expect(measurements[0].ok,'Rust 计算未通过')
  const fastest=measurements.filter(t=>t.ok).sort((a,b)=>a.ms-b.ms)[0]
  const choice=fastest.ms<measurements[0].ms*.9?fastest.backend:'cpu'
  storeLocal('lagFast51',choice)
  const report={...cap(),measurements,choice}
  storeLocal('lagReport51',report)
  return report
 }
 const summary=r=>r.measurements.map(t=>names[t.backend]+'　'+(t.ok?t.ms+' ms · 最大误差 '+t.maxError.toExponential(1):t.reason)).join('\n')+'\n大批量优先 '+names[r.choice]+' · 系统报告 '+r.threads+' 个逻辑线程'
 function bind(){
  const probe=$('#computeProbe51'),info=$('#computeStatus51'),option=$('#computeBackend51')
  const previous=stored('lagReport51',null)
  if(previous?.measurements?.length===3)try{info.textContent=summary(previous)}catch{}
  option.value=prefs()
  option.onchange=()=>storeLocal('lagBackend51',option.value)
  probe.onclick=async()=>{
   probe.disabled=true
   try{info.textContent=summary(await bench(s=>{info.textContent=s}))}
   catch(e){info.textContent=e.message}
   finally{probe.disabled=false}
  }
 }
 const choices=()=>backends.map(k=>'<option value="'+k+'">'+names[k]+'</option>').join('')
 const settings=()=>'<h4>本机计算</h4><label class="settingPair40"><span>示波器通道延迟</span><select id="computeBackend51">'+choices()+'</select></label>'+
   '<p id="computeStatus51" role="status" style="white-space:pre-wrap">可用 10 通道 × 4096 点对比本机计算时间和双精度误差。校验失败时回到 Rust。WebNN 的实际芯片由系统决定。</p>'+
   '<div class="siteTools40"><button id="computeProbe51">测量本机性能</button></div>'
 function fft(values,hz,window='hann'){
  expect(Number.isFinite(hz)&&hz>0&&hz<=1e12,'采样率无效')
  const a=Engine.spectrum(values,window,true),df=hz/a.size,peaks=[]
  for(let i=1;i<a.amplitude.length;i++){
   const v=a.amplitude[i]
   if(v>Math.max(Math.abs(a.mean),1e-100)*1e-12&&v>=a.amplitude[i-1]&&v>(a.amplitude[i+1]??-1))
    peaks.push({bin:i,hz:i*df,amplitude:v,phase:a.phase[i]})
  }
  const top=peaks.sort((a,b)=>b.amplitude-a.amplitude).slice(0,8)
  return {...a,df,peaks:top}
 }
 async function analyze(data,{channel=0,radius=Math.min(64,Math.floor(data.samples.length/4)),backend=prefs(),window='hann'}={}){
  const {hz,channels,samples}=data
  expect(Number.isInteger(channel)&&channel>=0&&channel<channels.length,'请选择有效的参考通道')
  expect(Number.isInteger(radius)&&radius>=1&&radius<=256&&radius<samples.length,'延迟范围须为 1–256 拍且小于记录长度')
  expect(channels.length>0&&channels.length<=20&&samples.length>=8&&samples.length<=32768&&samples.every(r=>r.length===channels.length),'采样尺寸无效')
  const src=samples.map(s=>s[channel])
  expect(src.every(Number.isFinite),'参考通道有缺样，请改选其他通道')
  const spectrum=fft(src,hz,window)
  const kept=[],skipped=[]
  const series=channels.map((t,i)=>{
   const x=samples.map(r=>r[i]),row=normalized(x)
   if(row)kept.push(i)
   else skipped.push({index:i,name:t.name,reason:x.every(Number.isFinite)?'直流常量':'缺样'})
   return row
  })
  const ref=series[channel]
  if(!ref)return {channel,window,spectrum,skipped,lags:[],backend:'cpu',ms:0,warning:'参考通道没有交流分量，未计算延迟'}
  const {result,...info}=await compute(kept.map(i=>series[i]),ref,radius,backend)
  const width=radius*2+1
  const lags=kept.map((index,i)=>{
   const row=result.subarray(i*width,(i+1)*width),k=best(row,radius)
   const lag=k-radius
   return {index,name:channels[index].name,lag,seconds:lag/hz,coefficient:row[k],atLimit:Math.abs(lag)===radius}
  })
  return {channel,window,spectrum,skipped,lags,...info}
 }
 function compact(r){
  const {amplitude,phase,...metrics}=r.spectrum
  return {...r,spectrum:metrics}
 }
 function panel(data){
  const {hz,channels,samples}=data
  const first=channels.findIndex((_,i)=>normalized(samples.map(s=>s[i])))
  modal('频谱与通道延迟','<div class="instrument" id="spectrum51">'+
   '<form id="control51"><label>参考通道<select id="channel51">'+channels.map((c,i)=>'<option value="'+i+'">'+esc(c.name)+'</option>').join('')+'</select></label>'+
   '<label>窗口<select id="window51"><option value="hann">Hann</option><option value="rect">矩形</option></select></label>'+
   '<label>延迟范围 ± 拍<input id="radius51" type="number" min="1" step="1" required max="'+Math.min(256,samples.length-1)+'" value="'+Math.min(64,Math.floor(samples.length/4))+'"></label>'+
   '<label>互相关计算<select id="backend51">'+choices()+'</select></label><button type="submit">重新计算</button></form>'+
   '<output id="result51" role="status"></output><canvas id="fft51" tabindex="0" aria-label="幅度频谱。方向键逐点读取，按 Home 返回主峰。"></canvas>'+
   '<div id="values51"><output id="cursor51"></output><button id="exportFFT51">导出频谱 CSV</button></div>'+
   '<div id="peaks51"></div><div class="overflow51" id="latency51"></div>'+
   '<p>单边峰值幅度，先扣除直流均值。非整次幂记录补零，频率分辨力仍取决于原始时长。延迟按去均值归一化互相关的绝对峰值估计，边界外补零。正值表示滞后，负相关可能表示反相。周期波形可能有多个相似峰值。</p></div>')
  const pane=$('#spectrum51'),c=$('#fft51'),info=$('#result51'),cursor=$('#cursor51'),file=$('#exportFFT51')
  const channel=$('#channel51'),windowSelect=$('#window51'),backend=$('#backend51'),radius=$('#radius51')
  channel.value=String(Math.max(0,first));backend.value=prefs()
  let response=null,index=0,serial=0
  const home=()=>response?.spectrum.peaks[0]?.bin||0
  function draw(){
   if(!c.isConnected||!response)return
   const {amplitude,phase,df}=response.spectrum,ch=channels[response.channel]
   const W=c.clientWidth,H=c.clientHeight,f=Math.min(3,devicePixelRatio||1)
   c.width=Math.round(W*f);c.height=Math.round(H*f)
   const g=c.getContext('2d');g.setTransform(f,0,0,f,0,0)
   const x0=50,y0=H-26,w=Math.max(1,W-x0-14),h=Math.max(1,y0-15)
   const x=i=>x0+w*i/(amplitude.length-1),y=v=>y0-(v+100)*h/100
   const max=amplitude[home()]||1
   const db=v=>20*Math.log10(Math.max(1e-5,v/max))
   g.fillStyle='#101e2c';g.fillRect(0,0,W,H)
   g.font='11px Consolas,monospace';g.fillStyle='#c9d8e5';g.strokeStyle='#31495b';g.lineWidth=1
   const div=W<550?3:7
   for(let i=0;i<=div;i++){
    const xx=x0+w*i/div
    g.beginPath();g.moveTo(xx,15);g.lineTo(xx,y0);g.stroke()
    g.textAlign=i===div?'right':i===0?'left':'center'
    g.fillText(unit(i*hz/(2*div),'Hz'),xx,H-7,w/div-3)
   }
   g.textAlign='right'
   for(let v=-100;v<=0;v+=20){
    g.beginPath();g.moveTo(x0,y(v));g.lineTo(x0+w,y(v));g.stroke()
    g.fillText(v===0?'0 dBr':String(v),x0-7,y(v)+3)
   }
   g.strokeStyle='#64d7d7';g.lineWidth=1.3;g.beginPath()
   // Peak hold per physical pixel keeps one-bin spurs visible at any zoom.
   let last=-1,peak=0
   for(let i=0;i<amplitude.length;i++){
    const col=Math.round(x(i)*f)
    if(col!==last&&last!==-1){
     g.lineTo(last/f,y(db(peak)));peak=0
    }
    last=col;peak=Math.max(peak,amplitude[i])
   }
   g.lineTo(last/f,y(db(peak)));g.stroke()
   g.fillStyle='#ffcf65';g.fillRect(x(index),12,1.5,y0-10)
   cursor.textContent=unit(index*df,'Hz')+'　'+unit(amplitude[index],ch.unit)+'　'+
    (amplitude[index]<max*1e-5?'低于 −100 dBr':db(amplitude[index]).toFixed(2)+' dBr　'+(phase[index]*180/Math.PI).toFixed(2)+'°')
  }
  function point(e){
   if(!response)return
   const b=c.getBoundingClientRect()
   index=Math.round(Math.max(0,Math.min(1,(e.clientX-b.left-50)/Math.max(1,b.width-64)))*(response.spectrum.amplitude.length-1))
   draw()
  }
  c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);point(e)}
  c.onpointermove=e=>{if(e.buttons)point(e)}
  c.onkeydown=e=>{
   if(!response||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
   const last=response.spectrum.amplitude.length-1
   index=e.key==='Home'?home():e.key==='End'?last:Math.max(0,Math.min(last,index+(e.shiftKey?10:1)*(e.key==='ArrowLeft'?-1:1)))
   e.preventDefault();e.stopPropagation();draw()
  }
  const observer=new ResizeObserver(()=>{if(!pane.isConnected)observer.disconnect();else draw()})
  observer.observe(c)
  async function update(){
   const seq=++serial
   response=null;file.disabled=true;cursor.textContent=''
   $('#peaks51').textContent='';$('#latency51').textContent=''
   c.getContext('2d').clearRect(0,0,c.width,c.height)
   info.textContent='计算中…'
   await wait(16)
   try{
    if(!pane.isConnected||seq!==serial)return
    const r=await analyze(data,{channel:+channel.value,window:windowSelect.value,radius:radius.valueAsNumber,backend:backend.value})
    if(!pane.isConnected||seq!==serial)return
    response=r;file.disabled=false;index=home()
    info.textContent=samples.length+' 点 · '+unit(hz,'Hz')+' · Δf '+unit(r.spectrum.df,'Hz')+' · 直流 '+unit(r.spectrum.mean,channels[r.channel].unit)+' · '+names[r.backend]+' / '+r.ms+' ms'+(r.warning?' · '+r.warning:'')
    $('#peaks51').innerHTML=r.spectrum.peaks.slice(0,5).map((p,k)=>'<button data-bin51="'+p.bin+'">'+(k?'峰 '+(k+1):'主峰')+'　'+unit(p.hz,'Hz')+'</button>').join('')
    $('#latency51').innerHTML='<table><thead><tr><th>通道</th><th>延迟 / 拍</th><th>时间差</th><th>相关系数</th></tr></thead><tbody>'+
      r.lags.map(t=>'<tr><td>'+esc(t.name)+'</td><td>'+t.lag+(t.atLimit?' · 到边界':'')+'</td><td>'+unit(t.seconds,'s')+'</td><td>'+t.coefficient.toFixed(5)+'</td></tr>').join('')+
      r.skipped.map(t=>'<tr><td>'+esc(t.name)+'</td><td colspan="3">'+esc(t.reason)+'</td></tr>').join('')+'</tbody></table>'
    draw()
   }catch(e){info.textContent=e.message}
  }
  file.onclick=()=>{
   if(!response)return
   const {df,amplitude,phase}=response.spectrum
   const values=['frequency_hz,amplitude_'+(channels[response.channel].unit==='V'?'v':'a')+',phase_radians']
   for(let i=0;i<amplitude.length;i++)values.push([i*df,amplitude[i],phase[i]].join(','))
   saveFile('TraceGarden-FFT.csv',new Blob([values.join('\r\n')],{type:'text/csv;charset=utf-8'})).catch(failure)
  }
  $('#peaks51').onclick=e=>{
   const k=e.target.closest('[data-bin51]')?.dataset.bin51
   if(k!==undefined){index=+k;draw()}
  }
  $('#control51').onsubmit=e=>{e.preventDefault();update()}
  for(const select of [channel,backend,windowSelect])select.onchange=update
  update()
 }
 return {cap,prefs,analyze,compact,bench,compute,settings,bind,normalized,fft,panel}
})()
