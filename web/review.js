const Review=(()=>{
 'use strict'
 const inks=['#cc394d','#2873d4','#e29111','#05947e']
 let color=inks[0],width=3,visible=true
 function valid(q){
  if(q.ink===undefined)return true
  let total=0
  return Array.isArray(q.ink)&&q.ink.length<=256&&q.ink.every(s=>
   s&&['bb','sch','pcb'].includes(s.view)&&inks.includes(s.color)&&[2,3,5].includes(s.width)&&Array.isArray(s.points)&&s.points.length>=2&&s.points.length<=4096&&(total+=s.points.length)<=24000&&
   s.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e6)))
 }
 const trace=s=>path('M'+s.points.join('L'),s.color,s.width,'vector-effect="non-scaling-stroke"')
 function render(v){
  if(!visible||!project.ink)return ''
  return '<g pointer-events="none" data-ink="review" opacity=".86">'+project.ink.filter(s=>s.view===v).map(trace).join('')+'</g>'
 }
 function arm(){
  if(view==='code')changeView('sch')
  document.body.classList.remove('inspect','parts')
  cancelWire();visible=true;tool='ink';refresh()
 }
 function options(){
  if(view==='code')changeView('sch')
  const n=(project.ink||[]).filter(s=>s.view===view).length
  modal('批注图层 · '+vNames[view],`<p>本视图有 ${n} 笔。批注会随工程保存和缩放，不进入网络和制板文件。按 P 连续书写，Esc 退出，Ctrl+Z 按笔撤销。</p>
   <div class="iband"><label>墨色 <select id="inkColor">${inks.map((v,i)=>`<option value="${v}" ${v===color?'selected':''}>${['红','蓝','橙','绿'][i]}</option>`).join('')}</select></label>
   <label>笔宽 <select id="inkWidth">${[2,3,5].map(v=>`<option ${v===width?'selected':''}>${v}</option>`).join('')}</select></label></div>
   <button class="primary wide" id="inkWrite">开始批注</button><button class="wide" id="inkShow">${visible?'隐藏':'显示'}所有批注</button><button class="wide" id="inkClear" ${n?'':'disabled'}>清除当前视图批注</button>`)
  $('#inkWrite').onclick=()=>{width=Number($('#inkWidth').value);color=$('#inkColor').value;$('#modal').close();arm()}
  $('#inkShow').onclick=()=>{visible=!visible;tool='select';$('#modal').close();refresh()}
  $('#inkClear').onclick=()=>{
   commit(()=>{project.ink=project.ink.filter(s=>s.view!==view);tool='select'})
   $('#modal').close()
  }
 }
 function begin(pt){
  drag={kind:'ink',stroke:{points:[],color,width,view}}
  move(pt)
 }
 function move(pt){
  const s=drag.stroke,points=s.points,prev=points[points.length-1]
  if(points.length>=4096||prev&&Math.hypot(pt.x-prev[0],pt.y-prev[1])*scale<1.5)return
  points.push([Math.round(pt.x*100)/100,Math.round(pt.y*100)/100])
  $('#pending').innerHTML=trace(s)
 }
 function finish(){
  const s=drag.stroke;drag=null
  if(s.points.length<2){draw();return}
  if(!valid({ink:[...(project.ink||[]),s]})){show('批注已满，请清理旧笔迹。');draw();return}
  commit(()=>{project.ink=[...(project.ink||[]),s]})
 }
 return {valid,render,arm,options,begin,move,finish}
})()
