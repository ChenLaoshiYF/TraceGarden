// Temporary, high impedance measurements and Thevenin output models.
const Rack=(()=>{
 const ref=/^(?:GND|VSS|DGND|AGND)/i
 function solve(q,drivers,prepared=false){
  const graph=prepared?{...q,wires:q.wires.slice()}:conductive(q)
  graph.parts=graph.parts.filter(p=>p.type!=='note')
  const before=Engine.analyze(graph),seen=new Set(),sources=[]
  for(const d of drivers){
   const p=q.parts.find(p=>p.id===d.id)
   if(!p||!Controllers.test(p)||!Number.isInteger(d.pin)||!p.pins[d.pin]||!ref.test(p.pins[d.ref])||ref.test(p.pins[d.pin])||!Number.isFinite(d.volts)||d.volts<0||d.volts>5.5||!Number.isFinite(d.ohms)||d.ohms<1||d.ohms>10000)throw Error('检查控制器、输出脚、参考地、电平和串阻')
   const a=d.id+':'+d.pin,b=d.id+':'+d.ref
   if(seen.has(a)||before.pinNet[a]===before.pinNet[b])throw Error(a+' 重复驱动或已短接到地')
   seen.add(a)
   if([a,b].some(k=>!before.nets.some(n=>n.id===before.pinNet[k]&&n.pins.length>1)))throw Error(a+' 输出或参考脚尚未接线')
   const id='__rack'+sources.length,v=id+'V',r=id+'R'
   if(graph.parts.some(t=>t.id===v||t.id===r))throw Error('临时源位号冲突')
   graph.parts.push({...template('battery'),id:v,value:d.volts},{...template('resistor'),id:r,value:d.ohms})
   for(const [x,y] of [[v+':1',b],[v+':0',r+':0'],[r+':1',a]])graph.wires.push({id:id+'w'+graph.wires.length,a:x,b:y})
   sources.push({a,b,r,volts:d.volts,pullup:d.pullup})
  }
  const result=Engine.analyze(graph)
  if(!result.ok)throw Error('直流求解失败，请检查供电和连接')
  // Only compare potentials inside a shared DC reference domain.
  const domains=new Map(),active=new Set()
  function root(n){
   while(domains.has(n))n=domains.get(n)
   return n
  }
  for(const p of graph.parts){
   if(!['battery','resistor','diode','led','pot','ammeter','ohmmeter','inductor'].includes(p.type))continue
   const ids=p.pins.slice(0,p.type==='pot'?3:2).map((_,i)=>result.pinNet[p.id+':'+(p.type==='ammeter'&&i===1?2:i)])
   for(const n of ids){
    active.add(n)
    const a=root(ids[0]),b=root(n)
    if(a!==b)domains.set(b,a)
   }
  }
  const volts=k=>result.nets.find(n=>n.id===result.pinNet[k])?.voltage
  function diff(a,b){
   const x=result.pinNet[a],y=result.pinNet[b]
   if(!active.has(x)||!active.has(y)||root(x)!==root(y))return null
   return Number.isFinite(volts(a))&&Number.isFinite(volts(b))?volts(a)-volts(b):null
  }
  const outputs=sources.map(s=>({...s,voltage:diff(s.a,s.b),current:result.readings[s.r]?.current,
   conflict:!s.pullup&&sources.some(t=>!t.pullup&&t!==s&&result.pinNet[t.a]===result.pinNet[s.a]&&result.pinNet[t.b]===result.pinNet[s.b]&&t.volts!==s.volts)}))
  return {outputs,result,diff}
 }
 function open(){
  const devices=project.parts.filter(Controllers.test)
  const labels=project.parts.filter(p=>p.type!=='note').flatMap(p=>p.pins.map((pin,i)=>[p.id+':'+i,p.id+' · '+(i+1)+' '+pin]))
  const opts=items=>items.map(([v,n])=>'<option value="'+esc(String(v))+'">'+esc(n)+'</option>').join('')
  const ports=opts(labels),branches=opts(project.parts.filter(p=>p.type!=='note').map(p=>[p.id,p.id+' '+p.name]))
  modal('多通道电表 / 联合仿真',`<div id="rack" class="instrument" style="width:min(1120px,85vw);max-height:76vh;overflow:auto">
  <div id="faces"></div><div id="parallel23"></div><p>${project.breadboard?Benches.config(project).length:0} 块面包板　${devices.length} 个控制器　高阻差分采样 · 支路按器件方向计量</p>
  <div id="rackActions31"><button id="addChannel">＋ 测量通道</button> <button id="addDrive" ${devices.length?'':'disabled'}>＋ GPIO 驱动</button> <button id="rackRun" class="primary">直流求解</button></div>
  <h3>控制器　/　输出脚　/　参考脚　/　电平 V　/　串阻 Ω</h3><div id="drivers"></div>
  <h3>通道　/　功能　/　HI 或支路　/　LO　/　读数</h3><div id="channels"></div>
  <p id="rackNote" role="status"></p><small>下方手动 GPIO 属于静态试验，固件模式单独运行。各控制器需接参考地。OL 表示缺少模型、悬空或未确认共用直流参考。未建模器件按开路处理。设置仅在本次窗口有效。</small></div>`)
  const rack=$('#rack'),note=$('#rackNote')
  const reset=()=>{meterHeader('待测');$("#digital").textContent="HOLD";rack.querySelectorAll('output').forEach(o=>o.textContent='—');note.textContent=''}
  function line(parent,html){
   const el=document.createElement('div')
   el.style.cssText='display:flex;align-items:center;gap:6px;margin:6px 0;min-width:650px'
   el.innerHTML=html+'<output style="flex:1;min-width:145px;font:14px monospace"></output><button title="移除该行">×</button>'
   el.querySelectorAll('select').forEach(s=>s.style.cssText='width:18%;max-width:190px')
   el.querySelectorAll('select').forEach((s,i)=>s.setAttribute('aria-label',parent==='#channels'?['测量功能','HI 或支路','LO'][i]:['控制器','输出脚','参考脚'][i]))
   el.querySelector('button').onclick=()=>{el.remove();reset()}
   $(parent).append(el);reset();return el
  }
  let index=0
  $('#addChannel').onclick=()=>{
   const el=line('#channels','<b>CH'+(++index)+'</b><select><option>V</option><option>mV</option><option>mA</option><option>mW</option></select><select>'+ports+'</select><select>'+ports+'</select>')
   const [mode,a,b]=el.querySelectorAll('select')
   b.value=labels.find(([id])=>project.parts.some(p=>p.type==='ground'&&id===p.id+':0'))?.[0]||labels[1]?.[0]||''
   a.selectedIndex=(index-1)%Math.max(1,labels.length)
   mode.onchange=()=>{
    const branch=mode.selectedIndex>=2
    if(b.disabled!==branch){
     const previous=a.value
     a.innerHTML=branch?branches:ports
     const target=branch?previous.split(':')[0]:previous+':0'
     if([...a.options].some(o=>o.value===target))a.value=target
    }
    b.disabled=branch;reset()
   }
  }
  $('#addDrive').onclick=()=>{
   const el=line('#drivers','<select>'+opts(devices.map(p=>[p.id,p.id+' '+p.name]))+'</select><select></select><select></select><input type="number" aria-label="输出电平 V" style="width:70px" value="3.3" step=".1"><input type="number" aria-label="串阻 Ω" style="width:70px" value="33">')
   const [m,a,b]=el.querySelectorAll('select')
   m.selectedIndex=(el.parentNode.children.length-1)%devices.length
   m.onchange=()=>{
    const list=devices[m.selectedIndex].pins.map((name,i)=>[i,name])
    a.innerHTML=opts(list.filter(([,s])=>!ref.test(s)&&!/^([AD]?VCC|VDD|VIN|RESET|3V|5V)/i.test(s)))
    b.innerHTML=opts(list.filter(([,s])=>ref.test(s)))
   };m.onchange()
  }
  rack.oninput=reset
  rack.onchange=e=>{if(e.target.closest('#channels'))reset()}
  $('#rackRun').onclick=()=>{
   reset()
   try{
    const lines=Array.from($('#drivers').children)
    const r=solve(settings(),lines.map(el=>{
     const [id,a,b,v,z]=el.querySelectorAll('select,input')
     return {id:id.value,pin:parseInt(a.value),ref:parseInt(b.value),volts:v.valueAsNumber,ohms:z.valueAsNumber}
    }))
    const fmt=x=>Number.isFinite(x)?Number(x.toPrecision(6)).toString():'OL'
    r.outputs.forEach((o,i)=>lines[i].querySelector('output').textContent=(o.conflict?'争用 ':'')+fmt(o.voltage)+' V  '+fmt(o.current*1000)+' mA')
    for(const el of $('#channels').children){
     const [m,a,b]=el.querySelectorAll('select'),branch=r.result.readings[a.value]
     const x=[r.diff(a.value,b.value),r.diff(a.value,b.value),branch?.current,branch?.power][m.selectedIndex]
     el.querySelector('output').textContent=Number.isFinite(x)?fmt(x*(m.selectedIndex?1000:1))+' '+m.value:'OL'
    }
    meterHeader('直流')
    $('#digital').textContent=$('#channels output')?.textContent||'OL'
    note.textContent=(r.outputs.some(o=>o.conflict)?'存在输出争用，请检查驱动方向。':'')+'网络数 '+r.result.nets.length+'　未建模 '+r.result.unmodeled.length
   }catch(e){note.textContent=e.message}
  }
  const settings=front(project,ports)
  Parallel.attach(devices,settings)
  $('#addChannel').click();$('#addChannel').click()
 }
function meterHeader(state){
 const row=$('#channels>div')
 const [m,hi,lo]=row?[...row.querySelectorAll('select')]:[]
 $('#meterMode31').textContent=row?row.querySelector('b').textContent+'  /  '+state+'  /  '+m.value:'未设置测量通道'
 const name=s=>s?.selectedOptions[0]?.textContent||'—'
 $('#meterPins31').textContent=!row?'请先添加通道':m.selectedIndex>=2?'支路  '+name(hi):'HI  '+name(hi)+'   /   LO  '+name(lo)
 $('#meterKeys31').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(m?.value===b.value)))
}
function front(q,ports){
 const dc=q.parts.filter(p=>p.type==='battery'&&!p.generator&&!p.pulse).slice(0,3)
 const colors=['#ffd550','#59dbee','#f28dda','#82aaff']
 const jack=(c,n)=>'<span style="display:inline-block;margin:0 5px"><i style="display:inline-block;border:4px solid '+c+';background:#12171b;box-shadow:0 0 0 2px #858984,inset 1px 2px 3px black;border-radius:100%;width:15px;height:15px;vertical-align:middle"></i> '+n+'</span>'
 const box=(title,body,links)=>'<section><header>TRACEGARDEN　'+title+'</header>'+body+'<footer>'+links+'</footer></section>'
 const bodies=dc.map((p,i)=>'<label>CH'+(i+1)+' · '+esc(p.id)+' <input type="number" step="0.1" class="supply" value="'+Number(p.value)+'"> V</label>').join('')
 $('#faces').innerHTML=`<style>
 #faces{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr));gap:9px;background:#292d32;padding:8px}
 #faces section{margin:0;min-width:0;padding:10px 15px;border:3px solid #999e9f;border-radius:7px;background:linear-gradient(155deg,#f6f5ee,#bfc2c2);color:#222a31;box-shadow:inset 0 2px white,0 3px 3px #0006}
 #faces header,#faces footer{display:block;position:static;background:transparent;color:#29353c;font:bold 11px Arial;letter-spacing:.7px;height:auto;padding:4px 0}
 #faces footer{margin-top:8px;border-top:1px solid #9a9d9e;text-align:right;padding-top:7px}
 #faces .screen{box-shadow:inset 0 3px 8px black;border:5px solid #363c40;background:#101e2a;color:#d3ecf9;padding:8px;font:13px monospace}
 #faces input,#faces select{display:inline-block;width:82px;max-width:100%;min-width:0;height:27px;background:#1a2937!important;color:#f2f6fb!important;border:1px solid #657988;padding:3px;font:13px monospace}
 #faces label{color:inherit;display:flex;gap:6px;align-items:center;margin:4px 0;font:12px monospace}
 #faces button{background:linear-gradient(#fafaf7,#b4b9be);border:1px solid #818789;box-shadow:0 2px 1px #656b70;color:#14202c;font:bold 11px Arial;min-height:26px;padding:4px 7px}
 #faces footer span:focus,#faces footer span:hover{outline:2px solid #116e99}
 #faces canvas{width:100%;height:116px;background:#0e1921;border:4px solid #30383e}
 #faces #digital{font:clamp(22px,3vw,39px) Consolas,monospace;color:#f5db4c;display:block;padding:18px 0}
 #faces{padding:13px;gap:15px;background:linear-gradient(#272f36,#12181d);border-radius:6px}
 #faces section{position:relative;padding:15px 23px 17px;border:1px solid #41494e;border-radius:10px;background:linear-gradient(90deg,#49525a 0,#849097 5px,#454d54 11px,transparent 12px calc(100% - 12px),#475056 calc(100% - 11px),#79858d calc(100% - 5px),#373f47),repeating-linear-gradient(0deg,#fff2 0,transparent 1px,transparent 3px),linear-gradient(165deg,#f5f4ef,#acb2b4);box-shadow:inset 0 4px 3px #ffffffe0,inset 0 -6px 3px #343b4377,0 6px 8px #0009}
 #faces header{letter-spacing:1.1px;padding:0 0 9px;color:#283746;text-shadow:0 1px #fff}
 #faces .screen,#faces canvas{border:5px solid #2a3136;border-radius:5px;box-shadow:0 1px 1px white,0 -1px 2px #101820,inset 0 3px 9px #0009}
 #faces .screen{background:linear-gradient(124deg,#ffffff12 0 21%,transparent 22%),linear-gradient(#1b303c,#091923)}
 #faces section:first-of-type .screen{min-height:105px}
 #faces footer{display:flex;justify-content:flex-end;align-items:center;gap:4px;box-shadow:inset 0 1px #ffffffb0}
 #faces footer:before{content:"";margin-right:auto;width:26%;height:26px;background:radial-gradient(#505a62 1px, transparent 1.8px) 0 0/5px 5px;opacity:.72}
 #faces footer span i{background:radial-gradient(circle at 55% 60%,#020609 23%,#454b50 33%,#0e1215 46%,#c3c8ca 57%,#656c70 67%)!important;box-shadow:-1px -2px 2px #fff,1px 3px 3px #15191cc9,inset 1px 1px 1px #000!important}
 #faces button{border-radius:4px;margin:6px 2px;background:linear-gradient(#fffefa,#c7ccce);box-shadow:0 2px 1px #555c62,inset 0 0 1px #fff}
 #faces section{border-top:2px solid #b6bdc1;border-bottom:4px solid #373f44;box-shadow:inset 0 2px 1px #ffffff99,inset 0 -5px 6px #1a242a55,0 7px 9px #0009}
 #faces .screen{border:3px solid #293238;border-top-color:#151d23;border-bottom-color:#65717a;box-shadow:inset 1px 4px 8px #000b,0 1px 1px #fff9}
 #faces footer span i{outline:1px solid #24282d;outline-offset:1px;filter:drop-shadow(1px 3px 1px #0006)}
 #faces button:active{transform:translateY(2px);box-shadow:inset 0 2px 3px #363a3f77}
 #faces #digital{text-shadow:0 0 7px #ffd34d44;font-variant-numeric:tabular-nums}
 #rack #parallel23{margin:12px 0;padding:10px;border:1px solid #77859666}
 #parallel23 summary{cursor:pointer;font-weight:600}
 @media(max-width:600px){#faces{padding:3px}#faces section{padding:12px 15px}#faces footer:before{display:none}#faces select,#faces input{max-width:22%}}
 </style>`+
 box('PS3　直流电源 · 临时设定','<div class="screen">'+(bodies||'未接入直流电源')+'</div>',dc.map((_,i)=>jack('#be393c',i+1+' +')+jack('#343638','−')).join(''))+
 box('DM　台式万用表','<div class="screen"><span id="meterMode31"></span><strong id="digital" aria-live="polite">HOLD</strong><div id="meterPins31"></div></div><div class="keys31"><div id="meterKeys31">'+['V','mV','mA','mW'].map(v=>'<button value="'+v+'" aria-pressed="false">'+v+'</button>').join('')+'</div><button id="readDC">直流读数</button> <button id="plusDC">＋ 通道</button></div>',jack('#282f34','LO')+jack('#d14642','HI / 支路'))+
 box('FG2　函数源 · 选择一路激励','<div class="screen">'+[0,1].map(i=>'<label style="color:'+colors[i]+'">G'+(i+1)+'<select><option value="sine">正弦</option><option value="square">方波</option><option value="triangle">三角</option></select><input type="number" value="'+(i?2000:1000)+'">Hz<input type="number" step=".1" value="1">Vpp</label>').join('')+'</div><div class="keys31"><select id="whichG"><option>G1</option><option>G2</option></select> <button id="previewG">源预览</button></div>',jack('#848586','G1')+jack('#848586','G2'))+
 box('DS4　四通道示波器','<canvas width="900" height="236" id="trace22"></canvas><div id="probes22">'+colors.map((c,i)=>'<select aria-label="CH'+(i+1)+'" style="border-bottom:3px solid '+c+'">'+ports+'</select>').join('')+'</div><div class="keys31">COM <select id="common22">'+ports+'</select> <button id="runScope">电路响应</button><div id="range22"></div></div>',colors.map((c,i)=>jack(c,i+1)).join(''))
 const settings=()=>{
  const v=structuredClone(q)
  $('#faces').querySelectorAll('.supply').forEach((el,i)=>{
   if(!Number.isFinite(el.valueAsNumber))throw Error('请填写电源电压')
   v.parts.find(p=>p.id===dc[i].id).value=el.valueAsNumber
  })
  return v
 }
 const inputs=Array.from($('#probes22').children)
 const footers=$('#faces').querySelectorAll('footer')
 function jackAction(index,fn){
  footers[index].querySelectorAll('span').forEach((el,i)=>{
   el.tabIndex=0;el.setAttribute('role','button');el.style.cursor='pointer'
   el.onclick=()=>fn(i)
   el.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();fn(i)}}
  })
 }
 $('#meterKeys31').onclick=e=>{
  const key=e.target.closest('button')
  if(!key)return
  if(!$('#channels>div'))$('#addChannel').click()
  const mode=$('#channels select')
  mode.value=key.value
  mode.dispatchEvent(new Event('input',{bubbles:true}))
  mode.dispatchEvent(new Event('change',{bubbles:true}))
 }
 function choose(s){
  if(!s||s.disabled)return
  s.focus()
  try{s.showPicker()}catch{}
 }
 jackAction(0,i=>$('#faces').querySelectorAll('.supply')[i>>1].focus())
 jackAction(1,i=>choose($('#channels div')?.querySelectorAll('select')[i?1:2]))
 jackAction(2,i=>{$('#whichG').selectedIndex=i;plot(true)})
 jackAction(3,i=>choose(inputs[i]))
 inputs.forEach((el,i)=>el.selectedIndex=i%Math.max(1,el.options.length))
 const common=q.parts.find(p=>p.type==='ground')
 if(common)$('#common22').value=common.id+':0'
 else{
  const source=q.parts.find(p=>p.generator||p.type==='battery')
  if(source)$('#common22').value=source.id+':1'
 }
 const ctx=$('#trace22').getContext('2d')
 function plot(preview){
  ctx.clearRect(0,0,900,236)
  try{
   const channel=$('#whichG').selectedIndex
   const [shape,hz,amp]=$('#faces').querySelectorAll('section')[2].querySelectorAll('label')[channel].children
   const g={...generatorDefault,shape:shape.value,hz:hz.valueAsNumber,amplitude:amp.valueAsNumber/2}
   checkGenerator(g)
   const graph=conductive(settings()),a=Engine.analyze(graph)
   const net=el=>a.pinNet[el.value]
   let traces
   if(preview)traces=[Array.from({length:401},(_,i)=>Signals.excitation(g,i/200/g.hz))]
   else{
    traces=[]
    for(let i=0;i<4;i+=2){
     const rows=Signals.trace(graph,net(inputs[i]),net(inputs[i+1]),net($('#common22')),g,2)
     traces.push(rows.map(r=>r[1]),rows.map(r=>r[2]))
    }
   }
   const range=Math.max(.001,...traces.flat().map(Math.abs))
   ctx.strokeStyle='#314553';ctx.lineWidth=1
   for(let i=0;i<=10;i++)ctx.strokeRect(90*i,0,90,236)
   for(let i=0;i<8;i++)ctx.strokeRect(0,29.5*i,900,29.5)
   traces.forEach((samples,i)=>{
    ctx.strokeStyle=colors[preview?channel:i];ctx.lineWidth=3;ctx.beginPath()
    samples.forEach((v,j)=>ctx.lineTo(j*899/(samples.length-1),118-106*v/range));ctx.stroke()
   })
   $('#range22').textContent=(preview?'源预览':'电路响应')+' · '+unit(.2/g.hz,'s')+'/格 · '+unit(range*29.5/106,'V')+'/格'
  }catch(e){$('#range22').textContent=e.message}
 }
 $('#previewG').onclick=()=>plot(true)
 $('#runScope').onclick=()=>plot(false)
 $('#plusDC').onclick=()=>$('#addChannel').click()
 $('#readDC').onclick=()=>$('#rackRun').click()
 $('#faces').oninput=()=>{ctx.clearRect(0,0,900,236);$('#range22').textContent='待采样'}
 plot(true)
 return settings
}

 return {solve,open,meterHeader}
})()
