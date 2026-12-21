'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const colors=['#e84844','#f38a23','#f3c124','#1daf81','#1987e6','#8663d9','#354353'];
const icons={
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
${grad('base','#fdfdfc','#eeefef','#e4e6e6')}${grad('steel','#879198','#e8edf0','#a0abb0','#6f7a7f')}${grad('gold','#be742d','#ffd69a','#ffba6b','#b5672c','#8e481e')}
${grad('cell','#0c494a','#2c8481','#176663','#0c4f51','#092d31')}${grad('carbon','#292f36','#53595c','#242d33','#11181c')}
${grad('ceramic','#c9aa7b','#f7ddb2','#e6bf86','#d6a567','#a17545')}${grad('can','#214287','#4f8acf','#2e669f','#1c4277')}
<radialGradient id="shine" cx=".32" cy=".20" r=".83"><stop stop-color="#fff" stop-opacity=".78"/><stop offset=".48" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#390615" stop-opacity=".45"/></radialGradient>
<filter id="glow" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="10"/></filter>
<filter id="lift" x="-50%" y="-55%" width="200%" height="230%"><feDropShadow dx="0.5" dy="3" stdDeviation="2" flood-color="#152b3d" flood-opacity=".24"/></filter>
<filter id="shadow" x="-.3" y="-.3" width="1.6" height="1.7"><feDropShadow dx="1" dy="10" stdDeviation="10" flood-color="#293f48" flood-opacity=".18"/></filter>
<g id="socket">${rect(-4,-3.8,8,8,1.2,'#fff')}${rect(-4,-4.8,8,8,1.2,'#c8cccc')}${rect(-2.9,-3,5.8,5.8,.9,'#586166')}${rect(-2,-2.3,4,4,.5,'#3f454b')}</g>
</defs>`;
function breadboard(){
 let s=rect(120,69,560,344,15,'#b6bfc0','filter="url(#shadow)"')+rect(120,62,560,344,15,'url(#base)','stroke="#c4cdcc"');
 for(const y of [127,345])s+=rect(121,y,558,4,1,'#c7cfce')+rect(122,y+3,556,1,0,'white');
 s+=rect(122,224,556,23,3,'#fff')+rect(122,223,556,21,3,'#c8cecf')+rect(123,226,554,17,3,'#dce0e0');
 for(const y of [92,364]){
  s+=path(`M154 ${y-12}h492`,'#e45e51',1.7)+path(`M154 ${y+28}h492`,'#4c8ace',1.7);
  for(const x of [141,659])s+=label(x,y+4,'+',15,'#d95445')+label(x,y+21,'−',15,'#3d88c8');
 }
 for(let i=0;i<30;i++){
  const x=168+i*16;
  if(!i||(i+1)%5===0)for(let y of [140,340])s+=label(x,y,i+1,9,'#839097');
  for(let y of [92,108,148,164,180,196,212,260,276,292,308,324,364,380])s+=`<use href="#socket" x="${x}" y="${y}"/>`;
 }
 for(let x of [141,659])s+=repeat(10,i=>label(x,151+i*16+(i>4?32:0),'abcde fghij'.replace(' ','')[i],10,'#839097'));
 return s
}
function bands(v){
 const bank=['#242224','#723a28','#c83226','#ef7d16','#ecc127','#369461','#3463b4','#7b4087','#949797','#fff'];
 let m=Math.floor(Math.log10(v||1))-1,n=Math.round(v/10**m);
 return [bank[Math.floor(n/10)%10],bank[n%10],bank[m]||'#ae9244','#b9903c']
}
function developmentBoard(p){
 return p.pins.length>20&&/arduino|raspberry|esp32|esp8266|micro:bit|stm32|teensy/i.test(p.name)
}
function devArt(p){
 const n=Math.ceil(p.pins.length/2),w=n*16+10,l=-w/2;
 let s=rect(l,-74,w,148,8,'#094b58')+rect(l,-75,w,146,8,'#147988');
 for(const y of [-64,64]){
  s+=rect(l+6,y-7,w-12,14,2,'#183345');
  s+=repeat(n,i=>dot(l+13+16*i,y,4.8,'#e0af67')+dot(l+13+16*i,y,3,'#353739'))
 }
 for(let i=0;i<8;i++)s+=path(`M${-35+i*7} -50v${i*2+4}l9 9v16`,'#39959a',1.5);
 s+=rect(l-5,-45,48,47,4,'url(#steel)')+rect(l-7,-40,8,37,2,'#536273')+
 rect(l,21,42,25,4,'url(#carbon)')+rect(l,21,12,25,3,'#151e28')+
 dot(l+62,-34,10,'#bcd5cc')+dot(l+62,-34,7,'#f05b42')+rect(-29,-24,58,48,4,'url(#carbon)');
 for(let i=0;i<8;i++)for(let k of [-1,1])s+=rect(-25+i*6.7,k*26-3,3.8,6,1,'url(#steel)');
 s+=dot(-19,-14,2,'#bac8c9')+label(0,4,'MCU',11,'#cfdbd9')+label(0,47,p.name.slice(0,Math.max(12,Math.floor(w/11))),12,'#fff');
 for(let i=0;i<3;i++)s+=rect(-l-35,-41+15*i,15,6,1,i===0?'#ffe36a':'#bedbc4');
 return s
}
function bodyArt(p,live=false){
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
 case 'resistor':return lead+`<path d="M-30-5Q-28-13-17-10Q-10-7 0-8Q12-7 17-10Q28-13 30-5V5Q28 13 17 10Q10 7 0 8Q-12 7-17 10Q-28 13-30 5Z" fill="url(#ceramic)" stroke="#926a3b" stroke-width=".65"/>`+bands(p.value).map((v,i)=>rect([-23,-13,-3,17][i],i===0||i===3?-10:-8.5,5,i===0||i===3?20:17,1,v)).join('')+rect(-26,-7,52,3,2,'#ffffff45');
 case 'led':return path('M-16 0v-10l8-10v-10M16 0v-10l-8-10v-10','#7b8386',4)+path('M-16 0v-10l8-10M16 0v-10l-8-10','#c6cbca',2)+
 (live?dot(0,-33,36,c,'filter="url(#glow)" opacity=".64"'):'')+`<ellipse cy="-17" rx="21" ry="8" fill="${c}" stroke="#621923" stroke-opacity=".28"/><path d="M-18-18V-35a18 18 0 0 1 36 0V-18Q0-10-18-18Z" fill="${c}"/><path d="M-18-18V-35a18 18 0 0 1 36 0V-18Q0-10-18-18Z" fill="url(#shine)"/>`+path('M-11-30v-6q1-7 7-9','#ffffffa8',3)+(live?dot(0,-34,13,'#fff6bb','filter="url(#glow)"'):'')+path('M-17-17q16 7 33 0','#ffffff70',1.4);
 case 'battery':
 s=rect(-114,-42,228,89,10,'#151e23','filter="url(#lift)"')+rect(-112,-44,224,88,9,'#384246')+rect(-106,-40,212,80,6,'#141e21');
 for(let i=0;i<2;i++)s+=`<g transform="translate(0 ${i?19:-19})">`+rect(-101,-15,202,30,6,'url(#steel)')+rect(-97,-17,194,34,5,'url(#cell)')+rect(i?-97:59,-17,38,34,4,'url(#gold)')+rect(i?-61:57,-17,3,34,0,'#f3d69d')+label(i?-78:78,6,'+',19,'#ffebc5')+label(i?81:-81,6,'−',19,'#abd5c9')+label(i?9:-9,4,'AA   /   1.5 V',11,'#d7efe4','letter-spacing="2"')+'</g>';
 return s+rect(-80,-46,15,5,1,colors[0])+rect(65,-46,15,5,1,'#263441');
 case 'npn':case 'pnp':
  return repeat(3,i=>path('M'+(i-1)*10+' 3 L'+(i-1)*16+' 29','url(#steel)',4))+'<path d="M-23 5V-6A23 19 0 0 1 23-6V5Z" fill="url(#carbon)" stroke="#111c28"/>'+rect(-23,-6,46,16,2,'#303943')+label(0,5,p.type.toUpperCase(),9,'#ddd')
 case 'pot':return repeat(3,i=>rect((i-1)*16-2,4,4,25,1,'url(#steel)'))+rect(-28,-24,56,39,4,'#22548f')+dot(0,-5,17,'url(#steel)')+dot(0,-5,13,'#374350')+path('M0 -5V-16','#fff',2,'transform="rotate('+((p.tap??.5)*260-130)+' 0 -5)"')
 case 'ohmmeter':case 'voltmeter':case 'ammeter':return rect(-32,-28,64,48,5,'#273643','stroke="#d9a344" stroke-width="4"')+rect(-26,-21,52,25,2,'#c2d1bb')+label(0,-4,p.type==='voltmeter'?'DC V':p.type==='ammeter'?'DC A':'Ω',12,'#2b3831')+repeat(3,i=>dot((i-1)*16,13,4,i?'#e65739':'#080f1a'))
 case 'switch':return rect(-32,-5,64,10,3,'url(#steel)')+rect(-28,-19,56,42,5,'#202c32')+rect(-28,-22,56,41,5,'#4c565b')+rect(-23,-15,46,27,5,'#171f21')+rect(-20,-11,40,19,3,p.value?'#4bcb9c':'#344348')+rect(p.value?0:-22,-15,22,26,4,'url(#base)')+repeat(3,i=>rect((p.value?6:-16)+i*4,-10,1,16,1,'#aab4b3'));
 case 'diode':return lead+rect(-24,-10,48,20,4,'url(#carbon)')+rect(12,-10,6,20,0,'#ccc');
 case 'capacitor':return rect(-16,-2,32,4,2,'url(#steel)')+rect(-14,-17,28,34,5,'url(#can)')+rect(6,-17,5,34,1,'#c2d5ef')+label(-4,4,'C',12,'white');
 case 'inductor':return lead+repeat(7,i=>rect(-30+8*i,-14,10,28,5,'url(#gold)','stroke="#a76333"'));
 case 'ground':return path('M0 0v20m-15 0h30m-24 6h18m-12 6h6','#405458',3);
 case 'note':{
  const lines=[];let t='',len=0;
  for(const c of p.name){const a=c.codePointAt(0)>255?2:1;if(len+a>18){lines.push(t);t='';len=0}t+=c;len+=a}
  lines.push(t);
  return '<title>'+esc(p.name)+'</title>'+rect(-65,-26,130,52,4,'#ffe7a1')+lines.slice(0,3).map((s,i)=>label(0,4+(i-(Math.min(lines.length,3)-1)/2)*14,s+(i===2&&lines.length>3?'…':''),11,'#604925')).join('')
 }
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
 if(p.generator||p.scope)box='-88 -52 176 104'
 if(p.pins.length>12){let w=8*p.pins.length+34;box=developmentBoard(p)?`${-w/2} -87 ${w} 174`:`${-w/2} -45 ${w} 90`}
 return `<svg viewBox="${box}"><g filter="url(#lift)" transform="rotate(${hero&&p.type==='led'?-12:0})">${bodyArt(p)}</g></svg>`
}
function symbolArt(p){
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
 case 'ground':case 'note':return bodyArt(p);
 default:{
 const h=Math.ceil(p.pins.length/2)*20+12;
 return rect(-55,-h/2,110,h,3,'#fff','stroke="#233d51" stroke-width="2"')+localPins(p,'sch').map(({x,y},i)=>path(`M${x} ${y}h${x<0?15:-15}`,ink)+label(x<0?-32:32,y+3,p.pins[i].slice(0,7),10,ink)).join('')
 }
 }
}
function localPins(p,v){
 const actual=window.Formats?.pins(p,v);if(actual)return actual;
 const n=p.pins.length;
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
