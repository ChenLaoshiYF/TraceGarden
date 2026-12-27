// Parametric top-view artwork. The sockets use the same local coordinates as pinPositions().
const BoardArt40=(()=>{
 'use strict'
 const metal='url(#steel)',carbon='url(#carbon)',edge='stroke="#0b1822" stroke-width=".8"'
 const group=(x,y,a,s)=>'<g transform="translate('+x+' '+y+') rotate('+a+')">'+s+'</g>'
 function chip(x,y,r,n,type,ink='#bac3c5'){
  let g=rect(-r,-r,2*r,2*r,2,carbon,edge)+dot(-r+4,-r+4,1.3,'#717574')
  for(let side=0;side<4;side++){
   let pins=''
   const gap=(2*r-4)/n
   for(let i=0;i<n;i++)pins+=rect(-r+2+i*gap,-r-3.1,gap*.64,3.5,.25,metal)
   g+=group(0,0,side*90,pins)
  }
  return group(x,y,0,g+label(0,1.8,type,Math.min(6.6,r*2.5/(type.length||1)),ink))
 }
 function smd(x,y,c,r=0,w=9){
  return group(x,y,r,rect(-w/2,-2.4,w,4.8,.6,metal)+rect(-w*.3,-2.65,w*.6,5.3,.6,c,'stroke="#151e245e" stroke-width=".6"'))
 }
 function usb(x,y,dir=1,c=false){
  const w=c?35:32,h=c?24:22
  let g=''
  for(let i=-2;i<=2;i++)g+=rect(-w/2-7,i*3-1,9,1.7,.15,metal)
  g+=rect(-w/2-1,-h/2-1,w+1,h+2,2,'#18232c')+rect(-w/2,-h/2,w,h,2,metal,edge)
  for(const i of [-1,1])g+=rect(-7,i*6-1.8,8,3.6,1.2,'#4d5354')+path('M-6 '+(i*6)+'h6','#889092',1.5)
  g+=rect(w/2-5,-h/2-1.1,6,h+2.2,2,'#bcc2c6',edge)+rect(w/2-1,-h/2+1.5,2,h-3,1,'#233040')
  return group(x,y,dir<0?180:0,g)
 }
 function key(x,y,text,ink,side=1){
  return group(x,y,0,rect(-10,-9,20,18,2,'#0b141a')+rect(-9,-8,18,15,1.4,metal)+dot(.5,.3,6.6,'#0f1317')+
   dot(0,-1,5.8,'#34383d')+path('M-4 -4Q0 -8 4 -4','#535860',1.25)+label(0,side>0?16:-11,text,5.7,ink))
 }
 function xtal(x,y){
  return group(x,y,0,rect(-17,-7,34,14,6,'#343633')+rect(-16,-7,32,13,6,metal)+rect(-14,-5,28,9,5,'#9fa5a8')+path('M-9 -3h18','#e1e0db',.7))
 }
 function shield(x,y,w,title,ink){
  let out=rect(x-2,y-2,w+4,86,2,'#142026')
  for(let i=0;i<13;i++)for(const sign of [1,-1])
   out+=rect(x+i*(w-3)/12,y+41+sign*43-2,3.4,5,.4,metal)
  out+=rect(x,y,w,82,3,metal,edge)+rect(x+2,y+2,w-4,78,2,'#b9bcb9','stroke="#e5e7e4" stroke-width=".8"')
  const mid=x+w/2
  out+=label(mid,y+31,title,Math.min(11,(w-8)*1.52/title.length),'#414748')+
   label(mid,y+44,'RF MODULE',6.7,'#50595b')+path('M'+(x+8)+' '+(y+55)+'h'+(w-16),'#8a8d88',.8)
  for(const dx of [-1,1])out+=dot(mid+dx*(w/2-9),y+9,1.85,'#9ea19d','stroke="#c5c9c3" stroke-width=".75"')
  out+=path('M'+(mid-9)+' '+(y+65)+'h18m-14 3h10m-7 3h4m-2 -12v6','#626968',1.25)
  return out
 }
 function stm(p,kind,l,r,ink){
  const blue=kind==='blue',nuc=kind==='nucleo',name=Controllers.library.find(d=>d.moduleId===p.moduleId).name
  let g=usb(l+13,0,-1,kind==='black')
  if(nuc){
   const code=name.split('-').at(-1)
   g+=chip(l+75,-3,15,8,'ST-LINK')+chip(r-100,0,21,8,code)
   g+=key(r-19,0,'RST',ink)+label(r-99,-27,'NUCLEO-'+code,7.5,ink)
   for(let i=0;i<5;i++)g+=smd(l+46+13*i,24,i===0?'#de9177':'#b4a58c')
   for(let i=0;i<3;i++)g+=smd(r-44,10*i-10,['#6da47e','#a7b49b','#dacea9'][i])
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)g+=smd(-12+i*10,j*10,'#474e53',90,7)
   g+=label(l+60,-29,'ST-LINK',6.8,ink)+label(r-44,-20,'LD',5.7,ink)
   return g
  }
  const core=name.split(' ')[0].replace('STM32','')
  g+=group(7,0,45,chip(0,0,22,12,core))
  g+=label(81,29,blue?'Blue Pill':'',6.7,ink)
  for(let i=-2;i<=2;i++)g+=smd(-44,11*i,i%2?'#b6a17b':'#323839',0,10)
  for(let i=0;i<4;i++)g+=smd(48,12*i-17,i%2?'#c5b68c':'#2c3135')
  if(blue){
   for(let j=-1;j<=1;j++){
    const x=-111+j*15
    g+=rect(x-7,-24,14,28,1,carbon)
    for(const i of [-1,0])g+=rect(x-3,-20+(i+1)*14,5.3,5.3,.45,'#d7ac50')
   }
   g+=rect(-105,-25,30,30,1.8,'#deb039',edge)+path('M-100 -21v22 M-85 -21v22','#ffe686',1.6)
   g+=key(-87,21,'RST',ink,-1)+xtal(81,-1)
  }else{
   g+=key(-106,-10,'BOOT',ink,-1)+key(-78,-10,'RST',ink,-1)+key(98,9,'KEY',ink)
   g+=xtal(83,-18)+smd(-92,19,'#e2c58b')
  }
  for(let j=0;j<4;j++)g+=rect(r-14,j*13-23.5,13,10,1,carbon)+rect(r-10,j*13-20,6,4,.5,metal)
  for(let j=0;j<2;j++)g+=smd(124,j*15-8,j?'#98b668':'#cc835a')
  return g
 }
 function esp(p,spec,l,r,ink){
  const name=Controllers.library.find(d=>d.moduleId===p.moduleId).name
  const code=name.match(/^ESP32(?:-[SHC]\d+)?/)[0]
  const compact=spec.board==='esp32-pico-devkitm-2'
  const dual=spec.extra[1]>20,micro=/-S[23]|-C3|DevKitC V4/.test(name)
  const modWidth=r-l>298?111:85,x=l+modWidth+12,button=r-(dual?66:22),bridge=button-(dual?48:57)
  if(compact){
   return group(l+38,0,90,shield(-34,-41,68,'PICO',ink))+
    rect(l-31,-39,32,78,1,'#213034',edge)+usb(r-14,0)+chip(r-85,-8,14,7,'UART')+
    key(-27,26,'EN',ink,-1)+key(34,26,'BOOT',ink,-1)+
    label(8,-30,'ESP32-PICO-MINI-02',6.7,ink)+smd(85,21,'#92ad86')+
    smd(-24,-16,'#baaf98',90)+smd(-11,-16,'#d1b883',90)
  }
  let g=shield(l+4,-41,modWidth,code,ink)
  const ext=/DOIT|DevKitM|Saola|DevKitC V4|ESP32-C(?:5|6)/.test(name)
  if(ext){
   let trace='M'+(l+1)+' -30h-29v10'
   for(let j=0;j<3;j++)trace+='h19v9h-19v9'
   g+=rect(l-36,-42,38,84,1,'#233533',edge)+path(trace,'#998876',2.5)+path('M'+(l-31)+' -36v72','#516352',1)
  }
  g+=chip(bridge,2,16,7,'UART')+label((l+r)/2,48,name,7.4,ink)
  g+=rect(x,-17,20,32,1,metal)+rect(x+4,-18,17,34,1,carbon)+label(x+12,1,'3V3',5.5,ink)
  for(let j=-1;j<=1;j++){
   for(let i=0;i<Math.max(2,Math.floor((button-42-x)/12));i++){
    g+=smd(x+i*12,j===0?-36:29+j*5,(i+j)%3?'#bba27c':'#404847',j===0?90:0,8)
   }
  }
  g+=smd(bridge+29,8,'#88ac91',90,11)+smd(bridge+29,-8,'#ddb079',90,11)
  if(dual){
   for(const dir of [-1,1]){
    g+=usb(r-14,dir*32,1,!micro)+key(button,dir*28,dir<0?'RST':'BOOT',ink,-dir)
    g+=label(r-19,dir*50+2,dir<0?'USB':'UART',6.3,ink)
   }
  }else g+=usb(r-14,0)+key(button,32,'BOOT',ink,-1)+key(button,-32,'RST',ink)
  return g
 }
 function morpho(p,pts,box){
  const [l,r,t,b]=box,ink='#38444b',silk='#839197'
  const name=Controllers.library.find(d=>d.moduleId===p.moduleId).name.slice(6)
  let g='<g data-module40="mb1136">'+
   rect(l,t,r-l,b-t,10,'#e5e7df','stroke="#5b6768" stroke-width="1.5"')+
   rect(l+1,t+1,r-l-2,b-t-6,9,'#f4f5ef','stroke="#fff" stroke-width="1"')
  // Separation slots between debugger and target board.
  for(const x of [-207,-104,10,115])g+=rect(x,-107,92,5,2.5,'#66726f')
  for(const [x,y] of [[-151,-76],[152,-76],[55,246]])
   g+=dot(x,y,11.5,'#c4c9be')+dot(x,y,9.1,'#4b5251')+dot(x,y+1.1,8.3,'#6d7575')
  for(let j=0;j<9;j++){
   const sign=j%2?1:-1,dy=30+j*17
   g+=path('M'+sign*132+' '+dy+'h'+(-sign*18)+'l'+(-sign*32)+' '+(j>3?'-':'')+'32h'+(-sign*38),'#b9cebc',1.25)
  }
  function tag(x,y,s){return label(x,y,s,7.6,ink)}
  function block(x,y,w,h){return rect(x,y,w,h,2,carbon,'stroke="#0c1519" stroke-width=".8"')}
  function header(x,y,n,m){
   let s=block(x-7,y-7,n*14,m*14)
   for(let i=0;i<n;i++)for(let j=0;j<m;j++)s+=rect(x+i*14-2.7,y+j*14-2.7,5.4,5.4,.3,metal)
   return s
  }
  g+=group(75,t+17,-90,usb(0,0,1,false))+chip(-1,-166,28,12,'ST-LINK')+
   header(-144,-199,1,6)+header(-79,-245,1,4)+header(-200,-239,1,2)+xtal(-96,-144)+
   tag(-141,-214,'SWD')+tag(-145,-111,'CN4')+tag(-199,-249,'CN12')+tag(-57,-222,'CN2')+
   tag(122,-243,'USB')+tag(175,-230,'LD1')+tag(108,-119,'ST-LINK / V2-1')
  for(let j=0;j<5;j++)g+=smd(-113,-202+j*13,'#37383c',90,9)+smd(56+13*j,-201,'#454d51')
  g+=chip(86,-160,14,4,'USB')+smd(176,-213,'#8aab61',0,13)
  for(let j=0;j<3;j++)g+=smd(125+j*16,-140,'#bba682',90,10)
  for(const side of [-1,1]){
   const x=side*51
   g+=rect(x-19,-94,38,38,2,metal,edge)+dot(x,-75,14,'#303437')+
    dot(x,-76,12,side<0?'#2867a4':'#222831')+dot(x-2,-81,5.3,side<0?'#4083b8':'#39404b')+
    tag(x,-43,side<0?'B1 USER':'B2 RESET')
  }
  g+=tag(-181,-74,'MB1136')+tag(-152,-14,'CN6')+tag(-151,135,'CN8')+
   tag(151,-68,'CN5')+tag(151,108,'CN9')+tag(-192,247,'CN7')+tag(192,247,'CN10')
  g+=chip(-17,108,34,16,name.slice(7))+xtal(-20,202)+
   label(0,35,name,10.3,ink)+label(0,49,'STM32  •  64',7.2,silk)+
   label(-52,242,'NUCLEO',12,'#657a80')+header(51,-34,3,1)+tag(64,-18,'JP5')+
   header(-43,-29,1,2)+tag(-65,-24,'JP6')+header(-51,163,5,1)
  g+=rect(-123,-34,22,32,1,metal)+rect(-120,-29,25,22,1,carbon)+tag(-108,10,'3V3')
  for(const [x,y,c,n] of [[-63,4,'#d74232','LD3'],[87,-3,'#52a982','LD2']])
   g+=smd(x,y,c,0,14)+tag(x,y+13,n)
  for(let j=0;j<6;j++)g+=smd(-80,75+12*j,j%2?'#b9a888':'#444c51',0,8)+smd(59+j%2*14,73+12*j,'#b9a888',90)
  for(let i=0;i<pts.length;i++){
   const {x,y}=pts[i],{ref,num}=Nucleo64.pads[i],outer=i>=32
   const text=p.pins[i].split('/').at(-1),dir=x<0?1:-1
   g+='<g data-socket39="'+i+'" transform="translate('+x+' '+y+')">'
   g+=outer?(num===1?rect(-6,-6,12,12,1,'#bb9b52'):dot(0,0,5.8,'#b6a36a'))+dot(0,0,4.7,'#354045')+rect(-2.7,-2.7,5.4,5.4,.33,metal):
    block(-6.7,-8,13.4,16)+dot(0,0,4.2,'#ab965e')+rect(-3,-3,6,6,.5,'#070b10')
   if(!outer)g+=label(dir*21,2.5,text,text.length>4?6:7,/^(3V3|5V|VIN)$/.test(text)?'#8e342a':ink)
   else if((num===1||num===2||num>=37)&&ref)g+=label(0,num<=2?-9:13,num,5.5,ink)
   g+='</g>'
  }
  return g+'</g>'
 }
 function draw(p,pts,spec,box){
  if(spec.kind==='mb1136')return morpho(p,pts,box)
  const [l,r,t,b]=box,kind=spec.kind,st=kind!=='esp',nuc=kind==='nucleo'
  const ink=nuc?'#252d33':'#f3f4ec',paint=({blue:'#17558d',black:'#26292c',nucleo:'#ebeee7',esp:'#20272b'})[kind]
  const board=rect(l,t+1,r-l,b-t,4,'#0c151a',edge)+rect(l,t,r-l,b-t-2,4,paint,'stroke="#465459" stroke-width=".75"')
  let g='<g data-module40="'+kind+'">'+board
  for(let i=0;i<pts.length;i++){
   const {x,y}=pts[i],sign=y>0?-1:1
   g+=path('M'+x+' '+y+'v'+sign*(16+3*(i%4))+'l'+(x<0?9:-9)+' '+sign*9+'v'+sign*6,nuc?'#31463713':'#80c2ca1e',1.1)
  }
  g+=st?stm(p,kind,l,r,ink):esp(p,spec,l,r,ink)
  for(let i=0;i<pts.length;i++){
   const {x,y}=pts[i],s=p.pins[i].split('/')[0]
   const text=s.replace(/^P([A-H]\d+)$/,'$1').replace(/^IO/,'').replace('NRST','RST').replace('VBAT','VB').replace('GND','G')
   const tone=s==='GND'?(nuc?'#102040':'#acc4da'):/^(3V3|5V|VIN|VBAT)$/.test(s)?(nuc?'#9e3521':'#ffc38a'):s==='NC'?'#96a0aa':ink
   g+='<g data-socket39="'+i+'" transform="translate('+x+' '+y+')">'+
    (i===0?rect(-5.9,-5.9,11.8,11.8,.9,'#d5bc82'):dot(0,0,5.45,'#b69761',edge))+
    dot(0,0,4.05,'#3a3f41')+(st?rect(-2.8,-2.8,5.6,5.6,.35,metal):rect(-3.1,-3.1,6.2,6.2,.5,'#080b0b')+path('M-2.7 -3h5','#dfbb72',.65))+
    label(0,y>0?-9:14,text,text.length>3?5.5:6.55,tone)+'</g>'
  }
  return g+'</g>'
 }
 return {draw}
})()
