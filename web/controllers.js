// Pin order is counterclockwise as seen from above. Header pairs use the vendor's numbering.
const Controllers=(()=>{
 'use strict'
 const library=[]
 function family(names,series,part,pitch,pins,signal){
  for(const name of names.split('|')){
   const labels=pins.split(' ')
   const p=template('custom',name,labels,0)
   p.mcu14=series;p.package14=part;p.logic14=signal
   p.moduleId='tg14-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-')
   p.connectorIds=labels.map((_,i)=>'connector'+i)
   const common=['GND','3V3','5V','VDD','VSS'].map(net=>p.connectorIds.filter((v,i)=>labels[i]===net)).filter(a=>a.length>1)
   if(common.length)p.buses=common
   if(part.startsWith('DIP'))p.dip14=pitch
   else p.header14=pitch
   library.push(p)
  }
 }
 family('ATtiny2313A','AVR','DIP-20',3,'PA2/RESET PD0/RXD PD1/TXD PA1/XTAL2 PA0/XTAL1 PD2/INT0 PD3/INT1 PD4/T0 PD5/OC0B GND PD6/ICP PB0/AIN0 PB1/AIN1 PB2/OC0A PB3/OC1A PB4/OC1B PB5/MOSI PB6/MISO PB7/SCK VCC',5)
 family('ATtiny25|ATtiny45|ATtiny85','AVR','DIP-8',3,'PB5/RESET PB3/XTAL1 PB4/XTAL2 GND PB0/MOSI PB1/MISO PB2/SCK VCC',5)
 family('ATmega48PA|ATmega88PA|ATmega168PA|ATmega328P','AVR','DIP-28',3,
  'PC6/RESET PD0/RX PD1/TX PD2/INT0 PD3/INT1 PD4/T0 VCC GND PB6/XTAL1 PB7/XTAL2 PD5/T1 PD6/AIN0 PD7/AIN1 PB0/ICP1 PB1/OC1A PB2/SS PB3/MOSI PB4/MISO PB5/SCK AVCC AREF GND PC0/ADC0 PC1/ADC1 PC2/ADC2 PC3/ADC3 PC4/SDA PC5/SCL',5)
 family('AT89S51|AT89S52','8051','DIP-40',6,
  'P1.0 P1.1 P1.2 P1.3 P1.4 P1.5/MOSI P1.6/MISO P1.7/SCK RST P3.0/RXD P3.1/TXD P3.2/INT0 P3.3/INT1 P3.4/T0 P3.5/T1 P3.6/WR P3.7/RD XTAL2 XTAL1 GND P2.0/A8 P2.1/A9 P2.2/A10 P2.3/A11 P2.4/A12 P2.5/A13 P2.6/A14 P2.7/A15 PSEN ALE/PROG EA/VPP P0.7/AD7 P0.6/AD6 P0.5/AD5 P0.4/AD4 P0.3/AD3 P0.2/AD2 P0.1/AD1 P0.0/AD0 VCC',5)
 family('ATmega16A|ATmega32A','AVR','DIP-40',6,
  'PB0/T0 PB1/T1 PB2/INT2 PB3/OC0 PB4/SS PB5/MOSI PB6/MISO PB7/SCK RESET VCC GND XTAL2 XTAL1 PD0/RX PD1/TX PD2/INT0 PD3/INT1 PD4/OC1B PD5/OC1A PD6/ICP1 PD7/OC2 PC0/SCL PC1/SDA PC2/TCK PC3/TMS PC4/TDO PC5/TDI PC6/TOSC1 PC7/TOSC2 AVCC GND AREF PA7/ADC7 PA6/ADC6 PA5/ADC5 PA4/ADC4 PA3/ADC3 PA2/ADC2 PA1/ADC1 PA0/ADC0',5)
 family('PIC16F84A','PIC16','DIP-18',3,
  'RA2 RA3 RA4/T0CKI MCLR VSS RB0/INT RB1 RB2 RB3 RB4 RB5 RB6 RB7 VDD OSC2 OSC1 RA0 RA1',5)
 family('PIC16F874A|PIC16F877A','PIC16','DIP-40',6,
  'MCLR/VPP RA0/AN0 RA1/AN1 RA2/AN2 RA3/AN3 RA4/T0CKI RA5/AN4 RE0/AN5 RE1/AN6 RE2/AN7 VDD VSS OSC1 OSC2 RC0/T1CKI RC1/CCP2 RC2/CCP1 RC3/SCK/SCL RD0 RD1 RD2 RD3 RC4/SDI/SDA RC5/SDO RC6/TX RC7/RX RD4 RD5 RD6 RD7 VSS VDD RB0/INT RB1 RB2 RB3/PGM RB4 RB5 RB6/PGC RB7/PGD',5)
 family('MSP430G2553','MSP430','DIP-20',3,
  'DVCC P1.0/A0 P1.1/RXD P1.2/TXD P1.3/A3 P1.4/A4 P1.5/SCLK P2.0 P2.1 P2.2 P2.3 P2.4 P2.5 P1.6/SCL P1.7/SDA RST/NMI TEST P2.7/XOUT P2.6/XIN DVSS',3.3)
 const pico='GP0 GP1 GND GP2 GP3 GP4 GP5 GND GP6 GP7 GP8 GP9 GND GP10 GP11 GP12 GP13 GND GP14 GP15 GP16 GP17 GND GP18 GP19 GP20 GP21 GND GP22 RUN GP26/ADC0 GP27/ADC1 AGND GP28/ADC2 ADC_VREF 3V3 3V3_EN GND VSYS VBUS'
 family('Raspberry Pi Pico|Raspberry Pi Pico H|Raspberry Pi Pico W|Raspberry Pi Pico WH','RP2040','2 × 20',7,pico,3.3)
 family('Raspberry Pi Pico 2|Raspberry Pi Pico 2 W','RP2350','2 × 20',7,pico,3.3)
 function esp(name,series,n,a,b){
  family(name,series,'J1 / J3',n,a+' '+b.split(' ').reverse().join(' '),3.3)
 }
 esp('ESP32-C3-DevKitM-1','Espressif',10,'GND 3V3 3V3 IO2 IO3 GND RST GND IO0 IO1 IO10 GND 5V 5V GND',
  'GND TX/IO21 RX/IO20 GND IO9 IO8 GND IO7 IO6 IO5 IO4 GND IO18 IO19 GND')
 esp('ESP32-S3-DevKitC-1','Espressif',10,'3V3 3V3 RST IO4 IO5 IO6 IO7 IO15 IO16 IO17 IO18 IO8 IO3 IO46 IO9 IO10 IO11 IO12 IO13 IO14 5V GND',
  'GND TX/IO43 RX/IO44 IO1 IO2 IO42 IO41 IO40 IO39 IO38 IO37 IO36 IO35 IO0 IO45 IO48 IO47 IO21 IO20 IO19 GND GND')
 // Nano V3.3 top view, USB on the left. The bottom row runs J2.15→1.
 family('Arduino Nano V3.3','ATmega328P','DIP module',6,
  'D13/SCK 3V3 AREF A0 A1 A2 A3 A4 A5 A6 A7 5V RESET GND VIN D1/TX D0/RX RESET GND D2 D3 D4 D5 D6 D7 D8 D9 D10 D11/MOSI D12/MISO',5)
 const nano=library.pop()
 nano.package14='Nano · 2 × 15'
 nano.buses.push([nano.connectorIds[12],nano.connectorIds[17]])
 const isNano=p=>p?.moduleId===nano.moduleId&&p.mcu14===nano.mcu14
 function nanoArt(p,pts){
  let out=rect(-136,-56,272,112,3,'#0b344e','stroke="#132c41" stroke-width="2"')+rect(-135,-55,270,109,2,'#126b91')
  for(const s of [-1,1]){
   for(let i=0;i<7;i++)out+=path('M'+(-48+i*16)+' '+s*43+'v'+(-s*14)+'l'+(i<3?9:-9)+' '+(-s*10),'#3383a1',1.2)
   out+=rect(-121,s*48-6,242,12,1.3,'#113e56')
  }
  out+=available15('usbb')?material15('usbb',53,51,-116):rect(-140,-22,45,44,2,'url(#steel)')
  out+='<g transform="rotate(45)">'+(available15('qfn')?material15('qfn',47,47):rect(-20,-20,40,40,1,'#222'))+'</g>'
  out+=label(0,2,'328P',7,'#c4c9ce')+label(-63,23,'NANO',10,'#e5f3fa')
  out+=rect(-77,-19,26,26,2,'url(#steel)')+dot(-64,-6,8,'#191c1c')
  for(let i=0;i<4;i++){
   out+=rect(43,i*12-21,12,6,1,'url(#steel)')+rect(46,i*12-21,6,6,1,'#e0c677')+label(67,i*12-16,['TX','RX','PWR','L'][i],6,'#eff5f8')
  }
  for(let i=0;i<6;i++)out+=dot(99+(i%2)*16,Math.floor(i/2)*16-16,5,'#c7a265')+dot(99+(i%2)*16,Math.floor(i/2)*16-16,3,'#1b242c')
  pts.forEach(({x,y},i)=>{
   out+=dot(x,y,4.8,'#c29a5a')+rect(x-2.6,y-2.6,5.2,5.2,.35,'url(#steel)')+label(x,y+(y>0?-10:15),p.pins[i].split('/')[0].replace('RESET','RST'),6.2,'#f2fbff')
  })
  return out
 }
 const test=p=>p&&p.type==='custom'&&(p.mcu14||/arduino|atmega|attiny|esp32|esp8266|stm32|micro:bit|raspberry pi|teensy|msp430|pic16|pic18/i.test(p.name))
 function validatePart(p){
  if(p.mcu14===undefined&&p.dip14===undefined&&p.header14===undefined)return
  const orig=isNano(p)?nano:library.find(x=>x.moduleId===p.moduleId)
  if(!orig||['mcu14','type','package14','header14','dip14','logic14','pins','buses','connectorIds'].some(k=>JSON.stringify(orig[k])!==JSON.stringify(p[k])))throw Error('控制器与标准引脚表不一致。')
 }
 function pins(p,v){
  const n=p.pins.length/2,step=v==='bb'?16:10
  return p.pins.map((_,i)=>({x:((i<n?i:2*n-i-1)-(n-1)/2)*step,y:(i<n?1:-1)*(p.header14||p.dip14)*step/2}))
 }
 function art(p){
  const pts=pins(p,'bb'),w=p.pins.length*8,h=(p.header14||p.dip14)*8
  if(isNano(p))return nanoArt(p,pts)
  const chip=!!p.dip14,ink=chip?'#d0d3d2':'#e1ede5'
  let out=rect(-w/2,chip?-h+7:-h-8,w,chip?2*h-14:2*h+16,chip?3:6,chip?'url(#carbon)':p.mcu14==='Espressif'?'#22313d':'#166346','stroke="#1a2427"')
  const housing='dip'+p.pins.length+'_'+p.dip14
  if(chip&&available15(housing)){
   out=material15(housing,w+6,2*h+8)+label(0,2,p.name,Math.min(11,w/p.name.length*1.29),'#dddcd4')
  }else if(chip){
   out+=dot(-w/2+7,h-11,2.4,'#15191c','stroke="#606265"')+path('M'+(-w/2)+' -6a6 6 0 0 1 0 12','#111b20',2)+label(0,4,p.name,Math.min(11,w/p.name.length*1.28),ink)
  }else{
   if(available15('qfn')){
    for(let i=0;i<9;i++)for(const sign of [-1,1]){
     out+=path('M'+(sign*(8+16*i))+' '+(-h)+'v'+(12+(i%4)*3)+'l'+(-sign*12)+' 12v8','#85caa32e',1.4)
     out+=rect(-w/2+53+i*8,sign*18,5,10,.45,'url(#steel)')+rect(-w/2+53+i*8,sign*18+2,5,6,.4,i%2?'#b8a583':'#2c3336')
    }
    out+=material15('usbb',48,46,-w/2+16)+material15('qfn',62,62)+label(0,3,p.mcu14,7.8,ink)+
     rect(w/2-80,-15,32,29,2,'url(#steel)')+dot(w/2-64,0,11,'url(#carbon)')+label(0,37,p.name,8.5,ink)
   }else out+=rect(-w/2-5,-24,42,48,4,'url(#steel)')+rect(-w/2-6,-18,6,36,2,'#354150')+
    rect(-30,-25,60,50,2,'url(#carbon)')+dot(-23,-17,3,'#0e151a')+
    label(0,4,p.mcu14,9,'#d5dfe1')+rect(49,-17,30,33,2,'url(#steel)')+rect(54,-12,20,22,2,'#303437')+
    label(0,37,p.name,9,ink)
   if(!available15('qfn'))for(let i=0;i<8;i++)for(const s of [-1,1])out+=rect(s*35-4,-20+i*5.4,9,3,1,'url(#steel)')
  }
  pts.forEach(({x,y},i)=>{
   if(chip){
    if(!available15(housing))out+=rect(x-3,y>0?y-9:y,6,10,1,'url(#steel)')
    if(p.dip14>=6)out+=label(x,y>0?y-18:y+18,i+1,7,'#afb8bd')
   }
   else out+=dot(x,y,5.3,'#ccad72')+dot(x,y,3.3,'#233338')+label(x,y+(y>0?-10:15),p.pins[i].replace(/\/.*/,'').slice(0,4),6.5,ink)
  })
  return out
 }
 function series(p){
  if(p.mcu14)return p.mcu14
  for(const [s,re] of [['Arduino',/arduino/i],['STM32',/stm32/i],['Espressif',/esp32|esp8266/i],['Teensy',/teensy/i],['Raspberry Pi',/raspberry/i],['AVR',/attiny|atmega/i],['MSP430',/msp430/i],['PIC16',/pic16/i],['PIC18',/pic18/i]])if(re.test(p.name))return s
  return '其他'
 }
 function catalogue(){
  const records=[...library,nano,...PARTS.filter(p=>p.group!=='obsolete'&&p.pins?.length>0&&test({...p,type:'custom'})&&!/add-on|shield|socket|protoboard|case|template/i.test(p.name))]
  modal('控制器　/　单片机与开发板',`<div class="instrument" id="panel10"><div id="tool11"><div class="split10"><div id="left10">
  <label>型号、系列或引脚<input id="filterM14" placeholder="8051、ESP32、Pico、SDA…"></label>
  <label>系列<select id="arch14"><option value="">全部</option>${[...new Set(records.map(series))].map(s=>`<option>${s}</option>`).join('')}</select></label>
  <select id="mcuList14" size="9"></select><p>双列芯片按封装顺序放置。Nano V3.3 直接插中缝，其他开发板显示外接排针，不自动占用下方面包板孔位。需用跳线连接。</p>
  </div><div id="right10"><div id="part14"></div><div class="rows13" id="pins14"></div></div></div>
  <div class="bottom10"><span id="notice11" role="status"></span><button id="pinFile14">引脚表 CSV</button><button class="primary" id="placeM14">添加到工程</button></div></div></div>`)
  const list=$('#mcuList14'),field=$('#filterM14'),arch=$('#arch14'),place=$('#placeM14')
  let matches,choice
  function update(){
   const d=matches[list.selectedIndex]
   choice=d&&(d.mcu14?d:fromRecord(d));place.disabled=$('#pinFile14').disabled=!d
   $('#part14').innerHTML=choice?preview(choice):''
   $('#notice11').textContent=choice?matches.length+' 个条目　'+choice.pins.length+' 脚　'+(choice.package14||'库封装 · 核对实物'):'没有匹配器件'
   const table=$('#pins14'),needle=field.value.toLowerCase().trim()
   table.innerHTML=''
   if(!choice)return
   const pins=choice.pins,n=Math.ceil(pins.length/2)
   const cell=i=>{
    if(i>=pins.length)return ''
    const match=needle&&pins[i].toLowerCase().includes(needle)
    return `<div class="${match?'hit14':''}"><b>${port(choice,i)}</b>${esc(pins[i])}</div>`
   }
   table.innerHTML=Array.from({length:n},(_,i)=>cell(i)+cell(choice.mcu14?pins.length-1-i:n+i)).join('')
   const hit=table.querySelector('.hit14')
   table.scrollTop=hit?hit.offsetTop-table.clientHeight/2:0
  }
  function filter(){
   const text=field.value.toLowerCase().trim()
   matches=records.filter(p=>(!arch.value||arch.value===series(p))&&[p.name,series(p),p.package14,...p.pins].join(' ').toLowerCase().includes(text))
   list.innerHTML=matches.map(p=>`<option>${esc(p.name)}　·　${p.package14||p.pins.length+'P'}</option>`).join('')
   list.selectedIndex=0;update()
  }
  field.oninput=arch.onchange=filter;list.onchange=update;filter()
  $('#pinFile14').onclick=()=>{
   if(!choice)return
   const rows=[['型号','封装','序号','端子','引脚'],...choice.pins.map((t,i)=>[choice.name,choice.package14||'库封装',i+1,port(choice,i),t])]
   saveFile('pinout.csv',new Blob([csvText(rows)],{type:'text/csv'})).catch(failure)
  }
  place.onclick=()=>{if(!choice)return;try{addPart(choice);$('#modal').close();changeView(view)}catch(e){$('#notice11').textContent=e.message}}
 }
 function port(p,i){return isNano(p)?(i<15?"J2."+(15-i):"J1."+(i-14)):p.package14==='J1 / J3'?(i<p.pins.length/2?'J1.'+(i+1):'J3.'+(p.pins.length-i)):String(i+1)}
 function drive(q,p,i,ref,volts,ohms){
  if(![i,ref].every(n=>Number.isInteger(n)&&p.pins[n]!==undefined)||i===ref||!(volts>=0&&volts<=5.5&&ohms>=1&&ohms<=10000))throw Error('检查输出、参考脚与电平设置。')
  const out=conductive(q),id=p.id+':'+i,gnd=p.id+':'+ref
  const a=Engine.analyze(out)
  if(a.pinNet[id]===a.pinNet[gnd])throw Error('输出已与参考脚短接。')
  if([id,gnd].some(k=>a.nets.find(n=>n.id===a.pinNet[k])?.pins.length<2))throw Error('请先连接输出和参考脚的外部负载。')
  const prefix='__gpio14_'
  if(out.parts.some(t=>t.id.startsWith(prefix)))throw Error('测试源位号冲突。')
  const v=prefix+'V',r=prefix+'R'
  const parts=[...out.parts.filter(t=>t.type!=='note'),{...template('battery'),id:v,value:volts},{...template('resistor'),id:r,value:ohms}]
  const wires=out.wires.concat([[v+':0',r+':0'],[v+':1',gnd],[r+':1',id]].map(([a,b],j)=>({id:prefix+j,a,b})))
  const result=Engine.analyze({...out,parts,wires})
  if(!result.ok||!result.readings[r])throw Error('外部电路未收敛，请先核对电源与网络。')
  const current=result.readings[r].current
  return {current,voltage:volts-current*ohms}
 }
 function probe(){
  const p=component()
  if(!test(p))throw Error('请先选择单片机。')
  const opts=p.pins.map((n,i)=>`<option value="${i}">${port(p,i)}　${esc(n)}</option>`).join('')
  modal('控制器　/　'+p.id+' GPIO 负载试算',`<div class="instrument" id="panel10"><div id="tool11"><div class="split10"><div id="left10">
  <label>输出脚<select id="out14">${opts}</select></label><label>参考脚<select id="ref14">${opts}</select></label>
  <label>高电平 V<input id="volts14" type="number" step="0.1" value="${p.logic14||3.3}"></label>
  <label>假设输出电阻 Ω<input id="res14" type="number" value="25"></label>
  <button id="drive14" class="wide primary">高低电平对照</button><p>临时电压源串联电阻，只测外接负载。电平、输出阻抗与引脚方向须核实。未运行固件，未模拟内部上拉、时序或保护。</p></div>
  <div id="right10"><div id="part14">${preview(p)}</div><div id="result14"></div></div></div><div class="bottom10"><span id="notice11"></span><button id="loc14">定位引脚网络</button></div></div></div>`)
  $('#ref14').selectedIndex=p.pins.findIndex(n=>/^(GND|D?VSS)/i.test(n))
  $('#out14').selectedIndex=Math.max(0,p.pins.findIndex(n=>/^(D\d|G[P]|IO|P[B01]|R[ABCD])/.test(n)))
  $('#drive14').onclick=()=>{
   $('#result14').textContent=''
   try{
    const val=+$('#volts14').value
    if(!val)throw Error('请指定高电平。')
    const result=[0,val].map(v=>drive(project,p,+$('#out14').value,+$('#ref14').value,v,+$('#res14').value))
    $('#result14').innerHTML=result.map((r,i)=>row(i?'HIGH':'LOW','<b>'+unit(r.voltage,'V')+'　'+unit(r.current,'A')+'</b>')).join('')
    $('#notice11').textContent='近似值 · 未建模器件仍按开路'
   }catch(e){$('#notice11').textContent=e.message}
  }
  $('#tool11').oninput=()=>{$('#result14').innerHTML='';$('#notice11').textContent=''}
  $('#loc14').onclick=()=>{
   const key=p.id+':'+$('#out14').value
   $('#modal').close();changeView('sch');focusNet=analysis.pinNet[key];cx=pins[key].x;cy=pins[key].y;hasFit=false;scale=Math.max(scale,1.5);draw()
  }
 }
 return {library,nano,isNano,art,pins,catalogue,test,validatePart,probe,drive}
})()
