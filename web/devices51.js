// Package-level DC experiments on the original connector graph. No pin merging,
// default external rails, invented digital transitions or changes to the CAD file.
const Devices51=(()=>{
 'use strict'
 const catalog=new Map(PARTS.map(p=>[p.moduleId,p]))
 const pin=(p,i)=>p.id+':'+i
 const number=k=>Number(k.slice(9))
 const normalize=g=>(g||[]).map(row=>[...row].sort().join(',')).sort().join('|')
 const fail=s=>{throw Error(s)}
 const plain=t=>!!t&&typeof t==='object'&&!Array.isArray(t)
 const custom=p=>p.type==='custom'
 const simple={
  '69129ed5bcec2b4b26eec3be62bb1125_4':['1','2'],
  'generic_ic_dip_16_300mil':'Q1|Q2|Q3|Q4|Q5|Q6|Q7|GND|Q7|MR|SH_CP|ST_CP|OE|DS|Q0|Vcc'.split('|'),
  'f222793d96fa5f12689e28b7e2567b9d_10':Array.from({length:16},(_,i)=>'pin'+(i<2?'':' ')+(i+1))
 }
 function validateSocket(p,net){
  const id=p.moduleId,base=catalog.get(id),ref=Object.hasOwn(simple,id)?simple[id]:undefined
  const header=/^generic_(?:double_row_)?(?:fe)?male_pin_header_([1-9]\d{0,2})_100mil$/.exec(id)
  const ids=p.connectorIds||[],count=p.pins.length
  if(!count||ids.length!==count||new Set(ids).size!==count||!ids.every(k=>/^connector\d+$/.test(k)))fail('缺连接器编号或有重复')
  if(header){
   if(count!==Number(header[1])||!ids.every((k,i)=>number(k)<count&&p.pins[i]===String(number(k)))||p.buses?.length)fail('排针脚号异常')
   return 'header'
  }
  if(id==='423120090505_2'){
   if(count!==1||ids[0]!=='connector0'||p.pins[0]!=='0'||p.buses?.length)fail('板框接点异常')
   return 'outline'
  }
  if(!ref&&!base)fail('缺少可核对的封装表')
  const labels=ref||base.pins
  const tags=ref?ref.map((_,i)=>'connector'+(id.endsWith('b7e2567b9d_10')&&i>=5?i+1:i)):base.connectorIds
  if(labels.length!==count||ids.some((k,i)=>labels[tags.indexOf(k)]!==p.pins[i]))fail('脚名、脚序或数量不符')
  if(normalize(p.buses)!==normalize(base?.buses))fail('封装母线不同')
  for(const row of p.buses||[])if(new Set(row.map(k=>net(ids.indexOf(k)))).size!==1)fail('同一封装母线断开')
  return id
 }
 function profile(p,raw,options={}){
  const net=i=>raw.pinNet[pin(p,i)]||fail('未找到接点 '+(i+1))
  const labels=p.pins,channels=[],params=[],warnings=[]
  // The two built-in DIP templates use pin numbers in physical order.
  // Match the entire pin sequence, never infer electronics from a part name.
  const dip=!p.moduleId&&!p.connectorIds&&!p.buses?.length?
   labels.join('|')==='OUT1|IN1−|IN1+|GND|IN2+|IN2−|OUT2|VCC'?'a59353bd0db0225dc22770e292c622f3':
   labels.join('|')==='GND|TRIG|OUT|RST|CTRL|THR|DIS|VCC'?'1001AAAB555Timer':null:null
  const id=dip||validateSocket(p,net)
  const ix=label=>{
   const i=labels.indexOf(label)
   if(i<0||labels.lastIndexOf(label)!==i)fail('无法唯一确定 '+label)
   return i
  }
  const at=n=>{
   const i=dip?n:p.connectorIds.indexOf('connector'+n)
   if(i<0)fail('缺少连接器 '+n)
   return i
  }
  const fixed=(name,description,connector=false)=>{
   const keys=new Set(params.map(t=>t.key))
   if(!plain(options)||Object.keys(options).some(k=>!keys.has(k)))fail('未知模型参数')
   return {name,description,channels,params,connector,warnings}
  }
  function param(key,label,v,min,max,unit='',integer=false){
   const value=Object.hasOwn(options,key)?options[key]:v
   if(!Number.isFinite(value)||value<min||value>max||(integer&&!Number.isInteger(value)))fail(label+' 超出范围')
   params.push({key,label,value,min,max,unit,integer})
   return value
  }
  const on=(key,label,v=0)=>param(key,label,v,0,1,'',true)
  const resistance=(value,label='电阻')=>param('ohms',label,value,.001,1e12,'Ω')
  const add=(kind,a,b,value,label,extra={})=>channels.push({kind,a,b,value,label,...extra})
  const r=(a,b,v,label)=>add(2,a,b,v,label)
  const led=(a,b,v,label)=>add(3,a,b,v,label)
  const leak=(a,b)=>r(a,b,1e7,'输入 · '+labels[a])
  const terminal=(name,text)=>fixed(name,text,true)
  const rail=(a,b)=>{if(net(a)===net(b))fail('正负供电端子短接')}
  const sensor=(a,b,source,n,label,ratio=false)=>{
   rail(source,b);r(a,b,1e7,label+' · 泄放')
   add(ratio?23:24,a,b,n,label,{rail:source})
  }
  if(id==='header'||id==='c04a5dd707ca537800655cb3aa4b2048'||id==='d8f570d723ea4d14f9b61b34575a9699')
   return terminal('连接器','仅使用已核实的接点和内部母线，电源插座自身不供电。')
  if(id==='outline'){
   if(raw.nets.find(n=>n.id===net(0)).pins.length!==1)fail('板框占位脚被连线')
   return terminal('无源板框','无电气引脚，保留外形。')
  }
  if(id==='6d07f5eae4523283f5da4171f9c54e25')return terminal('天线馈点','直流开路，不求解射频。')
  if(Lab32.uno(p)){
   const [[g],[v],[w]]=Power33.terminals(p).map(group=>group.map(k=>Number(k.split(':').at(-1))))
   if(new Set([g,v,w].map(net)).size!==3)fail('板上电源轨短接')
   r(v,g,param('load5','5 V 等效负载',1000,1,1e9,'Ω'),'5 V 静态负载')
   r(w,g,param('load3','3.3 V 等效负载',3300,1,1e9,'Ω'),'3.3 V 静态负载')
   // Count a duplicated physical port (SDA/A4 etc.) once; external shorts
   // between two distinct physical inputs still draw two leakage currents.
   const ports=new Set()
   for(const [i,s] of labels.entries()){
    if(/^(?:reserved|n\/c|gnd|\+?5v|3v3)$/i.test(s))continue
    const key=p.buses?.find(t=>t.includes(p.connectorIds[i]))?.[0]||p.connectorIds[i]
    if(ports.has(key))continue
    ports.add(key)
    if(/^(?:rst|reset2?)$/i.test(s))r(i,v,1e4,s+' 上拉')
    else if(/^VIN$/i.test(s)){
     r(i,g,1e6,'VIN 监视')
     if(raw.nets.find(n=>n.id===net(i))?.pins.length>1)warnings.push('VIN 仅监视，未建模板载稳压和电源切换')
    }else leak(i,g)
   }
   return fixed('Uno · 端口静态','GPIO 复位高阻 10 MΩ，复位脚 10 kΩ 上拉。外部独立供电，不运行固件，不产生板载电源。')
  }
  if(['20A9BBEE34_ST','20A9BBasdfEEasdf34_ST'].includes(id)){
   add(5,at(0),at(2),on('pressed','按下 1 / 释放 0'),'常开触点')
   return fixed('四脚轻触开关','两侧各自内部连通，按下时 1 mΩ。')
  }
  if(id==='1238DBDC00-toggle-switch'){
   const k=on('right','L1 为 0 / L2 为 1')
   add(5,ix('COM'),ix('L1'),1-k,'L1');add(5,ix('COM'),ix('L2'),k,'L2')
   return fixed('单刀双掷开关','选择 COM 的导通方向。')
  }
  if(id==='3234DBDC80leg'){
   const g=ix('gnd'),v=ix('vcc');rail(v,g)
   r(v,g,resistance(500,'待机负载'),'控制器待机');r(ix('pulse'),g,1e5,'脉冲输入')
   return fixed('舵机 · 待机','控制输入 100 kΩ，不推算角度或堵转电流。')
  }
  if(id==='1000FADF10011leg'){
   r(at(0),at(1),resistance(1.5,'绕组直流电阻'),'电枢')
   return fixed('直流电机 · 堵转','按封装绕组电阻，不计反电动势或温升。')
  }
  if(id==='7d0bc366bcac9395c747f3a92e2ff843leg'){
   const v=resistance(55,'每相绕组')
   r(ix('A'),ix('C'),v,'AC 相');r(ix('B'),ix('D'),v,'BD 相')
   return fixed('双极步进电机','原库定义 AC 和 BD 为两组绕组，按 15.4 V / 0.28 A 估算。')
  }
  if(id==='8abf6496b5d466c7a1893c17a296a676'){
   add(6,at(0),at(1),1e-8,'压电电容')
   r(at(0),at(1),resistance(1e8,'漏电电阻'),'泄漏')
   return fixed('压电片','10 nF 稳态开路，单独显示并联损耗。')
  }
  if(id==='69129ed5bcec2b4b26eec3be62bb1125_4'){
   r(at(0),at(1),resistance(250,'等效负载'),'额定点等效')
   return fixed('蜂鸣器 · 静态负载','等效耗电估算，未建模音频响应。')
  }
  if(['2010BBCD20113PhotocellModuleID','2010BBCD20113','1000ABDD10011','force_sensor_resistor_circular_05in_5_FsrModuleID','2012BCEC1FBThermistorModuleID'].includes(id)){
   const name=id.startsWith('2010')?'光敏电阻':id.startsWith('2012')?'NTC':'压力传感器'
   r(at(0),at(1),resistance(1e4,'当前阻值'),name)
   return fixed(name,'可输入当前环境实测阻值，默认 10 kΩ。')
  }
  if(['37asdf3c843a2127a0e499f8a0b3ef6aCrystalModuleID','CrystalModuleID','SMDCrystalModuleID'].includes(id)){
   add(6,at(0),at(labels.length-1),5e-12,'端间电容')
   if(labels.length===3)for(const t of [0,2])add(6,at(t),at(1),20e-12,'负载电容')
   return fixed('谐振器 · 直流开路','稳态不导电，不预测起振。')
  }
  if(id==='7segment13an'){
   const vf=param('vf','段压降',2,.5,5,'V')
   if(net(at(3))!==net(at(8)))fail('共阳端未连通')
   labels.forEach((s,i)=>{if(s.startsWith('Segment '))led(at(3),i,vf,s.slice(8))})
   return fixed('共阳数码管','七段与小数点分别求电流。')
  }
  if(id==='AnodeLEDSuperfluxModuleID'){
   led(ixSingle('anode'),ixSingle('cathode'),param('vf','正向压降',3,.5,5,'V'),'蓝光')
   return fixed('四脚 LED','两对同极引脚分别内部连通。')
  }
  function ixSingle(label){
   const pins=labels.flatMap((s,i)=>s===label?[i]:[])
   if(!pins.length||new Set(pins.map(net)).size!==1)fail('同极引脚开路')
   return pins[0]
  }
  if((id.endsWith('ColorLEDModuleID')||id==='AnodeLEDRGBSuperfluxModuleID')&&labels.length===4){
   const pos=labels.includes('common anode'),common=ix(pos?'common anode':'common cathode')
   for(const [k,v] of [['red',2],['green',2.2],['blue',3]]){
    const i=ix(k+(pos?' cathode':' anode'))
    led(pos?common:i,pos?i:common,param(k,k+' 压降',v,.5,5,'V'),k)
   }
   return fixed('RGB · 共'+(pos?'阳':'阴'),'三条独立的彩色 LED 支路。')
  }
  if(['LED_Matrix_Kingbright_TA07-11','60mm_8x8_dot_matrix_row_cathode_led_display','f222793d96fa5f12689e28b7e2567b9d_10'].includes(id)){
   const five=labels.length===12
   const rows=five?Array.from({length:7},(_,i)=>ix('Row '+(i+1))):[9,14,8,12,1,7,2,5].map(n=>labels.findIndex(s=>s.replace(/ /g,'')==='pin'+n))
   const cols=five?Array.from({length:5},(_,i)=>ix('Column '+(i+1))):[13,3,4,10,6,11,15,16].map(n=>labels.findIndex(s=>s.replace(/ /g,'')==='pin'+n))
   if([...rows,...cols].includes(-1)||new Set([...rows,...cols]).size!==labels.length)fail('行列映射不全')
   const pos=on('rowAnode','行共阳 1 / 共阴 0',id.startsWith('f222')?1:0)
   const vf=param('vf','单点压降',2,.5,5,'V')
   rows.forEach((y,j)=>cols.forEach((x,i)=>led(pos?y:x,pos?x:y,vf,'R'+(j+1)+' C'+(i+1))))
   return fixed(cols.length+' × '+rows.length+' LED 点阵','逐点建模，按'+(pos?'行共阳':'列共阳')+'计算。请按实际器件检查极性，不进行动态扫描。')
  }
  if(Reg35.known(p)){
   const u=ix('input voltage'),g=ix('GND'),v=ix('output voltage');rail(u,g)
   r(v,g,1e7,'输出泄放');r(u,g,param('standby','静态等效',1800,10,1e8,'Ω'),'输入待机')
   add(21,v,g,5,'稳压输出',{rail:u})
   return fixed('7805','5 V 目标，2 V 压差，输出内阻 0.2 Ω。无反向吸电，未模拟热保护和限流。')
  }
  if(id==='1001ABDC04'||(catalog.get(id)?.family==='FET-Transistor'&&['n-channel','p-channel'].includes(catalog.get(id).props?.type))){
   const neg=catalog.get(id).props.type==='n-channel'
   const gate=ix('gate'),d=ix('drain'),s=ix('source')
   r(gate,s,1e10,'栅极泄漏');add(4,neg?s:d,neg?d:s,.7,'体二极管')
   add(neg?25:26,d,s,param('threshold','阈值幅度',2,0,50,'V'),'漏极',{plus:gate})
   return fixed(neg?'NMOS':'PMOS','分段线性，跨导 0.2 S，导通电阻 0.1 Ω，带体二极管。')
  }
  if(id==='1001AAACOptocoupler_fix'){
   const ctr=param('ctr','电流传输比',100,0,1000,'%')
   led(at(0),at(1),1.2,'输入发光管')
   add(9,at(4),at(3),100,'外部基极驱动',{plus:at(5)})
   add(27,at(4),at(3),0,'光生电流',{ctr:ctr*.01})
   return fixed('4N35 · 光耦','输入输出电气隔离。按发光管电流与 CTR 迭代，计入输出饱和，未模拟延时。')
  }
  if(id==='4ChannelV1OscilloscopeModuleID'){
   const load=resistance(1e6,'每通道输入')
   for(let i=1;i<=4;i++)r(ix('V'+i+' Probe'),ix('COM Probe'),load,'CH'+i)
   return fixed('四通道示波器 · 直流负载','独立输入阻抗，共用参考端。波形请使用时序视图。')
  }
  if(/^multimeter_(?:c|v)_(?:a|d)c_1$/.test(id)){
   const current=id.startsWith('multimeter_c')
   r(ix(current?'A Probe':'V Probe'),ix('COM Probe'),resistance(current?.1:1e7,current?'分流电阻':'输入阻抗'),current?'A / COM':'V / COM')
   return fixed(current?'电流表 · 分流器':'电压表 · 输入阻抗','仅计算端子对直流电路的影响，读数不代表交流有效值。')
  }
  if(/^multimeter_.+probe_\d+$/.test(id)&&p.buses?.length===1&&p.buses[0].length===labels.length)return terminal('表笔','金属触点和表端按原封装导通。')
  if(id==='SparkFun-PowerIC-TRANSFORMER-PTH'){
   r(at(0),at(1),param('primary','原边电阻',1,.001,1e9,'Ω'),'原边绕组')
   r(at(3),at(2),param('secondary','副边电阻',1,.001,1e9,'Ω'),'副边绕组')
   return fixed('变压器 · 稳态绕组','原副边对直流隔离，按库中串联电阻求解，不计算交流感应。')
  }
  if(/^fc-51_85d98481ce3be6f2e9b641181c0f798b_[12]$/.test(id)){
   const v=at(2),g=at(1),output=at(0),detected=on('detected','已检测障碍',id.endsWith('_2')?1:0)
   rail(v,g);r(v,g,130,'电源负载');r(output,detected?g:v,33,'数字输出')
   return fixed('FC-51','按库中 OUT、GND、VCC 编号。检测到障碍时输出低，工作点输出阻抗估算 33 Ω。')
  }
  if(id==='1238DBDC00'){
   add(9,ix('collector'),ix('emitter'),param('beta','直流增益',100,1,1e4),'集电极',{plus:ix('base')})
   return fixed('NPN · 功率管','按 B、C、E 脚名映射，使用分段线性模型。')
  }
  if(id==='a59353bd0db0225dc22770e292c622f3'){
   const v=at(7),g=at(3);rail(v,g)
   const gain=param('gain','开环增益',1e5,1,1e7)
   r(v,g,1e4,'偏置负载')
   for(const [out,a,b,name] of [[0,2,1,'A'],[6,4,5,'B']]){
    for(const k of [out,a,b])leak(at(k),g)
    add(22,at(out),g,gain,'运放 '+name,{rail:v,plus:at(a),minus:at(b)})
   }
   return fixed('LM358 · 双运放','直流增益、输出限幅及 50 Ω 内阻。输出上限 V+ − 1.5 V，不模拟频率响应。')
  }
  if(id==='LM35_THT'){
   const v=ix('+Vs'),g=ix('GND'),t=param('temperature','温度',25,0,150,'°C')
   r(v,g,83000,'静态负载');sensor(ix('Vout'),g,v,t*.01,'温度输出')
   return fixed('LM35 · 单电源','正温度，10 mV/°C，需核对供电范围。')
  }
  if(id==='ADXL335_v13'){
   const v=ix('VCC'),g=ix('GND')
   r(v,g,8571,'静态负载');leak(ix('ST'),g)
   for(const k of ['X','Y','Z']){
    const a=param(k,k+' 轴',k==='Z'?1:0,-3,3,'g')
    sensor(ix(k+'OUT'),g,v,.5+.1*a,k+' 轴输出',true)
   }
   return fixed('ADXL335','三轴比例输出，零偏假设为半电源，灵敏度为电源的 10%/g。未模拟自检。')
  }
  if(id==='beab33bd7feee277622ef76dd6e79e4d'){
   const v=ix('Vcc'),g=ix('GND');r(v,g,200,'静态负载')
   sensor(ix('Vout'),g,v,param('output','指定空载输出',1.5,0,5,'V'),'传感器输出')
   return fixed('红外测距 · 指定工作点','手动指定空载输出，不推断距离。')
  }
  if(id==='8e4b4f3e54f56b3f712afc6a8e6a8a71'){
   const v=ix('VCC'),g=at(7),av=ix('AVCC'),ag=at(21)
   rail(v,g);rail(av,ag)
   r(v,g,resistance(1000,'数字静态负载'),'数字供电')
   r(av,ag,1e4,'模拟供电')
   if(net(g)!==net(ag))warnings.push('两个地端子未在外部共地，需核对回流')
   for(const [i,label] of labels.entries()){
    if([v,g,av,ag].includes(i))continue
    if(label==='RESET')r(i,v,3e4,'复位上拉')
    else leak(i,/^A/.test(label)?ag:g)
   }
   return fixed('ATmega168 · 复位','VCC、AVCC 分开建模，不代接外部地线。I/O 高阻，不运行固件。')
  }
  if(id==='1a7828b6466fac9fd042221e931124c4'||id==='generic_ic_dip_16_300mil'){
   const v=at(15),g=at(7);rail(v,g)
   const bits=param('byte','锁存字节',0,0,255,'',true)
   r(v,g,5e5,'静态负载')
   for(const k of [9,10,11,12,13])leak(at(k),g)
   const enabled=net(at(12))===net(g)
   if(!enabled&&net(at(12))!==net(v))warnings.push('OE 未直接接电源或地，保守使用高阻输出')
   for(let k=0;k<8;k++){
    const out=at(k===0?14:k-1)
    if(enabled)r(out,(bits>>k)&1?v:g,33,'Q'+k+' 驱动')
    else leak(out,g)
   }
   leak(at(8),g)
   return fixed('595 · 锁存工作点','按核对后的引脚定义。OE 直接接地时按字节输出，否则高阻。未执行移位时钟。')
  }
  if(id==='LCD-GDM1602K'){
   const v=ix('VDD'),g=ix('VSS');rail(v,g)
   r(v,g,resistance(2500,'逻辑负载'),'逻辑电源')
   for(let i=2;i<14;i++)leak(at(i),g)
   led(ix('LED+'),ix('LED-'),param('vf','背光压降',3.2,.5,5,'V'),'背光')
   return fixed('1602 · LCD','背光与逻辑分开，数据脚按输入处理。')
  }
  if(id==='a4f38a10-dd92-11dd-a3e2-001f5b3a17a4'||id==='EDGY_motor_control'||id==='RevEd_L293D'){
   const edgy=id==='EDGY_motor_control',g=edgy?ixSingle('GND'):at(3),v=edgy?ixSingle('5V+'):at(15),m=edgy?ix('Vin'):at(7)
   rail(v,g);rail(m,g);r(v,g,1000,'逻辑供电');r(m,g,10000,'电机电源待机')
   if(!edgy&&[4,11,12].some(k=>net(at(k))!==net(g)))warnings.push('驱动芯片的地端子未全部共地')
   const pins=edgy?[['Speed1','A1','A1out'],['Speed1','B1','B1out'],['Speed2','A2','A2out'],['Speed2','B2','B2out']]:
    [[0,1,2],[0,6,5],[8,9,10],[8,14,13]].map(t=>t.map(k=>labels[at(k)]))
   const controls=new Set()
   for(const [en,a,y] of pins){
    for(const s of [en,a])if(!controls.has(s)){leak(ix(s),g);controls.add(s)}
    const enable=net(ix(en)),input=net(ix(a))
    if(enable===net(v)&&[net(v),net(g)].includes(input))r(ix(y),input===net(v)?m:g,2,y+' 静态驱动')
    else{
     leak(ix(y),g)
     if(enable!==net(g))warnings.push(y+' 未确认使能或输入电平，按高阻估算')
    }
   }
   return fixed('双 H 桥 · 固定输入','只响应直接接到逻辑电源或地的输入，不根据浮空脚猜测转向。')
  }
  if(id==='1001AAAB555Timer'){
   const g=at(0),v=at(7),cv=at(4);rail(v,g)
   const state=on('latch','指定锁存状态')
   r(v,cv,5000,'上分压');r(cv,g,10000,'下分压')
   for(const i of [1,3,5])leak(at(i),g)
   const high=state&&net(at(3))!==net(g)
   r(at(2),high?v:g,33,'输出驱动');add(5,at(6),g,high?0:1,'放电管')
   return fixed('555 · 保持态','指定直流锁存状态，复位接地优先。未计算触发和振荡周期。')
  }
  if(id==='basic-re0750cfe91b854b78be2154ffc8101a37'){
   const contact=on('side','选择触点 A 0 / B 1')
   r(ix('COIL1'),ix('COIL2'),resistance(125,'线圈电阻'),'励磁线圈')
   add(5,ix('C1'),ix('A'),1-contact,'触点 A')
   add(5,ix('C2'),ix('B'),contact,'触点 B')
   return fixed('SPDT 继电器 · 已知位置','手动指定触点位置，不根据线圈电流推测吸合。')
  }
  fail('此封装还没有静态模型')
 }
 function analyze(q,settings={}){
  if(!plain(settings)||Object.keys(settings).length>1000)fail('模型参数需按位号给出')
  const c=conductive(q);c.parts=c.parts.filter(p=>p.type!=='note')
  const raw=Engine.analyze(c),profiles=new Map(),rejected=[]
  for(const p of c.parts.filter(custom)){
   const override=Object.hasOwn(settings,p.id)
   try{
    profiles.set(p.id,profile(p,raw,override?settings[p.id]:{}))
   }catch(e){
    if(override)fail(p.id+' · '+e.message)
    rejected.push({id:p.id,message:e.message})
   }
  }
  for(const id of Object.keys(settings))if(!profiles.has(id))fail('参数指向未知位号 '+id)
  let a=Engine.analyze(c,profiles)
  // LEDs and their receivers may be in entirely separate islands. Transfer
  // optical energy by current, never by making the two grounds equipotential.
  const isolated=[...profiles.values()].some(t=>t.channels.some(k=>k.kind===27))
  for(let pass=0;isolated&&a.ok;pass++){
   let changed=false
   for(const cell of a.channels.filter(t=>t.kind===27)){
    const led=a.channels.find(t=>t.id===cell.id&&t.kind===3)
    if(led?.current==null)continue
    const value=Math.max(0,led.current)*cell.ctr
    if(!Number.isFinite(value)||value>1)fail('光耦输出超出估算范围')
    if(Math.abs(value-cell.value)>1e-10){
     profiles.get(cell.id).channels.find(t=>t.kind===27).value=value
     changed=true
    }
   }
   if(!changed)break
   if(pass>=11)fail('隔离光耦反馈无法收敛，请检查驱动方向')
   a=Engine.analyze(c,profiles)
  }
  if(!a.channels||Object.keys(raw.pinNet).length!==Object.keys(a.pinNet).length||Object.keys(raw.pinNet).some(k=>a.pinNet[k]!==raw.pinNet[k]))
   fail(a.issues.find(t=>t.level==='error')?.message||'物理接点发生变化')
  const models=[]
  for(const [id,{channels,...m}] of profiles){
   models.push({...m,id,branches:channels.length})
   for(const message of m.warnings)a.issues.push({id,level:'warning',message})
  }
  for(const t of rejected){
   const issue=a.issues.find(k=>k.id===t.id&&k.code===1)
   if(issue)issue.message=t.message+'，按开路处理。'
  }
  return {...a,models,rejected,scenario:'器件静态工作点 · 仅文件显式激励，近似负载和指定状态，不执行固件或时序'}
 }
 // Opt-in, detachable lab supply. Original pins and internal buses must keep
 // the same partition; the only additions are labeled test parts and leads.
 function fixture(input){
  const q=structuredClone(input),n=q.parts.length,start=Lab32.dc(q,false)
  if(q.breadboard||q.eda)fail('请在原始原理图上建立测试副本')
  if(q.parts.some(p=>['battery','current','vcvs','ohmmeter'].includes(p.type))||start.ok)fail('已有独立激励，拒绝叠加电源')
  if([...q.parts,...q.wires].some(t=>t.id.startsWith('TG51_')))fail('试验位号被占用')
  const fresh=(type,value,a,b,title)=>{
   const j=q.parts.length-n,id='TG51_'+(j+1)
   const p={...template(type,title,null,value),id}
   for(const k of ['sch','bb','pcb']){
    p[k]=pos(Math.max(0,...q.parts.slice(0,n).map(t=>t[k]?.x||0))+240,140+j*165)
   }
   q.parts.push(p)
   for(const [s,end] of [a,b].entries())if(end)q.wires.push({id:id+'W'+s,a:pin(p,s),b:end,bb:[],sch:[],pcb:[],color:s?'#475569':'#b63d32'})
   return id
  }
  const boards=q.parts.filter(Lab32.uno),regs=q.parts.filter(Reg35.known)
  let title
  if(boards.length&&!regs.length){
   if(boards.length>32)fail('试验副本最多自动接入 32 块板，请手动核对供电')
   const power=new Map(),grounds=new Set(),net=k=>start.pinNet[k]||fail('供电脚缺失')
   for(const p of boards){
    validateSocket(p,i=>net(pin(p,i)))
    const [[g],[v],[s]]=Power33.terminals(p)
    if(new Set([g,v,s].map(net)).size!==3)fail(p.id+' · 直流电源轨短接')
    grounds.add(net(g))
    if(p.pins.some((name,i)=>/^VIN$/i.test(name)&&start.nets.find(t=>t.id===net(pin(p,i))).pins.length>1))fail(p.id+' · VIN 已接线，需先选择供电路径')
    for(const [endpoint,volts] of [[v,5],[s,3.3]]){
     const shared=power.get(net(endpoint))
     if(shared&&(net(shared.g)!==net(g)||shared.volts!==volts))fail('跨板同网供电冲突，请核对电压和参考地')
     if(!shared)power.set(net(endpoint),{endpoint,volts,g,owner:p.id})
    }
   }
   for(const p of boards)if(p.pins.some((name,i)=>/^[AD]\d/i.test(name)&&power.has(net(pin(p,i)))))fail(p.id+' · 端口直接接电源轨，需核对引脚方向')
   if([...grounds].some(n=>power.has(n)))fail('一块板的地端接到另一块板的正电源')
   if(q.parts.some(t=>t.type==='ground'&&!grounds.has(net(pin(t,0)))))fail('控制板与参考地未共地')
   for(const {endpoint,volts,g,owner} of power.values())fresh('battery',volts,endpoint,g,'试验 · '+owner.slice(0,18)+' '+volts+' V')
   title=boards.length+' × Uno · 5 V 和 3.3 V · 复位高阻'
  }else if(!boards.length&&regs.length===1){
   const layout=Reg35.run(q)
   fresh('battery',9,layout.plug+':1',layout.plug+':0','试验 · 9 V')
   fresh('resistor',1000,layout.regulator+':2',layout.regulator+':1','试验 · 1 kΩ')
   title='7805 外加 9 V 和 1 kΩ 负载'
  }else if(!boards.length&&!regs.length&&!q.wires.length){
   const leds=q.parts.filter(p=>p.type==='led'&&p.pins.join('|')==='anode|cathode')
   if(leds.length!==1)fail('空白模板没有唯一可识别的测试负载')
   const id=fresh('battery',5,null,pin(leds[0],1),'单灯试验 · 5 V')
   fresh('resistor',1000,id+':0',pin(leds[0],0),'试验 · 1 kΩ')
   title='空板单灯夹具 · 仅测 LED'
  }else fail('未确认独立电源入口，请在图上指定激励')
  q.name=('试验副本 · '+title+' · '+q.name).slice(0,94)
  q.nominal33=false
  const copy=validate(q),base=Lab32.dc(copy,false)
  const mapping=new Map()
  for(const [k,a] of Object.entries(start.pinNet)){
   const b=base.pinNet[k]
   if(!b||mapping.has(a)&&mapping.get(a)!==b)fail('原有网络被断开')
   mapping.set(a,b)
  }
  if(new Set(mapping.values()).size!==mapping.size)fail('原有网络被合并')
  return {copy,title,added:copy.parts.slice(n).map(p=>p.id)}
 }
 // A floating, current-limited Thevenin fixture. Only terminal IDs are
 // accepted, with no ability to alter the saved circuit from this API.
 function attach(input,ports){
  if(!Array.isArray(ports)||ports.length>64)fail('外接测试源列表最多 64 项')
  if(!ports.length)return {copy:input,added:[]}
  if(input.breadboard||input.eda)fail('请先在原理图上指定独立端子')
  const copy=structuredClone(input),n=copy.parts.length,start=Lab32.dc(copy,false)
  if([...copy.parts,...copy.wires].some(t=>t.id.startsWith('TGAUX51_')))fail('已有外接试验源，请使用原始工程')
  const declared=new Set()
  const add=(type,value,a,b)=>{
   const i=copy.parts.length-n,id='TGAUX51_'+(i+1),p={...template(type,'试验 '+(i+1)+' · '+unit(value,type==='battery'?'V':'Ω'),null,value),id}
   for(const k of ['bb','pcb','sch'])p[k]=pos(Math.max(0,...copy.parts.slice(0,n).map(t=>t[k]?.x||0))+220+Math.floor(i/8)*240,130+140*(i%8))
   copy.parts.push(p)
   for(const [side,end] of [a,b].entries())if(end)copy.wires.push({id:id+'W'+side,a:pin(p,side),b:end,bb:[],sch:[],pcb:[],color:side?'#263b51':'#ba4338'})
   return id
  }
  for(const t of ports){
   if(!plain(t)||Object.keys(t).some(k=>!['hi','lo','volts','ohms'].includes(k)))fail('外接试验源参数错误')
   const {hi,lo,volts,ohms}=t,net=k=>typeof k==='string'&&Object.hasOwn(start.pinNet,k)?start.pinNet[k]:fail('未知外接端子')
   if(!Number.isFinite(volts)||Math.abs(volts)>100||!Number.isFinite(ohms)||ohms<.001||ohms>1e9)fail('试验电压限 ±100 V，串联电阻 1 mΩ 至 1 GΩ')
   const key=[net(hi),net(lo)].sort().join('~')
   if(net(hi)===net(lo)||declared.has(key))fail('测试端被短接或已指定激励')
   declared.add(key)
   const v=add('battery',volts,null,lo)
   add('resistor',ohms,v+':0',hi)
  }
  copy.name=('外接试验 · '+copy.name).slice(0,94)
  copy.nominal33=false
  const checked=validate(copy),a=Lab32.dc(checked,false)
  const remap=new Map()
  for(const [k,r] of Object.entries(start.pinNet)){
   const after=a.pinNet[k]
   if(!after||remap.has(r)&&remap.get(r)!==after)fail('试验源改变原有接点')
   remap.set(r,after)
  }
  if(new Set(remap.values()).size!==remap.size)fail('试验源改变原有接点')
  return {copy:checked,added:copy.parts.slice(n).map(p=>p.id)}
 }
 function experiment(q,{supply=false,settings=q.dc51??{},ports=[]}={}){
  const first=supply?fixture(q):{copy:q,title:'原图 · 显式电源',added:[]}
  const extra=attach(first.copy,ports),copy=extra.copy,added=[...first.added,...extra.added]
  const title=first.title+(ports.length?' + '+ports.length+' 组外接源':'')
  const dc=analyze(copy,settings)
  const sources=added.map(id=>({id,...dc.readings[id]}))
  return {dc,title,added,sources,copy}
 }
 function rows(a,q){
  const dict=new Map(q.parts.map(p=>[p.id,p])),key=(id,n)=>id+':'+n
  const lines=[['位号','支路','正端','负端','网络 +','网络 −','电压 V','电流 A','备注']]
  const val=x=>x===null?'':x
  for(const c of a.channels){
   const p=dict.get(c.id)
   lines.push([c.id,c.label,p.pins[c.a],p.pins[c.b],a.pinNet[key(c.id,c.a)],a.pinNet[key(c.id,c.b)],val(c.voltage),val(c.current),c.current===null?'无读数':c.kind>=21&&c.kind<=24?'负号表示输出供电':''])
  }
  for(const [id,t] of Object.entries(a.readings)){
   const p=dict.get(id)
   lines.push([id,p.name,p.pins[0],p.pins[1]||'',a.pinNet[key(id,0)],a.pinNet[key(id,1)]||'',t.voltage,t.current,'基础模型'])
  }
  return lines
 }
 function panel(){
  let active=selected||'',supply=false,settings=Object.create(null),current
  if(plain(project.dc51))for(const p of project.parts)if(custom(p)&&Object.hasOwn(project.dc51,p.id))settings[p.id]=project.dc51[p.id]
  const html='<div id="device51" class="instrument">'+
   '<div class="tools51"><button id="raw51">原图激励</button><button id="try51">外接试验源</button><span></span><button id="configure51" aria-expanded="false" aria-controls="aux51">接测试端</button><button id="csv51">支路 CSV</button><button id="save51">另存副本</button></div>'+
   '<div id="status51" role="status"></div><div id="errors51" role="alert"></div><div id="aux51" hidden></div>'+
   '<div id="split51"><div id="left51"><input id="find51" type="search" placeholder="过滤位号、型号" aria-label="过滤器件"><select id="select51" aria-label="选择器件"></select><div id="list51"></div></div><div id="body51"></div></div>'+
   '<div id="note51">仿真副本 · 所有参数及外接电源仅用于当前试算，不改原图。静态近似，未执行固件。— 表示浮空或无读数。</div></div>'
  modal('器件工作点',html)
  const ports=[]
  const entries=project.parts.filter(p=>p.type!=='note')
  const aux=$('#aux51')
  const portsList=()=>{
   $('#listAux51').innerHTML=ports.map((p,i)=>'<li>'+esc(p.hi+' / '+p.lo+'　'+unit(p.volts,'V')+' 串联 '+unit(p.ohms,'Ω'))+' <button type="button" data-remove51="'+i+'">移除</button></li>').join('')
  }
  function terminalList(side){
   const select=$('#tag51'+side),pins=$('#pin51'+side)
   select.innerHTML=entries.map((p,i)=>'<option value="'+i+'">'+esc(p.id+' · '+p.name)+'</option>').join('')
   select.value=String(Math.max(0,entries.findIndex(p=>p.id===active)))
   const sync=()=>{
    const p=entries[Number(select.value)]
    pins.innerHTML=(p?.pins||[]).map((s,i)=>'<option value="'+esc(pin(p,i))+'">'+esc((i+1)+' · '+s)+'</option>').join('')
    const g=p?.pins.findIndex(t=>/^(?:GND|COM Probe|VSS|0V)$/i.test(t)),v=p?.pins.findIndex(t=>/^(?:V[C+D]+|\+?5V)$/i.test(t))
    pins.selectedIndex=side==='lo'?(g>=0?g:Math.min((p?.pins.length||1)-1,1)):v>=0?v:0
   }
   select.onchange=sync;sync()
  }
  function startAux(){
   aux.hidden=!aux.hidden
   if(!aux.hidden&&!aux.childElementCount){
    aux.innerHTML='<div class="notice51">独立电源串联内阻，只接入试验副本。正端、回流端均需明确指定。</div>'+
     '<form id="add51">'+['hi','lo'].map((s,i)=>'<label>'+(i?'回流端 −':'正端 +')+'<select id="tag51'+s+'"></select></label><label>端子<select id="pin51'+s+'"></select></label>').join('')+
     '<label>电压 V<input id="volts51" type="number" min="-100" max="100" step="any" value="5" required></label>'+
     '<label>内阻 Ω<input id="ohms51" type="number" min="0.001" max="1000000000" step="any" value="33" required></label><button type="submit">加入试算</button></form><ol id="listAux51"></ol>'
    for(const side of ['hi','lo'])terminalList(side)
    $('#add51').onsubmit=e=>{
     e.preventDefault()
     const t={hi:$('#pin51hi').value,lo:$('#pin51lo').value,volts:$('#volts51').valueAsNumber,ohms:$('#ohms51').valueAsNumber}
     try{
      const out=experiment(project,{supply,settings,ports:[...ports,t]})
      if(!out.dc.ok)fail(out.dc.issues.find(t=>t.level==='error')?.message||'外接回路无法求解')
      ports.push(t);portsList();update(supply)
     }catch(e){error(e)}
    }
    $('#listAux51').onclick=e=>{
     const index=e.target.closest('[data-remove51]')?.dataset.remove51
     if(index===undefined)return
     ports.splice(Number(index),1);portsList();update(supply)
    }
   }
   $('#configure51').setAttribute('aria-expanded',String(!aux.hidden))
  }
  $('#configure51').onclick=startAux
  const error=e=>{$('#errors51').classList.remove('inform51');$('#errors51').textContent=e?.message||''}
  const reading=(v,u)=>'<td>'+unit(v,u)+'</td>'
  function detail(){
   const {dc,copy}=current,part=copy.parts.find(p=>p.id===active)
   const box=$('#body51')
   if(!part){box.innerHTML='<p>没有匹配的器件</p>';return}
   const m=dc.models.find(p=>p.id===active),r=dc.readings[active]
   const warnings=dc.issues.filter(t=>t.id===active&&t.level!=='info').map(t=>t.message)
   const nets=new Map(dc.nets.map(n=>[n.id,n])),params=m?.params||[]
   const fields=params.map((t,i)=>'<label>'+esc(t.label+' '+t.unit)+'<input id="field51_'+i+'" type="number" required inputmode="decimal" step="'+(t.integer?'1':'any')+'" value="'+t.value+'" min="'+t.min+'" max="'+t.max+'"></label>').join('')
   const branches=dc.channels.filter(t=>t.id===active)
   const channel=(s,x,y,v,i)=>'<tr><th scope="row">'+esc(s)+'</th><td>'+esc(x)+' → '+esc(y)+'</td>'+reading(v,'V')+reading(i,'A')+'</tr>'
   const netRows=part.pins.map((s,i)=>{
    const n=nets.get(dc.pinNet[pin(part,i)]),label=part.connectorIds?.[i]||String(i+1)
    return '<tr><th scope="row">'+esc(s)+'</th><td>'+esc(label)+'</td><td>'+esc(n?.id||'—')+'</td>'+reading(n?.voltage,'V')+'</tr>'
   }).join('')
   const body=branches.map(t=>channel(t.label,part.pins[t.a],part.pins[t.b],t.voltage,t.current)).join('')+
     (r?channel('基础模型',part.pins[0],part.pins[1]||'',r.voltage,r.current):'')
   const table=(title,heads,s)=>'<div class="table51"><table><caption>'+title+'</caption><thead><tr>'+heads.map(t=>'<th scope="col">'+t+'</th>').join('')+'</tr></thead><tbody>'+s+'</tbody></table></div>'
   box.innerHTML='<div class="heading51"><strong>'+esc(part.id+'　'+(m?.name||part.name))+'</strong>'+
    (project.parts.some(p=>p.id===active)?'<button data-jump="'+esc(active)+'">定位器件</button>':'')+'</div>'+
    (m?'<p>'+esc(m.description)+'</p>':'')+warnings.map(w=>'<div class="warn51">'+esc(w)+'</div>').join('')+
    (fields?'<form id="params51">'+fields+'<button type="submit">重算</button><button type="button" id="reset51">还原参数</button></form>':'')+
    (body?table('支路读数',['通道','参考方向','压差','电流'],body):'')+
    (branches.some(t=>[21,22,23,24].includes(t.kind))?'<p>受控输出电流为负表示向外供电，为正表示吸收。</p>':'')+
    table('端子电位',['脚名','连接器','网络','电位'],netRows)
   box.scrollTop=0
   if(fields){
    $('#params51').onsubmit=e=>{
     e.preventDefault()
     const next=Object.assign(Object.create(null),settings)
     next[active]=Object.fromEntries(params.map((t,i)=>[t.key,$('#field51_'+i).valueAsNumber]))
     update(supply,next)
    }
    $('#reset51').onclick=()=>{
     const next=Object.assign(Object.create(null),settings)
     delete next[active];update(supply,next)
    }
   }
  }
  function list(){
   const {copy,dc}=current,query=$('#find51').value.toLowerCase().trim()
   const models=new Map(dc.models.map(m=>[m.id,m]))
   const items=copy.parts.filter(p=>p.type!=='note'&&[p.id,p.name,models.get(p.id)?.name,p.moduleId].some(s=>s?.toLowerCase().includes(query)))
    .sort((a,b)=>Number(models.has(b.id))-Number(models.has(a.id)))
   if(!items.some(p=>p.id===active))active=items[0]?.id||''
   $('#select51').innerHTML=items.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.id+' · '+(models.get(p.id)?.name||p.name))+'</option>').join('')
   $('#select51').value=active
   $('#list51').innerHTML=items.map(p=>'<button data-which="'+esc(p.id)+'" aria-pressed="'+(active===p.id)+'"><b>'+esc(p.id)+'</b><span>'+esc(models.get(p.id)?.name||p.name)+'</span></button>').join('')
   detail()
  }
  function update(use=false,next=settings){
   try{
    current=experiment(project,{supply:use,settings:next,ports})
    supply=use;settings=next
    const {dc,title}=current
    $('#raw51').setAttribute('aria-pressed',String(!use))
    $('#try51').setAttribute('aria-pressed',String(use))
    $('#try51').disabled=project.parts.some(p=>['battery','current','vcvs','ohmmeter'].includes(p.type))
    const available=dc.channels.filter(c=>c.current!==null).length
    $('#status51').textContent=title+'　·　'+(dc.ok?'已求解':'缺少工作点')+'　·　'+dc.models.length+' 个封装　'+available+'/'+dc.channels.length+' 条模型支路有读数　'+dc.unmodeled.length+' 个未知件'
    const alerts=dc.issues.filter(t=>t.level==='error'||t.code===9||t.code===1||t.code===10)
    $('#errors51').classList.toggle('inform51',alerts.length>0&&alerts.every(t=>t.code===10))
   $('#errors51').textContent=alerts.slice(0,4).map(t=>(t.id?t.id+' · ':'')+t.message).join('　')
    list()
   }catch(e){
    if(!current&&Object.keys(settings).length){
     settings=Object.create(null);update(false,settings)
     error(Error('已跳过无效的已存参数 · '+e.message))
    }else error(e)
   }
  }
  $('#list51').onclick=e=>{
   const b=e.target.closest('button[data-which]');if(!b)return
   active=b.dataset.which
   for(const el of $('#list51').children)el.setAttribute('aria-pressed',String(el===b))
   $('#select51').value=active;detail()
  }
  $('#find51').oninput=list
  $('#select51').onchange=e=>{active=e.target.value;list()}
  $('#raw51').onclick=()=>{ports.length=0;if($('#listAux51'))portsList();update(false)}
  $('#try51').onclick=()=>update(true)
  $('#csv51').onclick=()=>{
   if(current)saveFile('TraceGarden-工作点.csv',new Blob([csvText(rows(current.dc,current.copy))],{type:'text/csv'})).catch(error)
  }
  $('#save51').onclick=()=>{
   if(!current)return
   const copy=structuredClone(current.copy)
   copy.dc51=settings
   saveFile('TraceGarden-器件试验.tgarden',new Blob([JSON.stringify(copy,null,2)],{type:'application/json'})).catch(error)
  }
  update()
 }
 return {analyze,profile,fixture,experiment,rows,panel}
})()
