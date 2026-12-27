'use strict';
const canvas=$('#canvas'),stage=$('#stage');
let project=demo(),view='bb',tool='select',selected='D1',running=false,routeStart='',corners=[],focusNet='',computed,analysis,problems=[],pins={},pointer={x:400,y:240},drag=null,netLayer=0;
let scale=1,cx=400,cy=295,hasFit=true,showGrid=true;
const vNames={bb:'面包板',sch:'原理图',pcb:'PCB',code:'代码'};
const component=()=>project.parts.find(p=>p.id===selected),wire=()=>project.wires.find(w=>w.id===selected);
const activeView=()=>view==='code'?'sch':view;
function analyze(){
 computed=conductive(project);
 analysis=Power33.solve({...computed,parts:computed.parts.filter(p=>p.type!=='note')});
 problems=analysis.issues.slice();
 if(project.breadboard){
  const seats=Benches.plan(project)
  problems.push(...seats.issues)
  for(const p of project.parts){
   if(Benches.accessory(p)||p.pins.length<2)continue
   const groups=p.pins.map((_,i)=>seats.socketFor(p.id+':'+i)?.group).filter(Boolean)
   if(groups.length&&groups.length!==p.pins.length)problems.push({level:'warning',id:p.id,message:p.id+' 仅 '+groups.length+'/'+p.pins.length+' 脚落孔，请核对悬空脚。'})
   if(groups.length!==new Set(groups).size)problems.push({level:'warning',id:p.id,message:p.id+' 有多个引脚落在同一铜条，请检查短接。'})
  }
 }
 if(project.breadboard)for(const y of project.railCuts||[]){
  const s=railInfo9(project,y,analysis)
  if(s.open)problems.push({level:'warning',message:railLabels9[rails9.indexOf(y)]+' '+s.text})
 }
 if(view==='pcb'){
  problems.push(...Engine.check(computed,pinPositions(project,'pcb'),analysis));
  if(project.parts.some(p=>p.datum12))problems.push(...Datum.alerts(project))
  if(project.board.split12)problems.push(...Integrity.alerts(computed,pinPositions(project,'pcb')))
  const left=computed.wires.filter(w=>w.unrouted||w.implicit).length;
  if(left)problems.push({level:'warning',message:left+' 条飞线尚未布线。'})
 }
}
function bounds(v){
 let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
 const add=(x,y,w=0,h=w)=>{l=Math.min(l,x-w);r=Math.max(r,x+w);t=Math.min(t,y-h);b=Math.max(b,y+h)};
 if(v==='bb'&&project.breadboard)for(const f of Benches.atlas(project).frames)add(f.x+f.w/2,f.y+f.h/2,f.w/2,f.h/2)
 if(v==='pcb'){const a=project.board;add(a.x,a.y);add(a.x+a.w,a.y+a.h)}
 for(const p of project.parts){
  const {x,y}=p[v],a=v==='bb'?(p.type==='battery'?120:58):v==='pcb'?28:62;
  if(v==='bb'&&p.mcu14){
   const [lo,hi,top,bottom]=Controllers.bounds(p)
   const side=Math.abs(p.bb.r%180)===90,w=Math.max(-lo+(p.mcu14==='Espressif'?37:6),hi+6),h=Math.max(-top,bottom)+5
   add(x,y,side?h:w,side?w:h)
  }else if(v==='bb'&&unoLayout39(p)){
   const side=Math.abs(p.bb.r%180)===90
   add(x,y,side?192:241,side?241:192)
  }else if(v==='bb'&&Meter.test(p))add(x,y,164,164)
  else if(p.type==='note'){
   const t=p[v].r*Math.PI/180,cs=Math.abs(Math.cos(t)),sn=Math.abs(Math.sin(t))
   add(x,y,66*cs+27*sn,66*sn+27*cs)
  }else add(x,y,a,v==='bb'?59:v==='pcb'?26:48)
 }
 if(v==='sch'&&project.pdf34)for(const p of project.parts)add(p.sch.x,p.sch.y,188,50)
 if(v==='sch')for(const pair of planLabels(project.parts,project.wires,pinPositions(project,v)).values())for(const m of pair)add(m.x,m.y,m.w,m.h);
 for(const w of project.wires)for(const q of w[v])add(q.x,q.y,9);
 for(const q of Object.values(pinPositions(project,v)))add(q.x,q.y,24);
 if(!Number.isFinite(l))add(400,250,310,220);
 return {l:l-22,t:t-22,w:r-l+44,h:b-t+44}
}
function fit(){
 const {l,t,w,h}=bounds(activeView());
 const bench=$('#buttonBench40')
 if(project.exercise40 && bench && !bench.hidden){
  // Leave the active trial and the zoom controls out of the fitted drawing,
  // even on a phone turned sideways or with an open oscilloscope.
  const box=stage.getBoundingClientRect(),top=bench.getBoundingClientRect().bottom-box.top+7
  const bottom=Math.min($('#lower').getBoundingClientRect().top-box.top,stage.clientHeight-($('#scope32')?.offsetHeight||0))-7
  if(bottom>top){
   scale=Math.max(.001,Math.min(2.5,(stage.clientWidth-30)/w,(bottom-top)/h))
   cx=l+w/2;cy=t+h/2+(stage.clientHeight-top-bottom)/(2*scale);hasFit=true
   return
  }
 }
 scale=Math.max(.001,Math.min(2.5,(stage.clientWidth-30)/w,Math.max(110,stage.clientHeight-142-($('#scope32')?.offsetHeight||0))/h));
 cx=l+w/2;cy=t+h/2+((($('#scope32')?.offsetHeight||0)/2)-9)/scale;hasFit=true
}
function clientPt(e){
 let a=canvas.getBoundingClientRect();
 return {x:(e.clientX-a.left-a.width/2)/scale+cx,y:(e.clientY-a.top-a.height/2)/scale+cy}
}
function zoom(f,p){
 const next=Math.max(.001,Math.min(9,f*scale));
 if(p){cx=p.x-(p.x-cx)*scale/next;cy=p.y-(p.y-cy)*scale/next}
 scale=next;hasFit=false;draw()
}
function snap(pt,p){
 const v=activeView(),step=v==='bb'?16:v==='pcb'?pcbGrid:10;
 if(v==='bb'&&p){const anchor=Benches.snap(p,pt);if(anchor)return anchor}
 const offset=v==='bb'&&(!p||!['battery','note'].includes(p.type));
 const sx=offset?8:0,sy=offset?4:0;
 let y=Math.round((pt.y-sy)/step)*step+sy;
 if(offset&&project.breadboard){
  const row=[92,108,148,164,180,196,212,260,276,292,308,324,364,380].reduce((a,b)=>Math.abs(b-pt.y)<Math.abs(a-pt.y)?b:a);
  if(Math.abs(row-pt.y)<10)y=row
 }
 return {x:Math.round((pt.x-sx)/step)*step+sx,y}
}
function curve(pts,round){
 let s='M'+pts[0].x+' '+pts[0].y;
 for(let i=1;i<pts.length-1;i++){
  const a=pts[i-1],b=pts[i],c=pts[i+1];
  const near=q=>{let dx=q.x-b.x,dy=q.y-b.y,f=Math.min(.5,round/(Math.hypot(dx,dy)||1));return [b.x+dx*f,b.y+dy*f].join(' ')};
  s+='L'+near(a)+' Q'+b.x+' '+b.y+' '+near(c)
 }
 return s+' L'+pts.at(-1).x+' '+pts.at(-1).y
}
let hideReferences15=false,populated15=false
// A branch belongs to one electrical net. A geometric crossing alone never joins nets.
function branches15(lines){
 const vertices=new Map(),spans=new Map()
 function vertex(q,net){
  const key=net+'@'+q.x+','+q.y
  if(!vertices.has(key))vertices.set(key,{...q,net,dirs:new Set()})
  return vertices.get(key)
 }
 for(const w of lines){
  const net=analysis.pinNet[w.a]
  if(!net||net!==analysis.pinNet[w.b]||!pins[w.a]||!pins[w.b])continue
  const pts=[pins[w.a],...w.sch,pins[w.b]]
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i],axis=a.x===b.x?'x':a.y===b.y?'y':null
   if(!axis||a.x===b.x&&a.y===b.y)continue
   const k=axis==='x'?'y':'x',id=net+axis+a[axis]
   const dir=b[k]>a[k]
   vertex(a,net).dirs.add(k+dir);vertex(b,net).dirs.add(k+!dir)
   if(!spans.has(id))spans.set(id,[])
   spans.get(id).push([Math.min(a[k],b[k]),Math.max(a[k],b[k])])
  }
 }
 let out=''
 for(const q of vertices.values()){
  if(q.dirs.size<2)continue
  for(const axis of ['x','y']){
   const k=axis==='x'?'y':'x',a=spans.get(q.net+axis+q[axis])
   if(a&&a.some(([u,v])=>u<q[k]&&v>q[k])){q.dirs.add(k+'true');q.dirs.add(k+'false')}
  }
  if(q.dirs.size>=3)out+=dot(q.x,q.y,4,'#09695c','class="node15" pointer-events="none"')
 }
 return out
}
// The overlay never changes drill positions, the hit regions, CAM or stored footprints.
function mounted15(p,lit){
 let s=''
 if(p.mcu14)s='<g transform="scale(.625)">'+Controllers.art(p)+'</g>'
 else if(p.type==='battery'&&!p.generator&&!p.pulse)s=material15('connector',42,30)+label(-10,-18,'+',8,'#fff')
 else if(p.type==='led')s=photopart15(p,lit,true)+path('M11 -7v14','#f3ede1',1.1)
 else if(p.type==='custom'&&p.pins.length===8&&!p.opamp)s=material15('dip8_3',43.75,35)+label(0,2,p.name.slice(0,9),5,'#fff')
 else if(['resistor','inductor','diode','capacitor','switch'].includes(p.type)){
  const scale=localPins(p,'pcb')[1].x/localPins(p,'bb')[1].x
  s='<g transform="scale('+scale+')">'+photopart15(p,false)+'</g>'
 }
 return s?'<g class="mounted15" pointer-events="none" filter="url(#lift)">'+s+'</g>':''
}
function paintWire(w,v,clean){
 if(v==='bb'&&w.derived)return ''
 if(w.derived&&v!=='pcb'&&w.a.split(':')[0]===w.b.split(':')[0])return '';
 const start=pins[w.a],end=pins[w.b];if(!start||!end)return '';
 const isBB=v==='bb',isPCB=v==='pcb'
 const bends=v==='sch'&&w.derived&&!w.sch.length?[{x:(start.x+end.x)/2,y:start.y},{x:(start.x+end.x)/2,y:end.y}]:w[v]
 const pts=isBB?Benches.points(w,plugs14,drag?.seated37?.pins||pins):[start,...bends,end];
 if(!pts.length)return clean?'':label(start.x,start.y-10,'未落孔 '+w.id,10,'#c93527')
 const d=curve(pts,isBB?16:(isPCB?0:2)),hot=!clean&&(w.id===selected||analysis.pinNet[w.a]===focusNet),fly=w.implicit||isPCB&&w.unrouted;
 const dim=!clean&&focusNet&&analysis.pinNet[w.a]!==focusNet
 if(isPCB&&!fly&&w.pcb.some(p=>p.via38)){
  let hit='',copper='',holes=''
  for(const {layer,pts:span} of Copper.spans(w,pins)){
   const via=span.at(-1)
   if(via.via38){
    holes+=dot(via.x,via.y,1.6,'#edc671','stroke="#896033" stroke-width=".27" data-via38="'+w.id+'"')+dot(via.x,via.y,.4/.508,'#0d161f')
   }
   if(!clean&&!project.eda&&!layerVisible[layer])continue
   const shape=curve(span,0),color=populated15?(layer?'#124337':'#33826a'):(layer?'#4595ff':'#eb5357')
   if(!clean&&!w.derived)hit+=path(shape,'transparent',WireActions40.hitWidth(11),'class="wirehit" data-wire="'+w.id+'"')
   if(hot)copper+=path(shape,'#5cddc4',5.2,'opacity=".55"')
   copper+=path(shape,color,1.4,'data-side38="'+layer+'"')
  }
  return hit+'<g pointer-events="none" opacity="'+(dim?.26:1)+'">'+copper+holes+'</g>'
 }
 const c=fly?(isPCB?'#ffefd4':'#13a17c'):isPCB?(populated15?(w.layer?'#124337':'#33826a'):(w.layer?'#4595ff':'#eb5357')):isBB?w.color:'#168578';
 let result=!clean&&!w.derived?path(d,'transparent',WireActions40.hitWidth(15),`class="wirehit" data-wire="${w.id}"`):'';
 result+=dim?'<g pointer-events="none" opacity=".26" class="faded15">':'<g pointer-events="none">';
 if(hot)result+=path(d,'#5cddc4',isBB?14:7,'opacity=".55"');
 if(isBB&&!fly)result+=path(d,'#18140d20',10,'transform="translate(1 4.7)"')+path(d,'#110e0845',7,'transform="translate(.8 3.1)"')+path(d,'#090807',6.65);
 result+=path(d,c,fly?(isPCB?.92:1.7):isBB?6.25:isPCB?1.65:2.15,fly?'stroke-dasharray="5 4"':'');
 if(isBB&&!fly)result+=path(d,'#100b054a',1.65,'transform="translate(.7 1.55)"')+path(d,'#fff6db24',3,'transform="translate(-.6 -.8)"')+path(d,'#fff7df83',.85,'transform="translate(-1.1 -1.45)"');
 if(isBB&&!fly&&document.body.classList.contains('pattern15')){
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
  const shade=rgb(c)
  const score=col=>Math.hypot(...rgb(col).map((x,i)=>x-shade[i]))
  const best=colors.reduce((a,b)=>score(a)<=score(b)?a:b)
  const pattern=['2 6','8 5','1 3 8 3','8 3 2 3','14 6','8 4 1 4 1 4','1 3'][colors.indexOf(best)]
  result+=path(d,shade[0]*.3+shade[1]*.59+shade[2]*.11>150?'#172431':'#fff',1.45,'class="pattern15" stroke-dasharray="'+pattern+'"')
 }
 if(isBB&&plugs14?.ends.has(w.id))for(const h of Object.values(plugs14.ends.get(w.id)))if(h?.name){
  result+=dot(h.x+.5,h.y+1,5.3,'#19171061')+dot(h.x,h.y,4.8,'#131518')+dot(h.x,h.y,4.1,c)+dot(h.x,h.y,4.2,'url(#jack15)')+dot(h.x,h.y,1.4,'#1c14134f')
 }
 result+='</g>';
 if(!clean&&w.id===selected&&!(isPCB&&w.routeLock))result+=w[v].map((q,i)=>dot(q.x,q.y,isPCB?3.7:5,'white',`class="bend" data-bend="${i}"`)).join('');
 return result
}
function footprint(p){
 let len=p.type==='custom'?Math.max(20,Math.ceil(p.pins.length/2)*10):p.type==='resistor'||p.type==='diode'||p.type==='inductor'?31:26;
 return p.type==='led'||p.type==='capacitor'?dot(0,0,11,'none','stroke="#e9efe3" stroke-width="1"'):rect(-len/2,p.type==='custom'?-10:-6,len,p.type==='custom'?20:12,2,'none','stroke="#e9efe3" stroke-width="1"')
}
function paintPart(p,v,clean){
 if(v==='bb'&&project.breadboard&&p.anchor14)return ''
 if(p.type==='junction'){
  const t=p[v],id=p.id+':0'
  return dot(t.x,t.y,v==='pcb'?3.4:4.6,v==='pcb'?'#e4ad53':'#097763')+(p.via10&&v==='pcb'?dot(t.x,t.y,1.97,'#091422'):'')+
   (clean?'':dot(t.x,t.y,7,'transparent','class="hit" data-pin="'+id+'"'))
 }
 const original=window.Formats?.partSVG(p,v,clean,!clean&&p.id===selected);if(original)return original;
 const {x,y}=p[v],a=localPins(p,v),isBB=v==='bb',isPCB=v==='pcb',isLED=p.type==='led',isNote=p.type==='note';
 const r=p[v].r+(isBB&&p.flex37?LeadFit.angle(p):0)
 const hi=!clean&&p.id===selected,runningLED=running&&analysis.readings[p.id]?.current>0.00005;
 let w=isPCB?Math.max(16,...a.map(t=>Math.abs(t.x)+5)):p.type==='battery'&&isBB?120:!isBB&&p.type==='custom'?78:isNote?66:Math.max(31,...a.map(t=>Math.abs(t.x)+6));
 let h=isPCB?Math.max(14,...a.map(t=>Math.abs(t.y)+4)):p.type==='battery'&&isBB?50:p.type==='custom'?Math.max(37,...a.map(t=>Math.abs(t.y)+12)):isBB&&isLED?35:29;
 const uno=isBB&&unoLayout39(p)
 if(uno){w=238;h=171}
 if(isBB&&p.span17){w=p.span17*8+3;h=8}
 if(isBB&&Meter.test(p)){w=70;h=110}
 if(isBB&&(p.scope||p.generator)){w=82;h=46}
 const shift=isBB&&isLED?-24:isBB&&p.type==='ground'?15:0;
 const muted=!clean&&focusNet&&!hi&&!p.pins.some((_,i)=>analysis.pinNet[p.id+':'+i]===focusNet)
 let s=`<g class="part" ${muted?'opacity=".42"':''} data-part="${p.id}" transform="translate(${x} ${y}) rotate(${r})">`;
 if(p.type==='junction'&&!isPCB){w=7;h=7}
 if(!clean)s+=rect(-w,shift-h,2*w,h*2,5,'transparent');
 if(hi&&isBB){
  const tone='#028fcb'
  for(const ax of [-1,1])for(const ay of [-1,1]){
   const d='M'+(ax*(w-9))+' '+(shift+ay*h)+'h'+ax*9+'v'+(-ay*9)
   s+=path(d,'white',3.4)+path(d,tone,1.8)
  }
 }else if(hi){
  s+=rect(-w,shift-h,2*w,h*2,5,'#16b0870e',`stroke="${isPCB?'#abffe3':'#179e88'}" stroke-width="${isPCB?1:1.7}" stroke-dasharray="5 3"`);
  for(let ax of [-w,w])for(let ay of [shift-h,shift+h])s+=rect(ax-2.8,ay-2.8,5.6,5.6,1,'white','stroke="#168976" stroke-width="1.2"')
 }
 if(isBB)s+=`<g filter="url(#lift)">${(p.span17?LeadFit.art(p):bodyArt(p,runningLED))}</g>`;
 else if(isPCB&&!isNote)s+=footprint(p);
 else s+=symbolArt(p);
 if(!isNote&&p.type!=='junction'){
  if(isBB&&p.dip14&&!Controllers.rail(p)){
   s+=label(0,p.dip14===6?19:13,p.id.slice(0,12),8,'#bfced5')
   }else if(isBB&&(p.span17||p.compact17)&&!hi){
   if(!hideReferences15){
    const dy=p.span17?0:-43,dx=p.span17?(p.span17*8+12)*(p.span17<=2?-1:p.type==='diode'&&p.span17>6?-1:1):0
    s+='<g pointer-events="none" transform="translate('+dx+' '+dy+') rotate('+(-r)+')">'+rect(-9,-6,18,12,2,'#172731')+label(0,3,p.id,9,'white')+'</g>'
   }
  }else if(isBB&&(!hideReferences15||hi)){
   let yy=isLED&&p.docks39?-49:isLED?-61:Meter.test(p)?-117:shift+h+15;
   const width=Math.max(34,Math.min(120,p.id.length*7+10));
   s+='<g transform="rotate('+((r%360+360)%360===180?180:0)+' 0 '+(yy-4)+')">'+rect(-width/2,yy-12,width,16,2,hi?'#006893':'#222a32ed','stroke="#f4f5edb0" stroke-width=".6"')+label(0,yy,p.id.slice(0,15),10.4,'#fff')+'</g>'
  }else if(isPCB)s+=label(0,-h-4,p.id,8,'#fff');
  else if(!isBB&&!labelPlan.has(p.id))s+=label(0,-h-8,p.id,14,'#345063')+label(0,h+16,(p.evidence34&&['led','diode'].includes(p.type)?p.name:caption(p)).slice(0,15),13,'#1c7765')
 }
 s+='</g>';
 if(v==='sch'&&labelPlan.has(p.id)){
  const [a,b]=labelPlan.get(p.id)
  s+='<g pointer-events="none" data-caption="'+p.id+'">'+label(a.x,a.y+5,p.id,14,'#345063')+label(b.x,b.y+5,schematicCaption(p),13,'#1c7765')+'</g>'
 }
 for(let i=0;i<a.length;i++){
  const id=p.id+':'+i,{x:xx,y:yy}=pins[id],hot=!clean&&(id===routeStart||analysis.pinNet[id]===focusNet);
  if(isPCB)s+=dot(xx,yy,3.8,'#191b1d')+dot(xx,yy,3.4,'url(#gold)')+dot(xx,yy,1.57,'#091315');
  else if(p.type==='junction')s+=dot(xx,yy,4,'#146b65')
  else if(isBB&&Meter.test(p))s+=dot(xx,yy,3.8,'#060b0e','stroke="#bc9864"')+Meter.lead(id,i,xx,yy,r)
  else if(isBB&&p.mcu14&&p.dip14&&!Controllers.rail(p)){
   // Metal contacts remain integral to the package. Keep the hit radius below.
   const lead=a[i],offset=lead.y>0?-9:9
   s+='<g pointer-events="none" data-leg39="'+i+'" transform="translate('+xx+' '+yy+') rotate('+r+')">'+
    rect(-2.65,Math.min(offset,0)-1.5,5.3,12,1,'url(#steel)','stroke="#343b3e" stroke-width=".6"')+
    path('M-2.3 0h4.6','#e1e5e5',1.1)+'</g>'
  }else if(isBB&&(uno||p.mcu14||developmentBoard(p)&&p.type==='custom'&&!p.adapter18)){
   // The socket and its metallic rim are already drawn on the board.
  }else if(isBB)s+=dot(xx,yy,3.1,'#343737')+dot(xx,yy,2.36,'url(#steel)')+dot(xx,yy,.97,'#575553')
  else s+=dot(xx,yy,isBB?4:3.4,isBB?'#576468':'#faffff',`stroke="${isBB?'#dfe4df':'#1d837e'}" stroke-width="1.6"`)+ (isBB?dot(xx,yy,1.75,'#eff1ee'):'');
  if(!clean)s+=`<circle cx="${xx}" cy="${yy}" r="${isPCB?4.6:isBB?8:7}" class="hit ${hot?'hot':''}" data-pin="${id}"><title>${p.id} · ${p.mcu14?Controllers.port(p,i)+' · ':''}${esc(p.pins[i])}${p.mcu14&&Controllers.restriction(p,i)?' · '+Controllers.restriction(p,i):''} · ${analysis.pinNet[id]||''}</title></circle>`
 }
 if(isPCB&&populated15&&!isNote)s+='<g transform="translate('+x+' '+y+') rotate('+r+')">'+mounted15(p,runningLED)+'</g>'
 return s
}
let labelPlan=new Map()
function schematicCaption(p){
 return p.generator?unit(p.generator.hz,'Hz')+' · '+unit(p.generator.amplitude,'V')+'pk':caption(p).slice(0,15)
}
function planLabels(parts,lines,positions){
 const result=new Map()
 if(parts.length>160||lines.length>300)return result
 const boxes=[],segments=[]
 for(const wire of lines){
  const path=[positions[wire.a],...wire.sch,positions[wire.b]]
  if(segments.length+path.length>1800)return result
  for(let i=1;i<path.length;i++)segments.push([path[i-1],path[i]])
 }
 const obstacles=parts.map(p=>{
  const a=localPins(p,'sch'),turned=Math.abs(p.sch.r%180)===90
  let w=Math.max(28,...a.map(t=>Math.abs(t.x))),h=Math.max(19,...a.map(t=>Math.abs(t.y)))
  if(p.type==='custom')h=Math.max(h+16,p.scope?44:32)
  if(p.type==='note'){w=68;h=30}
  if(p.type==='led')h=32
  if(p.type==='junction')w=h=6
  return {x:p.sch.x,y:p.sch.y,w:turned?h:w,h:turned?w:h}
 })
 boxes.push(...obstacles)
 parts.forEach((p,i)=>{
  if(p.type==='note'||p.type==='junction')return
  const {x,y,w,h}=obstacles[i]
  const placed=[p.id,schematicCaption(p)].map((text,j)=>{
   const tw=4+Array.from(text).reduce((s,c)=>s+(c.charCodeAt(0)>255?7:4.5),0)
   let best,lowest=Infinity
   const side=j?1:-1,d=side*(h+14)
   const offsets=[[0,d],[-tw-9,d],[tw+9,d],[w+tw+8,side*13],[-w-tw-8,side*13],[0,d+side*20],[0,-d],[-tw-9,-d],[tw+9,-d]]
   for(const [dx,dy] of offsets){
    const px=x+dx,py=y+dy
    let cost=0
    for(const b of boxes)if(Math.abs(px-b.x)<tw+b.w+2&&Math.abs(py-b.y)<12+b.h)cost+=4
    if(cost<lowest)for(const [a,b] of segments){
     if(Math.min(a.x,b.x)>px+tw||Math.max(a.x,b.x)<px-tw||Math.min(a.y,b.y)>py+10||Math.max(a.y,b.y)<py-10)continue
     const vx=b.x-a.x,vy=b.y-a.y
     if(Math.abs(vy*(px-a.x)-vx*(py-a.y))<=Math.abs(vy)*tw+Math.abs(vx)*10)cost++
    }
    if(cost<lowest){lowest=cost;best={x:px,y:py,w:tw,h:10}}
    if(cost===0)break
   }
   boxes.push(best);return best
  })
  result.set(p.id,placed)
 })
 return result
}
function renderScene(v,clean=false,omitBench=false){
 const b=project.board;
 pins=pinPositions(project,v);
 if(v==='bb')plugs14=drag?.seated37?.layout||Benches.plan(project,pins)
 let html=!omitBench&&v==='bb'&&project.breadboard?plugs14.a.art:'';
 if(v==='pcb'){
  html+=b.profile36?Profile36.draw(b,!clean&&showGrid):rect(b.x,b.y+2,b.w,b.h,1,'#997948','filter="url(#shadow)"')+rect(b.x,b.y,b.w,b.h,1,'url(#solder15)','stroke="#e1ba6b" stroke-width=".65"')+(!clean&&showGrid?rect(b.x,b.y,b.w,b.h,0,'url(#mesh)'):'');
  if(!clean)for(const p of project.parts)if(p.datum12)html+='<g pointer-events="none">'+Datum.draw(b,p)+'</g>'
  if(!clean&&b.split12){
   const a=Integrity.band(b,b.split12)
   html+=rect(b.x+a.x/.254,b.y+a.y/.254,a.w/.254,a.h/.254,0,'#f6a048','fill-opacity=".26" pointer-events="none"')
  }
  if(!clean&&Room.enabled(project)){
   try{html+=Room.overlay(computed,pins,selected)}catch(e){html+=label(b.x+b.w/2,b.y+9,'装配检查未完成，请查看问题列表',9,'#ffb272')}
  }
  if(b.mount11)for(const t of Fixture.holes(b)){
   const x=b.x+t.x/.254,y=b.y+t.y/.254
   html+=dot(x,y,t.R/.254,'none','stroke="#e9b365" stroke-dasharray="3 2"')+dot(x,y,t.r/.254,'#0b141d','stroke="#c4cbd4"')
   if(!clean)html+=label(x,y+t.R/.254+7,t.id,7,'#e8b975')
  }
  html+=label(b.x+b.w/2,b.y-13,unit(b.w*.254,'mm')+' × '+unit(b.h*.254,'mm'),12,'#b4c8d6')
 }
 html+=window.Formats?.underlay(project,v)||'';
 const pristine=window.Formats?.pristine(project,v);
 const lines=computed.wires.filter(w=>!pristine||!w.sourceTrack)
  .filter(w=>clean||v!=='pcb'||project.eda||layerVisible[w.unrouted||w.implicit?2:w.layer??0]||!w.unrouted&&!w.implicit&&(layerVisible[0]||layerVisible[1])&&w.pcb.some(p=>p.via38))
  .sort((a,b)=>clean||v!=='pcb'||netLayer===0?b.layer-a.layer:a.layer-b.layer);
 const tags34=v==='sch'&&project.pdf34?Eagle34.tags(project,pins,clean):null
 labelPlan=v==='sch'&&tags34===null?planLabels(project.parts,lines,pins):new Map()
 // A board goes under its leads and plug-in parts irrespective of XML order.
 const hosts=v==='bb'?project.parts.filter(p=>p.header14||p.mcu14&&Controllers.rail(p)||!p.mcu14&&p.type==='custom'&&developmentBoard(p)&&!p.adapter18):[]
 const raised=new Set(hosts)
 for(const p of hosts)html+=paintPart(p,v,clean)
 return html+(tags34??(lines.map(w=>paintWire(w,v,clean)).join('')+(v==='sch'?branches15(lines):'')))+project.parts.map(p=>{
  if(raised.has(p))return ''
  if(v==='bb'&&p.type==='ground'&&p.reference21&&pins[p.reference21]){
   const a=pins[p.reference21]
   return '<text pointer-events="none" x="'+(a.x+6)+'" y="'+(a.y-7)+'" fill="#13604c" stroke="white" stroke-width="2.5" paint-order="stroke" font-size="10" font-weight="700">0 V</text>'
  }
  const image=paintPart(p,v,clean)
  if(v==='bb'&&!clean&&project.breadboard&&!p.anchor14&&!Benches.accessory(p))
   return '<g data-lift37="'+p.id+'">'+image+'</g>'
  return image
 }).join('')+(clean?'':Review.render(v)+(v==='bb'?Replug32.handles():''))
}
let mounted37=null
function draw(){
 Studio.ticks()
 if(view==='code')return;
 // Keep the hit SVG node alive through touchstart. Older WebViews drop the
 // entire gesture when its original target disappears during pointerdown.
 if(touches.size===1&&touches.values().next().value.type==='pointerdown'&&touches.values().next().value.pointerType!=='mouse'){
  pending();return
 }
 stage.dataset.plane=view;
 const w=canvas.clientWidth/scale,h=canvas.clientHeight/scale,ll=cx-w/2,tt=cy-h/2;
 canvas.setAttribute('viewBox',[ll,tt,w,h].join(' '));canvas.setAttribute('class',drag?.kind==='pan'?'pan':tool);
 let spacing=(view==='bb'?16:view==='pcb'?pcbGrid:10);
 while(spacing*scale<12)spacing*=2;
 const g=`<defs><pattern id="mesh" width="${spacing}" height="${spacing}" patternUnits="userSpaceOnUse" x="${-spacing/2}" y="${-spacing/2}">${dot(spacing/2,spacing/2,.77/scale,view==='pcb'?'#74859490':view==='sch'?'#94a8ad9a':document.body.classList.contains('light10')?'#8da2afaa':'#8296aa73')}</pattern></defs>`;
 const board=view==='bb'&&project.breadboard?Benches.atlas(project):null
 const camera=[ll,tt,w,h,spacing,showGrid].join('|')
 const overlay='<g pointer-events="none" id="pending"></g>'
 if(board&&mounted37?.board===board&&mounted37.camera===camera&&mounted37.layer.isConnected){
  // Replacing every socket and legend on a wire selection used to dominate
  // large multi-board edits. The board remains under the interactive layer.
  mounted37.layer.innerHTML=renderScene(view,false,true)
 }else{
  const prefix=defs+g+(showGrid?rect(ll,tt,w,h,0,'url(#mesh)'):'')
  if(board){
   const deck=board.art
   canvas.innerHTML=prefix+'<g id="deck37" pointer-events="none">'+deck+'</g><g id="moving37">'+renderScene(view,false,true)+'</g>'+overlay
   mounted37={board,camera,layer:canvas.querySelector('#moving37')}
  }else{
   mounted37=null
   canvas.innerHTML=prefix+renderScene(view)+overlay
  }
 }
 updateEdge();
 $('#percent').textContent=Math.round(scale*100)+'%';pending()
}
function pending(){
 const el=$('#pending');if(!el)return;
 el.innerHTML=Wiring.preview()
}
function embedded15(scene){
 return Array.from(new Set(Array.from(scene.matchAll(/href="#(part15-[a-z0-9_]+)"/g),m=>m[1]))).map(id=>document.getElementById(id)?.outerHTML||'').join('')
}
function exportArt(){
 const v=activeView(),{l,t,w,h}=bounds(v),scene=renderScene(v,true)
 const embedded=embedded15(scene)
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(w)}" height="${Math.ceil(h)}" viewBox="${l} ${t} ${w} ${h}">${defs}<defs>${embedded}</defs>${rect(l,t,w,h,0,'#fff')}${scene}</svg>`
}
