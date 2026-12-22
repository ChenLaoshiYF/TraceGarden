// Linear network solver. Real block form of complex nodal admittance for AC,
// backward Euler Norton companions with zero stored energy for step response.
const Signals=(()=>{
 'use strict'
 const fail=m=>{throw Error(m)}
 const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
 const fmt=x=>Number(x.toPrecision(6))
 function solve(a){
  const n=a.length
  for(let k=0;k<n;k++){
   let j=k
   for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[j][k]))j=i
   if(!(Math.abs(a[j][k])>1e-20))fail('电路浮空或矩阵奇异，请检查回路。')
   ;[a[k],a[j]]=[a[j],a[k]]
   for(let i=k+1;i<n;i++){
    const f=a[i][k]/a[k][k]
    if(f)for(let l=k+1;l<=n;l++)a[i][l]-=f*a[k][l]
   }
  }
  const x=new Float64Array(n)
  for(let i=n-1;i>=0;i--){
   let t=a[i][n]
   for(let j=i+1;j<n;j++)t-=a[i][j]*x[j]
   x[i]=t/a[i][i]
   if(!Number.isFinite(x[i]))fail('数值溢出，请检查量级。')
  }
  return x
 }

 function astable(q){
  const a=Engine.analyze(q)
  const parts=q.parts.filter(p=>!['note','ground','junction'].includes(p.type)&&!isScope(p)&&!p.msScope)
  const u=parts.find(p=>p.type==='custom'&&/555/i.test(p.moduleId+' '+p.name))
  const net=(p,i)=>a.pinNet[p.id+':'+i]
  if(!u||u.pins.length!==8)fail('需要八脚 555，支持标准无稳态 RC 拓扑。')
  const pin=re=>{const j=u.pins.findIndex(s=>re.test(s.trim()));if(j<0)fail('无法辨认 555 引脚 '+re.source);return net(u,j)}
  const g=pin(/^(?:ground|gnd)$/i),v=pin(/^vcc\b/i),t=pin(/^thr/i),d=pin(/^dis/i),ctrl=pin(/^ctrl|^control/i),out=pin(/^out/i)
  const trig=pin(/^trig/i)
  if(t===d&&trig!==t){
   if(new Set([g,v,t,trig,ctrl,out]).size!==6||pin(/^rst|^reset/i)!==v)fail('单稳态需要复位接正电源、阈值和放电短接，其他端子保持独立。')
   const between=(p,x,y)=>net(p,0)===x&&net(p,1)===y||net(p,1)===x&&net(p,0)===y
   const find=(kind,x,y)=>parts.find(p=>p.type===kind&&between(p,x,y))
   const src=find('battery',v,g),trigger=find('battery',trig,g),r=find('resistor',v,t),cap=find('capacitor',t,g),filter=find('capacitor',ctrl,g)
   if(!src||!trigger?.pulse||net(src,0)!==v||net(trigger,0)!==trig||src.pulse||src.generator||![src,r,cap].every(p=>p?.value>0)||parts.some(p=>![src,trigger,u,r,cap,filter].includes(p)))fail('需要正电源、反向矩形触发源、定时 R 和 C，可选控制旁路电容。')
   const {low:initial,high:active,delay,rise,fall,width,period,cycles}=trigger.pulse
   const threshold=src.value/3,tau=r.value*cap.value,high=Math.log(3)*tau
   if(!(active>=0&&active<threshold&&initial>threshold&&initial<=src.value))fail('触发源应从高电平降至电源电压的 1/3 以下。')
   const lead=rise*(initial-threshold)/(initial-active),release=rise+width+fall*(threshold-active)/(initial-active)
   if(!(release-lead<high&&high<period&&period>=rise+width+fall&&delay>=0&&width>0&&rise>=0&&fall>=0&&cycles>=0&&Number.isInteger(cycles)))fail('需要单次低电平短于脉宽、触发周期长于脉宽的非重叠脉冲。')
   const rows=[[0,0,0]],count=Math.min(4,cycles||4)
   for(let k=0;k<count;k++){
    const start=delay+lead+period*k
    rows.push([start,0,0])
    for(let step=0;step<=120;step++){
     const dt=step/120*high
     rows.push([start+dt,src.value,src.value*(1-Math.exp(-dt/tau))])
    }
    rows.push([start+high,0,0])
   }
   rows.push([delay+lead+period*count,0,0])
   if(!rows.every(row=>row.every(Number.isFinite)))fail('单稳态数值超限。')
   return {rows,mono:true,high,low:period-high,duty:high/period,f:1/period}
  }
  if(new Set([g,v,t,d,ctrl,out]).size!==6||pin(/^trig/i)!==t||pin(/^rst|^reset/i)!==v)fail('555 需要复位接 VCC、触发与阈值短接，其他端子保持独立。')
  const between=(p,x,y)=>net(p,0)===x&&net(p,1)===y||net(p,0)===y&&net(p,1)===x
  const branch=(type,x,y)=>parts.find(p=>p.type===type&&between(p,x,y))
  const src=branch('battery',v,g),ra=branch('resistor',v,d),rb=branch('resistor',d,t),c=branch('capacitor',t,g),bypass=branch('capacitor',ctrl,g)
  if(!src||net(src,0)!==v||![src,ra,rb,c].every(p=>p?.value>0)||parts.some(p=>![src,u,ra,rb,c,bypass].includes(p)))
   fail('需要正电源、两只定时电阻、定时电容和可选控制端旁路电容，暂不支持附加负载。')
  const charge=(ra.value+rb.value)*c.value,discharge=rb.value*c.value
  const high=Math.LN2*charge,low=Math.LN2*discharge,period=high+low
  if(!(period>=1e-12&&period<1e10))fail('定时参数超出范围。')
  const rows=[]
  for(let i=0;i<4;i++){
   for(let k=0;k<=80;k++){
    const time=k*high/80
    rows.push([period*i+time,src.value,src.value*(1-(2/3)*Math.exp(-time/charge))])
   }
   for(let k=0;k<=80;k++){
    const time=k*low/80
    rows.push([period*i+high+time,0,src.value*(2/3)*Math.exp(-time/discharge)])
   }
  }
  return {rows,f:1/period,duty:high/period,high,low}
 }
 function isScope(p){
  return p.scope||p.type==='custom'&&p.moduleId==='4ChannelV1OscilloscopeModuleID'&&p.pins.length===5
 }

 function network(q,probe,scale=1,pulse=false,second=null,common=null){
  const parts=q.parts.filter(p=>!['note','ground','junction'].includes(p.type)&&!isScope(p)&&!p.msScope)
  const sources=parts.filter(p=>p.type==='battery')
  const drivers=sources.filter(p=>p.generator||p.pulse)
  if(!sources.length||sources.length>1&&drivers.length!==1)fail('请选择一个电压激励源。多电源电路需用一个函数源，其余为直流偏置。')
  const src=drivers[0]||sources[0],a=Engine.analyze(q),node=(p,i)=>a.pinNet[p.id+':'+i]
  const pos=node(src,0),ref=node(src,1)
  if(!ref||!pos||pos===ref)fail('电源端点无效或已短接。')
  const relevant=new Set(parts.flatMap(p=>p.pins.map((_,i)=>node(p,i))))
  if(second!==null&&![probe,second,common].every(id=>relevant.has(id)))fail('探头未接入电路，请连接 CH1、CH2 和 COM，或直接选择测量网络。')
  const unknown=a.nets.map(n=>n.id).filter(k=>relevant.has(k)&&k!==pos&&k!==ref)
  if(unknown.length>32||parts.length>256)fail('交流与上电计算限制为 32 个未知节点、256 个器件。')
  const idx=k=>k===ref?-1:k===pos?-2:unknown.indexOf(k)
  if(!unknown.includes(probe)&&![pos,ref].includes(probe))fail('请选择输出网络。')
  const branches=[],aux=[]
  const rails=new Map([[ref,0]])
  for(const p of sources)if(p!==src){
   const a=node(p,0),b=node(p,1)
   if(a===b||a!==ref&&b!==ref||[a,b].includes(pos))fail('偏置电源应单独连接到激励源的负端参考。')
   rails.set(a===ref?b:a,a===ref?-p.value:p.value)
  }
  for(const p of parts)if(p!==src){
   if(p.adapter18?.units?.length===2&&p.type==='custom'&&p.pins.length===8){
    const lo=rails.get(node(p,3)),hi=rails.get(node(p,7))
    if(!(hi>lo))fail(p.id+' 请核对双运放 4、8 脚电源。')
    for(const [plus,minus,out] of [[2,1,0],[4,5,6]]){
     const unit={...p,opamp:{gain:1e5,gbw:1e6}}
     aux.push({p:unit,i:idx(node(p,out)),j:idx(ref),a:idx(node(p,plus)),b:idx(node(p,minus)),last:0,lo,hi})
    }
    continue
   }
   if(p.opamp||p.type==='vcvs'||p.type==='battery'){
    const pins=p.pins.map((_,i)=>node(p,i)),op=p.opamp
    if(op&&!(rails.get(pins[3])>rails.get(pins[2])))fail(p.id+' 的 VS+ 和 VS− 应连接到已知的直流电源轨或参考端。')
    const [a,b,c,d]=op?[pins[4],ref,pins[0],pins[1]]:pins
    aux.push({p,i:idx(a),j:idx(b),a:idx(c),b:idx(d),last:0,lo:rails.get(pins[2]),hi:rails.get(pins[3])})
    continue
   }
   if(!['resistor','capacitor','inductor',...(pulse?['diode','led']:[])].includes(p.type)||p.pins.length!==2||!(p.value>0))
    fail(p.id+' 超出线性 RLC 分析范围，请使用直流/温度分析或切换至 RC 示例。')
   branches.push({i:idx(node(p,0)),j:idx(node(p,1)),type:p.type,v:p.value*(p.type==='capacitor'?scale:1),last:0})
  }
  const n=unknown.length+aux.length
  if(n>40)fail('信号分析未知量超过 40。')
  function step(f,dt,level=src.value,attempt=0){
   if(attempt>12)fail('脉冲回路二极管迭代未收敛。')
   const ac=f>0,m=ac?2*n:n,drive=ac?1:level,w=2*Math.PI*f
   const a=seq(m,()=>new Float64Array(m+1))
   const add=(row,col,x)=>{
    if(col>=0)a[row][col]+=x
    else if(col===-2)a[row][m]-=x*drive
   }
   // Extra MNA rows for bias rails, controlled sources and single-pole amplifiers.
   aux.forEach(({p,i,j,a:plus,b:minus,last},k)=>{
    const r=unknown.length+k,op=p.opamp,tau=op?op.gain/(2*Math.PI*op.gbw):0
    const gain=op?op.gain:p.value
    const stamp=(row,col,v,imag=0)=>{
     if(row<0)return
     add(row,col,v)
     if(ac){
      add(n+row,col,imag)
      if(col>=0){add(n+row,n+col,v);add(row,n+col,-imag)}
     }
    }
    stamp(i,r,1);stamp(j,r,-1)
    const memory=ac?0:tau/dt
    stamp(r,i,1+memory,w*tau);stamp(r,j,-1-memory,-w*tau)
    if(p.type==='battery'){if(!ac)a[r][m]+=p.value}
    else {stamp(r,plus,-gain);stamp(r,minus,gain);a[r][m]+=memory*last}
   })
   for(const b of branches){
    const {i,j,type,v}=b
    let g=0,s=0,h=0
    if(type==='resistor')g=1/v
    else if(type==='diode'||type==='led'){
     g=b.on?1:1e-11;h=b.on?-v:0
    }
    else if(type==='capacitor'){
     if(ac)s=w*v
     else {g=v/dt;h=-g*b.last}
    }else if(ac)s=-1/(w*v)
    else {g=dt/v;h=b.last}
    for(const [row,col,sign] of [[i,j,1],[j,i,-1]])if(row>=0){
     add(row,row,g);add(row,col,-g);a[row][m]-=sign*h
     if(ac){
      add(n+row,row,s);add(n+row,col,-s)
      add(row,n+row,-s);add(n+row,n+row,g)
      if(col>=0){add(row,n+col,s);add(n+row,n+col,-g)}
     }
    }
   }
   const x=solve(a),at=i=>i===-2?drive:i<0?0:x[i]
   if(pulse){
    let changed=false
    for(const b of branches)if(b.type==='diode'||b.type==='led'){
     const on=at(b.i)-at(b.j)>b.v
     if(on!==!!b.on){changed=true;b.on=on}
    }
    if(changed)return step(f,dt,level,attempt+1)
   }
   if(!ac)for(const s of aux)if(s.p.opamp){
    s.last=at(s.i)-at(s.j)
    if(s.last<s.lo-1e-7||s.last>s.hi+1e-7)fail(s.p.id+' 输出超出电源轨，当前运放仅支持线性区。')
   }
   if(!ac)for(const b of branches){
    const u=at(b.i)-at(b.j)
    if(b.type==='capacitor')b.last=u
    if(b.type==='inductor')b.last+=dt*u/b.v
   }
   const k=idx(probe)
   if(second!==null){
    const zero=at(idx(common))
    return [at(k)-zero,at(idx(second))-zero]
   }
   return [at(k),ac&&k>=0?x[n+k]:0]
  }
  return step
 }
 function pulseResponse(q,probe){
  const src=q.parts.find(p=>p.pulse),v=src?.pulse
  if(!v||!(v.period>0&&v.width>0&&v.width<v.period&&v.delay>=0&&v.delay<=10*v.period&&v.rise===0&&v.fall===0&&Number.isInteger(v.cycles)&&v.cycles>=0))fail('需要零升降时间的矩形脉冲源，延迟不超过 10 周期。')
  const run=network(q,probe,1,true),rows=[[0,0,v.low]]
  let t=0
  function block(duration,drive){
   if(!duration)return
   const dt=duration/400
   for(let i=1;i<=400;i++){
    const val=run(0,dt,drive)[0]
    if(i===1||i%4===0)rows.push([t+dt*i,val,drive])
   }
   t+=duration
  }
  block(v.delay,v.low)
  for(let i=0;i<3;i++){
   block(v.width,!v.cycles||i<v.cycles?v.high:v.low)
   block(v.period-v.width,v.low)
  }
  return rows
 }
 function response(q,probe,mode,lo,hi,scale){
  if(![lo,hi,scale].every(Number.isFinite)||!(hi>lo&&lo>=0&&hi<=1e12&&scale>0&&scale<=1e3))fail('范围或电容倍率无效。')
  const run=network(q,probe)
  if(mode==='ac'){
   if(lo<1e-9)fail('起始频率须大于等于 1 nHz。')
   return seq(241,i=>{
    const x=lo*(hi/lo)**(i/240),[r,j]=run(x)
    return [x,20*Math.log10(Math.max(1e-15,Math.hypot(r,j))),Math.atan2(j,r)*180/Math.PI]
   })
  }
  const other=network(q,probe,scale),dt=hi/1200
  return [[0,0,0],...seq(300,i=>{
   let u,v
   for(let k=0;k<4;k++){u=run(0,dt)[0];v=other(0,dt)[0]}
   return [(i+1)*4*dt,u,v]
  })]
 }
 function thermal(q,id,lo,hi,ppm,mv){
  if(![lo,hi,ppm,mv].every(Number.isFinite)||lo< -273.15||hi>1000||lo>=hi||q.parts.length>128)fail('温度区间无效或超过 128 个器件。')
  return seq(81,i=>{
   const t=lo+(hi-lo)*i/80
   const parts=q.parts.filter(p=>p.type!=='note').map(p=>{
    const r=['resistor','pot'].includes(p.type),d=['diode','led'].includes(p.type)
    if(!r&&!d)return p
    const value=r?p.value*(1+ppm*1e-6*(t-25)):p.value+mv*.001*(t-25)
    if(!(value>0))fail(p.id+' 温度修正后的参数无效。')
    return {...p,value}
   })
   const a=Engine.analyze({...q,parts}),x=a.readings[id]
   if(!a.ok||a.unmodeled.length||!x)fail('需要可以完整求解的直流电路和有读数的器件。')
   return [t,x.voltage,x.current*1000]
  })
 }
 function impedance(c,esr,esl,lo,hi){
  if(![...c,esr,esl,lo,hi].every(Number.isFinite)||!(Math.min(...c)>0&&esr>=0&&esl>=0&&hi>lo&&lo>=1e-9&&hi<=1e12))fail('无效的阻抗或频率参数。')
  return seq(241,i=>{
   const f=lo*(hi/lo)**(i/240),w=2*Math.PI*f
   return [f,...c.map(v=>Math.hypot(esr,esl*w-1/(v*w)))]
  })
 }
 function measured(s,header,log){
  const rows=s.trim().replace(/^\ufeff/,'').split(/\r?\n/),split=s=>s.split(/[,;\t]/).map(x=>x.trim())
  if(rows.length>5001||rows.length<3||split(rows.shift()).join(',').toLowerCase()!==header.toLowerCase())fail('CSV 需要表头 '+header+'，以及 2 至 5000 行数据。')
  let last=-Infinity
  return rows.map((r,i)=>{
   const fields=split(r),[x,y]=fields.map(Number)
   if(fields.length!==2||!fields.every(Boolean)||!Number.isFinite(x)||!Number.isFinite(y)||x<=last||(log&&x<=0)||Math.max(Math.abs(x),Math.abs(y))>1e30)fail('CSV 第 '+(i+2)+' 行数值或顺序无效。')
   last=x
   return [x,y]
  })
 }
 function example(){
  const q=demo(2)
  q.name='RC 低通 · 159.15 Hz'
  q.breadboard=false
  const c=q.parts[2]
  Object.assign(c,template('capacitor',null,null,1e-6),{id:'C1'})
  for(const w of q.wires)for(const k of ['a','b'])w[k]=w[k].replace(/^R2:/,'C1:')
  return q
 }

 function bench(){
  const q=example()
  q.name='RC 低通 · 双通道测量'
  Object.assign(q.parts[0],{generator:{...generatorDefault,hz:160},name:'函数信号发生器',value:0})
  q.parts.push({...structuredClone(standard.find(p=>p.scope)),id:'XSC1',bb:pos(676,300),sch:pos(782,259),pcb:pos(415,265)})
  for(const [i,to,color,sch] of [[0,'C1:1','#374657',[[630,284],[630,300]]],[1,'R1:0','#15997d',[[663,234],[663,68],[310,68]]],[2,'C1:0','#c47f1a',[[598,259],[598,220]]]]){
   q.wires.push({id:'w'+(i+4),a:'XSC1:'+i,b:to,color,layer:0,bb:[[[624,378],[504,378]],[[676,399],[788,399],[788,85],[248,85]],[[728,426],[740,426],[740,230],[472,230]]][i].map(([x,y])=>({x,y})),pcb:[],sch:sch.map(([x,y])=>({x,y}))})
  }
  return q
 }
 function excitation(g,t){
  const f=g.hz*t+g.phase/360,u=f-Math.floor(f)
  const wave=g.shape==='square'?(u<g.duty*.01?1:-1):
   g.shape==='triangle'?1-4*Math.abs(u-.5):g.shape==='ramp'?2*u-1:Math.sin(u*2*Math.PI)
  return g.offset+wave*g.amplitude
 }
 function trace(q,ch1,ch2,com,g,cycles){
  checkGenerator(g)
  if(!(Number.isInteger(cycles)&&cycles>=1&&cycles<=12))fail('显示周期数应为 1–12 的整数。')
  const run=network(q,ch1,1,true,ch2,com),rows=[],steps=800,dt=1/(steps*g.hz)
  // Use a fixed numerical step per period. Display one sample every four steps.
  for(let i=1;i<=steps*cycles;i++){
   const t=i*dt,pair=run(0,dt,excitation(g,t))
   if(i%4===0)rows.push([t,...pair])
  }
  return rows
 }
 function summary(rows){
  return [1,2].map(i=>{
   const y=rows.slice(-200).map(r=>r[i])
   return {pp:Math.max(...y)-Math.min(...y),rms:Math.sqrt(y.reduce((v,y)=>v+y*y,0)/y.length)}
  })
 }
 function open(initial){
  const q=computed,options=(list,key)=>list.map(([k,v])=>`<option value="${esc(k)}" ${k===key?'selected':''}>${esc(v)}</option>`).join('')
  const hasNonlinear=q.parts.some(p=>!['note','ground','junction','resistor','battery','capacitor','inductor'].includes(p.type))
  const target=q.parts.find(p=>p.opamp)||q.parts.find(p=>p.type==='capacitor')||q.parts.find(p=>p.type==='resistor')
  const src=q.parts.find(p=>p.generator||p.pulse)||q.parts.find(p=>p.type==='battery'),scope=q.parts.find(p=>p.id===selected&&isScope(p))||q.parts.find(isScope)
  const pinNet=(p,i)=>p?analysis.pinNet[p.id+':'+i]:''
  const modes={scope:['双通道示波器','s','V','V','CH1','CH2'],timer:['555 定时器','s','V','V','输出','定时电容'],pulse:['脉冲响应','s','V','V','测量点','激励'],ac:['交流幅相','Hz','dB','°','增益','相位'],step:['上电响应','s','V','V','标称值','改变电容'],temp:['温度扫描','°C','V','mA','端电压','电流'],z:['去耦阻抗','Hz','Ω','Ω','电容 A','电容 B']}
  const fields=(pairs)=>pairs.map(([id,key,v])=>`<label>${key}<input id="${id}" type="number" step="any" value="${v}"></label>`).join('')
  modal('信号分析',`<div id="scope" class="instrument">
   <div class="iband"><select aria-label="分析模式" id="mode6">${options(Object.entries(modes).map(([k,m])=>[k,m[0]]),initial==='scope'||src?.generator?'scope':q.parts.some(p=>p.type==='custom'&&/555/i.test(p.moduleId+' '+p.name))?'timer':q.parts.some(p=>p.pulse)?'pulse':hasNonlinear?'temp':'ac')}</select><select id="probe6" aria-label="测量点"></select><button data-do="demoGen" id="demoGen7">示波器示例</button><button data-do="demoRC">载入 RC 示例</button><button id="csv6">导出 CSV</button></div>
   <div class="iband" id="channels7"></div><div id="settings6"></div><div id="notice6" role="alert"></div>
   <div id="screen6"><div id="meter6"></div><div id="plot6"></div><div id="stats7"></div>
   <div class="iband"><button id="play6">播放</button><input type="range" min="0" max="240" aria-label="游标" id="cursor6"></div></div>
   <div class="iband"><button id="calc6" class="primary">重新计算</button><small id="model6"></small></div>
   <details><summary>叠加仪器实测数据</summary><p id="format6"></p><textarea rows="4" id="paste6" aria-label="CSV 数据"></textarea><div class="iband"><button id="attach6">叠加 CSV</button><button id="remove6">清除实测</button></div></details>
  </div>`)
  const root=$('#scope'),pick=$('#mode6'),probe=$('#probe6'),slider=$('#cursor6'),screen=$('#screen6'),note=$('#notice6')
  let rows=[],extra=[],mode,log,same,header,timer,xy=false
  const val=id=>$('#'+id).valueAsNumber
  const stop=()=>{clearInterval(timer);timer=null;root.querySelector('#play6').textContent='播放'}
  $('#modal').addEventListener('close',()=>{if(!root.isConnected||!$('#modal').open)stop()},{once:true})
  function init(){
   mode=pick.value
   const m=modes[mode]
   log=mode==='ac'||mode==='z';same=m[2]===m[3]
   header=({scope:'s,V',pulse:'s,V',timer:'s,V',ac:'Hz,dB',step:'s,V',temp:'C,V',z:'Hz,ohm'})[mode]
   $('#format6').textContent='粘贴两列数据，首行 '+header+'，横坐标递增。实测曲线使用左轴，显示当前范围内的数据。'
   extra=[];$('#paste6').value=''
   probe.hidden=mode==='z'||mode==='timer'
   $('#demoGen7').hidden=mode!=='scope'
   xy=false;$('#scope details').hidden=false;$('#channels7').innerHTML='';$('#stats7').textContent=''
   const pin=mode==='pulse'&&scope?analysis.pinNet[scope.id+':1']:target?analysis.pinNet[target.id+(target.opamp?':4':target.type==='capacitor'?':0':':1')]:''
   probe.innerHTML=mode==='temp'?options(Object.keys(analysis.readings).map(id=>[id,id+' · '+q.parts.find(p=>p.id===id)?.name]),selected):options(analysis.nets.map(n=>[n.id,n.id+' · '+n.pins.slice(0,3).join(' ')]),pin)
   const range=['scope','timer','pulse'].includes(mode)?[]:mode==='temp'?[['low6','起点 °C',-20],['high6','终点 °C',85],['ppm6','电阻 ppm/°C',100],['mv6','二极管 mV/°C',-2]]:
     mode==='step'?[['high6','终点 s',.005],['ratio6','电容倍率',2]]:
     [['low6','起点 Hz',mode==='ac'?1:1000],['high6','终点 Hz',mode==='ac'?1e5:1e9]]
   if(mode==='z')range.push(['capA6','A / nF',target?.type==='capacitor'?fmt(target.value*1e9):100],['capB6','B / nF',10],['esr6','ESR / mΩ',25],['esl6','ESL / nH',1])
   $('#settings6').innerHTML=fields(range)
   if(mode==='scope'){
    const g=src?.generator||generatorDefault,netOptions=id=>options(analysis.nets.map(n=>[n.id,n.id+' · '+n.pins.slice(0,2).join(' ')]),id)
    probe.innerHTML=options(analysis.nets.map(n=>[n.id,'CH1  '+n.id+' · '+n.pins.slice(0,2).join(' ')]),scope?pinNet(scope,1):pinNet(src,0))
    $('#channels7').innerHTML='<label>CH2 <select id="second7">'+netOptions(scope?pinNet(scope,2):pin)+'</select></label>'+
     '<label>COM <select id="com7">'+netOptions(scope?pinNet(scope,0):pinNet(src,1))+'</select></label>'+
     '<select aria-label="横轴模式" id="axes15"><option value="yt">Y–T　时域</option><option value="xy">X–Y　李萨如图</option></select>'+
     '<select aria-label="直流分量" id="couple15"><option value="dc">DC　保留偏置</option><option value="ac">AC　减去末周期均值</option></select>'+
     '<button id="saveGen7">保存到 '+esc(src?.id||'信号源')+'</button>'
    $('#settings6').innerHTML='<label>激励波形<select id="shape7">'+options([['sine','正弦'],['square','方波'],['triangle','三角'],['ramp','锯齿']],g.shape)+'</select></label>'+
     fields([['hz7','频率 Hz',g.hz],['amplitude7','峰值 V',g.amplitude],['offset7','偏置 V',g.offset],['duty7','占空比 %',g.duty],['phase7','相位 °',g.phase],['cycles7','显示周期',4]])
    $('#saveGen7').disabled=!src||!!src.pulse||(!src.generator&&q.parts.filter(p=>p.type==='battery').length!==1)
    $('#saveGen7').onclick=()=>{
     try{
      const g=generator()
      checkGenerator(g)
      commit(()=>{
       const p=project.parts.find(p=>p.id===src.id)
       p.generator=g;p.value=g.offset
      })
      $('#modal').close();show('已保存波形，直流分析采用偏置电压。')
     }catch(e){note.textContent=e.message}
    }
   }
   $('#model6').textContent=({scope:'单激励 · RLC、线性运放与分段二极管 · 零初态 · 探头无限阻抗 · 直流源可临时替换为函数激励',timer:'555 双电阻无稳态 · 理想阈值',pulse:'矩形脉冲 · 三周期 · 理想源 · 支持 RLC 和分段二极管 · 仅输出负端参考',ac:'单激励 RLC / 线性运放 · 相对电源负端 · 线性小信号 · 下限 −300 dB',step:'单电源 RLC · 初始储能为零 · 后向欧拉 1200 步 · 所有电容同步变化',temp:'以 25 °C 为基准，仅修正电阻、电位器和 LED / 二极管，其余参数固定。',z:'独立元件串联 RLC 模型 · 两条曲线共用 ESR 与 ESL · 对数纵轴'})[mode]
   calc()
  }
  function generator(){
   return {shape:$('#shape7').value,amplitude:val('amplitude7'),hz:val('hz7'),offset:val('offset7'),duty:val('duty7'),phase:val('phase7')}
  }
  function calc(){
   stop();note.textContent=''
   try{
    if(mode==='scope'){
     const g=generator()
     $('#duty7').disabled=g.shape!=='square'
     rows=trace(q,probe.value,$('#second7').value,$('#com7').value,g,val('cycles7'))
     xy=$('#axes15').value==='xy'
     const removeDC=$('#couple15').value==='ac'
     $('#scope details').hidden=xy||removeDC
     if(removeDC){
      const last=rows.slice(-200),means=[1,2].map(j=>last.reduce((s,r)=>s+r[j],0)/last.length)
      rows=rows.map(([t,u,v])=>[t,u-means[0],v-means[1]])
     }
     const head=xy?'X = CH1　Y = CH2':unit(val('cycles7')/(8*g.hz),'s')+'/格'
     $('#stats7').textContent=head+'　末周期　'+summary(rows).map((s,i)=>{
      const peak=Math.max(...rows.slice(-200).map(r=>Math.abs(r[i+1])))
      return 'CH'+(i+1)+'  '+unit(s.pp,'V')+'pp  '+unit(s.rms,'V')+' RMS  波峰因数 '+(s.rms?fmt(peak/s.rms):'—')
     }).join('　│　')+(removeDC?'　已去直流，CSV 使用显示数据':'')
    }else if(mode==='timer'){
     const model=astable(q)
     rows=model.rows
     $('#model6').textContent=(model.mono?'555 单稳态 · 脉宽 '+unit(model.high,'s')+' · 触发周期对应频率':'555 无稳态')+' · 理想阈值 ⅓ / ⅔ VCC · '+unit(model.f,'Hz')+' · 占空比 '+fmt(model.duty*100)+'% · 高 '+unit(model.high,'s')+' / 低 '+unit(model.low,'s')
    }else if(mode==='pulse')rows=pulseResponse(q,probe.value)
    else rows=mode==='temp'?thermal(q,probe.value,val('low6'),val('high6'),val('ppm6'),val('mv6')):
     mode==='z'?impedance([val('capA6')*1e-9,val('capB6')*1e-9],val('esr6')*.001,val('esl6')*1e-9,val('low6'),val('high6')):
     response(q,probe.value,mode,mode==='step'?0:val('low6'),val('high6'),mode==='step'?val('ratio6'):1)
    if(rows.some(row=>row.some(x=>!Number.isFinite(x))))fail('数值超限')
    screen.hidden=false;$('#csv6').disabled=false;slider.max=rows.length-1;slider.value=Math.floor(rows.length*.45)
    plot()
   }catch(e){rows=[];screen.hidden=true;$('#csv6').disabled=true;note.textContent=e.message}
  }
  function plotXY(){
   const x=500,y=187,span=Math.max(.000001,...rows.flatMap(r=>[Math.abs(r[1]),Math.abs(r[2])]))
   const map=r=>[x+r[1]*155/span,y-r[2]*155/span],pts=rows.map(map)
   const grid=seq(11,j=>{
    const v=(j-5)*31
    return `<path d="M${x+v} 32v310M345 ${y+v}h310" stroke="${v?'#263d4e':'#688495'}"/>`
   }).join('')
   $('#plot6').innerHTML=`<svg viewBox="0 0 1000 374" aria-label="CH1 对 CH2 李萨如图">
    ${grid}<g font-size="17"><text x="682" y="192" fill="#55ded8">CH1　±${unit(span,'V')}</text>
    <text x="500" y="22" text-anchor="middle" fill="#ffbf56">CH2　±${unit(span,'V')}</text></g>
    <polyline fill="none" stroke="#7ae1c4" stroke-width="1.5" points="${pts.map(r=>r.join(',')).join(' ')}"/>
    <circle id="spot15" r="5" fill="#f2b341" stroke="#fff"/></svg>`
   const cursor=()=>{
    const i=+slider.value,[t,u,v]=rows[i],[xx,yy]=pts[i]
    $('#spot15').setAttribute('cx',xx);$('#spot15').setAttribute('cy',yy)
    $('#meter6').innerHTML=`<b>${unit(t,'s')}</b><span>CH1　${unit(u,'V')}</span><span>CH2　${unit(v,'V')}</span>`
   }
   slider.oninput=cursor;cursor()
   const svg=$('#plot6 svg')
   function move(e){
    const q=svg.createSVGPoint()
    q.x=e.clientX;q.y=e.clientY
    const target=q.matrixTransform(svg.getScreenCTM().inverse())
    const d=i=>Math.hypot(pts[i][0]-target.x,pts[i][1]-target.y)
    slider.value=pts.reduce((j,_,i)=>d(i)<d(j)?i:j,0);cursor()
   }
   svg.onpointerdown=e=>{svg.setPointerCapture(e.pointerId);move(e)}
   svg.onpointermove=e=>{if(svg.hasPointerCapture(e.pointerId))move(e)}
  }
  function plot(){
   if(xy){plotXY();return}
   const m=modes[mode],lo=rows[0][0],hi=rows.at(-1)[0],over=$('#scope details').hidden?[]:extra.filter(r=>r[0]>=lo&&r[0]<=hi)
   const axis=x=>log?Math.log10(x):x,sy=x=>mode==='z'?Math.log10(Math.max(1e-12,x)):x
   const x=t=>90+820*(axis(t)-axis(lo))/(axis(hi)-axis(lo))
   const a=[...rows,...over].map(r=>sy(r[1])),b=rows.map(r=>sy(r[2]))
   function scale(list){
    const min=Math.min(...list),max=Math.max(...list),p=(max-min||Math.abs(max)||1)*.07
    const bottom=min-p,span=max-min+2*p
    return {y:v=>330-306*(sy(v)-bottom)/span,t:i=>fmt(mode==='z'?10**(bottom+span*i/6):bottom+span*i/6)}
   }
   const L=scale(same?a.concat(b):a),R=same?L:scale(b)
   const line=(data,j,s,color)=>`<polyline fill="none" stroke="${color}" stroke-width="2" points="${data.map(r=>fmt(x(r[0]))+','+fmt(s.y(r[j]))).join(' ')}"/>`
   const ticks=seq(41,i=>'M'+(90+20.5*i)+' 177v'+(i%5?3:6)).join('')+seq(31,i=>'M500 '+(24+i*10.2)+'h'+(i%5?3:6)).join('')
   const reticle=`<defs><pattern id="reticle15" width="20.5" height="10.2" x="90" y="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".72" fill="#395268"/></pattern></defs><rect x="90" y="24" width="820" height="306" fill="url(#reticle15)"/><path d="M90 177H910M500 24V330${ticks}" fill="none" stroke="#63788b"/>`
   const labels=seq(7,i=>`<path d="M90 ${330-i*51}h820"/><text x="80" y="${335-i*51}" text-anchor="end" fill="#55ded8">${L.t(i)}</text><text x="920" y="${335-i*51}" fill="#ffbf56">${same?'':R.t(i)}</text>`).join('')
    +seq(9,i=>`<path d="M${90+i*102.5} 24v306"/><text x="${90+i*102.5}" y="356" text-anchor="middle" fill="#b2c4da">${unit(log?lo*(hi/lo)**(i/8):lo+(hi-lo)*i/8,m[1])}</text>`).join('')
   $('#plot6').innerHTML=`<svg viewBox="0 0 1000 374" aria-label="${m[0]}曲线"><g>${labels}</g>${reticle}${line(rows,1,L,'#55ded8')}${line(rows,2,R,'#ffbf56')}${line(over,1,L,'#fb91cb')}<g id="pointer6"><path stroke="#d2e0ef" stroke-dasharray="5 6" d="M0 24v306"/><circle fill="#55ded8" r="5"/><circle fill="#ffbf56" r="5"/></g></svg>`
   function cursor(){
    const [v,u,w]=rows[+slider.value],g=$('#pointer6')
    g.setAttribute('transform','translate('+x(v)+' 0)')
    g.children[1].setAttribute('cy',L.y(u));g.children[2].setAttribute('cy',R.y(w))
    const near=over.reduce((p,r)=>!p||Math.abs(r[0]-v)<Math.abs(p[0]-v)?r:p,null)
    $('#meter6').innerHTML=`<b>${fmt(v)} ${m[1]}</b><span>${m[4]}　${fmt(u)} ${m[2]}</span><span>${m[5]}　${fmt(w)} ${m[3]}</span>`+
      (near?`<span>实测 ${fmt(near[1])} ${m[2]} @ ${fmt(near[0])} ${m[1]}</span>`:extra.length?'<span>实测数据在范围外</span>':'')
   }
   slider.oninput=cursor;cursor()
   const svg=$('#plot6 svg')
   svg.onpointerdown=e=>{svg.setPointerCapture(e.pointerId);move(e)}
   svg.onpointermove=e=>{if(svg.hasPointerCapture(e.pointerId))move(e)}
   function move(e){
    const box=svg.getBoundingClientRect()
    const px=(e.clientX-box.left)/box.width*1000
    slider.value=rows.reduce((j,r,i)=>Math.abs(x(r[0])-px)<Math.abs(x(rows[j][0])-px)?i:j,0)
    cursor()
   }
  }
  $('#play6').onclick=()=>{
   if(timer)return stop()
   $('#play6').textContent='暂停'
   timer=setInterval(()=>{
    if(!root.isConnected||!$('#modal').open)return stop()
    slider.value=(+slider.value+1)%rows.length
    slider.oninput()
   },65)
  }
  $('#csv6').onclick=()=>saveFile('trace-'+mode+'.csv',new Blob([[mode==='scope'?'s,CH1_V,CH2_V':header+','+(same?'B_':'')+modes[mode][3],...rows.map(r=>r.join(','))].join('\r\n')],{type:'text/csv'})).catch(failure)
  $('#attach6').onclick=()=>{
   try{
    const input=measured($('#paste6').value,header,log)
    if(mode==='z'&&input.some(r=>r[1]<=0))fail('实测阻抗须为正值。')
    extra=input;calc();if(rows.length){$('#scope details').open=false;$('#content').scrollTop=0}
   }catch(e){note.textContent=e.message}
  }
  $('#remove6').onclick=()=>{extra=[];calc()}
  $('#channels7').onchange=calc;pick.onchange=init;probe.onchange=calc;$('#settings6').onchange=calc;$('#calc6').onclick=calc
  init()
 }
 return {solve,open,trace,bench,summary,excitation,timer:astable,pulseResponse,example,network,response,thermal,impedance,measured}
})()
