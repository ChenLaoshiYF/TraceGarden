'use strict';
const canvas=$('#canvas'),stage=$('#stage'),bbArt=breadboard();
let project=demo(),view='bb',tool='select',selected='D1',running=false,routeStart='',corners=[],focusNet='',computed,analysis,problems=[],pins={},pointer={x:400,y:240},drag=null,netLayer=0;
let scale=1,cx=400,cy=295,hasFit=true,showGrid=true;
const vNames={bb:'面包板',sch:'原理图',pcb:'PCB',code:'代码'};
const component=()=>project.parts.find(p=>p.id===selected),wire=()=>project.wires.find(w=>w.id===selected);
const activeView=()=>view==='code'?'sch':view;
function analyze(){
 computed=conductive(project);
 analysis=Engine.analyze({...computed,parts:computed.parts.filter(p=>p.type!=='note')});
 problems=analysis.issues.slice();
 if(view==='pcb'){
  problems.push(...Engine.check(computed,pinPositions(project,'pcb'),analysis));
  const left=computed.wires.filter(w=>w.unrouted||w.implicit).length;
  if(left)problems.push({level:'warning',message:left+' 条飞线尚未布线。'})
 }
}
function bounds(v){
 let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
 const add=(x,y,w=0,h=w)=>{l=Math.min(l,x-w);r=Math.max(r,x+w);t=Math.min(t,y-h);b=Math.max(b,y+h)};
 if(v==='bb'&&project.breadboard){add(400,235,285,180);add(400,498,120,53)}
 if(v==='pcb'){const a=project.board;add(a.x,a.y);add(a.x+a.w,a.y+a.h)}
 for(const p of project.parts){
  const {x,y}=p[v],a=v==='bb'?(p.type==='battery'?120:58):v==='pcb'?28:62;
  add(x,y,a,v==='bb'?59:v==='pcb'?26:48)
 }
 for(const w of project.wires)for(const q of w[v])add(q.x,q.y,9);
 for(const q of Object.values(pinPositions(project,v)))add(q.x,q.y,24);
 if(!Number.isFinite(l))add(400,250,310,220);
 return {l:l-22,t:t-22,w:r-l+44,h:b-t+44}
}
function fit(){
 const {l,t,w,h}=bounds(activeView());
 scale=Math.max(.001,Math.min(2.5,(stage.clientWidth-30)/w,Math.max(110,stage.clientHeight-142)/h));
 cx=l+w/2;cy=t+h/2-9/scale;hasFit=true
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
function paintWire(w,v,clean){
 if(w.derived&&v!=='pcb'&&w.a.split(':')[0]===w.b.split(':')[0])return '';
 const start=pins[w.a],end=pins[w.b];if(!start||!end)return '';
 const isBB=v==='bb',isPCB=v==='pcb',pts=[start,...w[v],end];
 const d=curve(pts,isBB?16:(isPCB?0:2)),hot=!clean&&(w.id===selected||analysis.pinNet[w.a]===focusNet),fly=w.implicit||isPCB&&w.unrouted;
 const c=fly?(isPCB?'#ffefd4':'#13a17c'):isPCB?(w.layer?'#4595ff':'#eb5357'):isBB?w.color:'#168578';
 let result=!clean&&!w.derived?path(d,'transparent',15,`class="wirehit" data-wire="${w.id}"`):'';
 result+='<g pointer-events="none">';
 if(hot)result+=path(d,'#5cddc4',isBB?14:7,'opacity=".55"');
 if(isBB&&!fly)result+=path(d,'#17252b40',8,'transform="translate(0 3)"')+path(d,'#152f35a0',7.6);
 result+=path(d,c,fly?1.7:isBB?6.5:isPCB?1.4:2.6,fly?'stroke-dasharray="5 4"':'');
 if(isBB&&!fly)result+=path(d,'#ffffff56',1.6,'transform="translate(-.7 -1.4)"');
 result+='</g>';
 if(!clean&&w.id===selected)result+=w[v].map((q,i)=>dot(q.x,q.y,isPCB?3.7:5,'white',`class="bend" data-bend="${i}"`)).join('');
 return result
}
function footprint(p){
 let len=p.type==='custom'?Math.max(20,Math.ceil(p.pins.length/2)*10):p.type==='resistor'||p.type==='diode'||p.type==='inductor'?31:26;
 return p.type==='led'||p.type==='capacitor'?dot(0,0,11,'none','stroke="#e9efe3" stroke-width="1"'):rect(-len/2,p.type==='custom'?-10:-6,len,p.type==='custom'?20:12,2,'none','stroke="#e9efe3" stroke-width="1"')
}
function paintPart(p,v,clean){
 const original=window.Formats?.partSVG(p,v,clean,!clean&&p.id===selected);if(original)return original;
 const {x,y,r}=p[v],a=localPins(p,v),isBB=v==='bb',isPCB=v==='pcb',isLED=p.type==='led',isNote=p.type==='note';
 const hi=!clean&&p.id===selected,runningLED=running&&analysis.readings[p.id]?.current>0.00005;
 let w=isPCB?Math.max(16,...a.map(t=>Math.abs(t.x)+5)):p.type==='battery'&&isBB?120:!isBB&&p.type==='custom'?78:isNote?66:Math.max(31,...a.map(t=>Math.abs(t.x)+6));
 let h=isPCB?Math.max(14,...a.map(t=>Math.abs(t.y)+4)):p.type==='battery'&&isBB?50:p.type==='custom'?Math.max(37,...a.map(t=>Math.abs(t.y)+12)):isBB&&isLED?35:29;
 const shift=isBB&&isLED?-24:isBB&&p.type==='ground'?15:0;
 let s=`<g class="part" data-part="${p.id}" transform="translate(${x} ${y}) rotate(${r})">`;
 if(!clean)s+=rect(-w,shift-h,2*w,h*2,5,'transparent');
 if(hi){
  s+=rect(-w,shift-h,2*w,h*2,5,'#16b0870e',`stroke="${isPCB?'#abffe3':'#179e88'}" stroke-width="${isPCB?1:1.7}" stroke-dasharray="5 3"`);
  for(let ax of [-w,w])for(let ay of [shift-h,shift+h])s+=rect(ax-2.8,ay-2.8,5.6,5.6,1,'white','stroke="#168976" stroke-width="1.2"')
 }
 if(isBB)s+=`<g filter="url(#lift)">${bodyArt(p,runningLED)}</g>`;
 else if(isPCB&&!isNote)s+=footprint(p);
 else s+=symbolArt(p);
 if(!isNote){
  if(isBB){
   let yy=shift+h+15;
   const width=Math.max(34,Math.min(120,p.id.length*7+10));
   s+='<g transform="rotate('+((r%360+360)%360===180?180:0)+' 0 '+(yy-4)+')">'+rect(-width/2,yy-13,width,18,5,hi?'#13786a':'#fdfefd','stroke="#97aaa955"')+label(0,yy,p.id.slice(0,15),11,hi?'#fff':'#4b5d63')+'</g>'
  }else if(isPCB)s+=label(0,-h-4,p.id,8,'#fff');
  else s+=label(0,-h-8,p.id,14,'#345063')+label(0,h+16,caption(p).slice(0,15),13,'#1c7765')
 }
 s+='</g>';
 for(let i=0;i<a.length;i++){
  const id=p.id+':'+i,{x:xx,y:yy}=pins[id],hot=!clean&&(id===routeStart||analysis.pinNet[id]===focusNet);
  if(isPCB)s+=dot(xx,yy,3.4,'#e4ad53')+dot(xx,yy,1.57,'#163335');
  else s+=dot(xx,yy,isBB?4:3.4,isBB?'#576468':'#faffff',`stroke="${isBB?'#dfe4df':'#1d837e'}" stroke-width="1.6"`)+ (isBB?dot(xx,yy,1.75,'#eff1ee'):'');
  if(!clean)s+=`<circle cx="${xx}" cy="${yy}" r="${isPCB?4.6:isBB?8:7}" class="hit ${hot?'hot':''}" data-pin="${id}"><title>${p.id} · ${esc(p.pins[i])} · ${analysis.pinNet[id]||''}</title></circle>`
 }
 return s
}
function renderScene(v,clean=false){
 const b=project.board;
 pins=pinPositions(project,v);
 let html=v==='bb'&&project.breadboard?bbArt:'';
 if(v==='pcb'){
  html+=rect(b.x,b.y,b.w,b.h,0,'#142b37','stroke="#d9bd79" stroke-width="1.1" filter="url(#shadow)"')+(!clean&&showGrid?rect(b.x,b.y,b.w,b.h,0,'url(#mesh)'):'');
  html+=label(b.x+b.w/2,b.y-13,unit(b.w*.254,'mm')+' × '+unit(b.h*.254,'mm'),12,'#b4c8d6')
 }
 html+=window.Formats?.underlay(project,v)||'';
 const pristine=window.Formats?.pristine(project,v);
 const lines=computed.wires.filter(w=>!pristine||!w.sourceTrack)
  .filter(w=>clean||v!=='pcb'||project.eda||layerVisible[w.unrouted||w.implicit?2:w.layer??0])
  .sort((a,b)=>clean||v!=='pcb'||netLayer===0?b.layer-a.layer:a.layer-b.layer);
 return html+lines.map(w=>paintWire(w,v,clean)).join('')+project.parts.map(p=>paintPart(p,v,clean)).join('')
}
function draw(){
 if(view==='code')return;
 stage.dataset.plane=view;
 const w=canvas.clientWidth/scale,h=canvas.clientHeight/scale,ll=cx-w/2,tt=cy-h/2;
 canvas.setAttribute('viewBox',[ll,tt,w,h].join(' '));canvas.setAttribute('class',drag?.kind==='pan'?'pan':tool);
 let spacing=(view==='bb'?16:view==='pcb'?pcbGrid:10);
 while(spacing*scale<12)spacing*=2;
 const g=`<defs><pattern id="mesh" width="${spacing}" height="${spacing}" patternUnits="userSpaceOnUse" x="${-spacing/2}" y="${-spacing/2}">${dot(spacing/2,spacing/2,1/scale,view==='pcb'?'#42515b':'#b8c2cd')}</pattern></defs>`;
 canvas.innerHTML=defs+g+(showGrid?rect(ll,tt,w,h,0,'url(#mesh)'):'')+renderScene(view)+'<g pointer-events="none" id="pending"></g>';
 updateEdge();
 $('#percent').textContent=Math.round(scale*100)+'%';pending()
}
function pending(){
 const el=$('#pending');if(!el)return;
 el.innerHTML=routeStart&&pins[routeStart]?path(curve([pins[routeStart],...corners,pointer],5),'#158b75',2.4,'stroke-dasharray="6 4"'):''
}
function exportArt(){
 const v=activeView(),{l,t,w,h}=bounds(v);
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(w)}" height="${Math.ceil(h)}" viewBox="${l} ${t} ${w} ${h}">${defs}${rect(l,t,w,h,0,'#fff')}${renderScene(v,true)}</svg>`
}
