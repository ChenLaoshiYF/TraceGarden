// Vector input is parsed as geometry only. No DOM from a file is ever mounted.
const Contours36=(()=>{
 'use strict'
 const {arc,normalize}=Profile36,pi=Math.PI,tau=2*pi
 const ok=(a,s)=>{if(!a)throw Error(s)}
 const finite=x=>{ok(typeof x==='string'&&/^[-+]?(?:\d+\.?\d*|\.\d+)(?:E[+-]?\d+)?$/i.test(x.trim())&&Math.abs(+x)<1e8,'无效的轮廓数值');return +x}
 const close=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<1e-5
 function join(parts){
  const rs=[]
  while(parts.length){
   const r=parts.pop().slice()
   while(!close(r[0],r.at(-1))){
    let k=-1,rev=false
    for(let i=0;i<parts.length;i++){
     const q=parts[i],first=close(q[0],r.at(-1)),last=close(q.at(-1),r.at(-1))
     if(!first&&!last)continue
     ok(k===-1&&first!==last,'分叉或重复边，请检查轮廓端点')
     k=i;rev=last
    }
    ok(k!==-1,'轮廓未闭合，请连接端点')
    const next=parts.splice(k,1)[0]
    r.push(...(rev?next.reverse():next).slice(1))
   }
   rs.push(r.slice(0,-1))
  }
  return normalize(rs,true)
 }
 function dxf(text){
  ok(typeof text==='string'&&text.length<=2097152&&!text.includes('\0'),'请使用 2 MiB 以内文本 DXF')
  const raw=text.trim().toUpperCase().split(/\r\n?|\n/).map(s=>s.trim())
  ok(raw.length%2===0&&raw.length<180000,'DXF 组码不完整')
  const entities=[]
  let section='',scale=0,end=false,record
  for(let i=0;i<raw.length;i+=2){
   const k=finite(raw[i]),v=raw[i+1]
   if(k===0){
    record=null
    if(v==='SECTION'){ok(!section&&raw[i+2]==='2','DXF 分段无效');section=raw[i+3]}
    else if(v==='ENDSEC')section=''
    else if(v==='EOF'){end=!section&&i+2===raw.length;break}
    else if(section==='ENTITIES'){record={type:v,data:[]};entities.push(record)}
   }else if(section==='HEADER'&&k===9&&v==='$INSUNITS'){
    ok(!scale&&raw[i+2]==='70','缺失或重复单位')
    scale=({1:25.4,4:1,5:10})[finite(raw[i+3])]
    ok(scale,'仅支持毫米、厘米或英寸')
   }else if(record)record.data.push([k,v])
  }
  ok(end&&scale,'DXF 缺 $INSUNITS 或 EOF')
  const edge=entities.filter(r=>r.data.some(([k,v])=>k===8&&['EDGE.CUTS','BOARD_OUTLINE','OUTLINE','CUTOUT','BOARD_CUTOUT'].includes(v)))
  const parts=[]
  let vertices=0
  function add(points){
   ok((vertices+=points.length)<=4150,'板边线段过多')
   parts.push(points.map(([x,y])=>[x,-y]))
  }
  for(const {type,data} of edge.length?edge:entities){
   function field(k,d){
    const vs=data.filter(([code])=>k===code)
    if(!vs.length&&d!==undefined)return d
    ok(vs.length===1,'缺失或重复组码 '+k);return finite(vs[0][1])
   }
   ok(!field(210,0)&&!field(220,0)&&field(230,1)===1,'仅支持 XY 平面轮廓')
   if(type==='LWPOLYLINE'){
    const points=[]
    for(const [k,v] of data){
     if(k===10)points.push([finite(v)*scale,null,0])
     if(k===20||k===42){
      const p=points.at(-1)
      ok(p&&(k===42||p[1]===null),'轻量多段线顶点配对错误')
      p[k===20?1:2]=finite(v)*(k===20?scale:1)
     }
    }
    ok(field(90)===points.length&&points.length>=2&&points.length<=2048&&points.every(p=>p[1]!==null),'无效的多段线顶点')
    const count=points.length-1+(field(70,0)&1)
    for(let i=0;i<count;i++){
     const [x,y,k]=points[i],[X,Y]=points[(i+1)%points.length]
     if(!k)add([[x,y],[X,Y]])
     else{
      const cx=(x+X)/2-(Y-y)*(1-k*k)/(4*k),cy=(y+Y)/2+(X-x)*(1-k*k)/(4*k)
      const radius=Math.hypot(x-cx,y-cy)
      add(arc(cx,cy,radius,radius,Math.atan2(y-cy,x-cx),4*Math.atan(k)))
     }
    }
   }else{
    ok(['LINE','CIRCLE','ARC'].includes(type),'暂不支持的 DXF 板框实体 '+type)
    const x=field(10)*scale,y=field(20)*scale
    if(type==='LINE')add([[x,y],[field(11)*scale,field(21)*scale]])
    else{
     const r=field(40)*scale,start=type==='ARC'?field(50)*pi/180:0
     const sweep=type==='ARC'?((field(51)*pi/180-start)%tau+tau)%tau:tau
     add(arc(x,y,r,r,start,sweep))
    }
   }
  }
  return {rings:join(parts),ignored:edge.length?entities.length-edge.length:0}
 }
 function svg(s){
  ok(typeof s==='string'&&s.length<=2097152&&!/<!DOCTYPE|<!ENTITY/i.test(s),'无效 SVG 或超过 2 MiB')
  const doc=new DOMParser().parseFromString(s,'image/svg+xml'),root=doc.documentElement
  ok(root.localName==='svg'&&!doc.querySelector('parsererror'),'SVG 解析失败')
  const units=v=>{
   const m=String(v).match(/^([\d.]+)(mm|cm|in)$/i)
   ok(m,'SVG 宽高需要 mm、cm 或 in')
   return finite(m[1])*({mm:1,cm:10,in:25.4})[m[2].toLowerCase()]
  }
  const w=units(root.getAttribute('width')),h=units(root.getAttribute('height'))
  const vb=root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(finite)
  ok(vb?.length===4&&vb[2]>0&&vb[3]>0&&Math.abs(w/vb[2]-h/vb[3])<1e-6&&w>0&&h>0,'需要与物理宽高对应的等比例 viewBox')
  const scale=w/vb[2],rs=[]
  let count=0
  function add(r){ok((count+=r.length)<=2081,'SVG 节点过多');rs.push(r)}
  ok(!root.hasAttribute('transform')&&!root.hasAttribute('style'),'请先展开 SVG 根变换或样式')
  for(const el of doc.querySelectorAll('svg *')){
   const tag=el.localName
   ok(!el.hasAttribute('transform')&&!el.hasAttribute('style')&&!el.hasAttribute('clip-path')&&!el.hasAttribute('mask')&&!el.hasAttribute('display')&&!el.hasAttribute('visibility'),'请先展开变换和隐藏图层')
   if(['title','desc','g'].includes(tag))continue
   const num=(n,d)=>el.hasAttribute(n)?finite(el.getAttribute(n))*scale:d??finite('')
   if(tag==='rect'){
    const x=num('x',0),y=num('y',0),a=num('width'),b=num('height')
    ok(a>0&&b>0&&!num('rx',0)&&!num('ry',0),'请将圆角矩形展开为路径')
    add([[x,y],[x+a,y],[x+a,y+b],[x,y+b]])
   }else if(tag==='circle'||tag==='ellipse'){
    const rx=num(tag==='circle'?'r':'rx'),ry=tag==='circle'?rx:num('ry')
    add(arc(num('cx',0),num('cy',0),rx,ry,0,tau))
   }else if(tag==='polygon'||tag==='polyline'){
    const vs=(el.getAttribute('points')||'').trim().split(/[\s,]+/).map(finite)
    ok(vs.length%2===0&&vs.length>=6&&vs.length<=4098,'SVG 顶点格式有误')
    const r=Array.from({length:vs.length/2},(_,i)=>[vs[2*i]*scale,vs[2*i+1]*scale])
    ok(tag==='polygon'||close(r[0],r.at(-1)),'SVG 须闭合')
    add(r)
   }else if(tag==='path'){
    const d=el.getAttribute('d')||'',pat=/[mMlLhHvVzZ]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi
    ok(d.length<=100000&&!d.replace(pat,'').replace(/[\s,]+/g,''),'请将曲线离散为闭合直线，支持 M L H V Z')
    const tokens=d.match(pat)||[]
    let r=null,x=0,y=0,op='',i=0
    const val=()=>finite(tokens[i++])*scale
    while(i<tokens.length){
     if(/^[a-z]$/i.test(tokens[i]))op=tokens[i++]
     const a=op.toUpperCase(),rel=op!==a
     if(a==='Z'){
      ok(r?.length>=3,'空路径');[x,y]=r[0];add(r);r=null;op='';continue
     }
     ok(a==='M'?!r:!!r&&!!op,'路径必须由 M 开始、Z 结束')
     if(a!=='V')x=(rel?x:0)+val()
     if(a!=='H')y=(rel?y:0)+val()
     if(a==='M'){r=[];op=rel?'l':'L'}
     r.push([x,y])
    }
    ok(!r,'SVG 路径未闭合')
   }else throw Error('请只保留板框几何，发现 '+tag)
  }
  return {rings:normalize(rs,true),ignored:0}
 }
 function fromEdges(edges){
  ok(edges.length<=2048,'边界多于 2048 段')
  return join(edges.map(({a,b})=>[a,b].map(p=>[p.x*.254,p.y*.254])))
 }
 return {dxf,svg,fromEdges}
})()
