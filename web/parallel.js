// Synchronous GPIO co-simulation. Advance each AVR from the same sampled nets.
const Parallel=(()=>{
 const supported=p=>/^tg14-(attiny85|attiny2313a|atmega16a|atmega328p|at89s51|at89s52|pic16f84a)$/i.test(p.moduleId)
 function decode(text,size){
  const bytes=new Uint8Array(size),used=new Set()
  let base=0,end=false
  for(const row of text.trim().split(/\r?\n/)){
   if(end||!/^:(?:[\da-f]{2}){5,}$/i.test(row))throw Error('HEX 行格式错误')
   const v=row.slice(1).match(/../g).map(x=>parseInt(x,16))
   if(v.length!==v[0]+5||v.reduce((a,b)=>a+b,0)%256)throw Error('HEX 长度或校验错误')
   const addr=v[1]*256+v[2],kind=v[3]
   if(kind===1&&v[0]===0&&addr===0){end=true;continue}
   if([2,4].includes(kind)&&v[0]===2&&addr===0){base=(v[4]*256+v[5])*(kind===4?65536:16);continue}
   if([3,5].includes(kind)&&v[0]===4)continue
   if(kind!==0)throw Error('不支持的 HEX 记录')
   for(let j=0;j<v[0];j++){
    const a=base+addr+j
    if(a>=size||used.has(a))throw Error('程序越界或地址重复')
    bytes[a]=v[j+4];used.add(a)
   }
  }
  if(!end||!used.has(0)||!used.has(1))throw Error('缺少复位指令或结束记录')
  return new Uint16Array(bytes.buffer)
 }
 function program(p,mode){
  const size=/2313/i.test(p.moduleId)?2048:/mega16a/i.test(p.moduleId)?16384:/tiny/i.test(p.moduleId)?8192:32768,io=/328p/i.test(p.moduleId)?3:22
  if(mode.startsWith(':')&&/mega16a|2313a/i.test(p.moduleId))throw Error('此型号目前仅验证内置 GPIO 固件')
  if(mode.startsWith(':'))return decode(mode,size)
  const words=new Uint16Array(size/2)
  // SBI DDRB,0. Toggle PINB0, or copy PINB1 to PORTB0.
  const ddr=0x9a00+(io+1)*8
  if(mode==='clock')words.set([ddr,0x9a00+io*8,...Array(12).fill(0),0xcff2])
  else if(mode==='relay')words.set([ddr,0xb100+(io&15)+((io&48)<<5),0x9506,0x7001,0xb900+((io+2)&15)+(((io+2)&48)<<5),0xcffb])
  else throw Error('请选择固件')
  return words
 }
 async function run(q,configs,ticks,read,stop=()=>false,hz=1e6,steps){
  if(!(hz>=1&&hz<=20000000))throw Error("无效时钟")
  const dynamic=q.parts.some(p=>p.opamp||p.generator||p.pulse)
  const storage=q.parts.some(p=>p.type==='capacitor'||p.type==='inductor')
  const compatible=q.parts.every(p=>p.opamp||Controllers.test(p)||['ground','junction','note','battery','resistor','current','capacitor','inductor','diode','led'].includes(p.type))
  const substeps=steps??(storage&&compatible?16:1)
  if(!Number.isInteger(substeps)||substeps<1||substeps>64)throw Error('模拟子步应为 1–64 的整数')
  const analog=dynamic||storage&&compatible||substeps>1?Mixed.analog(q,hz,substeps):null
  const state=analog?{graph:conductive(q),active:false}:Mixed.transient(q,hz)
  if(!Number.isInteger(ticks)||ticks<8||ticks>32768||!configs.length||new Set(configs.map(c=>c.id)).size!==configs.length)throw Error('请选择控制器及 8–32768 个时钟周期')
  const base=Rack.solve(state.graph,[],true),refs=new Map(base.result.nets.map(n=>[n.id,n.pins.length]))
  const devices=configs.map(c=>{
   const p=q.parts.find(p=>p.id===c.id)
   if(!p||!supported(p))throw Error('不支持此处理器')
   const pic=/pic16/i.test(p.moduleId),tiny=/tiny/i.test(p.moduleId),g=p.pins.indexOf(pic?'VSS':'GND'),power=p.pins.indexOf(pic?'VDD':'VCC')
   const v=base.diff(p.id+':'+power,p.id+':'+g)
   if(!(v>=1.8&&v<=5.5))throw Error(p.id+' 请接好 VCC 和 GND，并核对供电')
   const mcs=pic?Mixed.pic16(p,c.mode,decode):/at89s/i.test(p.moduleId)?Mixed.mcs51(p,c.mode,decode):null
   const legacy=/mega16a|2313a/i.test(p.moduleId)
   const bytes=/mega16a/i.test(p.moduleId)?1024:/2313a/i.test(p.moduleId)?128:tiny?512:2048
   // AVR23 reserves 256 bytes before SRAM. Classic devices start SRAM at 0x60.
   const cpu=mcs?.cpu||new AVR23.CPU(program(p,c.mode),Math.max(2,bytes-((legacy||tiny)?160:0)))
   if(legacy&&!mcs)cpu.SP=0x60+bytes-1
   const ports=mcs?mcs.ports:legacy?Object.fromEntries(Object.entries({A:57,B:54,...(/mega16a/i.test(p.moduleId)?{C:51}:{}),D:48}).map(([k,r])=>[k,new AVR23.AVRIOPort(cpu,{PIN:r,DDR:r+1,PORT:r+2,externalInterrupts:[]})])):tiny?{B:new AVR23.AVRIOPort(cpu,{PIN:54,DDR:55,PORT:56,externalInterrupts:[]})}:
    Object.fromEntries(['B','C','D'].map(k=>[k,new AVR23.AVRIOPort(cpu,AVR23['port'+k+'Config'])]))
   const pins=[]
   p.pins.forEach((s,i)=>{
    const m=pic?/^R([AB])([0-7])/.exec(s):mcs?/^P([0-3])\.([0-7])/.exec(s):/^P([BCD])([0-7])/.exec(s),a=p.id+':'+i
    if(!m||!ports[m[1]]||/RESET/.test(s)||refs.get(base.result.pinNet[a])<2)return
    pins.push({port:ports[m[1]],bit:+m[2],pin:i,a,b:p.id+':'+g})
   })
   return {cpu,pins,id:p.id,v,g}
  })
  const cache=new Map(),samples=[],warnings=new Set()
  let previous=base
  for(let t=0;t<ticks;t++){
   if(t%256===0){
    await new Promise(r=>setTimeout(r,0))
    if(stop())throw Error('已停止')
   }
   for(const d of devices)for(const x of d.pins){
    const voltage=previous.diff(x.a,x.b)
    if(x.port.pinState(x.bit)>=2){
     if(voltage===null||voltage>d.v*.3&&voltage<d.v*.6)warnings.add(x.a+' 输入不确定，按低处理')
     x.port.setPin(x.bit,voltage!==null&&voltage>=d.v*.6)
    }
   }
   for(const d of devices)if(d.cpu.cycles<=t){if(d.cpu.step)d.cpu.step();else{AVR23.avrInstruction(d.cpu);d.cpu.tick()}}
   const drivers=[],key=[]
   for(const d of devices)for(const x of d.pins){
    const state=x.port.pinState(x.bit)
    key.push(state)
    if(state!==2)drivers.push({id:d.id,pin:x.pin,ref:d.g,volts:state?d.v:0,pullup:state===3,ohms:state===3?10000:33})
   }
   const code=key.join('')
   if(analog||state.active||!cache.has(code)){
    const result=analog?analog.step(drivers):drivers.length||state.active?Rack.solve(state.graph,drivers,true):base
    if(!analog)state.advance(result)
    if(result.outputs.some(s=>s.conflict))warnings.add('检测到输出争用')
    if(cache.size>=128)cache.delete(cache.keys().next().value)
    cache.set(code,{result,row:read(result)})
   }
   const hit=cache.get(code)
   previous=hit.result;samples.push(hit.row)
  }
  return {samples,warnings:[...warnings],cycles:devices.map(d=>d.cpu.cycles),substeps,solver:analog?'rust-mna':state.active?'rust-dc-companion':'rust-dc'}
 }
 function stats(values,hz){
  const a=values.filter(Number.isFinite)
  if(!a.length)return 'OL'
  const lo=Math.min(...a),hi=Math.max(...a),mid=(lo+hi)/2
  const edges=[]
  for(let i=1;i<values.length;i++)if(Number.isFinite(values[i-1])&&values[i-1]<mid&&values[i]>=mid)edges.push(i)
  const f=edges.length>1?hz*(edges.length-1)/(edges.at(-1)-edges[0]):0
  const fmt=x=>Number(x.toPrecision(5))
  return '均值 '+fmt(a.reduce((s,x)=>s+x,0)/a.length)+'　RMS '+fmt(Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length))+'　峰峰 '+fmt(hi-lo)+(f?'　'+fmt(f)+' Hz　高 '+fmt(100*a.filter(x=>x>=mid).length/a.length)+'%':'')+(a.length<values.length?'　含悬空':'')
 }
 function pwl(samples,hz){
  const lines=['* TraceGarden sampled voltage replay. Common reference, no feedback.']
  for(let j=0;j<4;j++){
   if(samples.some(row=>!Number.isFinite(row[j])))continue
   lines.push('VCH'+(j+1)+' ch'+(j+1)+' 0 PWL(0 '+samples[0][j])
   for(let i=1;i<samples.length;i++)if(samples[i][j]!==samples[i-1][j])
    lines.push('+ '+((i-.001)/hz)+' '+samples[i-1][j]+' '+(i/hz)+' '+samples[i][j])
   lines.push('+ )')
  }
  if(lines.length===1)throw Error('没有连续有效的探头电压')
  return lines.concat('.tran '+(1/hz)+' '+((samples.length-1)/hz),'.end','').join('\n')
 }
 function attach(devices,settings){
  const root=$('#parallel23'),list=devices.filter(supported)
  if(!list.length)return
  root.innerHTML='<details open><summary>MCU 固件并行运行 · '+list.length+' 颗</summary><p>同频时钟 · GPIO 逐周期采样 · 33 Ω 输出 · 10 kΩ 上拉。AVR、PIC16F84A 与 8051 指令子集，RLC 逐拍积分，单极点运放与函数源可同步运行。8051 使用 P1.0 / P1.1，支持 T0/T1 内部计数与轮询，不含定时中断与串口。</p>'+
   list.map(p=>'<div class="chip31"><b>'+esc(p.id+' '+p.name)+'</b><select style="width:185px"><option value="">未启用</option><option value="clock">RB0 / PB0 / P1.0 方波</option><option value="relay">RB1 / PB1 / P1.1 转发</option><option value="file">Intel HEX</option></select><input type="file" accept=".hex,.ihex" style="width:235px"></div>').join('')+
   '<div class="clock31"><label>时钟 Hz <input type="number" id="freq23" value="1000000"></label><label>周期数 <input type="number" id="cycles23" value="256"></label><button id="link23">四路输出测量</button><button id="run23" class="primary">运行固件并采样</button> <button id="stop23">停止</button> <button id="csv23" disabled>导出逐周期 CSV</button><button id="pwl25" disabled>SPICE 激励回放</button></div><div role="status" id="summary23"></div></details>'
  const rows=Array.from(root.querySelectorAll('select'))
  root.querySelectorAll('input[type=file]').forEach((el,i)=>el.onchange=()=>rows[i].value='file')
  $('#link23').onclick=()=>{
   const scope=Array.from($('#probes22').children)
   while($('#channels').children.length<Math.min(list.length,4))$('#addChannel').click()
   for(const [i,p] of list.slice(0,4).entries()){
    const n=p.pins.findIndex(s=>/^(RB0|PB0|P1\.0)/.test(s)),ref=p.pins.indexOf(/pic16/i.test(p.moduleId)?'VSS':'GND')
    const [mode,a,b]=$('#channels').children[i].querySelectorAll('select')
    mode.value='V';mode.onchange()
    scope[i].value=a.value=p.id+':'+n
    b.value=p.id+':'+ref
    if(i===0)$('#common22').value=b.value
   }
   $('#link23').dispatchEvent(new Event('input',{bubbles:true}))
  }
  const csv=$('#csv23'),deck=$('#pwl25')
  let stopped=false
  $('#rack').addEventListener('input',()=>{stopped=true;message.textContent='';deck.disabled=csv.disabled=true})
  $('#rack').addEventListener('click',e=>{if(e.target.closest('button')&&!e.target.closest('#run23'))stopped=true},true)
  const button=$('#run23'),message=$('#summary23')
  $('#stop23').onclick=()=>{stopped=true}
  button.onclick=async()=>{
   stopped=false;button.disabled=true;deck.disabled=csv.disabled=true;
   Rack.meterHeader('待测')
   $('#digital').textContent='HOLD'
   $('#rack').querySelectorAll('output').forEach(o=>o.textContent='—')
   $('#trace22').getContext('2d').clearRect(0,0,900,236)
   $('#range22').textContent=''
   message.textContent='运行中…'
   try{
    const configs=[]
    for(const [i,sel] of rows.entries()){
     if(!sel.value)continue
     let mode=sel.value
     if(mode==='file'){
      const f=sel.nextElementSibling.files[0]
      if(!f||f.size>250000)throw Error('请选取有效 HEX 文件')
      mode=(await f.text()).trim()
      if(!mode.startsWith(':'))throw Error('HEX 格式错误')
     }
     configs.push({id:list[i].id,mode})
    }
    const hz=$('#freq23').valueAsNumber
    if(!(hz>=1&&hz<=20000000))throw Error('时钟应在 1 Hz 至 20 MHz 之间')
    const pairs=Array.from($('#channels').children).map(el=>Array.from(el.querySelectorAll('select'),s=>s.value))
    if(pairs.length*$('#cycles23').valueAsNumber>1000000)throw Error('采样量超过一百万，减少周期数或测量通道')
    const scope=Array.from($('#probes22').children,s=>s.value),com=$('#common22').value
    const {samples,warnings}=await run(settings(),configs,$('#cycles23').valueAsNumber,r=>[
     ...scope.map(id=>r.diff(id,com)),...pairs.map(([m,a,b])=>{
      const x=m==='mA'?r.result.readings[a]?.current:m==='mW'?r.result.readings[a]?.power:r.diff(a,b)
      return Number.isFinite(x)?x*(m==='V'?1:1000):null
     })],()=>stopped||!root.isConnected||!$('#modal').open,hz)
    const ctx=$('#trace22').getContext('2d')
    ctx.clearRect(0,0,900,236)
    const max=Math.max(.001,...samples.map(a=>Math.max(...a.slice(0,4).map(Math.abs))))
    ctx.lineWidth=1;ctx.strokeStyle='#304251'
    for(let i=0;i<10;i++)ctx.strokeRect(58+i*84,0,84,236)
    for(let i=0;i<4;i++)ctx.strokeRect(0,i*59,900,59)
    ;['#ffd550','#59dbee','#f28dda','#82aaff'].forEach((color,j)=>{
     ctx.fillStyle=color;ctx.font='bold 19px monospace'
     ctx.fillText('CH'+(j+1),6,36+j*59)
     ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath()
     const signed=samples.some(row=>row[j]<-1e-6)
     let last=null
     samples.forEach((row,i)=>{
      const x=58+841*i/(samples.length-1),y=59*j+(signed?30-row[j]*21/max:50-row[j]*41/max)
      if(row[j]===null){last=null;return}
      if(last===null)ctx.moveTo(x,y)
      else{ctx.lineTo(x,last);ctx.lineTo(x,y)}
      last=y
     });ctx.stroke()
    })
    $('#range22').textContent='MCU · '+unit((samples.length-1)/hz/10,'s')+'/格 · 峰值 '+unit(max,'V')
    deck.disabled=csv.disabled=false
    deck.onclick=async()=>{
     try{await saveFile('scope-replay.cir',new Blob([pwl(samples,hz)],{type:'text/plain'}))}
     catch(e){failure(e)}
    }
    csv.onclick=()=>{
     const head=['cycle','seconds','CH1_V','CH2_V','CH3_V','CH4_V',...pairs.map(([m],i)=>'DMM'+(i+1)+'_'+m)]
     const data=[head.join(','),...samples.map((s,i)=>[i,i/hz,...s].join(','))].join('\r\n')
     saveFile('avr-gpio.csv',new Blob([data],{type:'text/csv'})).catch(failure)
    }
    message.textContent=warnings.join(' · ')||'完成 · '+samples.length+' 点'
    Rack.meterHeader('采样末值')
    pairs.forEach(([m],i)=>{
     const ys=samples.map(row=>row[4+i])
     const out=$('#channels').children[i]?.querySelector('output')
     if(out)out.textContent=m+'　'+stats(ys,hz)
     if(i===0)$('#digital').textContent=ys.at(-1)===null?'OL':Number(ys.at(-1).toPrecision(6))+' '+m
    })
   }catch(e){message.textContent=e.message}finally{button.disabled=false}
  }
 }
 return {run,decode,attach,stats,pwl}
})()
