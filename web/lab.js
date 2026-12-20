'use strict';
function classifyGlyph(a){
 if(a.length!==256||a.some(n=>!Number.isFinite(n)||n<0||n>1))throw Error('需要 16×16 归一化灰度矩阵');
 return TGModel.types.map((type,i)=>({type,score:a.reduce((s,x,j)=>s+x*TGModel.weights[j][i],0)})).sort((a,b)=>b.score-a.score)
}
function evaluateLayout(q,v){
 const xy=pinPositions(q,v),segments=[],edges=q.wires;
 let len=0,turns=0,hits=0,cross=0;
 for(const w of edges){
  const pts=[xy[w.a],...w[v],xy[w.b]];turns+=pts.length-2;
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i];len+=Math.hypot(a.x-b.x,a.y-b.y);
   segments.push([a,b])
  }
 }
 if(segments.length>1200||q.parts.length>150)throw Error('请拆分为小型电路后优化');
 const side=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 for(let i=0;i<segments.length;i++){
  const [a,b]=segments[i];
  for(let j=0;j<i;j++){
   const [c,d]=segments[j];
   if(side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)cross++
  }
 }
 q.parts.forEach((p,i)=>{for(let j=0;j<i;j++){
  const a=p[v],b=q.parts[j][v];if(Math.abs(a.x-b.x)<90&&Math.abs(a.y-b.y)<55)hits++
 }});
 const features=[len/450,turns/8,cross,hits];
 return {length:Math.round(len),turns,cross,hits,cost:+features.reduce((s,x,i)=>s+x*TGModel.rank[i],0).toFixed(3)}
}
function bestLayout(q,v){
 if(v==='pcb'||v==='code'||v==='bb'&&q.breadboard||q.eda)throw Error('请在普通原理图或关闭孔组的面包板上优化。外部底图请使用自动整理。');
 let best=q,initial=evaluateLayout(q,v),result=initial;
 const ranking=[{candidate:0,...initial}];
 for(let i=0;i<Math.min(12,q.parts.length);i++){
  const copy=JSON.parse(JSON.stringify(q));copy.parts.push(...copy.parts.splice(0,i));
  Layout.arrange(copy,v);
  const score=evaluateLayout(copy,v);
  ranking.push({candidate:i+1,...score});
  if(score.cost<result.cost){best=copy;result=score}
 }
 return {initial,result,best,ranking:ranking.sort((a,b)=>a.cost-b.cost)}
}
let proposal;
function suggestLayout(){
 const v=view==='bb'&&!project.breadboard?'bb':'sch';
 const {initial:a,result:b,best,ranking}=bestLayout(project,v);proposal={v,best};
 modal('本地布局优化 · '+vNames[v],'<p>比较当前布局与最多 12 种候选。按合成数据训练的权重评估，分数越低越好。只修改所选视图的坐标和折点。</p>'+
 ['估算线长（画布单位）','折点','交叉','近距元件对','综合分'].map((k,i)=>row(k,'<b>'+Object.values(a)[i]+' → '+Object.values(b)[i]+'</b>')).join('')+
 '<details id="ranks"><summary>候选排序 · 线长 / 折点 / 交叉 / 近距对 / 得分</summary>'+ranking.map(r=>row(r.candidate?'方案 '+r.candidate:'原图','<b>'+[r.length,r.turns,r.cross,r.hits,r.cost].join('　')+'</b>')).join('')+'</details>'+
 (best===project?'<p>现有布局得分最佳，保留原图。</p>':'<button class="primary wide" data-do="useLayout">应用候选 · 可撤销</button>'))
}
function useLayout(){
 const {best,v}=proposal;
 commit(()=>{for(const k of ['parts','wires']){
 const index=new Map(best[k].map(p=>[p.id,p]));for(const p of project[k])p[v]=index.get(p.id)[v]
 }});
 changeView(v)
}
async function scanImage(file){return recognizeImage(file)}
function lab(){
 modal('设计工具 · 本机计算',action('desk','list','工程分析','扫描 / 备料 / 巡检')+action('optimize','grid','智能布局比较','离线模型')+action('open','image','识图与分区复核','旋转 / 切片 / 训练')+action('markings','search','芯片丝印检索','型号 / 尾缀 / 封装')+action('sweep','bolt','参数扫描','直流')+action('check','check','设计检查')+action('bom','list','物料清单')+action('export','out','格式转换')+'<p>基础模型用合成符号训练。可选择保存并训练本机纠正样本。支持电阻、电容、二极管、电池、开关、接地、电感。不会自动修改电路或上传图片。</p>')
}
