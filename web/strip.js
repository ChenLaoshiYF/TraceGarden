// Independent top-side coordinates, 1-based at the UI and 0-based inside this module.
const Strip=(()=>{
 'use strict'
 const valid=Fixture.valid
 function config(s){
  valid(s.cols,'孔列数',6,90,true);valid(s.rows,'孔行数',6,90,true)
  if(!Array.isArray(s.locks)||s.locks.length>256)throw Error('手工布局条目过多。')
  const ids=new Set()
  for(const item of s.locks){
   if(!item||typeof item.id!=='string'||ids.has(item.id)||!/^[\w-]{1,100}$/.test(item.id))throw Error('元件位置条目无效。')
   ids.add(item.id)
   valid(item.x,'列',0,s.cols-1,true);valid(item.y,'行',0,s.rows-1,true);valid(item.r,'角度索引',0,3,true)
  }
 }
 function footprint(p,r,map){
  const raw=localPins(p,'pcb'),pts=[]
  const cs=[1,0,-1,0][r],sn=[0,1,0,-1][r]
  if(raw.length!==p.pins.length)throw Error(p.id+' 引脚数与封装不符。')
  for(const [i,a] of raw.entries()){
   const id=p.id+':'+i,x=(a.x*cs-a.y*sn)/10,y=(a.y*cs+a.x*sn)/10
   if(!map[id])throw Error(id+' 未找到网络。')
   pts.push({id,x,y,net:map[id]})
  }
  const l=Math.min(...pts.map(a=>a.x)),t=Math.min(...pts.map(a=>a.y))
  const used=new Set()
  for(const a of pts){
   a.x-=l;a.y-=t
   if(!Number.isInteger(a.x)||!Number.isInteger(a.y)||used.has(a.x+','+a.y))throw Error(p.id+' 不符合 2.54 mm 孔距。')
   used.add(a.x+','+a.y)
  }
  return {id:p.id,w:1+Math.max(...pts.map(a=>a.x)),h:1+Math.max(...pts.map(a=>a.y)),pts,r}
 }
 function plan(q,s){
  config(s)
  if(q.eda)throw Error('外部封装请先核对孔距。')
  const {cols,rows}=s,locks=new Map(s.locks.map(t=>[t.id,t]))
  const net=Engine.analyze(conductive(q)).pinNet
  const parts=q.parts.filter(p=>p.pins.length&&p.type!=='note'&&p.type!=='junction')
  if(!parts.length||parts.length>128||parts.reduce((n,p)=>n+p.pins.length,0)>512)throw Error('需要 1 至 128 个器件，总计不超过 512 脚。')
  parts.sort((p,q)=>Number(locks.has(q.id))-Number(locks.has(p.id))||p.bb.y-q.bb.y||p.bb.x-q.bb.x)
  const placed=[],pins=[],cuts=[],jumpers=[],segments=[]
  let checks=0,costs=0
  for(const p of parts){
   let best=null,score=Infinity
   const lock=locks.get(p.id)
   const choices=lock?[lock.r]:[0,1]
   for(const r of choices){
    const a=footprint(p,r,net)
    if(a.pts.some(u=>a.pts.some(v=>u.y===v.y&&u.net!==v.net&&Math.abs(u.x-v.x)<2)))continue
    const endX=lock?lock.x:cols-a.w-1,endY=lock?lock.y:rows-a.h-1
    for(let y=lock?lock.y:1;y<=endY;y++)for(let x=lock?lock.x:1;x<=endX;x++){
     if(++checks>1000000)throw Error('布局搜索过大，请减少器件或缩小孔板。')
     if(x+a.w>cols||y+a.h>rows)continue
     // One free row and one free column around each pin envelope.
     if(placed.some(b=>x<=b.x+b.w&&x+a.w>=b.x&&y<=b.y+b.h&&y+a.h>=b.y))continue
     let cost=y*.72+x*.42
     for(const u of a.pts){
      let min=cols+rows
      if((costs+=pins.length)>25000000)throw Error('布局规模较大，请按子电路处理。')
      for(const t of pins){
       const d=Math.abs(u.x+x-t.x),e=Math.abs(u.y+y-t.y)
       if(t.net===u.net)min=Math.min(min,d+e*2+(e?4:-7))
       else if(!e)cost+=1.8
      }
      if(min!==cols+rows)cost+=min
     }
     if(cost>=score)continue
     score=cost;best={...a,x,y,fixed:!!lock}
    }
   }
   if(!best)throw Error(p.id+' 无法放入。请增加行列、修改方向或解除固定。')
   placed.push(best)
   for(const a of best.pts)pins.push({...a,x:a.x+best.x,y:a.y+best.y})
  }
  const groups=new Map()
  for(let y=0;y<rows;y++){
   const row=pins.filter(p=>p.y===y).sort((a,b)=>a.x-b.x)
   let previous=null
   for(const pin of row){
    if(previous&&previous.net!==pin.net){
     const x=Math.floor((pin.x+previous.x)/2)
     if(x<=previous.x||x>=pin.x)throw Error('相邻异网引脚之间没有可切断的空孔。')
     cuts.push({x,y,left:previous.net,right:pin.net})
    }
    if(!previous||previous.net!==pin.net){
     const seg={net:pin.net,row:y,pins:[]}
     segments.push(seg)
     if(!groups.has(pin.net))groups.set(pin.net,[])
     groups.get(pin.net).push(seg)
    }
    segments.at(-1).pins.push(pin)
    previous=pin
   }
  }
  // Minimum spanning tree between disconnected strip sections of each electrical net.
  for(const [net,list] of groups){
   const edges=[]
   for(let i=0;i<list.length;i++)for(let j=0;j<i;j++){
    let best=null
    for(const a of list[i].pins)for(const b of list[j].pins){
     const length=Math.hypot(a.x-b.x,a.y-b.y)*2.54
     if(!best||length<best.length)best={a,b,length,net,i,j}
    }
    edges.push(best)
   }
   const parent=list.map((_,i)=>i)
   function root(i){while(i!==parent[i])i=parent[i];return i}
   for(const e of edges.sort((a,b)=>a.length-b.length)){
    const l=root(e.i),r=root(e.j)
    if(l!==r){parent[l]=r;jumpers.push(e)}
   }
  }
  const result={cols,rows,cuts,placed,pins,jumpers}
  audit(result)
  return result
 }
 function audit(plan){
  const {rows,cols,pins,cuts,jumpers}=plan
  const index=p=>p.x+p.y*cols
  const broken=new Set(cuts.map(index)),parent=Array.from({length:rows*cols},(_,i)=>i)
  function root(i){while(i!==parent[i])i=parent[i];return i}
  function join(a,b){parent[root(a)]=root(b)}
  for(let i=1;i<parent.length;i++)if(i%cols&&!broken.has(i)&&!broken.has(i-1))join(i-1,i)
  for(const j of jumpers)join(index(j.a),index(j.b))
  const nets=new Map(),physical=new Map(),used=new Set()
  for(const p of pins){
   const i=index(p),key=root(i)
   if(used.has(i)||broken.has(i))throw Error('切口压脚或引脚重合 '+p.id)
   if(nets.has(p.net)&&nets.get(p.net)!==key)throw Error('跳线缺失 '+p.net)
   if(physical.has(key)&&physical.get(key)!==p.net)throw Error('铜条短接 '+p.net)
   physical.set(key,p.net);nets.set(p.net,key);used.add(i)
  }
  return nets.size
 }
 function csv(a){
  const rows=[['任务','顶视列','顶视行','底视列','底视行','目标顶视列','目标顶视行','网络','引脚或切口两侧','跨距_mm']]
  const row=(task,p,other,net,detail,length)=>rows.push([task,p.x+1,p.y+1,a.cols-p.x,p.y+1,other?other.x+1:'',other?other.y+1:'',net,detail,length||''])
  for(const p of a.cuts)row('切断铜条',p,null,'',p.left+' / '+p.right)
  for(const p of a.pins)row('插脚',p,null,p.net,p.id)
  for(const j of a.jumpers)row('焊接跳线',j.a,j.b,j.net,j.a.id+' → '+j.b.id,j.length.toFixed(2))
  return rows
 }
 function svg(a,back=false){
  const scale=12,X=x=>scale*(1+(back?a.cols-1-x:x)),Y=y=>scale*(y+1)
  const w=(a.cols+1)*scale,h=(a.rows+1)*scale
  let out=rect(3,3,w-6,h-6,1,'#233941')
  for(let j=0;j<a.rows;j++){
   if(back)out+=rect(6,Y(j)-4,w-12,8,.5,'#ac693c')
   for(let i=0;i<a.cols;i++)out+=dot(X(i),Y(j),2.9,'#15252e','stroke="'+(back?'#da9e62':'#8e7654')+'"')
   if((j+1)%5===0||j===0)out+=label(-3,Y(j)+2,j+1,6,'#a7c1d4')
  }
  for(let i=0;i<a.cols;i++)if((i+1)%5===0||i===0)out+=label(scale*(i+1),0,i+1,6,'#a7c1d4')
  if(!back){
   for(const p of a.placed){
    out+=rect(X(p.x)-5,Y(p.y)-5,p.w*scale-2,p.h*scale-2,2,'#17304a','stroke="#62bac3"')
    out+=label(X(p.x+(p.w-1)/2),Y(p.y)-6,p.id,6,'#ddecf7')
   }
   for(const j of a.jumpers)out+=path('M'+X(j.a.x)+' '+Y(j.a.y)+'L'+X(j.b.x)+' '+Y(j.b.y),'#66d9cc',1.8)
  }
  for(const p of a.pins)out+=dot(X(p.x),Y(p.y),2.7,p.id.endsWith(':0')?'#fff1ba':'#efb46d')
  for(const t of a.cuts){
   const x=X(t.x),y=Y(t.y)
   out+=rect(x-4.3,y-4.3,8.6,8.6,0,'#39212a')+path('M'+(x-3)+' '+(y-3)+'l6 6m0 -6l-6 6','#ff826b',1.6)
  }
  return '<svg class="pcb10" xmlns="http://www.w3.org/2000/svg" width="'+(a.cols+3)*2.54+'mm" height="'+(a.rows+3)*2.54+'mm" viewBox="-12 -12 '+(w+24)+' '+(h+24)+'">'+out+'</svg>'
 }
 return {config,plan,audit,csv,svg}
})()
