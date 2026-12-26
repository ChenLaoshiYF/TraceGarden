// Keep USB and GPIO assumptions separate from the saved board.
const Lab32=(()=>{
 const uno=p=>p.type==='custom'&&/^(?:arduino_?uno_?(?:rev3(?:\(fix\))?|r3)|4321DEAB24_ST)$/i.test(p.moduleId)
 function dc(q,usb=undefined,outputs={}){
  const c=conductive(q)
  c.parts=c.parts.filter(p=>p.type!=='note')
  if(usb===undefined)return Power33.solve(c)
  if(!usb)return Engine.analyze(c)
  const rgb=Probe35.channels(c)
  const raw=Engine.analyze(c)
  const boards=c.parts.filter(uno)
  if(!boards.length)throw Error('未找到已知 Uno 封装')
  if(c.parts.some(p=>['battery','current','ohmmeter'].includes(p.type)))throw Error('已有独立电源，不能推断 USB 供电')
  const claims=new Map(),sources=[],used=new Set(),external=new Set()
  if([...c.parts,...c.wires].some(p=>p.id.startsWith('TGUSB32_')))throw Error('测试源编号冲突')
  const key=(p,i)=>p.id+':'+i
  const wire=(a,b)=>c.wires.push({a,b,id:'TGUSB32_W'+c.wires.length})
  const normalize=s=>s.toUpperCase().replace(/[ +]/g,'')
  const pin=(p,i)=>normalize(p.pins[i])
  for(const p of boards){
   const rails=[[],[],[]]
   p.pins.forEach((s,i)=>{
    const n=['GND','5V','3V3'].indexOf(pin(p,i))
    if(n>=0)rails[n].push(key(p,i))
   })
   if(rails.some(r=>!r.length))throw Error('缺少供电端子')
   for(const r of rails)for(const a of r.slice(1))if(raw.pinNet[a]!==raw.pinNet[r[0]])wire(a,r[0])
   const ground=rails[0][0]
   const source=(a,v,driven=false)=>{
    const id='TGUSB32_V'+sources.length
    const net=raw.pinNet[a]
    if(!driven&&claims.has(net)){
     if(claims.get(net)!==v)throw Error('供电轨短路')
     return
    }
    if(!driven)claims.set(net,v)
    c.parts.push({...template('battery'),id,value:v})
    wire(id+':1',ground)
    if(driven){
     const r='TGUSB32_R'+sources.length
     c.parts.push({...template('resistor'),id:r,value:33})
     wire(id+':0',r+':0');wire(r+':1',a)
    }else wire(id+':0',a)
    sources.push({id,pin:a,volts:v,ohms:driven?33:0})
    for(const net of raw.nets)if(net.id===raw.pinNet[a]&&net.pins.some(b=>!b.startsWith(p.id+':')))external.add(net.id)
   }
   source(rails[1][0],5);source(rails[2][0],3.3)
   for(const [label,state] of Object.entries(outputs)){
    if(!label.startsWith(p.id+':'))continue
    const port=label.split(':')[1]
    const i=p.pins.findIndex(s=>s.match(/^D\d+/i)?.[0].toUpperCase()===port)
    if(i<0||![0,1].includes(state)||label!==p.id+':'+port)throw Error('GPIO 端口或电平无效')
    source(key(p,i),state*5,true);used.add(label)
   }
  }
  if(used.size!==Object.keys(outputs).length)throw Error('指定的控制器不存在')
  const a=Engine.analyze(c)
  const loads=Object.entries(a.readings).filter(([id,r])=>!id.startsWith('TGUSB32_')&&Math.abs(r.current)>1e-9).map(([id])=>id)
  return {...a,rgb,scenario:'Uno USB · 理想 5 V / 3.3 V，未指定的 GPIO 高阻，指定输出串联 33 Ω，无固件',sources,external:external.size,loads}
 }
 function power(){
  const board=project.parts.find(uno)
  if(!board)throw Error('未找到 Uno')
  const ports=board.pins.map(s=>s.match(/^D\d+/)?.[0]).filter(Boolean)
  modal('Uno · USB 电源与负载试算','<div class="instrument" id="usb32">'+(project.sourceInfo?.format==='Fritzing'&&Power33.known(board)?'<label><input id="nominal33" type="checkbox" '+(project.nominal33===false?'':'checked')+'> 常规直流分析采用 Uno 标称供电假设（需外接电源轨与回流地）</label>':'')+'<p>独立假设 · 不写入电路，不执行程序。5 V / 3.3 V 为理想电源。</p><label>'+esc(board.id)+'　<select id="port32">'+ports.map(s=>'<option>'+s+'</option>').join('')+'</select></label> <select id="level32"><option value="">高阻</option><option value="0">低电平 · 33 Ω</option><option value="1">高电平 · 33 Ω</option></select> <button id="probe35">扫描端口与外设</button> <button id="sketch34">从代码页试算一周期</button><pre style="max-height:46vh;overflow:auto"></pre></div>')
  const run=()=>{
   const m=$('#level32').value
   try{
    const a=dc(project,true,m===''?{}:{[board.id+':'+$('#port32').value]:+m})
    const text=[...(a.rgb?.length?['RGB 近似压降 · 红 2 V / 绿 2.2 V / 蓝 3 V']:[]),a.ok?'工作点收敛':'无法求解',a.loads.length?'有电流的负载　'+a.loads.join(' / '):'未检出有效负载电流', '未建模　'+a.unmodeled.join(' / '),...a.issues.filter(i=>i.level==='error').map(i=>i.message),...Object.entries(a.readings).filter(([k])=>!k.startsWith('TGUSB32_')).map(([k,r])=>k.padEnd(14)+'  '+unit(r.voltage,'V')+'     '+unit(r.current,'A'))]
    $('#usb32 pre').textContent=text.join('\n')
   }catch(e){$('#usb32 pre').textContent=e.message}
  }
  if($('#nominal33'))$('#nominal33').onchange=e=>{const enabled=e.target.checked;commit(()=>{project.nominal33=enabled});show(enabled?'已启用标称供电假设':'仅按显式电源求解')}
  $('#probe35').onclick=()=>Probe35.panel(project)
  $('#sketch34').onclick=()=>Sketch34.panel(project)
  $('#port32').onchange=$('#level32').onchange=run;run()
 }
 async function sample(q,args={}){
  const {devices,ticks,hz,probes,reference,substeps}={...q.lab32,...args}
  if(!Array.isArray(devices)||!devices.length||devices.length>16||!devices.every(d=>['clock','relay'].includes(d.mode))||!Number.isInteger(ticks)||ticks<8||ticks>4096||!Number.isFinite(hz))throw Error('请指定固件模式、频率与 8–4096 周期')
  const keys=new Set(q.parts.flatMap(p=>p.pins.map((_,i)=>p.id+':'+i)))
  if(!Array.isArray(probes)||probes.length<1||probes.length>12||![...probes,reference].every(k=>keys.has(k)))throw Error('采样端点不在电路中')
  const leds=q.parts.filter(p=>p.type==='led').slice(0,8)
  const out=await Parallel.run(q,devices,ticks,r=>[...probes.map(a=>r.diff(a,reference)),...leds.map(p=>r.result.readings[p.id]?.current??null)],()=>false,hz,substeps)
  const channels=[...probes,...leds.map(p=>p.id)].map((name,i)=>{
   const v=out.samples.map(s=>s[i]).filter(Number.isFinite)
   return {name,unit:i<probes.length?'V':'A',min:v.length?Math.min(...v):null,max:v.length?Math.max(...v):null,valid:v.length}
  })
  return {...out,channels,hz,ticks,reference}
 }
 let last='',seq=0
 function hide(){seq++;last='';$('#scope32')?.remove();stage.style.removeProperty('--traceHeight');fit();draw()}
 function sync(){if(last&&(last!==JSON.stringify(project)||view!=='bb'))hide()}
 async function scope(substeps){
  const source=JSON.stringify(project),id=++seq
  const data=await sample(JSON.parse(source),Number.isInteger(substeps)?{substeps}:{})
  if(source!==JSON.stringify(project)||id!==seq)throw Error('工程已变化，请重新采样')
  if(view!=='bb')changeView('bb')
  last=source
  $('#scope32')?.remove()
  const pane=document.createElement('section');pane.id='scope32';stage.appendChild(pane)
  pane.innerHTML='<header><strong>时序分析</strong><span></span><button id="warn32"></button><button id="again32">重新采样</button><button id="hide32" aria-label="关闭时序分析">×</button></header><canvas></canvas>'
  const {samples,channels,warnings,ticks,hz}=data
  pane.querySelector('span').textContent=project.lab32.devices.length+' MCU    /    '+unit(hz,'Hz')+'    /    '+ticks+' 周期'
  if(data.solver==='rust-mna'){
   const accuracy=document.createElement('select')
   accuracy.setAttribute('aria-label','每周期模拟子步')
   accuracy.title='仅细分模拟求解，不改变 MCU 时钟或采样点数'
   for(const k of [...new Set([1,2,4,8,16,32,64,data.substeps])].sort((a,b)=>a-b)){
    accuracy.add(new Option(k+' 子步',k,false,k===data.substeps))
   }
   accuracy.id='steps37'
   accuracy.onchange=()=>scope(+accuracy.value).catch(failure)
   $('#again32').before(accuracy)
  }
  $('#again32').onclick=()=>scope(data.substeps).catch(failure);$('#hide32').onclick=hide
  $('#warn32').textContent=warnings.length?'△ '+warnings.length+' 条提示':'已采样'
  $('#warn32').title=warnings.join('\n')
  $('#warn32').onclick=()=>modal('采样记录','<pre>'+esc(warnings.join('\n')||'无告警')+'</pre>')
  const c=pane.querySelector('canvas')
  const colors=['#ffc950','#58d4ed','#65dc9b','#ca9aff','#ffac65','#67caf7','#e994bf','#80e5df','#f2d581','#85e4ba']
  function paint(index){
   const W=c.clientWidth,H=c.clientHeight,f=devicePixelRatio||1
   c.width=W*f;c.height=H*f
   const g=c.getContext('2d');g.scale(f,f)
   const w=W>630?2:1,n=Math.ceil(channels.length/w),width=W/w,dy=(H-6)/n
   const order=w===2&&channels.length===10?[0,1,2,3,8,4,5,6,7,9]:channels.map((_,i)=>i)
   order.forEach((i,row)=>{
    const ch=channels[i],k=ch.unit==='A'?1000:1,u=k===1?' V':' mA',left=Math.floor(row/n)*width,top=(row%n)*dy+3
    const gutter=width>365?123:67,x=left+gutter,y=top+dy-3,len=Math.max(8,width-gutter-76),range=Math.max(ch.max*k||0,k===1?5:10)
    g.strokeStyle='#263845';g.lineWidth=1;g.beginPath()
    for(let j=0;j<=8;j++){const t=x+len*j/8;g.moveTo(t,top);g.lineTo(t,y+2)}
    g.moveTo(x,y);g.lineTo(x+len,y);g.stroke()
    g.strokeStyle=g.fillStyle=colors[i%colors.length];g.font='11px Consolas,monospace';const [id,pin]=ch.name.split(':')
    const part=project.parts.find(t=>t.id===id),alias=part?.pins[+pin]?.split('/')[0]
    const label=gutter>80&&part?.mcu14?part.name+' '+alias:part?.mcu14?id+' '+alias:part?.type==='capacitor'?id+' RC':id
    g.fillText(label,left+9,top+dy*.65,gutter-12)
    const val=index==null?ch.max:samples[index][i]
    g.fillText(val==null?'OL':(val*k).toFixed(2)+u,x+len+9,top+dy*.65)
    g.lineWidth=1.35;g.beginPath()
    let pen=false
    samples.forEach((s,j)=>{if(!Number.isFinite(s[i])){pen=false;return}
     const tx=x+len*j/(ticks-1),ty=y-(dy-6)*s[i]*k/range
     if(pen)g.lineTo(tx,ty);else g.moveTo(tx,ty);pen=true})
    g.stroke()
    if(index!=null){g.fillStyle='#d1e1eb';g.fillRect(x+len*index/(ticks-1),top,1,dy)}
   })
  }
  c.onpointermove=e=>{const w=c.clientWidth/(c.clientWidth>630?2:1),i=Math.min(ticks-1,Math.max(0,Math.round((e.offsetX%w-67)/(w-146)*(ticks-1))))
   paint(i);pane.querySelector('strong').textContent=unit((i+1)/hz,'s')}
  c.onpointerleave=()=>{paint();pane.querySelector('strong').textContent='时序 · 峰值'}
  pane.querySelector('strong').textContent='时序 · 峰值'
  const observer=new ResizeObserver(()=>{if(!pane.isConnected){observer.disconnect();return}
   stage.style.setProperty('--traceHeight',pane.offsetHeight+'px');fit();draw();paint()})
  observer.observe(c)
  return {channels,warnings,ticks,hz}
 }
 return {scope,sample,sync,hide,uno,dc,power}
})()
