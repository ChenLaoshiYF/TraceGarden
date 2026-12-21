// Fixed camera and planar boards only. Match landmarks in image pixel space.
const Photos=(()=>{
 'use strict'
 function solve(ref,src){
  const [a,b]=ref,[c,d]=src,X=b.x-a.x,Y=b.y-a.y,x=d.x-c.x,y=d.y-c.y,k=x*x+y*y
  if(k<64||X*X+Y*Y<64)throw Error('两处标记过近，请撤回并选择更远的焊盘。')
  const r=(X*x+Y*y)/k,s=(Y*x-X*y)/k
  return [r,s,-s,r,a.x-r*c.x+s*c.y,a.y-s*c.x-r*c.y]
 }
 function board(b,[a,u,v]){
  const i=(u.x-a.x)/b.w,j=(u.y-a.y)/b.w,k=(v.x-a.x)/b.h,l=(v.y-a.y)/b.h
  const det=(i*l-j*k)*b.w*b.h
  if(det<128||i*l-j*k<.15*Math.hypot(i,j)*Math.hypot(k,l))throw Error('板角顺序错误或共线，请按左上、右上、左下重新标记。')
  return [i,j,k,l,a.x-i*b.x-k*b.y,a.y-j*b.x-l*b.y]
 }
 function map([a,b,c,d,e,f],p){return {x:a*p.x+c*p.y+e,y:b*p.x+d*p.y+f}}
 function blend(c,before,after,t,alpha,mode){
  const g=c.getContext('2d');g.save();g.drawImage(before,0,0)
  g.beginPath();g.rect(0,0,c.width*(mode==='wipe'?alpha:1),c.height);g.clip()
  g.globalAlpha=mode==='mix'?alpha:1;g.globalCompositeOperation=mode==='diff'?'difference':'source-over'
  g.transform(...t);g.drawImage(after,0,0);g.restore()
 }
 function overlay(c,q,t,p,alpha){
  const g=c.getContext('2d'),w=Math.max(c.width,c.height)/720,b=q.board
  const pins=pinPositions(q,'pcb'),pt=pos=>map(t,pos)
  g.save();g.globalAlpha=alpha;g.strokeStyle='#39f0d9';g.lineWidth=w*2
  g.beginPath()
  for(const pos of [b,{x:b.x+b.w,y:b.y},{x:b.x+b.w,y:b.y+b.h},{x:b.x,y:b.y+b.h}]){
   const v=pt(pos);g.lineTo(v.x,v.y)
  }
  g.closePath();g.stroke()
  for(const v of p?[p]:q.parts.filter(Assembly.part)){
   const o=pt(v.pcb),angle=(v.pcb.r||0)*Math.PI/180,h=pt({x:v.pcb.x+Math.cos(angle),y:v.pcb.y+Math.sin(angle)})
   const pin=pt(pins[v.id+':0'])
   g.save();g.translate(o.x,o.y);g.rotate(Math.atan2(h.y-o.y,h.x-o.x));g.scale(w,w)
   g.fillStyle='#00f1df';g.strokeStyle='#073846';g.lineWidth=1
   g.beginPath();g.moveTo(-13,-2);g.lineTo(9,-2);g.lineTo(9,-6);g.lineTo(19,0);g.lineTo(9,6);g.lineTo(9,2);g.lineTo(-13,2);g.closePath();g.fill();g.stroke();g.restore()
   g.beginPath();g.arc(pin.x,pin.y,5*w,0,2*Math.PI);g.strokeStyle='#ffb243';g.stroke()
   g.font='bold '+14*w+'px sans-serif';g.fillStyle='white';g.strokeStyle='#142637';g.lineWidth=3*w
   g.strokeText(v.id,o.x+6*w,o.y-14*w);g.fillText(v.id,o.x+6*w,o.y-14*w)
   g.lineWidth=2*w
  }
  g.restore()
 }
 function open(orient=false){
  const q=project,parts=q.parts.filter(Assembly.part)
  const photos=[null,null],marks=[[],[]],names=orient?['电路板']:['返修前','返修后']
  let active=0,ready=false
  modal(orient?'装配　/　拍照核对方向':'装配　/　返修对照',`<div class="instrument" id="panel10"><div id="tool11">
   <div class="split10"><div id="left10">
   <label>标定图片<select id="photoPick13">${names.map((n,i)=>`<option value="${i}">${n}</option>`).join('')}</select></label>
   <div class="buttons13"><button id="loadPhoto13">导入图片</button><button id="capture13">相机 / 拍摄</button></div>
   <p>${orient?'正对元件面拍摄，依次点击板框左上、右上、左下角。青色箭头指向封装局部 +X，橙色圆圈标出首个逻辑引脚。':'每张图片依次点击相同的两个清晰焊盘，尽量选对角。自动校正平移、旋转和等比缩放。'}</p>
   <div class="buttons13"><button id="back13">撤回一点</button><button id="clear13">重标本图</button></div>
   ${orient?`<label>检查位号<select id="orient13"><option value="">全部</option>${parts.map(p=>`<option value="${p.id}">${p.id} · ${esc(p.pins[0])}</option>`).join('')}</select></label>`:
    '<label>对照模式<select id="compare13"><option value="mix">半透明叠加</option><option value="wipe">左右滑动</option><option value="diff">像素差异</option></select></label>'}
   <label>叠加 / 分界<input id="alpha13" type="range" min="0" max="100" value="${orient?90:50}"></label>
   </div><div id="right10">${Assembly.controls}<div id="frame13"><canvas id="image13"></canvas></div>
   <p>${orient?'按照片平面作仿射投影。倾斜视角、镜面或多层板请另核对丝印与实物极性。':'光照和视角会影响差异图。导出结果以返修前图像边界裁切。'}</p></div></div>
   <div class="bottom10"><span role="status" id="notice11"></span><button class="primary" id="exportPhoto13">导出 PNG</button></div>
  </div></div>`)
  const {tell,pick,camera,guard,stop}=Assembly.session(),c=$('#image13'),g=c.getContext('2d'),which=$('#photoPick13')
  function render(){
   const a=photos[active],m=marks[active],target=orient?3:2
   ready=false;$('#exportPhoto13').disabled=true;which.value=active
   $('#back13').disabled=$('#clear13').disabled=!m.length
   c.hidden=!a
   if(!a)return tell('请导入或拍摄'+names[active]+'照片。')
   c.width=a.width;c.height=a.height;g.drawImage(a,0,0)
   for(const [i,p] of m.entries()){
    const r=Math.max(4,Math.max(c.width,c.height)/70)
    g.fillStyle='#ec8e21';g.strokeStyle='#16272f';g.beginPath();g.arc(p.x,p.y,r,0,Math.PI*2);g.fill();g.stroke()
    g.fillStyle='#fff';g.font='bold '+(r*1.5)+'px sans-serif';g.textAlign='center';g.fillText(i+1,p.x,p.y+r*.5)
   }
   if(m.length<target)return tell(names[active]+'　请点选'+(orient?['左上角','右上角','左下角'][m.length]:'焊盘 '+(m.length+1)))
   if(!orient&&marks[1-active].length<2){
    if(!photos[1-active]){active=1-active;which.value=active;c.hidden=true}
    return tell('请标定另一张照片。')
   }
   const alpha=+$('#alpha13').value/100
   try{
    if(orient){
     const t=board(q.board,m),p=parts.find(v=>v.id===$('#orient13').value)
     g.drawImage(a,0,0);overlay(c,q,t,p,alpha);tell(p?`${p.id} · ${p.pcb.r}° · 首脚 ${p.pins[0]}`:'显示 '+parts.length+' 个元件')
    }else{
     const t=solve(...marks)
     c.width=photos[0].width;c.height=photos[0].height
     blend(c,...photos,t,alpha,$('#compare13').value)
     tell('已对齐　'+Math.hypot(...t.slice(0,2)).toFixed(3)+'×　'+(Math.atan2(t[1],t[0])*180/Math.PI).toFixed(2)+'°')
    }
    ready=true;$('#exportPhoto13').disabled=false
   }catch(e){tell(e.message)}
  }
  function load(im){photos[active]=im;marks[active]=[];render()}
  which.onchange=()=>{stop();active=+which.value;render()}
  $('#loadPhoto13').onclick=()=>pick(load);$('#capture13').onclick=()=>camera(load)
  $('#back13').onclick=()=>{marks[active].pop();render()};$('#clear13').onclick=()=>{marks[active]=[];render()}
  c.onclick=e=>{
   if(marks[active].length>=(orient?3:2))return
   const r=c.getBoundingClientRect();marks[active].push({x:(e.clientX-r.left)*c.width/r.width,y:(e.clientY-r.top)*c.height/r.height});render()
  }
  $('#alpha13').oninput=render;$(orient?'#orient13':'#compare13').onchange=render
  $('#exportPhoto13').onclick=guard(()=>ready&&Assembly.save(orient?'orientation':'repair',c))
  render()
 }
 return {open,board,map,solve,blend,overlay}
})()
