// Recessed jacks align to the actual three terminals. Segments use the current DC solution.
const Meter=(()=>{
 'use strict'
 const test=p=>['ammeter','voltmeter','ohmmeter'].includes(p.type)
 const mode=p=>({ammeter:'A',voltmeter:'V',ohmmeter:'Ω'})[p.type]
 function reading(p){
  const base=mode(p),r=typeof analysis==='undefined'?undefined:analysis.readings[p.id]
  if(!p.id||!running)return ['----',base,'HOLD']
  const net=i=>analysis.nets.find(n=>n.id===analysis.pinNet[p.id+':'+i])
  if(!analysis.ok||!r)return ['Err',base,'CHECK']
  if([0,p.type==='ammeter'?2:1].some(i=>(net(i)?.pins.length||0)<2))return ['OL',base,'OPEN']
  const val=base==='Ω'?r.ohms:base==='A'?r.current:r.voltage
  if(!Number.isFinite(val))return ['OL',base,'RANGE']
  const [raw,u]=unit(val,base).split(' ')
  const n=Number(raw),m=Math.abs(n),d=Math.max(0,3-Math.floor(Math.log10(Math.max(1,m))))
  const text=(n<0?'−':'')+m.toFixed(d)
  return [text,u,analysis.unmodeled.length?'PARTIAL':base==='Ω'?'TEST':'DC']
 }
 const masks={'0':63,'1':6,'2':91,'3':79,'4':102,'5':109,'6':125,'7':7,'8':127,'9':111,'-':64,'O':63,'L':56,'E':121,'r':80}
 function lcd(text){
  let s='',i=4,stop=false
  for(const ch of [...text].reverse()){
   if(ch==='.'){stop=true;continue}
   if(ch==='−'){s+=path('M-51 -57h5','#16261e',2);continue}
   if(--i<0)break
   const x=-41+i*18,m=masks[ch]||0
   s+=`<g transform="translate(${x} -69) skewX(-5)">`
   const seg=['M2 0h9','M13 2v8','M13 14v8','M2 24h9','M0 14v8','M0 2v8','M2 12h9']
   seg.forEach((d,j)=>s+=path(d,m&(1<<j)?'#14251e':'#5d76651a',2.5,'stroke-linecap="square"'))
   if(stop)s+=dot(16,24,1.55,'#15221f')
   stop=false;s+='</g>'
  }
  return s
 }
 function art(p){
  const [str,suffix,state]=reading(p),selected=mode(p)
  if(available15('meter')){
   let face=material15('meter',148,228)+label(-26,-92,'TG   /   DMM',7.8,'#efede6','letter-spacing=".7"')+
    label(32,-92,'DC    4 DIGIT',6,'#d7d4cd')+rect(-53,-82,106,46,2,'url(#dmmGlass)')+
    lcd(str)+label(41,-47,suffix,10,'#132421')+label(-34,-73,state,6,'#23372f')+label(35,-73,'AUTO',6,'#31413a')+
    path('M-48 -40h96','#324132',.8)+repeat(25,i=>path('M'+(-48+4*i)+' -40v'+(i%6?-1:-3),'#364838',.65))
   ;['V','Ω','A'].forEach((mode,i)=>{
    const x=(i-1)*40,c=mode===selected?'#ffcb71':'#eae8de'
    face+=label(x,i===1?-10:9,mode,8.5,c)+label(x,65,['COM','V Ω','A'][i],7.5,i?'#ffaf83':'#d8e3ef')+
     label((i-1)*36,-19,['SELECT','RANGE','HOLD'][i],5.6,i?'#f6f5ec':'#24292c')
   })
   return face+'<g transform="rotate('+(selected==='V'?-65:selected==='A'?65:0)+' 0 23)">'+
    rect(-8,0,16,47,4,'#101014','stroke="#565656"')+rect(-6,1,12,44,3,'url(#dmmKnob)')+rect(-1.6,1,3.2,12,.8,'#ffb840')+'</g>'
  }
  let s=rect(-69,-108,138,218,14,'#10171e','stroke="#11191f" stroke-width="2"')+
   rect(-68,-109,136,215,14,'url(#dmmEdge)')+
   rect(-64,-107,128,212,11,'#323d47','stroke="#73818c" stroke-width=".8"')+
   rect(-61,-104,122,206,10,'url(#dmmBody)')+
   rect(-62,-105,124,5,2,'#e09936')+label(-29,-90,'TG   /   DMM',7,'#e1e7eb','letter-spacing=".6"')+
   label(36,-90,'4 DIGIT',6,'#bfccd3','letter-spacing=".65"')
  for(const side of [-1,1]){
   for(let i=0;i<10;i++)s+=rect(side*65-2,-4+i*6,4,3,1,'#151f27')
   for(const y of [-94,93])s+=dot(side*56,y,2.1,'#121a1e')+path('M'+(side*56-1)+' '+y+'h2','#788489',.8)
  }
  s+=rect(-58,-86,116,54,5,'#121b21','stroke="#52606b" stroke-width="1.5"')+
   rect(-54,-82,108,46,2,'url(#dmmGlass)')+rect(-53,-81,106,2,1,'#42514199')+
   label(-36,-73,state,6,'#23372f')+label(36,-73,'AUTO',6,'#31413a')+
   lcd(str)+label(42,-46,suffix,10,'#17251e')+path('M-50 -40h100','#49564a',.65)+
   repeat(29,j=>path('M'+(-49+j*3.5)+' -40v'+(j%7?'-1.5':'-3'),'#334838',.6))
  ;['RANGE','SELECT','HOLD'].forEach((t,i)=>{
   const x=-38+38*i
   s+=rect(x-16,-27,32,12,3,'#0d151b')+rect(x-15,-28,30,11,3,i===1?'#cf8c32':'#596772')+label(x,-20,t,6,i===1?'#1d2731':'#e9edef')
  })
  s+=dot(0,24,34,'#1a252e','stroke="#63717a" stroke-width="1"')
  ;['V','Ω','A'].forEach((m,i)=>{
   const a=(i-1)*65
   s+=`<g transform="translate(0 24) rotate(${a})">`+path('M0 -36v4',m===selected?'#f9bd56':'#adbac2',1.5)+label(0,-38,m,8,m===selected?'#ffca68':'#d4dbe0','transform="rotate('+(-a)+' 0 -41)"')+'</g>'
  })
  s+=dot(0,24,27,'#101820')+dot(0,22,26,'url(#dmmKnob)')+
   repeat(40,i=>path('M0 -3v3','#74848c',1.2,'transform="rotate('+9*i+' 0 22)"'))+
   `<g transform="rotate(${selected==='V'?-65:selected==='A'?65:0} 0 22)">`+rect(-8,0,16,44,5,'#111c25')+rect(-7,0,14,42,5,'url(#dmmBody)')+rect(-1.5,0,3,10,1,'#ffb237')+'</g>'
  ;['COM','V Ω','A'].forEach((t,i)=>{
   const x=(i-1)*40
   s+=label(x,68,t,8,i?'#ffc4b0':'#e1e8ef')+dot(x,83,11,'#10181e')+dot(x,82,9,i?'#b62b26':'#090d10','stroke="'+(i?'#ec6256':'#738187')+'" stroke-width="1.2"')+dot(x,82,5.5,'#12191e','stroke="#968368"')
  })
  return s
 }
 function length(i){return [53,69,55][i]}
 function lead(id,i,x,y,r){
  const w=project.wires.find(w=>w.a===id||w.b===id)
  if(!w)return ''
  const dark=i?'#7e1d16':'#070a0e',light=i?'#cf3629':'#24292e',shine=i?'#f98268':'#5a636e'
  return '<g pointer-events="none" transform="translate('+x+' '+y+') rotate('+r+')">'+
   path('M0 12V'+length(i),w.color,5,'stroke-linecap="round"')+
   dot(0,0,8,dark)+rect(-6,-5,12,20,5,light,'stroke="'+dark+'"')+rect(-4,-3,2,13,1,shine)+
   repeat(4,j=>rect(-4.5,13+j*3,9,2.5,1,dark))+rect(-3,12,1.5,12,1,shine)+'</g>'
 }
 return {test,reading,art,lead,length}
})()
