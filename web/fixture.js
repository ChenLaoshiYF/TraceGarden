// Millimetres relative to the board top left. Reflect Y at file boundaries only.
const Fixture=(()=>{
 'use strict'
 const mm=.254,eps=1e-6
 const ok=(v,m)=>{if(!v)throw Error(m)}
 const defaults={nx:2,ny:2,dx:5,dy:5,bore:3.2,boss:6,gap:.3}
 const stock={cols:3,rows:2,rail:5,slot:2,rim:8,play:.15}
 const dims=b=>({w:b.w*mm,h:b.h*mm})
 const point=(b,p)=>({x:(p.x-b.x)*mm,y:(p.y-b.y)*mm})
 const fmt=n=>+n.toFixed(6)
 function valid(value,name,low,high,integer=false){
  ok(Number.isFinite(value)&&value>=low&&value<=high&&(!integer||Number.isInteger(value)),name+' 应为 '+low+' 至 '+high+(integer?' 的整数':' mm'))
 }
 function holes(b){
  const m=b.mount11
  if(m===undefined)return []
  ok(m&&typeof m==='object','安装孔参数无效。')
  const {w,h}=dims(b),{nx,ny,dx,dy,bore,boss,gap}=m
  valid(nx,'列数',1,8,true);valid(ny,'行数',1,8,true)
  valid(bore,'钻孔直径',.2,30);valid(boss,'螺柱外径',bore,80);valid(gap,'净距',.1,20)
  valid(dx,'水平边距',0,5000);valid(dy,'垂直边距',0,5000)
  const min=boss/2+gap
  const axis=(count,d,span)=>{
   if(count===1){ok(span>=2*min,'板框容不下螺柱。');return [span/2]}
   const pitch=(span-2*d)/(count-1)
   ok(d>=min-eps&&pitch>=boss+gap-eps,'螺柱接近板边或互相干涉，请调整边距、行列或外径。')
   return Array.from({length:count},(_,i)=>d+i*pitch)
  }
  const xs=axis(nx,dx,w),ys=axis(ny,dy,h)
  return ys.flatMap((y,j)=>xs.map((x,i)=>({id:'H'+(1+i+j*nx),x,y,r:bore/2,R:boss/2,gap})))
 }
 function sheet(b,p=stock){
  const {w,h}=dims(b),{cols,rows,rail,slot,rim,play}=p
  valid(cols,'拼板列数',1,12,true);valid(rows,'拼板行数',1,12,true)
  valid(rail,'四边工艺边',0,100);valid(slot,'分板间距',0,50)
  valid(rim,'治具边宽',1,100);valid(play,'治具单边余量',0,2)
  ok(rim>play,'余量超出治具边宽。')
  const width=cols*w+(cols-1)*slot+2*rail,height=rows*h+(rows-1)*slot+2*rail
  ok(width<=5000&&height<=5000,'拼板大于 5000 mm。')
  const boards=[],cuts=[]
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)boards.push({x:rail+i*(w+slot),y:rail+j*(h+slot),w,h})
  // At zero spacing a shared separation line must occur only once.
  const edges=(n,size)=>Array.from(new Set(Array.from({length:n},(_,i)=>[rail+i*(size+slot),rail+i*(size+slot)+size]).flat().map(fmt)))
  for(const x of edges(cols,w))if(x>eps&&x<width-eps)cuts.push([x,0,x,height])
  for(const y of edges(rows,h))if(y>eps&&y<height-eps)cuts.push([0,y,width,y])
  return {width,height,boards,cuts,yield:cols*rows*w*h/(width*height)}
 }
 function body(b,p){
  const {x,y}=point(b,p.pcb)
  if(!p.room11&&!p.dimension8)return {x,y,w:0,h:0}
  const t=p.pcb.r*Math.PI/180,a=Math.abs(Math.cos(t)),s=Math.abs(Math.sin(t))
  const {width:w,height:h}=p.room11?{width:p.room11.width,height:p.room11.depth}:p.dimension8
  return {x,y,w:w*a+h*s,h:w*s+h*a}
 }
 function distance(c,a,b){
  const x=b.x-a.x,y=b.y-a.y
  const t=Math.max(0,Math.min(1,((c.x-a.x)*x+(c.y-a.y)*y)/(x*x+y*y||1)))
  return Math.hypot(a.x+t*x-c.x,a.y+t*y-c.y)
 }
 function check(q,pins){
  const b=q.board,hs=holes(b),issues=[],seen=new Set()
  if(!hs.length)return issues
  function flag(id,h,why){
   const key=id+'/'+h.id+'/'+why
   if(seen.has(key))return
   if(issues.length>=200)throw Error('安装孔冲突过多，请先减少孔数。')
   seen.add(key);issues.push({level:'error',id,message:h.id+' 螺柱与 '+id+' '+why+' 净距不足。',hole:h.id})
  }
  if(q.wires.reduce((s,w)=>s+1+w.pcb.length,0)*hs.length>2000000)throw Error('安装孔检查超出规模，请按子板检查。')
  for(const h of hs){
   const limit=h.R+h.gap-eps
   for(const p of q.parts){
    if(p.type==='note'||p.via10||p.type==='junction')continue
    const a=body(b,p)
    if(Math.hypot(Math.max(0,Math.abs(a.x-h.x)-a.w/2),Math.max(0,Math.abs(a.y-h.y)-a.h/2))<limit)
     flag(p.id,h,a.w?'实物包围框':'插入点')
   }
   for(const [k,p] of Object.entries(pins)){
    const a=point(b,p)
    if(Math.hypot(a.x-h.x,a.y-h.y)<limit+3.4*mm)flag(k.split(':')[0],h,'焊盘')
   }
   for(const w of q.wires){
    if(w.implicit||w.unrouted)continue
    let a=point(b,pins[w.a])
    for(const p of [...w.pcb,pins[w.b]]){
     const end=point(b,p)
     if(p.via38&&Math.hypot(end.x-h.x,end.y-h.y)<limit+1.6*mm){flag(w.id,h,'过孔');break}
     if(distance(h,a,end)<limit+.7*mm){flag(w.id,h,'走线');break}
     a=end
    }
   }
  }
  return issues
 }
 function drawing(b,kind='outline',settings=stock){
  ok(!b.profile36||kind==='outline','异形板请使用轮廓 DXF，暂不支持矩形拼板或治具输出')
  const {w,h}=dims(b),drills=holes(b),{rim,play}=settings
  const out=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
  let handle=256
  function item(type,layer){
   out.push(0,type,5,(handle++).toString(16),100,'AcDbEntity',8,layer,100,type==='LINE'?'AcDbLine':'AcDbCircle')
  }
  function line(layer,x,y,X,Y){item('LINE',layer);out.push(10,fmt(x),20,fmt(y),30,0,11,fmt(X),21,fmt(Y),31,0)}
  function box(layer,x,y,w,h){
   line(layer,x,y,x+w,y);line(layer,x+w,y,x+w,y+h);line(layer,x+w,y+h,x,y+h);line(layer,x,y+h,x,y)
  }
  function bores(x,y){
   for(const t of drills){
    item('CIRCLE','NPTH');out.push(10,fmt(t.x+x),20,fmt(h-t.y+y),30,0,40,fmt(t.r))
   }
  }
  if(kind==='jig'){
   sheet(b,settings)
   ok(drills.length>=2,'定位治具需要至少两个安装孔。')
   box('FIXTURE',0,0,w+rim*2,h+rim*2)
   box('POCKET',rim-play,rim-play,w+play*2,h+play*2)
   bores(rim,rim)
  }else if(kind==='panel'){
   const s=sheet(b,settings)
   box('PANEL',0,0,s.width,s.height)
   for(const a of s.boards)bores(a.x,a.y)
   for(const c of s.cuts)line('SEPARATION',...c)
  }else{
   ok(kind==='outline','未知的制图类型。')
   if(b.profile36){
    Profile36.validateBoard(b)
    for(const r of b.profile36)for(const [[x,y],[X,Y]] of Profile36.pairs(r))line('EDGE.CUTS',x,h-y,X,h-Y)
   }else box('EDGE.CUTS',0,0,w,h)
  }
  return [...out,0,'ENDSEC',0,'EOF',''].join('\r\n')
 }
 function read(text){
  ok(typeof text==='string'&&text.length<=2*1024*1024&&!text.includes('\0'),'仅支持 2 MiB 以内的文本 DXF。')
  const raw=text.trim().split(/\r\n?|\n/).map(x=>x.trim().toUpperCase())
  ok(!(raw.length%2)&&raw.length<180000,'DXF 组码不完整或文件过大。')
  const records=[]
  let section='',scale=0,end=false,current=null
  function num(x){ok(/^[-+]?(?:\d+\.?\d*|\.\d+)(?:E[+-]?\d+)?$/.test(x)&&Math.abs(+x)<1e9,'DXF 数值无效。');return +x}
  for(let i=0;i<raw.length;i+=2){
   const code=num(raw[i]),v=raw[i+1]
   if(code===0){
    current=null
    if(v==='SECTION'){ok(!section&&raw[i+2]==='2','DXF 分段错误。');section=raw[i+3]}
    else if(v==='ENDSEC')section=''
    else if(v==='EOF'){end=!section&&i+2===raw.length;break}
    else if(section==='ENTITIES'){current={type:v,fields:new Map()};records.push(current)}
   }else if(section==='HEADER'&&code===9&&v==='$INSUNITS'){
    ok(!scale&&raw[i+2]==='70','单位信息有冲突。')
    scale=({1:25.4,4:1})[num(raw[i+3])]
    ok(scale,'仅支持毫米或英寸。')
   }else if(current){
    if(!current.fields.has(code))current.fields.set(code,[])
    current.fields.get(code).push(v)
   }
  }
  ok(end&&scale,'请使用带 $INSUNITS 单位的完整 DXF。')
  const tagged=records.filter(r=>['EDGE.CUTS','OUTLINE','BOARD_OUTLINE'].includes(r.fields.get(8)?.[0]))
  const data=tagged.length?tagged:records
  const lines=[]
  ok(data.length===1||data.length===4,'需要一个闭合矩形或四条直线。多轮廓请单独导出板框层。')
  for(const {type,fields:f} of data){
   const values=k=>(f.get(k)||[]).map(num)
   const one=k=>{const a=values(k);ok(a.length===1,'DXF 缺少或重复组码 '+k);return a[0]}
   ok([30,31,38,39,42,210,220].every(k=>values(k).every(x=>x===0))&&values(230).every(x=>x===1),'不支持弧线或非平面板框。')
   if(type==='LINE')lines.push([[one(10),one(20)],[one(11),one(21)]])
   else{
    ok(type==='LWPOLYLINE'&&one(90)===4&&[1,129].includes(one(70)),'仅支持四角闭合直线板框。')
    const x=values(10),y=values(20)
    ok(x.length===4&&y.length===4,'矩形顶点数不符。')
    x.forEach((a,i)=>lines.push([[a,y[i]],[x[(i+1)%4],y[(i+1)%4]]]))
   }
  }
  const pts=lines.flat(),xs=pts.map(v=>v[0]),ys=pts.map(v=>v[1])
  const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys)
  const w=(r-l)*scale,h=(b-t)*scale
  valid(w,'板宽',2.54,5000);valid(h,'板高',2.54,5000)
  const corner=([x,y])=>{
   ok(Math.min(Math.abs(x-l),Math.abs(x-r))*scale<eps&&Math.min(Math.abs(y-t),Math.abs(y-b))*scale<eps,'板框不是轴对齐矩形。')
   return Number(x>(l+r)/2)+2*Number(y>(b+t)/2)
  }
  ok(lines.map(line=>line.map(corner).sort().join('')).sort().join(',')==='01,02,13,23','板框存在断边、重叠或斜线。')
  return {w:fmt(w),h:fmt(h),ignored:records.length-data.length}
 }
 return {mm,dims,point,valid,defaults,stock,holes,sheet,check,drawing,read,body}
})()
