function paperEditor(source,initial=[]){
 const im=Paper.grayscale(source),items=[]
 const labels={resistor:'电阻',led:'LED',capacitor:'电容',diode:'二极管',battery:'直流电源',switch:'开关',inductor:'电感',other:'需复核',chip:'集成电路',ground:'地',amp:'运放',bjt:'三极管'}
 modal('纸图　/　提取连接并转面包板',`<div class="instrument" id="panel10"><div id="tool11">
 <div class="buttons13"><button id="guess14">查找双端符号</button><button id="printed16">定位印刷锯齿电阻</button><button id="graph14">按笔迹重算网络</button><button id="clearPaper14">清空标记</button></div>
 <div id="photoSheet14"><canvas id="paper14"></canvas></div>
 <small>可直接框选。横向从左到右，纵向从上到下。排除文字与交叉线，核对识别、极性并填写数值。同名网络会连接。仅支持双端器件，暂不识别文字或跨线桥。</small>
 <div id="results14"></div>
 <div class="bottom10"><span id="notice11" role="status"></span><button id="make14" class="primary">核对并生成面包板</button></div></div></div>`)
 const c=$('#paper14'),ctx=c.getContext('2d'),list=$('#results14'),status=$('#notice11')
 c.width=im.w;c.height=im.h
 function draw(rect){
  ctx.drawImage(source,0,0)
  const edge=Math.max(2,im.w/380)
  items.forEach((t,i)=>{
   ctx.strokeStyle=t.ok?'#02715d':'#b45309';ctx.fillStyle=ctx.strokeStyle
   ctx.lineWidth=edge;ctx.strokeRect(t.x,t.y,t.w,t.h)
   const x=Math.max(0,t.x-edge*6),y=Math.max(0,t.y-edge*6)
   ctx.fillRect(x,y,edge*9,edge*7);ctx.fillStyle='#fff';ctx.font='bold '+edge*5+'px sans-serif';ctx.fillText(i+1,x+edge,y+edge*5.4)
  })
  if(rect){ctx.strokeStyle='#3474cf';ctx.strokeRect(rect.x,rect.y,rect.w,rect.h)}
 }
 function edit(){
  list.innerHTML=items.map((t,i)=>`<div class="paperRow14" data-index="${i}">
  <b>${i+1}</b><select aria-label="器件">${['',...Paper.kinds].map(n=>`<option value="${n}" ${n===t.type?'selected':''}>${n?labels[n]:'复核 · '+labels[t.guess]}</option>`).join('')}</select>
  <input aria-label="数值" value="${esc(t.value)}" placeholder="如 1k" maxlength="25">
  <select aria-label="方向"><option value="x">横向</option><option value="y" ${t.axis==='y'?'selected':''}>纵向</option></select>
  <input aria-label="首脚" maxlength="32" placeholder="首脚 +" value="${esc(t.nets[0])}"><button title="互换极性" data-swap>⇄</button><input aria-label="末脚" maxlength="32" placeholder="末脚 −" value="${esc(t.nets[1])}">
  <label><input type="checkbox" ${t.ok?'checked':''}>确认</label><button title="删除标记" data-remove>×</button></div>`).join('')
  status.textContent=items.length+' 个候选 · 请逐行核对'
  draw()
 }
 function append(box){
  if(items.length>=36)throw Error('最多复核 36 处。')
  const pred=Paper.predict(Paper.sample(im,box))
  items.push({...box,axis:box.axis||(box.w>box.h?'x':'y'),guess:pred.type,type:Paper.kinds.includes(pred.type)?pred.type:'',value:'',nets:['',''],ok:false})
 }
 function trace(){
  Paper.traces(im,items).forEach((nets,i)=>Object.assign(items[i],{nets,ok:false}))
  edit()
 }
 list.oninput=e=>{
  const row=e.target.closest('.paperRow14'),item=items[+row.dataset.index]
  const [kind,axis]=row.querySelectorAll('select'),[value,a,b,ok]=row.querySelectorAll('input')
  if(e.target!==ok)ok.checked=false
  Object.assign(item,{value:value.value,type:kind.value,axis:axis.value,nets:[a.value.trim(),b.value.trim()],ok:ok.checked})
  draw()
 }
 list.onclick=e=>{
  const row=e.target.closest('.paperRow14')
  if(!row)return
  const i=+row.dataset.index
  if(e.target.hasAttribute('data-remove')){items.splice(i,1);edit()}
  else if(e.target.hasAttribute('data-swap')){items[i].nets.reverse();items[i].ok=false;edit()}
 }
 $('#graph14').onclick=trace
 $('#clearPaper14').onclick=()=>{items.length=0;edit()}
 $('#printed16').onclick=()=>{
  if(items.length){status.textContent='请先清空标记，避免覆盖手工修正。';return}
  Paper.printed(im).forEach(append);trace()
  status.textContent='定位到 '+items.length+' 个印刷电阻候选。仅跟踪直线，交叉点或器件轮廓可能误连。请核对网络与阻值并补齐其他器件。'
 }
 $('#guess14').onclick=()=>{
  if(items.length){status.textContent='请先清空标记，避免覆盖手工修正。';return}
  Paper.suggest(im).forEach(append);trace()
  if(!items.length)status.textContent='未找到可靠的双端引线。请用鼠标或手指框出符号。'
 }
 let start
 function xy(e){
  const b=c.getBoundingClientRect()
  return [Math.max(0,Math.min(c.width,Math.round((e.clientX-b.left)*c.width/b.width))),Math.max(0,Math.min(c.height,Math.round((e.clientY-b.top)*c.height/b.height)))]
 }
 function region(e){
  const [x,y]=xy(e),[a,b]=start
  return {x:Math.min(a,x),y:Math.min(b,y),w:Math.abs(x-a),h:Math.abs(y-b)}
 }
 c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);start=xy(e)}
 c.onpointermove=e=>{if(start)draw(region(e))}
 c.onpointercancel=()=>{start=null;draw()}
 c.onpointerup=e=>{
  if(!start)return
  const box=region(e);start=null
  if(Math.min(box.w,box.h)<5){draw();return}
  try{append(box);edit();list.scrollTop=list.scrollHeight}catch(err){status.textContent=err.message}
 }
 $('#make14').onclick=()=>{
  try{
   if(items.some(t=>!t.ok))throw Error('请逐行确认器件、数值与两端网络。')
   const q=Paper.build(items,'纸图转面包板')
   replace(q);$('#modal').close();show('已生成可编辑工程，切回旧工程可按 Ctrl+Z。')
  }catch(e){status.textContent=e.message}
 }
 for(const {x,y,w,h} of initial)append({x,y,w,h})
 trace()
}
