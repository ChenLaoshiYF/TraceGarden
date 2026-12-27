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
 // Table order follows the connector silk screen. Keep existing connector IDs stable.
 const kits=new Map()
 function describe(p,kind,ports,board,notes='',extra=[0,0]){
  kits.set(p.moduleId,Object.freeze({kind,ports,board,notes,extra}))
 }
 function kit(p){return p?.mcu14?kits.get(p.moduleId):undefined}
 function rail(p){return !!(isNano(p)||p?.dip14&&kit(p))}
 function bounds(p){
  if(isNano(p))return [-136,136,-56,56]
  if(kit(p)?.kind==='mb1136')return Nucleo64.bounds
  const spec=kit(p),w=p.pins.length*4,h=(p.header14||p.dip14)*8+8
  return [-w-(spec?.extra[0]||0),w+(spec?.extra[1]||0),-h,h]
 }
 function esp(name,board,pitch,left,right,notes='',extra=[0,0],ports='J1 / J3'){
  family(name,'Espressif',ports,pitch,left+' '+right.split(' ').reverse().join(' '),3.3)
  describe(library.at(-1),'esp',ports.split(' / '),board,notes,extra)
 }
 esp('ESP32-C3-DevKitM-1','esp32-c3-devkitm-1',9,
  'GND 3V3 3V3 IO2 IO3 GND RST GND IO0 IO1 IO10 GND 5V 5V GND',
  'GND TX/IO21 RX/IO20 GND IO9 IO8 GND IO7 IO6 IO5 IO4 GND IO18 IO19 GND',
  '单 Micro-USB，IO8 接 RGB 灯。',[1,4])
 esp('ESP32-S3-DevKitC-1','esp32-s3-devkitc-1',9,
  '3V3 3V3 RST IO4 IO5 IO6 IO7 IO15 IO16 IO17 IO18 IO8 IO3 IO46 IO9 IO10 IO11 IO12 IO13 IO14 5V GND',
  'GND TX/IO43 RX/IO44 IO1 IO2 IO42 IO41 IO40 IO39 IO38 IO37 IO36 IO35 IO0 IO45 IO48 IO47 IO21 IO20 IO19 GND GND',
  'V1.1 · N8，USB 与 UART 双口。八线存储版本的 IO35–37 不能按普通 GPIO 使用。',[0,43])
 esp('ESP32-DevKitC V4','esp32dev',10,
  '3V3 EN VP/IO36 VN/IO39 IO34 IO35 IO32 IO33 IO25 IO26 IO27 IO14 IO12 GND IO13 D2/IO9 D3/IO10 CMD/IO11 5V',
  'GND IO23 IO22 TX/IO1 RX/IO3 IO21 GND IO19 IO18 IO5 IO17 IO16 IO4 IO0 IO2 IO15 D1/IO8 D0/IO7 CLK/IO6',
  'V4 · WROOM-32，D0–D3、CMD、CLK 连接闪存。IO34–39 仅输入。',[0,15],'J2 / J3')
 esp('ESP32 DOIT DevKit V1 30P','esp32doit-devkit-v1',10,
  'EN VP/IO36 VN/IO39 IO34 IO35 IO32 IO33 IO25 IO26 IO27 IO14 IO12 IO13 GND VIN',
  'IO23 IO22 TX0/IO1 RX0/IO3 IO21 IO19 IO18 IO5 TX2/IO17 RX2/IO16 IO4 IO2 IO15 GND 3V3',
  '30 针、排距 25.4 mm，L/R 由天线端向 USB 端编号。兼容板请核对排距和供电脚。',[25,18],'L / R')
 esp('ESP32-PICO-DevKitM-2','esp32-pico-devkitm-2',7,
  'GND VP/IO36 VN/IO39 IO25 IO26 IO32 IO33 IO27 IO14 IO12 IO13 IO15 IO2 IO4 IO0 3V3 GND 5V',
  'IO20 IO21 IO22 IO19 IO8 IO7 IO5 NC NC RX/IO3 TX/IO1 IO35 IO34 IO38 IO37 EN GND 3V3',
  'PICO-MINI-02，排距 17.78 mm，左侧 J3、右侧 J2。IO34–39 仅输入。',[4,4],'J3 / J2')
 esp('ESP32-C3-DevKitC-02','esp32-c3-devkitc-02',9,
  'GND 3V3 3V3 RST GND IO4 IO5 IO6 IO7 GND IO8 IO9 5V 5V GND',
  'GND IO0 IO1 IO2 IO3 GND IO10 GND RX/IO20 TX/IO21 GND IO18 IO19 GND GND',
  '单 Micro-USB，IO8 接 RGB 灯。',[1,4])
 esp('ESP32-C6-DevKitC-1','esp32-c6-devkitc-1',9,
  '3V3 RST IO4 IO5 IO6 IO7 IO0 IO1 IO8 IO10 IO11 IO2 IO3 5V GND NC',
  'GND TX/IO16 RX/IO17 IO15 IO23 IO22 IO21 IO20 IO19 IO18 IO9 GND IO13 IO12 GND NC',
  '双 USB-C，末端 NC 无电气连接。',[0,70])
 esp('ESP32-C6-DevKitM-1','esp32-c6-devkitm-1',9,
  '3V3 RST IO2 IO3 IO4 IO5 IO0/N IO1/N IO8 IO6 IO7 IO14 GND 5V GND',
  'GND TX/IO16 RX/IO17 IO23 IO22 IO21 IO20 IO19 IO18 IO15 IO9 GND IO13 IO12 GND',
  '双 USB-C，IO0/1 受 32 kHz 晶振选配影响。',[0,64])
 esp('ESP32-C5-DevKitC-1','esp32-c5-devkitc-1',9,
  '3V3 RST IO2 IO3 IO0 IO1 IO6 IO7 IO8 IO9 IO10 IO26 IO25 5V GND NC',
  'GND TX/IO11 RX/IO12 IO24 IO23 NC/15 IO27 IO4 IO5 NC IO28 GND IO14 IO13 GND NC',
  'V1.2 · NC/15 请按具体模块核对。',[0,80])
 esp('ESP32-H2-DevKitM-1','esp32-h2-devkitm-1',9,
  '3V3 RST IO0 IO1 IO2 IO3 IO13/N IO14/N IO4 IO5 NC VBAT GND 5V GND',
  'GND TX/IO24 RX/IO23 IO10 IO11 IO25 IO12 IO8 IO22 GND IO9 GND IO27 IO26 GND',
  'IO13/14 与低速晶振复用，VBAT 为后备电源。',[0,64])
 esp('ESP32-S2-Saola-1','esp32-s2-saola-1',10,
  '3V3 IO0 IO1 IO2 IO3 IO4 IO5 IO6 IO7 IO8 IO9 IO10 IO11 IO12 IO13 IO14 IO15 IO16 IO17 5V GND',
  'GND RST IO46 IO45 IO44 IO43 IO42 IO41 IO40 IO39 IO38 IO37 IO36 IO35 IO34 IO33 IO26 IO21 IO20 IO19 IO18',
  'V1.2 · 单 USB，IO18 接 RGB 灯。',[0,5],'J2 / J3')
 esp('ESP32-S2-DevKitC-1','',9,
  '3V3 3V3 RST IO4 IO5 IO6 IO7 IO15 IO16 IO17 IO18 IO8 IO3 IO46 IO9 IO10 IO11 IO12 IO13 IO14 5V GND',
  'GND TX/IO43 RX/IO44 IO1 IO2 IO42 IO41 IO40 IO39 IO38 IO37 IO36 IO35 IO0 IO45 IO34 IO33 IO21 IO20 IO19 GND GND',
  'IO18 与 RGB 灯焊桥配置相关。',[0,43])
 esp('ESP32-S3-DevKitM-1','esp32-s3-devkitm-1',9,
  '3V3 IO0 IO1 IO2 IO3 IO4 IO5 IO6 IO7 IO8 IO9 IO10 IO11 IO12 IO13 IO14 IO15 IO16 IO17 IO18 5V GND',
  'GND RST IO46 IO45 RX/IO44 TX/IO43 IO42 IO41 IO40 IO39 IO38 IO37 IO36 IO35 IO34 IO33 IO26 IO21 IO20 IO19 IO48 IO47',
  '双 USB，IO48 接 RGB 灯。',[0,43])
 esp('ESP32-C61-DevKitC-1','',9,
  '3V3 RST IO4 IO5 IO6 IO7 IO0 IO1 IO8 IO29 NC/14 IO2 IO3 5V GND NC',
  'GND TX/IO11 RX/IO10 IO24 IO23 IO22 IO28 IO27 IO26 IO25 IO9 GND IO13 IO12 GND NC',
  'V2.0 · NC/14 请按模块核对。',[0,70])
 // STM32 boards mount with 600-mil male headers. USB faces left.
 function st(name,board,kind,bottom,top,ports,notes,extra){
  const width=bottom.split(' ').length
  family(name,'STM32','DIP module',6,bottom+' '+top.split(' ').reverse().join(' '),3.3)
  const p=library.at(-1)
  p.package14=(kind==='nucleo'?'Nucleo-32':'Pill')+' · 2 × '+width
  const reset=p.connectorIds.filter((id,i)=>p.pins[i]==='NRST')
  if(reset.length>1)p.buses.push(reset)
  describe(p,kind,ports,board,notes,extra)
 }
 const black='PB12 PB13 PB14 PB15 PA8 PA9 PA10 PA11 PA12 PA15 PB3 PB4 PB5 PB6 PB7 PB8 PB9 5V GND 3V3'
 const other='5V GND 3V3 PB10 PB2 PB1 PB0 PA7 PA6 PA5 PA4 PA3 PA2 PA1 PA0 NRST PC15 PC14 PC13 VBAT'
 const swd='仅两侧 40 针，端部 SWD 调试座独立。烧录需外接 ST-LINK。'
 st('STM32F103C8T6 Blue Pill','bluepill_f103c8','blue',
    black,
    'GND GND 3V3 NRST PB11 PB10 PB1 PB0 PA7 PA6 PA5 PA4 PA3 PA2 PA1 PA0 PC15 PC14 PC13 VBAT',
    ['-H2','-H1'],swd,[8,8])
 st('STM32F401CCU6 Black Pill V1.2','blackpill_f401cc','black',black,other,['H2','H1'],swd,[9,11])
 st('STM32F411CEU6 Black Pill V2.0','blackpill_f411ce','black',black,other,['H2','H1'],swd,[9,11])
 st('STM32F401CEU6 Black Pill V3.0','blackpill_f401ce','black',black,other,['H2','H1'],swd,[9,11])
 function nucleo(suffix,cn3,cn4,ports=['CN3','CN4'],enabled=true){
  st('STM32 NUCLEO-'+suffix,enabled?'nucleo_'+suffix.toLowerCase():'','nucleo',cn3,cn4,ports,
   '板载 ST-LINK。排针按默认焊桥配置，改动 I²C 或外部时钟焊桥时请核对实物。',[26,48])
 }
 const fPins='PA9/D1/TX PA10/D0/RX NRST GND PA12/D2 PB0/D3 PB7/D4 PB6/D5 PB1/D6 PF0/D7 PF1/D8 PA8/D9 PA11/D10 PB5/D11 PB4/D12'
 const lPins=fPins.replace('PF0','PC14').replace('PF1','PC15')
 const nAnalog='VIN GND NRST 5V PA2/A7 PA7/A6 PA6/A5 PA5/A4 PA4/A3 PA3/A2 PA1/A1 PA0/A0 AREF 3V3 PB3/D13'
 for(const suffix of ['F031K6','F042K6','F301K8','F303K8','L011K4','L031K6','L412KB','L432KC'])
  nucleo(suffix,suffix.startsWith('F')?fPins:lPins,nAnalog,undefined,!['F301K8','L011K4'].includes(suffix))
 // MB1455 C-01 schematic sheet 3 and UM2591 table 9 (table 10 transposes D0/D1).
 nucleo('G031K8','PB6/D1/TX PB7/D0/RX NRST GND PA15/D2 PB1/D3 PA10/D4/SDA PA9/D5/SCL PB0/D6 PB2/D7 PB8/D8 PA8/D9 PB9/D10 PB5/D11 PB4/D12',
   'VIN GND NRST 5V PA7/A7 PA6/A6 PA11/A5/SCL PA12/A4/SDA PA5/A3 PA4/A2 PA1/A1 PA0/A0 AREF 3V3 PB3/D13')
 // MB1430 swaps CN3/CN4 names relative to MB1180, not the physical sides.
 nucleo('G431KB','PA9/D1/TX PA10/D0/RX NRST GND PA12/D2 PB0/D3 PB7/D4 PA15/D5 PB6/D6 PF0/D7 PF1/D8 PA8/D9 PA11/D10 PB5/D11 PB4/D12',
   nAnalog.replace('AREF','AVDD'),['CN4','CN3'])
 // Nano V3.3 top view, USB on the left. The bottom row runs J2.15→1.
 Nucleo64.init(family,library,describe)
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
  let orig=isNano(p)?nano:library.find(x=>x.moduleId===p.moduleId)
  // Older projects saved these two ESP boards at 25.4 mm. Do not move existing nets.
  if(orig&&p.header14===10&&['esp32-c3-devkitm-1','esp32-s3-devkitc-1'].includes(kit(orig)?.board))
   orig={...orig,header14:10}
  if(!orig||['mcu14','type','package14','header14','dip14','logic14','pins','buses','connectorIds'].some(k=>JSON.stringify(orig[k])!==JSON.stringify(p[k])))throw Error('控制器与标准引脚表不一致。')
 }
 function pins(p,v){
  const n=p.pins.length/2,step=v==='bb'?16:10
  if(kit(p)?.kind==='mb1136')return Nucleo64.coords(step)
  return p.pins.map((_,i)=>({x:((i<n?i:2*n-i-1)-(n-1)/2)*step,y:(i<n?1:-1)*(p.header14||p.dip14)*step/2}))
 }
 function art(p){
  const pts=pins(p,'bb'),w=p.pins.length*8,h=(p.header14||p.dip14)*8
  if(isNano(p))return nanoArt(p,pts)
  if(kit(p))return BoardArt40.draw(p,pts,kit(p),bounds(p))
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
 function catalogue(filterId){
  const records=[...library,nano,...PARTS.filter(p=>p.group!=='obsolete'&&p.pins?.length>0&&test({...p,type:'custom'})&&!/add-on|shield|socket|protoboard|case|template/i.test(p.name))]
  modal('控制器　/　单片机与开发板',`<div class="instrument" id="panel10"><div id="tool11"><div class="split10"><div id="left10">
  <label>型号、系列或引脚<input id="filterM14" placeholder="8051、ESP32、Pico、SDA…"></label>
  <label>系列<select id="arch14"><option value="">全部</option>${[...new Set(records.map(series))].map(s=>`<option>${s}</option>`).join('')}</select></label>
  <select id="mcuList14" size="9"></select><p>双列芯片、Nano、Pill 和 Nucleo-32 跨面包板中缝。外接板的排针在板上，使用跳线接入。</p>
  </div><div id="right10"><div id="part14"></div><div class="rows13" id="pins14"></div></div></div>
  <div class="bottom10"><span id="notice11" role="status"></span><button id="practice40" title="外接按键 · 练习两条共用铜条">按键实验</button><button id="pinFile14">引脚表 CSV</button><button class="primary" id="placeM14">添加到工程</button></div></div></div>`)
  const list=$('#mcuList14'),field=$('#filterM14'),arch=$('#arch14'),place=$('#placeM14')
  let matches,choice
  function update(){
   const d=matches[list.selectedIndex]
   choice=d&&(d.mcu14?d:fromRecord(d));place.disabled=$('#pinFile14').disabled=!d
   $('#part14').innerHTML=choice?preview(choice):''
   $('#practice40').hidden=!choice||!Object.hasOwn(BUTTON40,choice.moduleId)
   const info=kit(choice)
   if(info)$('#part14').insertAdjacentHTML('beforeend','<p class="pinHelp40">'+esc(info.notes)+' · '+(info.board?'可编译配置':'仅绘图与导出引脚表')+'</p>')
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
   table.innerHTML=Array.from({length:n},(_,i)=>cell(i)+cell(choice.mcu14&&info?.kind!=='mb1136'?pins.length-1-i:n+i)).join('')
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
  const index=matches.findIndex(p=>filterId&&p.moduleId===filterId)
  if(index>=0){list.selectedIndex=index;update()}
  $('#practice40').onclick=()=>{if(choice)practice(choice)}
  $('#pinFile14').onclick=()=>{
   if(!choice)return
   const rows=[['型号','封装','序号','端子','引脚'],...choice.pins.map((t,i)=>[choice.name,choice.package14||'库封装',i+1,port(choice,i),t])]
   saveFile('pinout.csv',new Blob([csvText(rows)],{type:'text/csv'})).catch(failure)
  }
  place.onclick=()=>{if(!choice)return;try{if(addPart(choice)===false)return;$('#modal').close();changeView(view)}catch(e){$('#notice11').textContent=e.message}}
 }
 function practice(d){
  const q=structuredClone(BUTTON40[d.moduleId])
  if(!q)throw Error('当前板卡没有配套实验。')
  const p=q.parts.find(t=>t.id==='U1')
  const pad=key=>{
   const w=q.wires.find(w=>w.b===key&&w.a.startsWith('U1:'))
   const i=Number(w.a.split(':')[1])
   return port(p,i)+' · '+p.pins[i]
  }
  const v=p.logic14
  modal('按键与上拉电阻',`<div id="practiceCard40">
   <h3>${esc(p.name)}</h3><p>先保存手头的设计。打开练习会切换工程，Ctrl+Z 可撤销。</p>
   ${row('输入',esc(pad('R1:1')))}${row('参考地',esc(pad('SW1:1')))}
   <p>R1 与 R2 的两脚分插在 7 列的同一铜条，R2 与开关的两脚共用 13 列。两组都省掉了跳线。</p>
   ${row('SW1 断开',v.toFixed(2)+' V')}${row('SW1 闭合',(v/11).toFixed(3)+' V')}
   <p>观察 R1 与 R2 之间的输入电压。这里用外部电源试算开关负载，未运行固件，控制器其余供电和时钟省略。</p>
   <button class="wide primary" id="startPractice40">打开练习并启动直流试算</button>
   <button data-do="close" class="wide">返回画布</button>
  </div>`)
  $('#startPractice40').onclick=()=>{
   try{
    $('#modal').close();document.body.classList.remove('parts','inspect')
    replace(q,'SW1');running=true;analyze();refresh()
    $('#toast').hidden=true
   }catch(e){failure(e)}
  }
 }
 function port(p,i){
  if(isNano(p))return i<15?'J2.'+(15-i):'J1.'+(i-14)
  const meta=kit(p)
  if(!meta)return String(i+1)
  if(meta.kind==='mb1136')return Nucleo64.pads[i].port
  const n=p.pins.length/2,j=i<n?i:p.pins.length-1-i,k=meta.ports[+(i>=n)]
  return k.replace('-','')+'.'+(k.startsWith('-')?n-j:j+1)
 }
 function restriction(p,i){
  if(!p.mcu14)return ''
  const spec=kit(p),pin=p.pins[i],net=pin.split('/')[0]
  if(net==='NC')return '未接引脚'
  if(/^(?:GND|AGND|D?VSS|A?VCC|A?VDD|3V3|5V|VIN|VBAT|IOREF|AREF|VREF|AVREF|ADC_VREF|U5V|E5V|VSYS|VBUS|3V3_EN)$/.test(net))return '电源、地或参考脚'
  if(/^(?:NRST|RESET|RST|BOOT0|EN|RUN|XTAL[12]|PSEN|ALE|EA)$/.test(net))return '控制或时钟脚'
  if(isNano(p)&&/^A[67]$/.test(net))return '仅模拟输入'
  if(spec?.kind==='mb1136'){
   if(/^PA[23]$/.test(net))return '默认 SB62/63 断开，PA2/PA3 接调试器'
   if(/^PA1[34]$/.test(net))return '默认保留给 SWD'
  }
  if(spec?.kind==='esp'){
   const io=Number(pin.match(/(?:^|\/)IO(\d+)(?:\/|$)/)?.[1])
   if(['esp32dev','esp32doit-devkit-v1','esp32-pico-devkitm-2'].includes(spec.board)){
    if(io>=34&&io<=39)return '仅输入'
    if(spec.board==='esp32dev'&&io>=6&&io<=11)return '板载闪存占用'
   }
   if(io===46&&p.moduleId.startsWith('tg14-esp32-s2-'))return '仅输入'
  }
  return ''
 }
 function ground(p,i){return /^(?:GND|AGND|D?VSS)(?:\/|$)/.test(p.pins[i])}
 function drive(q,p,i,ref,volts,ohms){
  if(![i,ref].every(n=>Number.isInteger(n)&&p.pins[n]!==undefined)||i===ref||!(volts>=0&&volts<=5.5&&ohms>=1&&ohms<=10000))throw Error('检查输出、参考脚与电平设置。')
  const reason=restriction(p,i)
  if(reason)throw Error(port(p,i)+' · '+reason+'，不能作为 GPIO 输出。')
  if(p.mcu14&&!ground(p,ref))throw Error('参考端请选择地脚。')
  if(p.logic14&&volts>p.logic14)throw Error('高电平超出当前器件的逻辑电压。')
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
  const opts=ref=>p.pins.map((n,i)=>{
   const hint=ref?p.mcu14&&!ground(p,i)?'请选择地脚':'':restriction(p,i)
   return '<option value="'+i+'" '+(hint?'disabled':'')+'>'+port(p,i)+'　'+esc(n)+(hint?' · '+hint:'')+'</option>'
  }).join('')
  modal('控制器　/　'+p.id+' GPIO 负载试算',`<div class="instrument" id="panel10"><div id="tool11"><div class="split10"><div id="left10">
  <label>输出脚<select id="out14">${opts(false)}</select></label><label>参考脚<select id="ref14">${opts(true)}</select></label>
  <label>高电平 V<input id="volts14" type="number" step="0.1" value="${p.logic14||3.3}"></label>
  <label>假设输出电阻 Ω<input id="res14" type="number" value="25"></label>
  <button id="drive14" class="wide primary">高低电平对照</button><p>临时电压源串联电阻，只测外接负载。电平、输出阻抗与引脚方向须核实。未运行固件，未模拟内部上拉、时序或保护。</p></div>
  <div id="right10"><div id="part14">${preview(p)}</div><div id="result14"></div></div></div><div class="bottom10"><span id="notice11"></span><button id="loc14">定位引脚网络</button></div></div></div>`)
  $('#ref14').selectedIndex=p.pins.findIndex(n=>/^(GND|D?VSS)/i.test(n))
  const free=p.pins.findIndex((n,i)=>!restriction(p,i)&&/^(D\d|GP|IO|P[A-H01]|R[ABCD])/.test(n))
  $('#out14').selectedIndex=free>=0?free:p.pins.findIndex((_,i)=>!restriction(p,i))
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
 function lookup(query='',details=false){
  if(typeof query!=='string'||query.length>80)throw Error('查询最长 80 字符。')
  const clean=t=>t.toLowerCase().replace(/gpio/g,'io').replace(/[\s_-]+/g,'')
  const key=clean(query)
  return [...library,nano].filter(p=>{
   const spec=kit(p)
   return [p.name,p.moduleId,p.mcu14,p.package14,spec?.board||'',...p.pins].some(s=>clean(s).includes(key))
  }).map(p=>({
   name:p.name,moduleId:p.moduleId,series:p.mcu14,package:p.package14,defaultVolts:p.logic14,
   count:p.pins.length,placement:p.header14?'external':'channel',
   boards:isNano(p)?['nanoatmega328new','nanoatmega328']:kit(p)?.board?[kit(p).board]:[],
   ...(details?{pins:p.pins,notes:kit(p)?.notes||'',connectors:p.pins.map((name,i)=>({
    i,name,port:port(p,i),restriction:restriction(p,i)
   }))}:{})
  }))
 }
 function place(q,e){
  if(typeof e.id!=='string'||!Number.isFinite(e.x)||!Number.isFinite(e.y))throw Error('指定器件位号、面包板 x 和 y。')
  const d=[...library,nano].find(t=>t.moduleId===e.moduleId)
  if(!d)throw Error('无此标准控制器，请先查询型号。')
  const u={...structuredClone(d),id:e.id,sch:pos(e.x,e.y),pcb:pos(e.x,e.y)}
  if(u.dip14&&q.breadboard){
   const slot=Benches.mount(u,{x:e.x,y:e.y},48,q)
   if(!slot)throw Error('控制器未对准中缝，或排针位置已占用。')
   u.bb=pos(slot.x,slot.y)
  }else u.bb=pos(e.x,e.y)
  q.parts.push(u)
 }
 return {library,nano,isNano,lookup,place,kit,rail,port,practice,restriction,bounds,art,pins,catalogue,test,validatePart,probe,drive}
})()
