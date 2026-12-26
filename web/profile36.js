// Profiles are closed, non-intersecting rings in mm from the board's upper-left.
// The first loop is material. Every other loop is removed on both copper layers.
const Profile36=(()=>{
 'use strict'
 const mm=.254,eps=1e-6,tau=2*Math.PI
 const ok=(b,m)=>{if(!b)throw Error(m)}
 const fix=n=>+n.toFixed(6)
 const close=(p,q,t=eps)=>Math.hypot(p[0]-q[0],p[1]-q[1])<=t
 const pairs=r=>r.map((p,i)=>[p,r[(i+1)%r.length]])
 const area=r=>pairs(r).reduce((s,[[x,y],[u,v]])=>s+x*v-u*y,0)/2
 const cross=([x,y],[X,Y],[a,b])=>(X-x)*(b-y)-(Y-y)*(a-x)
 const dot=(a,b,c)=>(a[0]-b[0])*(c[0]-b[0])+(a[1]-b[1])*(c[1]-b[1])
 function dist(p,a,b){
  const t=Math.max(0,Math.min(1,dot(p,a,b)/(dot(b,a,b)||1)))
  return Math.hypot(p[0]-a[0]-(b[0]-a[0])*t,p[1]-a[1]-(b[1]-a[1])*t)
 }
 function gap(a,b,c,d){
  if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return 0
  return Math.min(dist(a,c,d),dist(b,c,d),dist(c,a,b),dist(d,a,b))
 }
 function inside(r,[x,y]){
  let hit=false
  for(let i=0,j=r.length-1;i<r.length;j=i++){
   const [a,b]=r[j],[c,d]=r[i]
   if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit
  }
  return hit
 }
 function bounds(r){
  const xs=r.map(p=>p[0]),ys=r.map(p=>p[1])
  const x=Math.min(...xs),y=Math.min(...ys)
  return {x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y}
 }
 const size=b=>({w:fix(b.w*mm),h:fix(b.h*mm)})
 const rect=(w,h)=>[[0,0],[w,0],[w,h],[0,h]]
 const loops=b=>b.profile36||[rect(size(b).w,size(b).h)]
 function metrics(rs){
  const values=rs.map(r=>Math.abs(area(r)))
  return {...bounds(rs[0]),cutouts:rs.length-1,vertices:rs.reduce((s,r)=>s+r.length,0),
   area:fix(values[0]-values.slice(1).reduce((a,b)=>a+b,0)),
   perimeter:fix(rs.flatMap(pairs).reduce((s,[a,b])=>s+Math.hypot(a[0]-b[0],a[1]-b[1]),0))}
 }
 function check(rs){
  ok(Array.isArray(rs)&&rs.length&&rs.length<=33,'需要一个外框和不超过 32 个内铣槽')
  let count=0
  const edges=[]
  for(const [k,r] of rs.entries()){
   ok(Array.isArray(r)&&r.length>=3&&(count+=r.length)<=2048,'每圈至少 3 点，合计不超过 2048 点')
   ok(r.every(p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=100000)),'坐标超限或格式错误')
   ok(Math.abs(area(r))>.001,'第 '+(k+1)+' 圈没有有效面积')
   for(let i=0;i<r.length;i++){
    const a=r[i],b=r[(i+1)%r.length],c=r[(i+2)%r.length]
    ok(!close(a,b,.00001),'轮廓存在零长度边')
    ok(Math.abs(cross(a,b,c))>1e-10||dot(a,b,c)<0,'相邻线段重叠')
    edges.push({a,b,k,i,min:Math.min(a[0],b[0]),max:Math.max(a[0],b[0])})
   }
   if(k){
    ok(inside(rs[0],r[0]),'内铣槽必须完全位于板内')
    for(let j=1;j<k;j++)ok(!inside(rs[j],r[0])&&!inside(r,rs[j][0]),'槽中不能嵌套孤岛')
   }
  }
  edges.sort((a,b)=>a.min-b.min)
  for(let i=0;i<edges.length;i++){
   const u=edges[i]
   for(let j=i+1;j<edges.length&&edges[j].min<=u.max+eps;j++){
    const v=edges[j],n=Math.abs(u.i-v.i)
    if(v.k===u.k&&(n===1||n===rs[u.k].length-1))continue
    ok(gap(u.a,u.b,v.a,v.b)>eps,'轮廓交叉、相切或重复。请分开边界')
   }
  }
  const m=metrics(rs)
  ok(m.w>=5-eps&&m.h>=5-eps&&m.w<=2000+eps&&m.h<=2000+eps,'板框长宽须在 5 至 2000 mm 之间')
  return m
 }
 function normalize(src,sort=false){
  ok(Array.isArray(src)&&src.length&&src.length<=33,'未找到闭合轮廓')
  let n=0
  let rs=src.map(r=>{
   ok(Array.isArray(r)&&(n+=r.length)<=2081&&r.length>=3&&r.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)),'轮廓数据无效或过密')
   if(close(r[0],r.at(-1)))r=r.slice(0,-1)
   return r
  })
  if(sort)rs.sort((a,b)=>Math.abs(area(b))-Math.abs(area(a)))
  const {x,y}=bounds(rs[0])
  rs=rs.map(r=>r.map(([a,b])=>[fix(a-x),fix(b-y)]))
  check(rs);return rs
 }
 function test(b){
  const rs=loops(b),edges=rs.flatMap(pairs)
  const local=p=>[(p.x-b.x)*mm,(p.y-b.y)*mm]
  function margin(a,z=a){
   if(!inside(rs[0],a)||rs.slice(1).some(r=>inside(r,a)))return -1
   let v=Infinity
   for(const [c,d] of edges){
    v=Math.min(v,a===z?dist(a,c,d):gap(a,z,c,d))
    if(v<=eps)return 0
   }
   return v
  }
  return {margin,segment:(a,z=a,clearance=5*mm)=>margin(local(a),a===z?undefined:local(z))>=clearance-eps}
 }
 function validateBoard(b){
  const m=check(b.profile36)
  ok(Math.abs(m.x)<eps&&Math.abs(m.y)<eps&&Math.abs(m.w-b.w*mm)<eps&&Math.abs(m.h-b.h*mm)<eps,'长宽与异形板轮廓不符，请在板形编辑器中缩放')
  if(b.mount11){
   const t=test(b)
   for(const h of Fixture.holes(b))ok(t.margin([h.x,h.y])>=h.R-eps,h.id+' 安装孔或螺柱与板边、铣槽冲突')
  }
 }
 function make(b,src){
  const rs=normalize(src),m=metrics(rs),out={...b,w:m.w/mm,h:m.h/mm,profile36:rs}
  validateBoard(out)
  return out
 }
 function scale(b,w,h){
  const s=size(b)
  return make(b,loops(b).map(r=>r.map(([x,y])=>[x*w/s.w,y*h/s.h])))
 }
 function arc(cx,cy,rx,ry,start,angle){
  ok([cx,cy,rx,ry,start,angle].every(Number.isFinite)&&rx>0&&ry>0&&Math.abs(angle)<=tau+eps,'圆弧参数无效')
  // Maximum sagitta 0.02 mm, multiples of four preserve cardinal extrema.
  const angleStep=2*Math.acos(Math.max(-1,1-.02/Math.max(rx,ry)))
  const n=4*Math.ceil(Math.abs(angle)/(4*Math.min(angleStep,Math.PI/12)))
  ok(n>0&&n<=2048,'圆弧过密或退化')
  return Array.from({length:n+1},(_,i)=>{
   const a=start+angle*i/n;return [cx+rx*Math.cos(a),cy+ry*Math.sin(a)]
  })
 }
 function preset(kind,w,h,r=5){
  ok([w,h,r].every(Number.isFinite)&&w>0&&h>0,'尺寸无效')
  const oval=(a,b)=>arc(w/2,h/2,a/2,b/2,0,tau).slice(0,-1)
  let out
  if(kind==='rect')out=[rect(w,h)]
  else if(kind==='ellipse')out=[oval(w,h)]
  else if(kind==='ring'){ok(r>0&&2*r<Math.min(w,h),'环宽须小于短边一半');out=[oval(w,h),oval(w-2*r,h-2*r)]}
  else if(kind==='round'){
   ok(r>0&&r<=Math.min(w,h)/2,'圆角半径不可超过短边一半')
   const a=[[w-r,r],[w-r,h-r],[r,h-r],[r,r]].flatMap(([x,y],i)=>arc(x,y,r,r,(i-1)*tau/4,tau/4))
   out=[a.filter((p,i)=>!i||!close(p,a[i-1]))]
  }else if(kind==='l')out=[[[0,0],[w*.62,0],[w*.62,h*.42],[w,h*.42],[w,h],[0,h]]]
  else if(kind==='u')out=[[[0,0],[w*.34,0],[w*.34,h*.53],[w*.66,h*.53],[w*.66,0],[w,0],[w,h],[0,h]]]
  else if(kind==='hex')out=[[[w*.25,0],[w*.75,0],[w,h*.5],[w*.75,h],[w*.25,h],[0,h*.5]]]
  else if(kind==='slot')out=[rect(w,h),rect(w*.25,h*.35).map(([x,y])=>[x+.375*w,y+.325*h])]
  else failKind()
  function failKind(){throw Error('未知板形')}
  return normalize(out)
 }
 const world=b=>loops(b).map(r=>r.map(([x,y])=>({x:b.x+x/mm,y:b.y+y/mm})))
 const path=rs=>rs.map(r=>'M'+r.map(p=>p.join(',')).join('L')+'Z').join('')
 function draw(b,grid){
  const d=path(world(b).map(r=>r.map(p=>[p.x,p.y])))
  return '<g fill-rule="evenodd"><path d="'+d+'" transform="translate(0 2)" fill="#997948" filter="url(#shadow)"/><path d="'+d+'" fill="url(#solder15)" stroke="#e1ba6b" stroke-width=".65"/>'+(grid?'<path d="'+d+'" fill="url(#mesh)"/>':'')+'</g>'
 }
 function svg(b){
  const {w,h}=size(b)
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" viewBox="0 0 '+w+' '+h+'"><path fill="none" stroke="black" stroke-width="0.1" d="'+path(loops(b))+'"/></svg>'
 }
 function plan(q,b){
  ok(!q.eda,'请先另存为可编辑的本地板框')
  const t={...q,board:b}
  validate(t)
  const c=conductive(t)
  const issues=Engine.check(c,pinPositions(t,'pcb'))
  return {board:b,...metrics(loops(b)),issues,unrouted:c.wires.filter(w=>w.unrouted||w.implicit).length}
 }
 return {size,world,loops,draw,test,make,metrics,preset,check,normalize,scale,validateBoard,arc,svg,plan,path,pairs}
})()
