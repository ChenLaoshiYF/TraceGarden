// Nucleo-64 MB1136, UM1724 Rev 17 figure 5 and tables 10,12,14,16,19,23,26,27,29,32.
// Keep connector order independent of drawing order. Coordinates are in mm from
// the top-left board corner with the ST-LINK USB connector at the top.
const Nucleo64=(()=>{
 'use strict'
 const models=['F103RB','F303RE','F401RE','F411RE','F446RE','L476RG']
 const socket=(ref,x,y,n,pitch=2.54,dual=false)=>Array.from({length:n},(_,i)=>({
  port:ref+'.'+(i+1),ref,num:i+1,
  x:x+(dual?i%2*2.54:0),y:y+(dual?Math.floor(i/2):i)*pitch
 }))
 const pads=[
  ...socket('CN6',10.87,41.86,8),...socket('CN8',10.87,64.72,6),
  ...socket('CN9',59.13,77.42,8,-2.54),...socket('CN5',59.13,55.58,10,-2.54),
  ...socket('CN7',3.25,31.7,38,2.54,true),...socket('CN10',64.21,31.7,38,2.54,true)
 ]
 const bounds=[-35,35,-41.25,41.25].map(z=>z*16/2.54)
 const coords=step=>pads.map(p=>({x:(p.x-35)*step/2.54,y:(p.y-41.25)*step/2.54}))
 function init(family,library,describe){
  for(const name of models){
   const crystal=name==='F103RB'?'PD':name==='F303RE'?'PF':'PH'
   const b11=name.startsWith('F4')?'NC':'PB11'
   const names=[
    'NC IOREF NRST 3V3 5V GND GND VIN',
    'PA0/A0 PA1/A1 PA4/A2 PB0/A3 PC1/A4 PC0/A5',
    'PA3/D0 PA2/D1 PA10/D2 PB3/D3 PB5/D4 PB4/D5 PB10/D6 PA8/D7',
    'PA9/D8 PC7/D9 PB6/D10 PA7/D11 PA6/D12 PA5/D13 GND AVDD/AREF PB9/D14 PB8/D15',
    'PC10 PC11 PC12 PD2 VDD E5V BOOT0 GND NC NC NC IOREF PA13 NRST PA14 3V3 PA15 5V GND GND PB7 GND PC13 VIN PC14 NC PC15 PA0 '+crystal+'0 PA1 '+crystal+'1 PA4 VBAT PB0 PC2 PC1 PC3 PC0',
    'PC9 PC8 PB8 PC6 PB9 PC5 AVDD U5V GND NC PA5 PA12 PA6 PA11 PA7 PB12 PB6 '+b11+' PC7 GND PA9 PB2 PA8 PB1 PB10 PB15 PB4 PB14 PB5 PB13 PB3 AGND PA10 PC4 PA2 NC PA3 NC'
   ]
   family('STM32 NUCLEO-'+name,'STM32','Nucleo-64 · MB1136',25,names.join(' '),3.3)
   const p=library.at(-1)
   if(p.pins.length!==pads.length)throw Error('MB1136 contacts')
   // Join the extension headers by copper, never by proximity or pin number.
   // Assumes standard IDD jumper and reference links installed. Keep U5V,
   // E5V, VIN and 5V independent (JP5 source selection is not simulated).
   const rails={AGND:'GND',AVDD:'3V3',VDD:'3V3',IOREF:'3V3'},buses=new Map()
   p.pins.forEach((sig,i)=>{
    const base=sig.split('/')[0]
    if(base==='NC')return
    const net=rails[base]||base
    if(!buses.has(net))buses.set(net,[])
    buses.get(net).push(p.connectorIds[i])
   })
   p.buses=Array.from(buses.values()).filter(x=>x.length>1)
   describe(p,'mb1136',['CN6','CN8','CN9','CN5','CN7','CN10'],'nucleo_'+name.toLowerCase(),
    'Arduino 与 Morpho 共 108 个触点。默认 A4/A5 为 PC1/PC0，D0/D1 到 MCU 断开，PA2/PA3 接 ST-LINK。采用默认 IDD 与 VREF 跳接，未模拟 JP5 切换。')
  }
 }
 return {init,pads,bounds,coords}
})()
