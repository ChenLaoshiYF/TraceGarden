function stripEditor(){
 const q=project,parts=q.parts.filter(p=>Room.type(p))
 if(!parts.length||q.eda)throw Error('请先打开带元件的原生电路。')
 const initial=q.strip12||{cols:28,rows:18,locks:[]}
 let locks=initial.locks.filter(t=>parts.some(p=>p.id===t.id)),back=false,plan=null
 modal('制造　/　条形洞洞板',`<div class="instrument" id="panel10"><div id="tool11">
 <div id="tabs10"><button id="top12">元件面</button><button id="back12">铜条面 · 左右翻转</button></div>
 <div class="split10"><div id="left10">
 <div class="pair11"><label>列数<input id="col12" type="number" value="${initial.cols}"></label><label>行数<input id="row12" type="number" value="${initial.rows}"></label></div>
 <label>手动定位 · 包围框左上孔<select id="ref12">${parts.map(p=>`<option ${selected===p.id?'selected':''}>${p.id}</option>`).join('')}</select></label>
 <div class="pair11"><label>元件面列<input id="x12" type="number"></label><label>元件面行<input id="y12" type="number"></label></div>
 <label>顺时针旋转<select id="turn12">${[0,90,180,270].map((x,i)=>`<option value="${i}">${x}°</option>`).join('')}</select></label>
 <div class="pair11"><button id="fix12">固定并重排</button><button id="free12">解除固定</button></div>
 <p>2.54 mm 横向铜条。行列从各视图左上角的 1 开始。红叉切断铜条，青色为绝缘跳线，可焊接到引脚焊点。</p>
 <small>按原生引脚几何生成。请核对实物脚距、外形和跳线长度，电池等外接件用接线端子替代。</small>
 </div><div id="right10"><div id="strip12"></div><div id="steps12"></div></div></div>
 <div class="bottom10"><span id="notice11" role="status"></span><button id="table12">装配清单</button><button id="svg12">视图 SVG</button><button id="apply11" class="primary">保存布局</button></div>
 </div></div>`)
 const field=k=>$('#'+k+'12'),status=$('#notice11'),apply=$('#apply11'),table=field('table'),save=field('svg'),ref=field('ref')
 const cfg=()=>({cols:field('col').valueAsNumber,rows:field('row').valueAsNumber,locks})
 function sync(){
  const p=locks.find(p=>p.id===ref.value)||plan?.placed.find(p=>p.id===ref.value)
  field('free').disabled=!locks.some(p=>p.id===ref.value)
  if(p){
   field('x').value=p.x+1;field('y').value=p.y+1;field('turn').value=p.r
  }
 }
 function draw(){
  field('top').classList.toggle('on',!back);field('back').classList.toggle('on',back)
  field('strip').innerHTML=plan?Strip.svg(plan,back):''
  const steps=field('steps');steps.textContent=''
  if(!plan)return
  const coord=p=>'列 '+(back?plan.cols-p.x:p.x+1)+'　行 '+(p.y+1)
  const list=back?plan.cuts.map(p=>'切断　'+coord(p)+'　'+p.left+' / '+p.right):
    plan.jumpers.map(j=>j.net+'　'+j.a.id+' → '+j.b.id+'　'+j.length.toFixed(2)+' mm')
  steps.textContent=list.join('\n')||(back?'无需切断铜条':'无需跳线')
  const unused=q.parts.filter(p=>p.type==='junction').length
  status.textContent=(unused?'已折叠 '+unused+' 个节点　':'')+plan.pins.length+' 脚　'+Strip.audit(plan)+' 网　'+plan.cuts.length+' 处切断　'+plan.jumpers.length+' 根跳线　'+locks.length+' 个固定'
 }
 function preview(){
  plan=null
  try{plan=Strip.plan(q,cfg())}catch(e){status.textContent=e.message}
  apply.disabled=table.disabled=save.disabled=!plan
  draw();sync()
 }
 field('top').onclick=()=>{back=false;draw()}
 field('back').onclick=()=>{back=true;draw()}
 ref.onchange=sync
 field('fix').onclick=()=>{
  const o={id:ref.value,x:field('x').valueAsNumber-1,y:field('y').valueAsNumber-1,r:+field('turn').value}
  locks=locks.filter(p=>p.id!==ref.value).concat(o);preview()
 }
 field('free').onclick=()=>{locks=locks.filter(p=>p.id!==ref.value);preview()}
 for(const k of ['row','col'])field(k).oninput=preview
 table.onclick=()=>saveFile('stripboard.csv',new Blob([csvText(Strip.csv(plan))],{type:'text/csv'})).catch(failure)
 save.onclick=()=>saveFile('strip-'+(back?'cuts':'assembly')+'.svg',new Blob([Strip.svg(plan,back)],{type:'image/svg+xml'})).catch(failure)
 apply.onclick=()=>{
  if(!plan||project!==q)return
  commit(()=>{project.strip12=cfg()})
  $('#modal').close();show('条板参数与固定位置已保存，原电路未改变。')
 }
 preview()
}
