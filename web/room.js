// Planar, conservative assembly envelopes. All distances here are in mm.
const Room=(()=>{
 'use strict'
 const F=Fixture,limit=F.valid
 const cfg={width:5,depth:4,z:3,heat:0,quiet:0,travel:0,radius:0,cable:0,dir:0,turn:1}
 const type=p=>p.pins?.length&&p.type!=='note'&&p.type!=='junction'
 const enabled=q=>!!q.board.cap11||q.parts.some(p=>p.room11)
 function verifyPart(p){
  const r=p.room11
  if(!type(p)||!r)throw Error('元件不支持装配约束。')
  for(const k of ['width','depth','z'])limit(r[k],'外形尺寸',.01,2000)
  for(const k of ['heat','quiet','travel','radius','cable'])limit(r[k],'空间余量',0,2000)
  limit(r.dir,'方向',0,3,true);limit(r.turn,'转向',0,1,true)
  if(r.radius||r.cable){
   if(!r.travel||!r.cable||r.radius<r.cable/2)throw Error('线束需要正的插入行程和线径，中心弯曲半径至少为线径一半。')
  }
  if(r.lens!==undefined){
   if(p.type!=='led'||!r.lens)throw Error('光轴需要 LED。')
   limit(r.lens.x,'光轴 X',0,5000);limit(r.lens.y,'光轴 Y',0,5000);limit(r.lens.tol,'允许偏差',0,100)
  }
 }
 function verifyCap(b){
  const v=b.cap11,{w,h}=F.dims(b)
  if(!v)throw Error('限高区域不完整。')
  limit(v.left,'左边距',0,w);limit(v.bottom,'下边距',0,h)
  limit(v.width,'区域宽度',.01,w+1e-6);limit(v.depth,'区域长度',.01,h+1e-6);limit(v.z,'限高',0,2000)
  if(v.left+v.width>w+1e-6||v.bottom+v.depth>h+1e-6)throw Error('限高区域超出板框。')
  return {x:v.left+v.width/2,y:h-v.bottom-v.depth/2,w:v.width,h:v.depth}
 }
 const touch=(a,b)=>Math.abs(a.x-b.x)*2<a.w+b.w-1e-7&&Math.abs(a.y-b.y)*2<a.h+b.h-1e-7
 function clip(a,b,t,pad){
  let lo=0,hi=1
  for(const k of ['x','y']){
   const half=(k==='x'?t.w:t.h)*.5+pad
   const d=b[k]-a[k],l=t[k]-a[k]-half,r=l+half*2
   if(!d){if(l>0||r<0)return false;continue}
   lo=Math.max(lo,Math.min(l/d,r/d));hi=Math.min(hi,Math.max(l/d,r/d))
   if(lo>hi)return false
  }
  return true
 }
 function zones(b,p){
  const r=p.room11,v=F.body(b,p),list=[]
  function add(name,outer){list.push({name,...outer})}
  if(!r)return list
  for(const [key,name] of [['heat','散热'],['quiet','晶振']])if(r[key]>0)add(name,{...v,w:v.w+2*r[key],h:v.h+2*r[key]})
  if(r.travel>0){
   const a=p.pcb.r*Math.PI/180+r.dir*Math.PI/2,c=Math.cos(a),s=Math.sin(a)
   const half=(r.dir%2?r.depth:r.width)/2,width=r.dir%2?r.width:r.depth
   function local(name,d,e,w,h){
    add(name,{x:v.x+c*d-s*e,y:v.y+s*d+c*e,w:Math.abs(c*w)+Math.abs(s*h),h:Math.abs(s*w)+Math.abs(c*h)})
   }
   local('插拔',half+r.travel/2,0,r.travel,width)
   if(r.radius){
    const span=r.radius+r.cable
    local('线束',half+r.travel+r.radius/2,(r.turn?1:-1)*r.radius/2,span,span)
   }
  }
  return list
 }
 function run(q,pins){
  const b=q.board,{h}=F.dims(b),issues=[],areas=[],parts=q.parts.filter(type)
  const cap=b.cap11&&verifyCap(b),anchors=F.holes(b)
  const shapes=parts.map(p=>({p,...F.body(b,p)}))
  let work=0,missing=0
  const used=new Set()
  function flag(id,text){
   const key=id+' '+text
   if(used.has(key))return
   used.add(key);issues.push({id,message:text,level:'error'})
   if(issues.length>200)throw Error('装配冲突超过 200 处，请分区修正。')
  }
  const count=()=>{if(++work>1000000)throw Error('装配检查规模过大，请按子板检查。')}
  if(cap)areas.push({...cap,name:'限高',id:''})
  for(const a of shapes){
   const p=a.p,id=p.id,r=p.room11
   if(cap&&touch(cap,a)){
    if(!r)missing++
    else if(r.z>b.cap11.z+1e-7)flag(id,id+' 高度超出限制 '+(r.z-b.cap11.z).toFixed(3)+' mm')
   }
   if(!r)continue
   if(r.lens){
    const lens={x:r.lens.x,y:h-r.lens.y},d=Math.hypot(a.x-lens.x,a.y-lens.y)
    if(d>r.lens.tol+1e-6)flag(id,id+' 光轴偏离 '+d.toFixed(3)+' mm')
   }
   for(const area of zones(b,p)){
    areas.push({...area,id})
    const label=id+' '+area.name+'区'
    for(const t of shapes){
     count()
     if(id!==t.p.id&&touch(t,area))flag(t.p.id,label+' 与 '+t.p.id+' 干涉')
    }
    for(const hole of anchors){
     if(touch(area,{...hole,w:2*hole.R,h:2*hole.R}))flag(id,label+' 与螺柱 '+hole.id+' 干涉')
    }
    if(area.name!=='晶振')continue
    const own=id+':'
    for(const [k,v] of Object.entries(pins)){
     count()
     if(!k.startsWith(own)&&touch(area,{...F.point(b,v),w:1.7272,h:1.7272}))flag(k.split(':')[0],label+' 包含焊盘 '+k)
    }
    for(const w of q.wires){
     if(w.implicit||w.unrouted||w.a.startsWith(own)||w.b.startsWith(own))continue
     let t=F.point(b,pins[w.a])
     for(const v of [...w.pcb,pins[w.b]]){
      count()
      const u=F.point(b,v)
      if(clip(t,u,area,.1778)){flag(w.id,label+' 穿过其他走线 '+w.id);break}
      t=u
     }
    }
   }
  }
  return {issues,areas,shapes,missing}
 }
 function overlay(q,pins,focus=''){
  const b=q.board,unit=.254
  const {areas,shapes,issues}=run(q,pins),bad=new Set(issues.map(e=>e.id))
  let art=''
  const colors={'晶振':'#c093f8','散热':'#fd9357','插拔':'#58d8c1','限高':'#609fe8','线束':'#e1c86a'}
  function box(a,color,opacity){
   art+=rect(b.x+(a.x-a.w/2)/unit,b.y+(a.y-a.h/2)/unit,a.w/unit,a.h/unit,0,color,'fill-opacity="'+opacity+'" stroke="'+color+'" stroke-width=".85" stroke-dasharray="3 2"')
  }
  for(const a of areas)box(a,colors[a.name],.18)
  for(const a of shapes){
   const id=a.p.id,r=a.p.room11
   if(a.w)box(a,bad.has(id)?'#ff7165':id===focus?'#f0cc6e':'#93b3cb',.18)
   if(r?.lens){
    const x=b.x+r.lens.x/unit,y=b.y+b.h-r.lens.y/unit
    art+=dot(x,y,r.lens.tol/unit,'none','stroke="#75e4ac"')+path('M'+(x-5)+' '+y+'h10M'+x+' '+(y-5)+'v10','#75e4ac',1)
   }
  }
  return '<g pointer-events="none">'+art+'</g>'
 }
 return {type,cfg,enabled,verifyPart,verifyCap,zones,run,overlay}
})()
