// ISO 10303-21. Read a conservative subset of explicit world-space planar B-reps.
const Step=(()=>{
 'use strict'
 function parse(raw){
  const check=(ok,msg)=>{if(!ok)throw Error(msg||'STEP 引用或拓扑不完整。')}
  check(raw.length<=4*1024*1024,'装配预览支持 4 MiB 以内的 STEP。')
  const s=raw.replace(/'(?:''|[^'])*'|\/\*[\s\S]*?\*\//g,m=>m[0]==="'"?"''":"").replace(/\s+/g,'').toUpperCase()
  check(s.startsWith('ISO-10303-21;')&&s.endsWith('END-ISO-10303-21;')&&s.includes(';DATA;'),'缺少 STEP 文件头或数据区。')
  check(!/(?:MAPPED_ITEM|REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION|CONTEXT_DEPENDENT_SHAPE_REPRESENTATION|BREP_WITH_VOIDS|SHELL_BASED_SURFACE_MODEL|OPEN_SHELL|CONVERSION_BASED_UNIT|TESSELLATED_SHELL)\(/.test(s),'不支持装配变换、开壳或非公制换算，请导出同一坐标系下的公制实体。')
  const units=new Set(),items=new Map()
  for(const part of s.slice(s.indexOf(';DATA;')+6).split(';')){
   const i=part.indexOf('=')
   if(i<0)continue
   const key=part.slice(0,i),val=part.slice(i+1)
   check(/^#\d+$/.test(key)&&!items.has(key)&&items.size<70000&&val.length<131072,'STEP 记录过大或编号冲突。')
   const m=val.match(/SI_UNIT\(([^,]+),\.METRE\.\)/)
   if(m)units.add(m[1])
   items.set(key,{val,kind:val.split('(')[0],refs:val.match(/#\d+/g)||[]})
  }
  const scale={'.MILLI.':1,'.CENTI.':10,'$':1000}[Array.from(units)[0]]
  check(units.size===1&&Number.isFinite(scale),'长度单位不明确。请导出 mm、cm 或 m 单位。')
  const get=(id,...k)=>{
   const n=items.get(id)
   check(n&&k.includes(n.kind),'不支持或缺少 '+id+' · '+(n?.kind||k[0])+'。仅支持平面与直边。')
   return n
  }
  const coords=new Map()
  function point(id){
   if(coords.has(id))return coords.get(id)
   const m=get(id,'CARTESIAN_POINT').val.match(/^CARTESIAN_POINT\('',\(([^()]*)\)\)$/)
   check(m)
   const xyz=m[1].split(',').map(n=>/^[+\-.\dE]+$/.test(n)?Number(n)*scale:NaN)
   check(xyz.length===3&&xyz.every(t=>Number.isFinite(t)&&Math.abs(t)<1e6),'坐标越界。')
   coords.set(id,xyz);return xyz
  }
  const positive=v=>{check(/,\.[TF]\.\)$/.test(v));return v.endsWith(',.T.)')}
  function polygon(loop){
   const refs=loop.refs
   check(refs.length>=3&&refs.length<=512,'面边数超限。')
   if(loop.kind==='POLY_LOOP')return refs.map(point)
   let first,prev
   const path=[]
   for(const ref of refs){
    const edge=get(ref,'ORIENTED_EDGE'),e=get(edge.refs[0],'EDGE_CURVE')
    get(e.refs[2],'LINE')
    const [a,b]=positive(edge.val)?e.refs:[e.refs[1],e.refs[0]]
    if(!first)first=a
    else check(prev===a,'直线环未连接。')
    prev=b
    path.push(point(get(a,'VERTEX_POINT').refs[0]))
   }
   check(first===prev,'直线环没有闭合。')
   return path
  }
  let bodies=0,vertices=0
  const faces=[],min=[Infinity,Infinity,Infinity],max=min.map(n=>-n)
  for(const node of items.values()){
   if(!['FACETED_BREP','MANIFOLD_SOLID_BREP'].includes(node.kind))continue
   bodies++
   const shell=get(node.refs[0],'CLOSED_SHELL')
   check(shell.refs.length>=4&&faces.length+shell.refs.length<=5000,'请使用 5000 面以内的闭合壳体。')
   const edges=new Map()
   for(const faceId of shell.refs){
    const f=get(faceId,'FACE','FACE_SURFACE','ADVANCED_FACE'),planar=f.kind!=='FACE'
    if(planar)get(f.refs[f.refs.length-1],'PLANE')
    const bounds=f.refs.slice(0,f.refs.length-Number(planar))
    check(bounds.length>0&&bounds.length<=128)
    const rings=bounds.map(id=>{
     const b=get(id,'FACE_OUTER_BOUND','FACE_BOUND'),r=polygon(get(b.refs[0],'EDGE_LOOP','POLY_LOOP'))
     vertices+=r.length;check(vertices<=45000,'STEP 顶点过多。')
     if(!positive(b.val))r.reverse()
     r.forEach((v,i)=>{
      const a=v.join(','),z=r[(i+1)%r.length].join(','),k=a<z?a+'|'+z:z+'|'+a
      check(a!==z,'存在零长度边。')
      edges.set(k,1+(edges.get(k)||0))
      for(let j=0;j<3;j++){min[j]=Math.min(min[j],v[j]);max[j]=Math.max(max[j],v[j])}
     })
     return r
    })
    faces.push(rings)
   }
   check([...edges.values()].every(n=>n===2),'实体存在未封闭或非流形的边。')
  }
  check(bodies&&max.every((t,i)=>t>min[i]),'没有可用的闭合实体。')
  return {faces,bodies,min,max,size:max.map((v,i)=>v-min[i])}
 }
 function draw(c,q,model,opts){
  const {x,y,z,thick,yaw,pitch,alpha}=opts,F=Fixture,{w,h}=F.dims(q.board)
  const g=c.getContext('2d'),polys=[]
  const A=yaw*Math.PI/180,B=pitch*Math.PI/180
  function project3([u,v,t]){
   const r=u*Math.sin(A)+v*Math.cos(A)
   return [u*Math.cos(A)-v*Math.sin(A),-r*Math.sin(B)-t*Math.cos(B),t*Math.sin(B)-r*Math.cos(B)]
  }
  function add(rings,fill,stroke){
   const paths=rings.map(r=>r.map(project3))
   polys.push({paths,fill,stroke,d:paths[0].reduce((s,p)=>s+p[2],0)/paths[0].length})
  }
  function box(x,y,z,w,h,t,col,line){
   const a=[[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z]],b=a.map(([i,j,k])=>[i,j,k+t])
   for(let i=0;i<4;i++){const j=(i+1)%4;add([[a[i],a[j],b[j],b[i]]],line,line)}
   add([b],col,line)
  }
  for(const face of model.faces)add(face,`rgba(118,169,202,${alpha})`,'#90adc8')
  box(x,y,z,w,h,thick,'#168674','#0e514e')
  let known=0,markers=0
  for(const p of q.parts.filter(Assembly.part).slice(0,1000)){
   const a=F.body(q.board,p)
   if(p.room11){known++;box(x+a.x-a.w/2,y+h-a.y-a.h/2,z+thick,a.w,a.h,p.room11.z,'#c09d6a','#80664a')}
   else{markers++;box(x+a.x-.65,y+h-a.y-.65,z+thick,1.3,1.3,.1,'#ffd381','#d99d46')}
  }
  const lo=[Infinity,Infinity],hi=[-Infinity,-Infinity]
  for(const {paths} of polys)for(const path of paths)for(const p of path)
   for(let i=0;i<2;i++){lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i])}
  const k=.87*Math.min(c.width/(hi[0]-lo[0]),c.height/(hi[1]-lo[1]))
  g.fillStyle='#111924';g.fillRect(0,0,c.width,c.height);g.lineWidth=1.7
  for(const item of polys.sort((a,b)=>a.d-b.d)){
   g.beginPath()
   for(const ring of item.paths){
    for(const [u,v] of ring)g.lineTo(c.width/2+(u-(hi[0]+lo[0])/2)*k,c.height/2+(v-(hi[1]+lo[1])/2)*k)
    g.closePath()
   }
   g.fillStyle=item.fill;g.strokeStyle=item.stroke;g.fill('evenodd');g.stroke()
  }
  return {known,markers}
 }
 function open(model=null){
  const q=project
  modal('装配　/　STEP 外壳',`<div id="panel10" class="instrument"><div id="tool11">
  <div class="split10"><div id="left10">
   <button id="readStep13">导入 STEP / STP</button><input id="stepFile13" type="file" accept=".step,.stp" hidden>
   <p id="shape13">支持平面、直边、显式公制单位与共用坐标系的闭合实体。暂不解释曲面、圆弧或装配树变换。</p>
   <div id="offsets13">${['X','Y','Z','板厚'].map((k,i)=>`<label>${k} · mm<input id="dim13-${i}" type="number" step="0.1" value="${[0,0,3,1.6][i]}"></label>`).join('')}</div>
   <button id="center13">居中到外壳</button>
   <p>坐标指 PCB 底面左下角，向右 +X，向上 +Y。橙色小方块表示缺少实测高度的元件。</p>
  </div><div id="right10">
   <canvas width="1100" height="630" id="scene13"></canvas>
   <label>水平旋转<input id="yaw13" type="range" min="-180" max="180" value="-29"></label>
   <label>俯视角<input id="pitch13" type="range" min="0" max="90" value="33"></label>
   <label>外壳不透明度<input id="opacity13" type="range" min="0" max="80" value="20"></label>
   <small>装配示意，按面平均深度排序。不能代替机械干涉验证。</small>
  </div></div><div class="bottom10"><span id="notice11" role="status"></span><button id="stepSave13">保存视图</button></div>
  </div></div>`)
  const c=$('#scene13'),msg=$('#notice11'),save=$('#stepSave13'),input=$('#stepFile13')
  const num=i=>$('#dim13-'+i)
  function render(){
   save.disabled=true
   if(!model)return
   try{
    const [x,y,z,thick]=[0,1,2,3].map(i=>num(i).valueAsNumber)
    if(![x,y,z,thick].every(t=>Number.isFinite(t)&&Math.abs(t)<=1e6)||thick<=0||thick>100)throw Error('检查坐标与板厚。')
    const {known,markers}=draw(c,q,model,{x,y,z,thick,yaw:+$('#yaw13').value,pitch:+$('#pitch13').value,alpha:$('#opacity13').value/100})
    save.disabled=false
    msg.textContent=`${known} 个尺寸包络　${markers} 个定位点`+(q.parts.filter(Assembly.part).length>1000?' · 仅显示前 1000 个':'')
   }catch(e){msg.textContent=e.message}
  }
  function center(){
   if(!model)return render()
   const {w,h}=Fixture.dims(q.board)
   $('#shape13').textContent=model.bodies+' 实体　'+model.faces.length+' 面　'+model.size.map(x=>+x.toFixed(3)).join(' × ')+' mm'
   ;[w,h].forEach((v,i)=>num(i).value=+(model.min[i]+(model.size[i]-v)/2).toFixed(4))
   num(2).value=model.min[2]+3
   render()
  }
  async function load(f){
   if(!f)return
   if(!/\.(step|stp)$/i.test(f.name)||f.size>4194304)throw Error('请选择不超过 4 MiB 的 STEP / STP。')
   model=parse(await f.text());center()
  }
  const guard=fn=>async()=>{try{await fn()}catch(e){if(e.name!=='AbortError')msg.textContent=e.message}}
  $('#readStep13').onclick=guard(async()=>window.traceFiles?load(await window.traceFiles.open()):input.click())
  input.onchange=guard(async()=>{const f=input.files[0];input.value='';await load(f)})
  $('#center13').onclick=center;save.onclick=guard(()=>Assembly.save('shell',c))
  for(const field of $('#tool11').querySelectorAll('input:not([type=file])'))field.oninput=render
  center()
 }
 return {parse,draw,open}
})()
