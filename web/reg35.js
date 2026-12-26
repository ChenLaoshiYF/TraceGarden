// Separate, explicitly requested bench experiment. No supply inferred by the DC command.
const Reg35=(()=>{
 'use strict'
 const key=(p,i)=>p.id+':'+i
 const known=p=>p.type==='custom'&&['1238DBDC00-voltage-reg_7805','1238DBdfgDC00-vofdghfhjaer'].includes(p.moduleId)
 const jack=p=>p.type==='custom'&&p.moduleId==='d8f570d723ea4d14f9b61b34575a9699'
 function run(q){
  const only=(fn,title)=>{
   const t=q.parts.filter(fn)
   if(t.length!==1)throw Error('需要单个'+title)
   return t[0]
  }
  const u=only(known,'5 V 稳压器'),j=only(jack,'电源插座')
  const check=(p,s)=>{
   if(p.pins.join('|')!==s||p.connectorIds?.join('|')!=='connector0|connector1|connector2')throw Error('引脚与封装不匹配 · '+p.id)
  }
  check(u,'input voltage|GND|output voltage')
  check(j,'GND|VCC|GND')
  if(q.parts.some(t=>['battery','current','ohmmeter','vcvs'].includes(t.type)||Lab32.uno(t)))throw Error('已有其他供电源或控制板')
  const prefix='TGREG35_'
  if([...q.parts,...q.wires].some(t=>t.id.startsWith(prefix)))throw Error('试算编号冲突')
  const raw=Lab32.dc(q,false),net=(p,i)=>raw.pinNet[key(p,i)]
  const g=net(u,1),out=net(u,2),input=net(u,0),supply=net(j,1)
  if(!g||!out||!input||!supply||net(j,0)!==g||net(j,2)!==g||q.parts.some(p=>p.type==='ground'&&net(p,0)!==g))throw Error('稳压器与插座未共地')
  if(new Set([g,out,input]).size!==3||[g,out].includes(supply))throw Error('电源端子短接')
  const series=q.parts.filter(t=>t.type==='diode'&&net(t,0)===supply&&net(t,1)===input)
  const toggles=q.parts.filter(t=>t.moduleId==='1238DBDC00-toggle-switch'&&net(t,1)===supply&&[0,2].some(i=>net(t,i)===input))
  if(input!==supply&&series.length+toggles.length!==1)throw Error('无法确认供电路径或极性')
  if(input===supply&&(series.length||toggles.length))throw Error('输入端存在并联路径')
  const sw=toggles[0]
  if(sw)check(sw,'L1|COM|L2')
  const ground=key(u,1),cases=[]
  function trial(source,ohms,closed){
   const c=structuredClone(conductive(q))
   c.parts=c.parts.filter(p=>p.type!=='note')
   const add=(name,type,value,a,b)=>{
    const id=prefix+name,obj={...template(type),value,id}
    c.parts.push(obj)
    c.wires.push({a:id+':0',b:a,id:id+'a'},{a:id+':1',b:b,id:id+'b'})
    return obj
   }
   add('J','battery',source,key(j,1),ground)
   if(sw&&closed)add('S','resistor',.05,key(j,1),key(u,0))
   const load=add('R','resistor',ohms,key(u,2),ground)
   // The input sinks the measured output current and the assumed quiescent current.
   if(!closed){
    // The input capacitor has no DC path. Do not assign a voltage to its floating terminal.
    const a=Engine.analyze(c)
    const y=a.readings[load.id],amp=-a.readings[prefix+'J']?.current
    if(!a.ok||!y||!Number.isFinite(amp)||Math.abs(amp)>1e-7||Math.abs(y.voltage)>1e-7)throw Error('开关断开后仍有外部激励或浮空回路')
    cases.push({source,ohms,closed,vin:null,vout:y.voltage,iout:0,load:y.current,amp,watts:null})
    return
   }
   const sink=add('I','current',.005,key(u,0),ground)
   const driver=add('V','battery',0,key(u,2),ground)
   let last=null
   for(let k=0;k<16;k++){
    const a=Engine.analyze(c)
    if(!a.ok)throw Error('稳压试算不收敛 '+[source,ohms,closed,k]+' '+JSON.stringify(a.issues.filter(t=>t.level==='error')))
    const read=t=>a.readings[t.id]
    const vin=read(sink).voltage,vout=read(driver).voltage,iout=-read(driver).current
    const target=Math.min(5,Math.max(0,vin-2))
    if(![vin,vout,iout].every(Number.isFinite)||iout< -1e-6||iout>.2)throw Error('超出试算范围')
    const iIn=.005+Math.max(0,iout)
    if(Math.abs(target-vout)<1e-7&&Math.abs(iIn-sink.value)<1e-7){
     const amp=-a.readings[prefix+'J'].current
     if(!Number.isFinite(amp)||Math.abs(amp-iIn)>1e-6)throw Error('输入电流或开关回路不符合假设')
     last={source,ohms,closed,vin,vout,iout,load:read(load).current,amp,watts:vin*iIn-vout*iout}
     break
    }
    sink.value=iIn;driver.value=target
   }
   if(!last)throw Error('压差迭代未收敛')
   cases.push(last)
  }
  for(const volts of [6,9,12])for(const ohms of [1000,220])trial(volts,ohms,true)
  if(sw)trial(9,1000,false)
  return {regulator:u.id,plug:j.id,path:sw?sw.id:series[0]?.id||'直连',cases,
   unmodeled:raw.unmodeled.filter(id=>![u.id,j.id,sw?.id].includes(id)),
   scenario:'外接电源与测试电阻。5 V 稳压器简化模型，压差 2 V、静态电流 5 mA、开关导通 0.05 Ω。未含启动、温升、限流和 MCU 负载，断开时按稳态放电处理。'}
 }
 function panel(){
  const t=run(project)
  modal('稳压器 · 外接电源试算','<div class="instrument"><p>'+esc(t.scenario)+'</p><p>'+esc([t.plug,t.path,t.regulator].join(' → '))+'</p><pre style="overflow:auto">'+
   ['电源　负载　 输入 V　输出 V　负载 mA　耗散 mW',...t.cases.map(c=>(c.closed?c.source+' V':'断开')+'  '+c.ohms+' Ω   '+[c.vin,c.vout,c.load*1000,c.watts===null?null:c.watts*1000].map(x=>(x===null?'悬空/未知':x.toFixed(3)).padStart(7)).join(' '))].join('\n')+
   '</pre><p>未建模　'+esc(t.unmodeled.join(' / ')||'无')+'</p></div>')
 }
 return {known,run,panel}
})()
