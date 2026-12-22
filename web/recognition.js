// Pure recognition routines are shared with the read-only MCP process.
// Training is explicitly initiated in the UI. Only a bounded set of quantized
// single-symbol corrections is retained, never a source image or its filename.
const Recognition=(()=>{
 'use strict'
 const types=TGModel.types
 const rotations=[0,90,180,270]
 function rotate(pixels,deg){
  if(!rotations.includes(deg))throw Error('请选择 0、90、180 或 270 度。')
  let a=pixels
  for(let i=0;i<deg;i+=90)a=Array.from({length:256},(_,n)=>a[(15-n%16)*16+Math.floor(n/16)])
  return a
 }
 function sample(x,type,angle){
  if(!types.includes(type))throw Error('请选择已知符号。')
  const a=rotate(x,(360-angle)%360)
  classifyGlyph(a)
  return {type,data:a.map(v=>Math.round(v*255))}
 }
 function valid(row){
  return types.includes(row?.type)&&Array.isArray(row.data)&&row.data.length===256&&row.data.every(n=>Number.isInteger(n)&&n>=0&&n<=255)
 }
 function corrections(){
  const a=stored('glyphTraining',[])
  return Array.isArray(a)?a.filter(valid).slice(-48):[]
 }
 function learn(rows){
  const weights=TGModel.weights.map(r=>r.slice())
  if(!Array.isArray(rows)||rows.length>48||!rows.every(valid))throw Error('训练数据无效。')
  // Bounded multiclass passive-aggressive update, margin one.
  for(let epoch=0;epoch<3;epoch++)for(const row of rows){
   const y=types.indexOf(row.type),v=row.data.map(x=>x/255)
   const score=types.map((_,k)=>v.reduce((s,x,j)=>s+x*weights[j][k],0))
   let other=y===0?1:0
   for(let k=0;k<types.length;k++)if(k!==y&&score[k]>score[other])other=k
   const loss=1-score[y]+score[other]
   if(loss<=0)continue
   const step=Math.min(.025,loss/(.001+2*v.reduce((s,x)=>s+x*x,0)))
   for(let j=0;j<256;j++){
    weights[j][y]+=step*v[j]
    weights[j][other]-=step*v[j]
   }
  }
  return weights
 }
 function predict(x,weights=TGModel.weights){
  classifyGlyph(x)
  const scores=rotations.map(angle=>{
   const v=rotate(x,(360-angle)%360)
   const ranked=types.map((type,k)=>({type,angle,score:v.reduce((s,z,j)=>s+z*weights[j][k],0)})).sort((a,b)=>b.score-a.score)
   return ranked
  })
  const best=types.map((_,k)=>scores.map(r=>r.find(p=>p.type===types[k])).sort((a,b)=>b.score-a.score)[0]).sort((a,b)=>b.score-a.score)
  const margin=best[0].score-best[1].score
  return {best,margin,review:best[0].type==='custom'||margin<.18||best[0].score<.45,directions:scores.map(r=>r[0])}
 }
 function evaluate(rows){
  if(!Array.isArray(rows)||rows.length>48||!rows.every(valid))throw Error('样本集无效。')
  let base=0,personal=0
  const predictions=[]
  for(let i=0;i<rows.length;i++){
   const row=rows[i],v=row.data.map(x=>x/255)
   // Hold out all exact duplicates of the evaluated symbol.
   const train=rows.filter(r=>!r.data.every((x,j)=>x===row.data[j]))
   const a=predict(v).best[0].type,b=predict(v,learn(train)).best[0].type
   base+=Number(a===row.type);personal+=Number(b===row.type)
   predictions.push({label:row.type,base:a,personal:b,train:train.length})
  }
  return {base,personal,total:rows.length,predictions}
 }
 function marks(term){
  const key=s=>String(s).toUpperCase().replace(/[^A-Z0-9]/g,'')
  const t=key(term)
  if(t.length<3||t.length>36)throw Error('请至少输入三位丝印字符，例如 LM358。')
  const candidates=[...standard,...PARTS.filter(d=>d.pins.length&&d.pins.length<=1200&&d.group!=='obsolete')]
  return candidates.map(p=>{
   const code=[p.props?.chip,p.props?.variant].filter(Boolean).join('')
   const values=[code,p.props?.chip,p.name,p.moduleId,p.family,p.props?.['part number'],p.file].filter(Boolean).map(key)
   let score=values.some(s=>s===t)?4:values.some(s=>s.startsWith(t))?3:values.some(s=>s.includes(t))?2:0
   if(!score&&t.length>=5&&/[A-Z]/.test(t))score=values.some(s=>s.length>=5&&t.startsWith(s))?1:0
   return {p,score,code}
  }).filter(v=>v.score).sort((a,b)=>b.score-a.score).slice(0,32)
 }
 function markings(){
  modal('芯片丝印检索','<p>按器件型号、名称和库编号查找，忽略空格和连字符。短码可能对应多个产品，请核对封装与引脚。</p><input id="mark8" maxlength="46" aria-label="芯片丝印" placeholder="例 LM358、NE555P、ATmega328"><div id="markRows8"></div>')
  const input=$('#mark8'),list=$('#markRows8')
  input.oninput=()=>{
   try{
    const hits=marks(input.value)
    list.innerHTML=hits.map(({p,score,code},i)=>`<button class="action" data-mark8="${i}"><span>${esc([code.toUpperCase(),p.name].filter(Boolean).join(' · '))}</span><small>${esc(p.props?.package||'')}　${p.pins.length}P　${['','可能含尾缀','部分','前缀','完整'][score]}</small></button>`).join('')||'<p>没有匹配项，可去掉批号后重试。</p>'
    list.onclick=e=>{
     const hit=e.target.closest('[data-mark8]')
     if(hit){const p=hits[+hit.dataset.mark8].p;$('#modal').close();addPart(p.type?p:fromRecord(p))}
    }
   }catch(e){list.textContent=e.message}
  }
  input.focus()
 }
 return {rotate,sample,predict,evaluate,learn,corrections,marks,markings,types,rotations}
})()

async function recognizeImage(file){
 const im=await createImageBitmap(file)
 const c=document.createElement('canvas'),ctx=c.getContext('2d')
 const ratio=Math.min(1,1500/Math.max(im.width,im.height))
 c.width=Math.max(1,Math.floor(im.width*ratio));c.height=Math.max(1,Math.floor(im.height*ratio))
 ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);im.close()
 const R=Recognition,names=t=>t==='custom'?'其他 / 未知':meta[t][0],angles=R.rotations
 let training=R.corrections(),enabled=stored('glyphPersonal',false)===true,queue=[],selected8=0
 const weights=()=>enabled?R.learn(training):TGModel.weights
 function pixels(x,y,w,h,tilt=0){
  let source=ctx
  if(tilt){
   const tmp=document.createElement('canvas')
   tmp.width=tmp.height=Math.ceil(Math.hypot(w,h))+2
   source=tmp.getContext('2d')
   const edge=ctx.getImageData(x,y,1,1).data
   source.fillStyle='rgb('+edge[0]+','+edge[1]+','+edge[2]+')'
   source.fillRect(0,0,tmp.width,tmp.height)
   source.translate(tmp.width/2,tmp.height/2)
   source.rotate(-tilt*Math.PI/180)
   source.drawImage(c,x,y,w,h,-w/2,-h/2,w,h)
   w=h=tmp.width;x=y=0
  }
  const img=source.getImageData(x,y,w,h),a=img.data,light=i=>.299*a[i]+.587*a[i+1]+.114*a[i+2]
  let sum=0
  for(const i of [0,(w-1)*4,a.length-4,a.length-w*4])sum+=light(i)
  const dark=sum<510
  let l=w,t=h,r=-1,b=-1
  for(let i=0;i<a.length;i+=4){
   const u=(i/4)%w,v=Math.floor(i/(4*w)),fg=(dark?light(i):255-light(i))>96
   a[i]=a[i+1]=a[i+2]=fg?255:0
   if(fg){l=Math.min(l,u);t=Math.min(t,v);r=Math.max(r,u);b=Math.max(b,v)}
  }
  if(r-l<3||b-t<3)return null
  const box=document.createElement('canvas');box.width=w;box.height=h;box.getContext('2d').putImageData(img,0,0)
  const out=document.createElement('canvas');out.width=out.height=16
  const g=out.getContext('2d')
  g.imageSmoothingQuality='high';g.drawImage(box,l,t,r-l+1,b-t+1,0,0,16,16)
  const d=g.getImageData(0,0,16,16).data
  return Array.from({length:256},(_,j)=>d[j*4]/255)
 }
 function cell(x,y,w,h,index){
  if(w<4||h<4)return null
  const v=pixels(x,y,w,h)
  return v?{index,x,y,w,h,v}:null
 }
 const full=cell(0,0,c.width,c.height,1)
 if(!full)throw Error('未检测到有效图形')
 queue=[full]
 modal('本地识图 · 符号复核',`<div id="vision8" class="instrument">
 <button id="hand18">AI 手绘图 · 多引脚</button><button class="primary" id="print17">AI 印刷图 → 紧凑排板</button><button id="tracePaper14">提取网络并转换面包板</button><div class="visionRow8"><div><canvas id="image8" aria-label="拖动框选符号区域"></canvas><small>拖动框选单个符号，或按行列切分排列整齐的符号表。原图不会随工程保存。</small></div>
 <div><div id="candidate8"></div><div id="scores8"></div></div></div>
 <div class="iband"><label>行 <input id="rows8" type="number" min="1" max="6" value="1"></label>
 <label>列 <input id="cols8" type="number" min="1" max="6" value="1"></label><button id="slice8">重新切片</button>
 <label><input type="checkbox" id="weak8"> 只看待复核</label><span id="count8"></span></div>
 <div id="queue8" class="iband"></div><div class="iband"><label>当前符号 <select id="type8">${R.types.map(t=>'<option value="'+t+'">'+names(t)+'</option>').join('')}</select></label>
 <label>顺时针 <select id="angle8">${angles.map(a=>'<option value="'+a+'">'+a+'°</option>').join('')}</select></label>
 <label>纠偏 ° <input id="tilt8" type="number" step="1" min="-45" max="45" value="0"></label><button id="accept8">确认此片</button><button id="place8" class="primary">放置已确认项</button></div>
 <div class="iband"><button id="learn8">用当前纠正训练</button><button id="compare8">留一评测</button><label><input type="checkbox" id="personal8"> 使用本机模型</label><button id="undo8">移除上次训练样本</button></div>
 <small id="report8" role="status"></small><small>仅点训练才在本设备保存 16×16 灰度和标签，最多 48 份。识别分数用于排序，不代表概率。方向和极性需要人工核对。放置采用默认参数，不推断线路。</small></div>`)
 $('#hand18').onclick=()=>Hand18.open(c)
 $('#print17').onclick=()=>review17(c)
 $('#tracePaper14').onclick=()=>paperEditor(c,queue.filter(t=>t!==full))
 const canvas8=$('#image8'),g=canvas8.getContext('2d'),weak=$('#weak8'),report=$('#report8'),personal=$('#personal8')
 canvas8.width=c.width;canvas8.height=c.height
 personal.checked=enabled
 function draw(region){
  g.drawImage(c,0,0)
  const line=Math.max(1,c.width/230)
  for(const item of queue){
   const active=item===queue[selected8]
   g.lineWidth=active?line:line*.5
   g.strokeStyle=active?'#1474d0':item.confirmed?'#169276':item.pred.review?'#db8117':'#899aae'
   g.strokeRect(item.x,item.y,item.w,item.h)
  }
  if(region){g.strokeStyle='#007bbd';g.lineWidth=line;g.strokeRect(...region)}
 }
 function refresh8(){
  const item=queue[selected8],todo=t=>!t.confirmed&&t.pred.review
  const r=item.pred
  const pending=queue.filter(todo).length
  const active=queue.filter(t=>t.confirmed&&t.type!=='custom')
  $('#count8').textContent=queue.length+' 片 · 待复核 '+pending+' · 待放置 '+active.length
  $('#tilt8').value=item.tilt||0;$('#type8').value=item.type;$('#angle8').value=String(item.angle)
  $('#place8').disabled=!active.length
  $('#undo8').disabled=!training.length
  $('#candidate8').innerHTML='<strong>选区 '+item.index+'　'+(item.confirmed?'已确认':r.review?'建议复核':'候选')+'</strong>'+r.best.filter(p=>p.type!=='custom').slice(0,3).map(p=>action('glyph-'+p.type,'sch','添加 '+names(p.type),p.angle+'°　'+p.score.toFixed(2))).join('')
  $('#candidate8').onclick=e=>{
   const btn=e.target.closest('[data-do]')
   if(!btn)return
   e.stopPropagation()
   const guess=r.best.find(p=>'glyph-'+p.type===btn.dataset.do)
   place([guess])
  }
  $('#scores8').textContent='各方向最高分　'+r.directions.map(p=>p.angle+'° '+names(p.type)+' '+p.score.toFixed(2)).join('　')
  $('#queue8').innerHTML=queue.map((t,i)=>weak.checked&&!todo(t)?'':`<button class="${i===selected8?'primary':''}" data-cell8="${i}">${t.index} · ${names(t.type)} ${t.confirmed?'✓':todo(t)?'待核':''}</button>`).join('')||'<small>没有待复核项。</small>'
  draw()
 }
 function score(){
  const w=weights()
  for(const item of queue){
   item.pred=R.predict(item.v,w)
   if(!item.confirmed){item.type=item.pred.best[0].type;item.angle=item.pred.best[0].angle}
  }
  report.textContent='本机训练样本 '+training.length+' / 48'
  refresh8()
 }
 function select(i){if(i>=0)selected8=i;refresh8()}
 function chosen(){
  return {type:$('#type8').value,angle:Number($('#angle8').value)}
 }
 function place(items){
  try{
   if(view==='code')changeView('sch')
   if(project.parts.length+items.length>1000)throw Error('器件数量超限。')
   commit(()=>{
    for(const {type,angle} of items){
     const p=template(type)
     p.id=newID(meta[type][1])
     for(const v of views){
      const near=v===view?{x:cx,y:cy}:v==='pcb'?{x:project.board.x+project.board.w/2,y:project.board.y+project.board.h/2}:{x:400,y:240}
      const stride=v==='pcb'?65:155
      let pt
      for(let n=0;n<1000;n++){
       const r=Math.ceil(Math.sqrt(n))*stride,t=2.4*n
       pt=pos(Math.round(near.x+r*Math.cos(t)),Math.round(near.y+r*Math.sin(t)),v==='sch'?angle:0)
       if(!project.parts.some(other=>Math.hypot(other[v].x-pt.x,other[v].y-pt.y)<stride*.8))break
      }
      p[v]=pt
     }
     project.parts.push(p);selected=p.id
    }
    cancelWire();tool='select'
   })
   $('#modal').close();fit();draw();show('已放置 '+items.length+' 个符号，请核对参数、朝向与引脚。')
  }catch(e){report.textContent=e.message}
 }
 $('#tilt8').onchange=()=>{
  const item=queue[selected8],angle=Number($('#tilt8').value)
  if(!Number.isInteger(angle)||Math.abs(angle)>45){$('#tilt8').value=item.tilt||0;report.textContent='纠偏限制为 ±45° 的整数。';return}
  const v=pixels(item.x,item.y,item.w,item.h,angle)
  if(!v){report.textContent='纠偏后未检测到有效符号。';return}
  Object.assign(item,{tilt:angle,v,confirmed:false})
  score()
 }
 $('#slice8').onclick=()=>{
  const rows=Number($('#rows8').value),cols=Number($('#cols8').value)
  if(![rows,cols].every(n=>Number.isInteger(n)&&n>=1&&n<=6)){report.textContent='行列限 1 至 6。';return}
  const items=[]
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
   const x=Math.floor(j*c.width/cols),y=Math.floor(i*c.height/rows)
   const t=cell(x,y,Math.floor((j+1)*c.width/cols)-x,Math.floor((i+1)*c.height/rows)-y,i*cols+j+1)
   if(t)items.push(t)
  }
  if(!items.length){report.textContent='选区内没有可用符号。';return}
  selected8=0;queue=items;weak.checked=false;score()
 }
 $('#queue8').onclick=e=>{const b=e.target.closest('[data-cell8]');if(b)select(+b.dataset.cell8)}
 weak.onchange=()=>select(weak.checked?queue.findIndex(t=>!t.confirmed&&t.pred.review):selected8)
 $('#accept8').onclick=()=>{
  Object.assign(queue[selected8],chosen(),{confirmed:true})
  select(queue.findIndex(t=>!t.confirmed&&(!weak.checked||t.pred.review)))
 }
 $('#place8').onclick=()=>place(queue.filter(t=>t.confirmed&&t.type!=='custom'))
 $('#type8').onchange=()=>{$('#angle8').value=String(queue[selected8].pred.best.find(p=>p.type===$('#type8').value).angle)}
 function save(rows){
  if(!storeLocal('glyphTraining',rows)){report.textContent='本地空间不足，样本未保存。';return}
  training=rows;enabled=personal.checked=!!rows.length;storeLocal('glyphPersonal',enabled);score()
 }
 $('#learn8').onclick=()=>{
  const t=queue[selected8],{type,angle}=chosen()
  if(training.length>=48){report.textContent='样本已满，请先移除旧样本。';return}
  const record=R.sample(t.v,type,angle)
  const kept=training.filter(r=>!r.data.every((v,j)=>v===record.data[j]))
  Object.assign(t,{type,angle,confirmed:true})
  save([...kept,record])
 }
 personal.onchange=()=>{enabled=personal.checked;storeLocal('glyphPersonal',enabled);score()}
 $('#undo8').onclick=()=>save(training.slice(0,-1))
 $('#compare8').onclick=()=>{
  if(training.length<2){report.textContent='至少需要 2 个不同样本才能留一评测。';return}
  const a=R.evaluate(training)
  report.textContent='留一法 · 原模型 '+a.base+'/'+a.total+'　逐次重训 '+a.personal+'/'+a.total+'。仅反映本机样本，重复图形不进入该折训练集。'
 }
 let start=null
 function point(e){
  const b=canvas8.getBoundingClientRect()
  return [Math.max(0,Math.min(c.width,Math.round((e.clientX-b.left)*c.width/b.width))),Math.max(0,Math.min(c.height,Math.round((e.clientY-b.top)*c.height/b.height)))]
 }
 function rect8(e){
  const [x,y]=point(e)
  return [Math.min(start[0],x),Math.min(start[1],y),Math.abs(start[0]-x),Math.abs(start[1]-y)]
 }
 canvas8.onpointerdown=e=>{start=point(e);canvas8.setPointerCapture(e.pointerId)}
 canvas8.onpointermove=e=>{if(start)draw(rect8(e))}
 canvas8.onpointercancel=()=>{start=null;draw()}
 canvas8.onpointerup=e=>{
  if(!start)return
  const item=cell(...rect8(e),queue.length+1)
  start=null
  if(item&&queue.length<36){
   if(queue.length===1&&queue[0]===full&&!full.confirmed){queue=[];item.index=1}
   queue.push(item);selected8=queue.length-1;weak.checked=false;score()
  }else{draw();report.textContent='请拖选一个完整符号，每次最多 36 个选区。'}
 }
 score()
}
