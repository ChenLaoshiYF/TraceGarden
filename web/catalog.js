const Catalog=(()=>{
 'use strict'
 const groups=[
 ['测试与仪器','仪表 示波器 信号源 meter scope',/multimeter|oscilloscope|meter probe|generator|probe|test point|voltmeter|ammeter|ohmmeter/],
 ['电源与激励','电源 电池 地 供电',/battery|vcc|power supply|power source|dc source|ground|solar cell|current source|^current |vcvs|voltage source|power module/],
 ['电阻与电位器','电阻 电位器 可调 滑动变阻器',/resistor|potentiometer|rheostat|thermistor|trimpot|^pot |photoresist/],
 ['电容与电感','电容 电感 变压器 磁珠',/capacitor|\bcap\b|inductor|transformer|ferrite|choke|trimmer cap/],
 ['二极管与整流','二极管 整流 稳压管',/zener|schottky|rectifier|diode|varactor|varicap/],
 ['晶体管与功率管','三极管 晶体管 场效应管',/transistor|\b[pmnj]?mosfet\b|jfet|thyristor|scr\b|triac|npn|pnp|darlington|igbt/],
 ['发光与显示','灯 发光二极管 显示 屏 数码管',/\bled\w*|display|seven.segment|7.segment|lcd|oled|neopixel|lamp|light emitting|matrix|rgb/],
 ['开关与继电器','开关 继电器 按钮 键盘',/switch|button|relay|keypad|joystick|dip switch|selector|encoder/],
 ['运放与模拟芯片','运放 放大器 比较器 定时器 模拟',/op.?amp|amplifier|comparator|analog|timer|multiplexer|lm3[58]|lm74|555\b|ne555|converter|dac\b|adc\b|filter/],
 ['电源管理','稳压器 电源管理 充电',/regulator|power management|buck|boost|charger|dc.dc|ldo\b|step.up|step.down/],
 ['逻辑与存储','逻辑 门 触发器 存储器',/7400|74[ahlscf]|gate|counter|flip.flop|register|eeprom|memory|logic|sram|dram|decoder|latch|[4]0\d\d\b/],
 ['控制器与开发板','单片机 开发板 控制器 树莓派',/arduino|microcontroller|raspberry|esp32|esp8266|teensy|atmega|attiny|stm32|mcu\b|picaxe|lilypad|micro:bit|beaglebone|boarduino/],
 ['传感与测量','传感器 温度 光敏 湿度',/sensor|accelerometer|gyroscope|imu\b|compass|temperature|humidity|photocell|magnetometer|barometer|detector|rangefinder|thermocouple|pressure|load cell|ultrasonic/],
 ['连接器与接口','插座 接口 接线端子 排针',/connector|terminal|header|jack|socket|plug|cable|jumper|usb|din\b|port\b|wire|clip/],
 ['通信与射频','无线 射频 通信 蓝牙 网络',/radio|transceiver|bluetooth|wifi|antenna|wireless|zigbee|xbee|modem|ethernet|gps|uart|rfid|lora|nrf/],
 ['机电与声音','电机 马达 蜂鸣器 扬声器',/motor|servo|buzzer|speaker|piezo|audio|microphone|sound|solenoid|fan|vibrat/],
 ['时钟与晶振','晶振 时钟',/clock|oscillator|crystal|resonator|quartz/],
 ['通用封装与机械','芯片 封装 面包板 安装孔',/generic|package|breadboard|mounting|breakout|screw|hole|standoff|shield|pcb|dip\b/],
 ['其他与自定义','自定义 其他',/.*/]
 ]
 const cache=new WeakMap()
 function group(p){
  if(p.mcu14)return groups.find(g=>g[0]==='控制器与开发板')
  if(p.opamp)return groups[8]
  if(p.generator||p.scope)return groups[0]
  if(cache.has(p))return cache.get(p)
  const s=[p.type,p.family,p.name,p.moduleId,p.file].join(' ').toLowerCase().trim()
  const g=groups.find(([,_,re])=>re.test(s))
  cache.set(p,g);return g
 }
 const presets={
  resistor:[10,47,100,220,330,470,1000,2200,4700,10000,47000,100000,1000000],
  capacitor:[1e-11,1e-10,1e-9,1e-8,1e-7,1e-6,4.7e-6,1e-5,1e-4,4.7e-4],
  inductor:[1e-6,1e-5,1e-4,.001,.01,.1,1],
  battery:[1.5,3,3.3,3.7,5,9,12,24],
  pot:[1000,5000,10000,50000,100000],
  led:[1.8,1.9,2,2.1,2.2,3,3.3],
  current:[.0001,.001,.005,.01,.02]
 }
 const labels={resistor:'电阻',capacitor:'电容',inductor:'电感',battery:'电压源',pot:'电位器',led:'LED',current:'电流源'}
 const quick=(type,i,value)=>`<button ${value!==undefined?'aria-pressed="'+(presets[type][i]===value)+'"':''} data-quicktype="${type}" data-quick="${i}">${unit(presets[type][i],meta[type][4]).replace(' ','')}</button>`
 function buttons(type,limited=false,value){
  const ids=limited?[3,4,6,9]:presets[type].map((_,i)=>i)
  return '<div class="eSeries">'+ids.map(i=>quick(type,i,value)).join('')+'</div>'
 }
 function sidebar(family,text){
  const all=PARTS.filter(d=>d.group!=='obsolete'&&d.pins.length>0&&d.pins.length<=1200)
  const count=new Map()
  for(const d of [...standard,...Controllers.library,...myParts,...all]){
   const k=group(d)[0]
   count.set(k,(count.get(k)||0)+1)
  }
  $('#groups7').innerHTML=`<select id="family7" aria-label="器件分类"><option value="">全部分类 · ${all.length+standard.length+myParts.length+Controllers.library.length}</option>${groups.map(([k])=>`<option ${k===family?'selected':''} value="${k}">${k}　${count.get(k)||0}</option>`).join('')}</select>`
  $('#family7').onchange=e=>{
   family7=e.target.value;cat='全部';$('#query').value='';pageSize=36;library();$('#catalog').scrollTop=0
  }
  if(cat==='全部'||text){
   const flag=document.createElement('label')
   flag.className='oldFlag8';flag.innerHTML='<input type="checkbox" id="old8"> 搜索时包含旧版件'
   $('#groups7').append(flag)
   $('#old8').checked=Substitute.permitOld()
   $('#old8').onchange=e=>{if(!storeLocal('showLegacyParts',e.target.checked))show('无法保存库设置');library()}
  }
  if(text||cat==='收藏'||cat==='分组'||cat==='ESP32'||cat==='STM32')return ''
  if(family){
   const types={'电阻与电位器':['resistor','pot'],'电容与电感':['capacitor','inductor'],'电源与激励':['battery','current'],'发光与显示':['led']}[family]||[]
   return types.map(type=>'<div class="presetTitle">'+labels[type]+' · 点击放置</div>'+buttons(type)).join('')
  }
  return cat==='常用'?'<div class="presetTitle">常用电阻 <button id="allR7" data-do="resistors">全部规格 ›</button></div>'+buttons('resistor',true):''
 }
 function match(text){
  const simple=libraryMatch(text)
  return p=>simple(p)||KitShelf40.match(p,text)||(!text.includes(':')&&group(p).slice(0,2).join(' ').includes(text))
 }
 function enter(p){
  if(p.scope||p.generator)return '<button class="wide primary" data-do="instruments">示波器 · 信号源设置</button><p class="muted">'+(p.scope?'以 COM 为两通道公共参考，探头不加载回路。':'时域按函数源激励，直流分析采用偏置。')+'</p>'
  if(!presets[p.type])return ''
  return '<div class="presetTitle">常用'+labels[p.type]+' · 直接替换</div><div class="inspectorPresets">'+buttons(p.type,false,p.value)+'</div>'
 }
 document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-quick]')
  if(!btn)return
  const type=btn.dataset.quicktype,value=presets[type][+btn.dataset.quick]
  if(btn.closest('#details')){
   if(component()?.type===type)commit(()=>{component().value=value})
  }else addPart(template(type,null,null,value))
 })
 return {sidebar,group,match,enter,presets}
})()
let family7=''
