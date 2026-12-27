'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const colors=['#e84844','#f38a23','#f3c124','#1daf81','#1987e6','#8663d9','#354353'];
const icons={
 marquee:'M3 7V3h4m4 0h2m4 0h4v4M3 11v2m0 4v4h4m4 0h2m8-10v2M15 15l2 7 1.6-3.4L22 17z',
 bend:'M3 5h13v14h5m-4-4 4 4-4 4M3 13V5m0 0 4 4M3 5h4',
 loopWire:'M3 6h12a5 5 0 0 1 0 10H4m4-4-4 4 4 4M2 4h4v4H2z',
 ruler15:'M2 6h20v12H2zM6 6v5m4-5v3m4-3v5m4-5v3',
 parts15:'M5 5h14v14H5zM8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3M19 8h3m-3 4h3m-3 4h3M9 9h6v6H9z',
 gear40:'M9.8 2.5h4.4l.6 2.6 2.1 1.2 2.5-.8 2.2 3.8-1.9 1.8v2.1l1.9 1.8-2.2 3.8-2.5-.8-2.1 1.2-.6 2.3H9.8l-.6-2.3L7.1 18l-2.5.8L2.4 15l1.9-1.8v-2.1L2.4 9.3l2.2-3.8 2.5.8 2.1-1.2zM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 1 1 6.8 0',
 tune15:'M3 5h4m4 0h10M3 12h10m4 0h4M3 19h4m4 0h10M7 3h4v4H7zM13 10h4v4h-4zM7 17h4v4H7z',
 lab15:'M8 2h8M10 2v7L4 19q-1 2 2 2h12q3 0 2-2L14 9V2M8 14h8M12 17h.1',
 sun10:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 scope10:'M2 4h20v14H2z M4 12h3l2-5 4 8 2-5 1 2h4 M8 21h8',
 tree10:'M4 20V4m0 3h5m-5 10h5M10 4h11v6H10zM10 14h11v6H10z',
 bb:'M3 6h18v12H3z M6 9h.5m3 0h.5m3 0h.5m3 0h.5M6 15h.5m3 0h.5m3 0h.5m3 0h.5',
 sch:'M2 12h4l2-5 4 10 4-10 2 5h4 M2 10v4m20-4v4',
 pcb:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M3 8h6v4h6v4h6M15 8h1M8 16h1',
 code:'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
 down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',save:'M4 3h13l4 4v14H3V3h1M8 3v6h8V3M7 21v-7h10v7',
 out:'M12 15V3m-5 5 5-5 5 5M4 13v7h16v-7',play:'M6 4l14 8-14 8z',stop:'M5 5h14v14H5z',
 select:'M4 3l16 9-7 2-3 7z',hand:'M8 12V5a1.6 1.6 0 1 1 3.2 0v6-8a1.6 1.6 0 1 1 3.2 0v8-6a1.6 1.6 0 1 1 3.2 0v7-4a1.6 1.6 0 1 1 3.2 0v6q0 7-7 7h-2q-3 0-5-3l-4-6q-.6-3 2-2z',
 wire:'M4 15v-3h16V9M4 15a3 3 0 1 0 .1 0M20 9a3 3 0 1 1 .1 0',
 pen:'M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4M5 15l4 4',
 note:'M4 3h16v12l-6 6H4zM14 21v-6h6M8 8h8M8 12h4',
 undo:'M3 10l5-5M3 10l5 5M3 10h11q7 0 7 8',redo:'M21 10l-5-5m5 5-5 5m5-5H10q-7 0-7 8',
 rotate:'M4 10a8 8 0 1 0 2-4L4 8m0-5v6h6M9 10h6v6H9z',
 copy:'M8 8h12v13H8zM4 16H3V3h12v1',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 plus:'M12 5v14M5 12h14',minus:'M5 12h14',close:'M5 5l14 14M19 5 5 19',
 fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 8h8v8H8z',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',panel:'M3 4h18v16H3zM15 4v16',
 folder:'M3 19V5h6l3 3h9v11zM3 12h18',box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M8 5l9 5',
 check:'M12 2l8 3v7q0 6-8 10-8-4-8-10V5zM8 12l3 3 5-6',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3v.1',
 star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',bolt:'M13 2 4 14h7l-1 8 10-13h-8z',
 grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
 edit:'M4 16 17 3l4 4L8 20l-5 1zM15 5l4 4',list:'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',
 image:'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M15 8h1',
};
function icon(k,s=18,fill=false){return `<svg class="icon" aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" fill="${fill?'currentColor':'none'}" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`}
function rect(x,y,w,h,r,c,extra=''){return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" ${extra}/>`}
function dot(x,y,r,c,a=''){return `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" ${a}/>`}
function label(x,y,t,s=11,c='#55616b',a=''){return `<text x="${x}" y="${y}" fill="${c}" font-size="${s}" text-anchor="middle" font-weight="550" font-family="Segoe UI,Microsoft YaHei,sans-serif" ${a}>${esc(t)}</text>`}
function path(d,c,w=2,a=''){return `<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" fill="none" ${a}/>`}
function grad(id,...cc){return `<linearGradient id="${id}" x2="0" y2="1">${cc.map((c,i)=>`<stop offset="${i/(cc.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`}
const defs=`<defs>
${grad('dmmBody','#4f606d','#313d48','#384652','#212e38')}${grad('dmmEdge','#394852','#1d2934','#10161e')}${grad('dmmGlass','#889884','#c4d1b8','#a5b99c')}${grad('dmmKnob','#69767f','#3d4951','#18232c')}
${grad('base','#f7f6f1','#eeece6','#e5e3dc')}
${grad('board15','#91918d','#b2b3b0','#ecece8','#a9aca9','#757b7d')}
${grad('well15','#2d2d2b','#625f59','#b9b7ad','#ecebe3')}
${grad('channel15','#858783','#babcb7','#d3d3cd','#c6c7c1','#b2b4b0')}
${grad('solder15','#18564b','#104339','#154a3e')}
<radialGradient id="jack15" cx=".33" cy=".26" r=".74"><stop stop-color="#ffffffb3"/><stop offset=".25" stop-color="#ffffff12"/><stop offset=".6" stop-color="#0304052b"/><stop offset="1" stop-color="#0009"/></radialGradient>${grad('steel','#879198','#e8edf0','#a0abb0','#6f7a7f')}${grad('gold','#be742d','#ffd69a','#ffba6b','#b5672c','#8e481e')}
${grad('cell','#0c494a','#2c8481','#176663','#0c4f51','#092d31')}${grad('carbon','#292f36','#53595c','#242d33','#11181c')}
${grad('ceramic','#c9aa7b','#f7ddb2','#e6bf86','#d6a567','#a17545')}${grad('can','#214287','#4f8acf','#2e669f','#1c4277')}
${grad('bands15','#09080799','#04020217','#fffcf762','#39120a11','#311a1277')}
<radialGradient id="lit15"><stop stop-color="#fff"/><stop offset=".28" stop-color="#fffde6" stop-opacity=".88"/><stop offset=".7" stop-color="#fff5df" stop-opacity=".31"/><stop offset="1" stop-color="#ffecd1" stop-opacity="0"/></radialGradient>
<radialGradient id="shine" cx=".32" cy=".20" r=".83"><stop stop-color="#fff" stop-opacity=".78"/><stop offset=".48" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#390615" stop-opacity=".45"/></radialGradient>
<filter id="glow" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="10"/></filter>
<filter id="lift" x="-50%" y="-55%" width="200%" height="230%"><feDropShadow dx="0.5" dy="3" stdDeviation="2" flood-color="#110e08" flood-opacity=".43"/></filter>
<filter id="shadow" x="-.3" y="-.3" width="1.6" height="1.7"><feDropShadow dx="1" dy="10" stdDeviation="10" flood-color="#030707" flood-opacity=".56"/></filter>
<g id="socket">
<rect x="-4.4" y="-4.4" width="8.8" height="9.3" rx="1.15" fill="#fffff9"/>
<rect x="-4.5" y="-4.7" width="9" height="9" rx="1" fill="url(#well15)"/>
<path d="M-4.1 -4.1L-2.4 -2.4V2.5L-4.1 4.1Z" fill="#87857e"/>
<rect x="-2.8" y="-2.8" width="5.6" height="5.6" rx=".65" fill="#222422"/>
<path d="M-2.1 1V-2H-1.2M2.1 1V-2H1.2" fill="none" stroke="#746a58" stroke-width=".78"/>
</g>
</defs>`;
// Nominal markings only. A simulated value need not have an exact axial colour code.
function rings15(v){
 const palette=['#242224','#723a28','#c83226','#ef7d16','#ecc127','#369461','#3463b4','#7b4087','#949797','#fff','#b9903c','#bec5cb']
 const names=['黑','棕','红','橙','黄','绿','蓝','紫','灰','白','金','银']
 if(!(v>0&&Number.isFinite(v)))return null
 for(const count of [2,3]){
  const exponent=Number(v.toExponential().split('e')[1])-count+1
  if(exponent< -2||exponent>9)continue
  const n=v/10**exponent
  if(Math.abs(n-Math.round(n))>1e-8||String(Math.round(n)).length!==count)continue
  const indices=[...String(Math.round(n)).split('').map(Number),exponent<0?9-exponent:exponent,10]
  return {colors:indices.map(i=>palette[i]),names:indices.map(i=>names[i]),exponent}
 }
 return null
}
function bands(v){return rings15(v)?.colors||[]}
function stripes15(v){
 const code=rings15(v)
 if(!code)return material15('rbare',100,24)
 const pos=code.colors.length===5?[-19,-11,-3,5]:[-19,-9,-1]
 return material15('rplain',100,24)+pos.map((x,i)=>{
  const h=i?7.65:9
  return rect(x-2,-h,4,h*2,.4,code.colors[i])+rect(x-2,-h,4,h*2,.4,'url(#bands15)')
 }).join('')
}
function developmentBoard(p){
 return p.pins.length>20&&/arduino|raspberry|esp32|esp8266|micro:bit|stm32|teensy/i.test(p.name)
}
// The same connector centres drive the brass contacts, SVG hit regions and wire endpoints.
function unoLayout39(p){
 if(!p||p.type!=='custom'||!['arduino_Uno_Rev3(fix)','arduino_Uno_Rev3','ArduinoUnoR3'].includes(p.moduleId)||typeof FzSeat39==='undefined')return null
 const spec=FzSeat39.heads.get(p.moduleId==='arduino_Uno_Rev3'?'arduino_Uno_Rev3(fix)':p.moduleId)
 if(!spec||p.connectorIds?.length!==p.pins.length||p.pins.length!==Object.keys(spec[2]).length)return null
 const coords=p.connectorIds.map(key=>spec[2][key.slice(9)])
 if(!coords.every(Array.isArray))return null
 if(p.foot39&&!coords.every(([x,y],i)=>Math.abs(x-p.foot39[i][0])<.01&&Math.abs(y-p.foot39[i][1])<.01))return null
 return coords.map(([x,y])=>({x,y}))
}
function socketArt39(x,y,i,post=false){
 const brass=post?'#be9247':'#9e804b'
 return '<g data-socket39="'+i+'" transform="translate('+x+' '+y+')">'+
 rect(-7.96,-8,15.92,16,1,'#0d1c23')+rect(-7.45,-7.55,14.9,14.6,1.5,'#2d3940','stroke="#536065" stroke-width=".55"')+
 rect(-5,-5,10,10,.9,'#11191f')+rect(-3.9,-3.9,7.8,7.8,.5,brass)+
 (post?rect(-2.8,-2.8,5.6,5.6,.3,'#f5d78a'):rect(-3.15,-3,6.3,6.5,.5,'#050a0e')+path('M-2.6 -3h5.2','#ebca89',.7))+'</g>'
}
function unoArt39(p,pts){
 const ink='#e6f4ed',silk='#bce5dd'
 const outline='M-207 -168H191L203 -156H214L234 -136V112L214 132V157L203 168H-207Z'
 let s='<g data-pcb39="uno"><path d="'+outline+'" transform="translate(0 3)" fill="#07292f"/><path d="'+outline+'" fill="#006575" stroke="#194449" stroke-width="1.6"/>'
 const pad=(x,y)=>dot(x,y,15,'#2a5258')+dot(x,y,13.6,'#c19d59')+dot(x,y,10.8,'#181f23','stroke="#f3d694" stroke-width="1.6"')
 for(const [x,y] of [[-112,-152],[-144,152],[203,-104],[203,89]])s+=pad(x,y)
 // Fan out to the actual header rows, including the digital header offset.
 for(const {x,y} of pts)if(Math.abs(y)>144){
  const dir=Math.sign(y),dx=x>68?-1:1
  s+=path('M'+x+' '+y+'v'+(-dir*32)+'l'+(dx*18)+' '+(-dir*18)+'v'+(-dir*30),'#4d9d9a',1.5,'opacity=".48"')
 }
 const component=(x,y,w,h,c)=>rect(x-w/2,y-h/2+1,w,h,1,'#123640')+rect(x-w/2,y-h/2,w,h,1,'url(#steel)')+rect(x-w*.31,y-h/2,w*.62,h,1,c)
 s+=rect(-237,-123,96,88,4,'#182d30')+rect(-237,-125,96,86,3,'url(#steel)','stroke="#52606a"')+
   rect(-237,-119,8,74,1,'#939da4')+path('M-232 -120v76','#ebeff0',2)+path('M-208 -108v52m5 -52v52','#646f7b',1)+
   rect(-229,45,90,65,4,'#182227','stroke="#607175"')+rect(-229,47,11,61,2,'#344048')+rect(-206,49,4,57,1,'#11171b')
 s+=rect(-199,-161,39,30,2,'url(#steel)')+dot(-180,-146,11,'#973837')+dot(-180,-148,8,'#e05343')+label(-178,-122,'RESET',7,ink)
 for(const y of [52,93])s+=dot(-112,y,18,'#102e34')+dot(-112,y-2,15,'url(#steel)')+path('M-124 '+(y-6)+'h24','#7c8a93',2)
 for(let i=0;i<7;i++)for(const sign of [-1,1])s+=rect(-99+i*7,-65+sign*25,4,13,1,'url(#steel)')+rect(-78+sign*25,-86+i*7,13,4,1,'url(#steel)')
 s+=rect(-100,-88,51,51,2,'url(#carbon)')+dot(-93,-81,2,'#899491')+label(-75,-60,'16U2',8,'#bbc2c5')
 s+=rect(-38,-89,23,49,11,'url(#steel)')+rect(-35,-86,17,42,8,'#8c969c')+label(-26,-63,'16.00',6,'#3f4e55','transform="rotate(-90 -26 -63)"')
 for(let i=0;i<5;i++)s+=component(-173+i*21,3,14,8,i%2?'#bc9b68':'#223038')
 for(let i=0;i<4;i++){
  const x=14+i*27
  s+=component(x,-77,16,9,i===3?'#a6c796':'#dfb55d')+label(x,-88,['RX','TX','L','ON'][i],7,ink)
 }
 s+=label(74,-22,'UNO   R3',24,ink,'letter-spacing="2"')+label(74,-6,'ATmega328P    /    5 V',9,silk)
 s+=rect(-46,27,233,76,3,'#152a2d')
 for(let i=0;i<14;i++)for(const y of [31,91])s+=rect(-37+i*16,y,7,10,1,'url(#steel)')
 s+=rect(-42,38,225,56,4,'url(#carbon)','stroke="#091619"')+dot(-31,83,3,'#717579')+path('M-41 59a7 7 0 0 1 0 14','#060d13',3)+label(69,68,'ATMEGA328P-PU',13,'#c2c9c6','letter-spacing="1.3"')
 s+=label(45,115,'POWER',8,ink)+label(162,115,'ANALOG IN',8,ink)+label(68,-110,'DIGITAL     /     PWM',8,ink)
 for(const [i,{x,y}] of pts.entries()){
  const post=Math.abs(y)<144
  s+=socketArt39(x,y,i,post)
  if(post)continue
  const t=p.pins[i].replace('N/C','NC').split(/[ /]/)[0].replace(/^D(\d+).*$/,'$1').replace(/reset/i,'RST').replace(/ioref/i,'REF').replace('reserved','NC').replace('AREF','AR').slice(0,3)
  const ty=y>0?131:-131
  s+=label(x,ty+2.6,t,7.2,ink,'transform="rotate(-90 '+x+' '+ty+')"')
 }
 return s+'</g>'
}
function devArt(p){
 const pts=localPins(p,'bb'),half=Math.max(74,...pts.map(t=>Math.abs(t.y)+10))
 const w=2*Math.max(96,...pts.map(t=>Math.abs(t.x)+13)),l=-w/2;
 let s=rect(l,-half,w,half*2,8,'#094b58')+rect(l,-half-1,w,half*2-2,8,'#147988')
 for(let i=0;i<8;i++)s+=path(`M${-35+i*7} -50v${i*2+4}l9 9v16`,'#39959a',1.5);
 s+=rect(l-5,-45,48,47,4,'url(#steel)')+rect(l-7,-40,8,37,2,'#536273')+
 rect(l,21,42,25,4,'url(#carbon)')+rect(l,21,12,25,3,'#151e28')+
 dot(l+62,-34,10,'#bcd5cc')+dot(l+62,-34,7,'#f05b42')+rect(-29,-24,58,48,4,'url(#carbon)');
 for(let i=0;i<8;i++)for(let k of [-1,1])s+=rect(-25+i*6.7,k*26-3,3.8,6,1,'url(#steel)');
 s+=dot(-19,-14,2,'#bac8c9')+label(0,4,'MCU',11,'#cfdbd9')+label(0,47,p.name.slice(0,Math.max(12,Math.floor(w/11))),12,'#fff');
 for(let i=0;i<3;i++)s+=rect(-l-35,-41+15*i,15,6,1,i===0?'#ffe36a':'#bedbc4');
 return s+pts.map(({x,y},i)=>socketArt39(x,y,i)).join('')
}
function material15(id,w,h,x=0,y=0){
 return `<use href="#part15-${id}" transform="translate(${x-w/2} ${y-h/2}) scale(${w} ${h})"/>`
}
function available15(name){
 return typeof document!=='undefined'&&document.getElementById('part15-'+name)
}
const traces15=new WeakMap()
function miniScope15(p){
 if(typeof computed==='undefined'||!computed||!computed.parts.some(t=>t.id===p.id&&t.scope))return null
 if(!traces15.has(computed))traces15.set(computed,new Map())
 const cache=traces15.get(computed)
 if(!cache.has(p.id)){
  let data=null
  const gen=computed.parts.find(q=>q.generator)?.generator
  if(gen&&computed.parts.length<=80){
   const n=i=>analysis.pinNet[p.id+':'+i]
   try{data=Signals.trace(computed,n(1),n(2),n(0),gen,2)}catch{}
  }
  cache.set(p.id,data)
 }
 return cache.get(p.id)
}
function instrument15(p){
 const gen=p.generator,lit=gen?'#6fe4c6':'#6dd5ef'
 let s=material15('scope',166,92)+rect(-68,-33,88,48,1,'#0a171f')
 for(let i=1;i<8;i++)s+=path('M'+(-68+i*11)+' -32v46','#234253',.55)
 for(let i=1;i<6;i++)s+=path('M-67 '+(-33+8*i)+'h86','#234253',.55)
 const waveData=gen?null:miniScope15(p)
 const span=gen?Math.max(1e-9,Math.abs(gen.offset)+gen.amplitude):waveData?Math.max(.001,...waveData.flatMap(row=>row.slice(1).map(Math.abs))):1
 const wave=ch=>Array.from({length:176},(_,i)=>{
  const v=gen?Signals.excitation(gen,i/(88*gen.hz)):waveData[Math.round(i*(waveData.length-1)/175)][ch]
  return (i?'L':'M')+(-67+i*.485)+' '+(-5-16*v/span)
 }).join('')
 if(gen||waveData)s+=path(wave(1),lit,1.1)
 if(waveData)s+=path(wave(2),'#ffbf42',1.1)
 if(!gen&&!waveData)s+=label(-24,-2,'—  —',8,'#87a2b0')
 s+=label(-24,-26,gen?unit(gen.hz,'Hz'):'CH 1    /    CH 2',5.7,lit)
 if(gen)for(const sign of [-1,1]){
  const d='M'+sign*52+' 36h'+sign*20+'V-44'
  s+=path(d,'#181b20',4)+path(d,sign<0?'#d64334':'#606e7a',2.5)
 }
 if(!gen)for(const x of [-52,0,52])s+=path('M'+x+' 37v7','#88939d',2.3)
 return s
}
function photopart15(p,live,top=false){
 const c=p.color||colors[0],t=p.type
 if(p.generator||p.scope)return instrument15(p)
 if(t==='battery'&&p.value===3&&!p.pulse)return material15('cells',232,96)
 if(t==='switch')return material15(p.value?'switch1':'switch0',68,40)
 if(t==='led'){
  const rgb=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16))
  const hue=s=>{
   const [r,g,b]=rgb(s)
   return Math.atan2(Math.sqrt(3)*(g-b),2*r-g-b)*180/Math.PI
  }
  let n=0,best=Infinity
  colors.forEach((s,i)=>{
   const score=Math.hypot(...rgb(c).map((a,j)=>a-rgb(s)[j]))
   if(score<best){best=score;n=i}
  })
  const tint=Number.isFinite(best)&&best>52?Math.round(hue(c)-hue(colors[n])):0
  if(top)return '<g style="filter:hue-rotate('+tint+'deg)">'+material15('lens'+n,24,24)+'</g>'+(live?dot(0,0,9,'url(#lit15)'):'')
  return (live?dot(0,-31,31,c,'opacity=".62" filter="url(#glow)"'):'')+'<g style="filter:hue-rotate('+tint+'deg)">'+material15('led'+n,44,58,0,-25)+'</g>'+
    (live?dot(0,-32,16,c,'filter="url(#glow)"')+dot(0,-33,13,'url(#lit15)'):'')
 }
 if(t==='resistor'){
  if(available15('r'+p.value))return material15('r'+p.value,100,24)
  return stripes15(p.value)
 }
 if(t==='diode')return material15('diode',100,24)
 if(t==='capacitor')return material15('cap',38,40)
 if(t==='inductor')return material15('coil',100,32)
 if(t==='npn'||t==='pnp')return material15('to92',50,64)+label(0,0,t.toUpperCase(),7.2,'#e1dfd7')
 if(t==='pot')return material15('trim',58,62)+path('M0 -12V10','#242424',3,'transform="rotate('+((p.tap??.5)*260-130)+' 0 -1)"')
 if(t==='custom'&&p.pins.length===8&&!p.opamp)return material15('dip8_4',70,72)+label(0,3,p.name.slice(0,10),9,'#d0d0c5')
 return ''
}
function bodyArt(p,live=false){
 const uno=unoLayout39(p)
 if(uno)return unoArt39(p,uno)
 if(p.docks39&&p.type==='led'&&p.pins.length===2){
  // Draw a top-view lens and bend the two leads to the exact header centres.
  const pins=localPins(p,'bb')
  const mx=(pins[0].x+pins[1].x)/2,my=(pins[0].y+pins[1].y)/2
  const dx=pins[1].x-pins[0].x,dy=pins[1].y-pins[0].y
  const arm=25/(Math.hypot(dx,dy)||1)*(dy<0||dy===0&&dx<0?-1:1)
  const cx=mx+dy*arm,cy=my-dx*arm
  const leads=pins.map(({x,y})=>{
   const d='M'+x+' '+y+'L'+(cx+(x-mx)*.56)+' '+(cy+(y-my)*.56)
   return path(d,'#131d24',3.7)+path(d,'#c6cdd2',2.4)+path(d,'#fff',.65)
  }).join('')
  return leads+'<g transform="translate('+cx+' '+cy+')">'+(available15('cells')?photopart15(p,live,true):dot(0,0,11,p.color||'#ad2424'))+'</g>'
 }
 if(p.adapter18)return Assembly18.art(p)
 if(p.smallCap19)return path('M-8 0H8','#b5b9be',3)+rect(-12,-6,24,12,5,'#89512a')+rect(-10,-5,20,9,4,'#bd783a')+path('M-7 -3H7','#e2ac71',1)
 if(!p.mcu14&&available15('cells')){
  const image=photopart15(p,live)
  if(image)return image
 }
 if(p.mcu14)return Controllers.art(p)
 if(p.type==='junction')return dot(0,0,5,'#1c8274')
 if(p.scope||p.generator){
  const gen=!!p.generator
  return rect(-80,-43,160,86,6,'#273543','filter="url(#lift)"')+rect(-77,-42,154,81,5,'#c0cbd2')+
   rect(-72,-35,95,59,3,'#1e2936')+rect(-68,-31,87,51,1,'#071623')+
   repeat(7,i=>path('M'+(-57+i*11)+' -31v51','#254052',.7))+repeat(4,i=>path('M-68 '+(-21+i*10)+'h87','#254052',.7))+
   path('M-67 -5q11-30 21 0t21 0t21 0t21 0','#46dfca',1.6)+
   (gen?'':path('M-67 2q11-21 21 0t21 0t21 0t21 0','#efb445',1.4))+
   label(49,-22,gen?'FUNC':'SCOPE',10,'#374656')+dot(50,0,15,'#576875')+dot(50,-1,12,'url(#steel)')+
   path('M50 -12v6','#334255',2)+repeat(3,i=>rect(31+i*14,21,10,6,1,i?'#687c8b':'#159384'))+
   label(-26,34,gen?unit(p.generator.hz,'Hz'):'CH1   /   CH2',10,'#253a50')
 }
 let c=p.color||colors[0],s='',lead=rect(-48,-2.6,96,5.2,2,'url(#steel)');
 switch(p.type){
 case 'resistor':return lead+`<path d="M-30-5Q-28-13-17-10Q-10-7 0-8Q12-7 17-10Q28-13 30-5V5Q28 13 17 10Q10 7 0 8Q-12 7-17 10Q-28 13-30 5Z" fill="url(#ceramic)" stroke="#926a3b" stroke-width=".65"/>`+bands(p.value).map((v,i)=>rect((bands(p.value).length===5?[-23,-14,-5,4,17]:[-23,-13,-3,17])[i],i===0||i===3?-10:-8.5,5,i===0||i===3?20:17,1,v)).join('')+rect(-26,-7,52,3,2,'#ffffff45');
 case 'led':return path('M-16 0v-10l8-10v-10M16 0v-10l-8-10v-10','#7b8386',4)+path('M-16 0v-10l8-10M16 0v-10l-8-10','#c6cbca',2)+
 (live?dot(0,-33,36,c,'filter="url(#glow)" opacity=".64"'):'')+`<ellipse cy="-17" rx="21" ry="8" fill="${c}" stroke="#621923" stroke-opacity=".28"/><path d="M-18-18V-35a18 18 0 0 1 36 0V-18Q0-10-18-18Z" fill="${c}"/><path d="M-18-18V-35a18 18 0 0 1 36 0V-18Q0-10-18-18Z" fill="url(#shine)"/>`+path('M-11-30v-6q1-7 7-9','#ffffffa8',3)+(live?dot(0,-34,13,'#fff6bb','filter="url(#glow)"'):'')+path('M-17-17q16 7 33 0','#ffffff70',1.4)+path('M18 -24v8','#621923aa',2.4);
 case 'battery':
 s=rect(-114,-42,228,89,10,'#151e23','filter="url(#lift)"')+rect(-112,-44,224,88,9,'#384246')+rect(-106,-40,212,80,6,'#141e21');
 if(p.value!==3||p.pulse){
  s+=rect(-102,-35,204,68,5,'url(#carbon)')+rect(-61,-24,122,43,4,'#11242a','stroke="#5a6d75"')+
   label(0,4,p.pulse?'PULSE':unit(p.value,'V'),21,'#b6e2cd')+label(0,29,'DC   /   OUTPUT',7,'#bbc8cf')
  for(const side of [-1,1])s+=dot(side*82,-5,14,'#12181b')+dot(side*82,-5,11,side<0?'#b13c34':'#2d414b')+
    label(side*82,0,side<0?'+':'−',16,'#fff')+repeat(5,j=>rect(side*82-11,15+3*j,22,1,0,'#10161a'))
 }else for(let i=0;i<2;i++)s+=`<g transform="translate(0 ${i?-19:19})">`+rect(-101,-15,202,30,6,'url(#steel)')+rect(-97,-17,194,34,5,'url(#cell)')+rect(i?-97:59,-17,38,34,4,'url(#gold)')+rect(i?-61:57,-17,3,34,0,'#f3d69d')+label(i?-78:78,6,'+',19,'#ffebc5')+label(i?81:-81,6,'−',19,'#abd5c9')+label(i?9:-9,4,'AA   /   1.5 V',11,'#d7efe4','letter-spacing="2"')+'</g>';
 return s+rect(-80,-46,15,5,1,colors[0])+rect(65,-46,15,5,1,'#263441');
 case 'npn':case 'pnp':
  return repeat(3,i=>path('M'+(i-1)*10+' 3 L'+(i-1)*16+' 29','url(#steel)',4))+'<path d="M-23 5V-6A23 19 0 0 1 23-6V5Z" fill="url(#carbon)" stroke="#111c28"/>'+rect(-23,-6,46,16,2,'#303943')+label(0,5,p.type.toUpperCase(),9,'#ddd')
 case 'pot':return repeat(3,i=>rect((i-1)*16-2,4,4,25,1,'url(#steel)'))+rect(-28,-24,56,39,4,'#22548f')+dot(0,-5,17,'url(#steel)')+dot(0,-5,13,'#374350')+path('M0 -5V-16','#fff',2,'transform="rotate('+((p.tap??.5)*260-130)+' 0 -5)"')
 case 'ohmmeter':case 'voltmeter':case 'ammeter':return Meter.art(p)
 case 'switch':return rect(-32,-5,64,10,3,'url(#steel)')+rect(-28,-19,56,42,5,'#202c32')+rect(-28,-22,56,41,5,'#4c565b')+rect(-23,-15,46,27,5,'#171f21')+rect(-20,-11,40,19,3,p.value?'#4bcb9c':'#344348')+rect(p.value?0:-22,-15,22,26,4,'url(#base)')+repeat(3,i=>rect((p.value?6:-16)+i*4,-10,1,16,1,'#aab4b3'));
 case 'diode':return lead+rect(-24,-10,48,20,4,'url(#carbon)')+rect(12,-10,6,20,0,'#ccc');
 case 'capacitor':return rect(-16,-2,32,4,2,'url(#steel)')+rect(-14,-17,28,34,5,'url(#can)')+rect(6,-17,5,34,1,'#c2d5ef')+label(-4,4,'C',12,'white');
 case 'inductor':return lead+repeat(7,i=>rect(-30+8*i,-14,10,28,5,'url(#gold)','stroke="#a76333"'));
 case 'ground':return path('M0 0v20m-15 0h30m-24 6h18m-12 6h6','#182832',5)+path('M0 0v20m-15 0h30m-24 6h18m-12 6h6','#c1d9dd',2.7);
 case 'note':return Lettering.art(p)
 default:{
 if(developmentBoard(p))return devArt(p);
 const count=Math.ceil(p.pins.length/2),w=Math.max(38,(count-1)*16+14);
 s=rect(-w/2,-24,w,48,4,'url(#carbon)')+dot(-w/2+7,15,2.5,'#778185')+label(0,3,p.name.slice(0,Math.max(3,Math.floor(w/11))),11,'#eee');
 return repeat(p.pins.length,i=>rect((i<count?i:p.pins.length-1-i)*16-(count-1)*8,i<count?20:-32,6,12,1,'url(#steel)'))+s
 }
 }
}
function preview(p,hero=false){
 let box=({battery:'-128 -62 256 124',led:'-48 -64 96 76',switch:'-49 -35 98 70',capacitor:'-43 -33 86 66',ground:'-45 -14 90 60'})[p.type]||'-60 -37 120 74';
 if(p.pins.length===8&&p.type==='custom')box='-44 -44 88 88'
 if(Meter.test(p))box='-80 -119 160 238'
 if(p.generator||p.scope)box='-88 -52 176 104'
 if(p.pins.length>12){let w=8*p.pins.length+34;box=developmentBoard(p)?`${-w/2} -87 ${w} 174`:`${-w/2} -45 ${w} 90`}
 if(p.mcu14){
  const [l,r,t,b]=Controllers.bounds(p),extra=Controllers.kit(p)?.kind==='esp'?48:14
  box=[l-extra,t-8,r-l+extra+18,b-t+16].join(' ')
 }
 if(unoLayout39(p))box='-245 -177 491 355'
 return `<svg viewBox="${box}"><g filter="url(#lift)" transform="rotate(${hero&&p.type==='led'?-12:0})">${bodyArt(p)}</g></svg>`
}
function symbolArt(p){
 if(p.mcu14){
  const h=p.pins.length*5+2
  return rect(-58,-h,116,h*2,2,'#f9fcfd','stroke="#233d51" stroke-width="2"')+localPins(p,'sch').map(({x,y},i)=>{
   const n=p.pins[i],num=Controllers.port(p,i)
   return path('M'+x+' '+y+'H'+Math.sign(x)*58,'#223b4a',1.6)+label(x*.956,y-3,num,num.length>3?5.8:7,'#4d6674')+
    label(x<0?-30:30,y+3,n,Math.min(10,80/n.length),/^(GND|D?VSS|D?VCC|VDD|3V3|5V)$/.test(n)?'#ae4333':'#233d51')
  }).join('')
 }
 if(p.type==='junction')return dot(0,0,5,'#156b64')
 if(p.opamp)return path('M-38 -43L40 0L-38 43ZM-70 -20H-38M-70 20H-38M40 0H70M-10 -27V-52M-10 27V52','#233d51',2)+label(-26,-16,'+',14,'#233d51')+label(-26,24,'−',14,'#233d51')+label(1,-41,'V+',10,'#233d51')+label(1,46,'V−',10,'#233d51')
 if(p.generator)return path('M-40 0H-17M17 0H40','#233d51')+dot(0,0,17,'white','stroke="#233d51" stroke-width="2"')+path('M-12 0Q-6 -17 0 0T12 0','#064e83',2)+label(-24,-8,'+',13,'#233d51')
 if(p.scope)return rect(-54,-44,108,88,4,'#20364b')+rect(-15,-32,58,64,2,'#071824')+
  path('M-10 -10q6-18 12 0t12 0t12 0t12 0','#51dfcf',2)+path('M-10 10q6-12 12 0t12 0t12 0t12 0','#ffbf56',2)+
  localPins(p,'sch').map(({x,y},i)=>path('M'+x+' '+y+'h16','#233d51')+label(-35,y+4,p.pins[i].slice(0,4),11,['#dae6f1','#51dfcf','#ffbf56'][i])).join('')
 const ink='#233d51',wire=path('M-40 0h21M19 0h21',ink);
 switch(p.type){
 case 'npn':case 'pnp':return dot(0,0,27,'#fff','stroke="'+ink+'"')+path('M-40 0H-8M-8 -15V15M-8 -8L13 -22V-40M-8 8L13 22V40',ink)+path(p.type==='npn'?'M4 21L13 22L9 13':'M4 8L-5 10L-1 19',ink,2.6)
 case 'pot':return path('M-40 0H-20l4-9 6 18 6-18 6 18 6-18 6 18 6-9H40M0 -36V-9L-5 -15M0 -9L5 -15',ink)
 case 'voltmeter':case 'ammeter':case 'ohmmeter':{
  const tag=({voltmeter:'V',ammeter:'A',ohmmeter:'Ω'})[p.type]
  return path('M-40 0H-16M16 0H40',ink,1.7)+dot(0,0,16,'white','stroke="'+ink+'" stroke-width="2"')+label(0,5,tag,15,ink)+label(-26,-6,'−',12,ink)+label(26,-6,'+',12,ink)
 }
 case 'current':return path('M-40 0H-17M17 0H40',ink)+dot(0,0,17,'none','stroke="'+ink+'" stroke-width="2"')+path('M-10 0H10L4 -5M10 0L4 5',ink)
 case 'resistor':return wire+path('M-19 0l4-9 6 18 6-18 6 18 6-18 6 18 4-9',ink);
 case 'led':case 'diode':return wire+`<path d="M-19 0H19M-12-12v24L12 0ZM12-13v26" fill="${p.type==='led'?p.color:ink}" stroke="${ink}" stroke-width="2"/>`+(p.type==='led'?path('M0-16l10-10h-5m5 0v5M12-16l10-10h-5m5 0v5',ink,1.6):'');
 case 'battery':return wire+path('M-19 0h12m0-18v36M7-9V9M7 0h12',ink,2.8)+label(-20,-10,'+',15,ink);
 case 'inductor':return wire+path('M-19 0q5-20 10 0q5-20 10 0q5-20 10 0q4-20 8 0',ink);
 case 'capacitor':return wire+path('M-19 0h12m0-14v28M7-14v28M7 0h12',ink,2.6);
 case 'switch':return wire+path('M-19 0L19 '+(p.value?'0':'-17'),ink)+dot(-19,0,3,ink)+dot(19,0,3,ink);
 case 'ground':return path('M0 0v20m-15 0h30m-24 6h18m-12 6h6',ink,2.5);case 'note':return bodyArt(p);
 default:{
 const h=Math.ceil(p.pins.length/2)*20+12;
 return rect(-55,-h/2,110,h,3,'#fff','stroke="#233d51" stroke-width="2"')+localPins(p,'sch').map(({x,y},i)=>path(`M${x} ${y}h${x<0?15:-15}`,ink)+label(x<0?-32:32,y+3,p.pins[i].slice(0,7),10,ink)).join('')
 }
 }
}
function localPins(p,v){
 if(v==='bb'&&!p.foot39){const uno=unoLayout39(p);if(uno)return uno}
 if(v==='bb'&&p.foot39)return p.foot39.map(([x,y])=>({x,y}))
 if(p.adapter18&&v!=='sch')return Assembly18.pins(p,v)
 if(v==='bb'&&p.smallCap19)return [{x:-8,y:0},{x:8,y:0}]
 if(v==='bb'&&p.flex37)return [-1,1].map(s=>({x:s*p.flex37[0]/2,y:s*p.flex37[1]/2}))
 if(v==='bb'&&p.span17)return [-1,1].map(s=>({x:s*p.span17*8,y:0}))
 if(p.mcu14&&v!=='sch')return Controllers.pins(p,v)
 const actual=window.Formats?.pins(p,v);if(actual)return actual;
 const n=p.pins.length;
 if(v==='bb'&&Meter.test(p))return [-40,0,40].map(x=>({x,y:82}))
 if(['npn','pnp','pot','voltmeter','ammeter','ohmmeter'].includes(p.type)&&v!=='sch'){
   const d=v==='bb'?16:10;return [-d,0,d].map(x=>({x,y:v==='bb'?29:0}))
 }
 if(v==='sch'&&['npn','pnp'].includes(p.type))return [{x:13,y:40},{x:-40,y:0},{x:13,y:-40}]
 if(v==='sch'&&['voltmeter','ammeter','ohmmeter'].includes(p.type)){
  const probes=[{x:40,y:0},{x:0,y:26}]
  return [{x:-40,y:0},...(p.type==='ammeter'?probes.reverse():probes)]
 }
 if(v==='sch'&&p.type==='pot')return [{x:-40,y:0},{x:0,y:-36},{x:40,y:0}]
 if(p.opamp&&v==='sch')return [{x:-70,y:-20},{x:-70,y:20},{x:-10,y:52},{x:-10,y:-52},{x:70,y:0}]
 if(p.scope&&v==='sch')return [25,-25,0].map(y=>({x:-70,y}))
 if(p.scope&&v==='bb')return [-52,0,52].map(x=>({x,y:44}))
 if(n===1)return [{x:0,y:0}];
 if(n===2&&p.type!=='custom'){
  const d=v==='bb'?({battery:72,led:16,capacitor:16,switch:32}[p.type]||48):v==='sch'?40:({led:5,capacitor:5,switch:10,battery:10}[p.type]||20),y=v==='bb'&&p.type==='battery'?-44:0;
  return [{x:-d,y},{x:d,y}]
 }
 const a=Math.ceil(n/2);
 return p.pins.map((_,i)=>{
  let j=i<a?i:n-i-1,t=i<a?1:-1;
  return v==='bb'?{x:(2*j-a+1)*8,y:(developmentBoard(p)?64:32)*t}:v==='sch'?{x:-70*t,y:(2*j-a+1)*10}:{x:(2*j-a+1)*5,y:15*t}
 })
}
function pinPositions(pr,v){
 const result={};
 for(const p of pr.parts){
  let {x,y,r}=p[v],c=Math.round(Math.cos(r*Math.PI/180)),s=Math.round(Math.sin(r*Math.PI/180));
  localPins(p,v).forEach((b,i)=>{result[p.id+':'+i]={x:x+b.x*c-b.y*s,y:y+b.x*s+b.y*c}})
 }
 return result
}
window.pinPositions=pinPositions;
