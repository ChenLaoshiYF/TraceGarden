// A loaded divider exercise; use the same project and solver as the editor.
// The closed-form solution is an independent check, never a replacement result.
const Lesson36=(()=>{
 'use strict'
 function solve({vin=5,upper=1000,lower=2000,load=null,target=2.5}={}){
  if(![vin,upper,lower,target].every(Number.isFinite)||vin<.1||vin>24||target<=0||
    ![upper,lower,...(load==null?[]:[load])].every(v=>Number.isFinite(v)&&v>=10&&v<=1e6))throw Error('输入电压范围 0.1–24 V，阻值范围 10 Ω–1 MΩ')
  const q=demo(2)
  q.name=load==null?'分压器 · 空载':'分压器 · 带载'
  q.parts[0].value=vin;q.parts[1].value=upper;q.parts[2].value=lower
  if(load!=null){
   const rl=structuredClone(q.parts[2])
   Object.assign(rl,{id:'RL',value:load,bb:pos(488,356),sch:pos(730,260,90),pcb:pos(570,235,90)})
   q.parts.push(rl)
   for(const i of [0,1])q.wires.push({id:'WL'+i,a:'R2:'+i,b:'RL:'+i,color:i?'#344453':'#f9a024',
    layer:0,bb:[],sch:[],pcb:[],unrouted:true})
  }
  validate(q)
  const dc=Engine.analyze(conductive(q))
  if(!dc.ok)throw Error('当前电路无法求解，请检查电源和连接')
  const {R1,R2,RL}=dc.readings
  const value=Math.abs(R2.voltage),raw=vin*lower/(upper+lower),req=load==null?lower:lower*load/(lower+load)
  const expected=vin*req/(upper+req),input=Math.abs(R1.current),branch=Math.abs(R2.current),output=RL?Math.abs(RL.current):0
  if(![value,input,branch,output].every(Number.isFinite)||Math.abs(expected-value)>1e-6||Math.abs(input-branch-output)>1e-7)throw Error('读数与独立分压或电流守恒校验不符')
  const needed=target<vin?req*(vin/target-1):0
  return {project:q,vin,upper,lower,load,target,volts:value,unloaded:raw,drop:raw-value,effective:req,
   current:input,lowerCurrent:branch,loadCurrent:output,watts:R1.power+R2.power+(RL?.power||0),
   within:Math.abs(target-value)<=.01+1e-9,suggestUpper:needed>=10&&needed<=1e6?needed:null,
   issues:dc.issues.map(t=>t.message)}
 }
 const fmt=v=>String(+v.toFixed(4))
 const ma=v=>fmt(v*1e3)+' mA'
 function diagram(t){
  const v=fmt(t.volts),active=t.load!=null
  const color=active?'#ffc56c':'#91a5b6'
  const wire=(d,stroke)=>'<path d="'+d+'" stroke="'+stroke+'" stroke-width="3" fill="none"/>'
  const text=(x,y,s,c='#ebf1fa')=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" font-size="16">'+s+'</text>'
  function resistor(x,y,k,val,c){
   return '<rect x="'+(x-11)+'" y="'+y+'" width="22" height="54" fill="#193444" stroke="'+c+'" stroke-width="2"/>'+text(x+20,y+20,k,c)+text(x+20,y+43,val==null?'断开':unit(val,'Ω'))
  }
  return '<svg viewBox="0 0 486 325" role="img" aria-label="电源经上臂电阻 R1 接到输出。下臂电阻 R2 和负载并联回到电源负端。">'+
   wire('M49,140V49H176V77','#fa8d85')+wire('M176,131V181M176,155H360','#57d8cd')+
   wire('M49,184V268H176V235M176,268H360', '#8ca7cc')+
   wire('M360,155V181M360,235V268',color)+
   '<circle cx="49" cy="162" r="22" stroke="#c0d0e2" stroke-width="2" fill="none"/>'+text(42,157,'+')+text(42,178,'−')+
   text(22,119,fmt(t.vin)+' V','#fa8d85')+text(80,36,ma(t.current),'#fa8d85')+
   resistor(176,77,'R1',t.upper,'#fa8d85')+resistor(176,181,'R2',t.lower,'#73dddb')+
   (active?resistor(360,181,'RL',t.load,color):wire('M360,181l17,43',color)+text(386,210,'空载',color))+
   '<circle cx="176" cy="155" r="5" fill="#57d8cd"/><circle cx="176" cy="268" r="5" fill="#8ca7cc"/>'+
   text(299,142,'OUT　'+v+' V','#63e8d6')+text(27,293,'0 V','#b9c8e0')+
   text(145,295,ma(t.lowerCurrent))+text(310,295,ma(t.loadCurrent),color)+'</svg>'
 }
 function open(){
  const control=(k,title,val,min,max,step)=>'<label>'+title+'<input id="l36'+k+'" type="number" value="'+val+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>'
  modal('原理实验 · 为什么一接负载电压就变了？','<section id="lesson36" class="work36"><div class="controls36">'+
   control('vin','电源电压 / V',5,.1,24,.1)+control('upper','上臂 R1 / Ω',1000,10,1e6,10)+
   '<input id="range36" type="range" min="10" max="10000" step="10" value="1000" aria-label="拖动改变 R1 阻值">'+
   control('lower','下臂 R2 / Ω',2000,10,1e6,10)+
   '<label>接入负载 RL<select id="load36"><option value="">断开 · 空载</option><option value="10000">10 kΩ</option><option value="2000">2 kΩ</option><option value="1000">1 kΩ</option><option value="220">220 Ω</option></select></label>'+
   control('target','挑战输出 / V',2.5,.01,24,.01)+'<div class="pair36"><button id="hint36">计算 R1</button><button id="reset36">重置</button></div></div>'+
   '<div class="view36"><div id="draw36"></div><div id="reading36" role="status"></div><div id="explain36"></div><div id="goal36"></div>'+
   '<div class="actions36"><button class="primary" id="build36">转为可编辑原理图</button></div></div></section>')
  const get=k=>$('#l36'+k)
  const hint=$('#hint36'),go=$('#build36')
  let t
  function redraw(){
   try{
    const args=Object.fromEntries(['vin','upper','lower','target'].map(k=>[k,get(k).valueAsNumber]))
    args.load=$('#load36').value?Number($('#load36').value):null
    t=solve(args)
    go.disabled=false;hint.disabled=t.suggestUpper==null
    $('#draw36').innerHTML=diagram(t)
    $('#reading36').textContent='输出 '+fmt(t.volts)+' V　·　供电电流 '+ma(t.current)+'　·　总功耗 '+unit(t.watts,'W')
    $('#explain36').textContent=(t.load==null?'先把 RL 接成和 R2 一样大，观察电压怎么变。空载时下臂就是 R2。':
      '负载分走 '+ma(t.loadCurrent)+'，下臂等效为 R2 ∥ RL = '+unit(t.effective,'Ω')+'，输出比空载低 '+fmt(t.drop)+' V。')+
      '　Vout = Vin × R下 / (R1 + R下)。电源负端取 0 V，电流经负端返回。'
    $('#goal36').textContent=(t.within?'输出在目标 ±10 mV 内。':t.suggestUpper==null?'改变电源、负载或目标电压，当前范围无法满足。':
      '试试'+(t.volts>t.target?'增大':'减小')+' R1，让输出接近 '+fmt(t.target)+' V。')+' '+t.issues.join(' ')
   }catch(e){
    t=null;go.disabled=hint.disabled=true;$('#reading36').textContent=e.message
    for(const id of ['draw36','explain36','goal36'])$('#'+id).textContent=''
   }
  }
  for(const v of $('#lesson36').querySelectorAll('input,select'))v.oninput=()=>{
   if(v.id==='range36')get('upper').value=v.value
   if(v.id==='l36upper')$('#range36').value=v.value
   redraw()
  }
  hint.onclick=()=>{
   if(!t?.suggestUpper)return
   get('upper').value=+t.suggestUpper.toFixed(5);$('#range36').value=get('upper').value;redraw()
  }
  $('#reset36').onclick=()=>{for(const v of $('#lesson36').querySelectorAll('input'))v.value=v.defaultValue;$('#load36').selectedIndex=0;redraw()}
  go.onclick=()=>{
   if(!t)return
   replace(structuredClone(t.project),'R1');changeView('sch');$('#modal').close()
   show('可双击电阻改值，点仿真复核读数。撤销可回原工程。')
  }
  redraw()
 }
 return {solve,open}
})()
