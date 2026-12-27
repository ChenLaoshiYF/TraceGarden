function review17(c,opt={}){
 const {rows,supply,hz,vpp}=PrintScan.read(c,opt.text)
 modal('本地识图　/　引脚与紧凑排板',`<div id="panel10" class="instrument"><div id="tool11">
 <div class="buttons13">${opt.sheets?'<button id="inventory41">跨页器件清单</button><button id="checkSheets32">芯片与跨页</button>':''}<button id="hand18">手绘图 · 多引脚</button><button id="back17">双端器件与手动框选</button><button id="full17">整页</button><button id="prev17">上一页</button><span id="page17"></span><button id="next17">下一页</button></div>
 <div id="photoSheet14"><canvas id="paper14"></canvas></div>
 <small>同名网络共用铜条。二极管压降默认 0.7 V，三极管 β 默认 100。脚长填较短一侧实测值，预留 7 mm 插入及弯折。1–2 格电阻立装。</small>
 <div id="results14"></div>
 <div id="supply17">互补输出级　± <input id="rail17" type="number" min="0" max="60" value="${supply}"> V　正弦 <input id="hz17" type="number" value="${hz}"> Hz　<input id="vpp17" type="number" value="${vpp}"> Vpp　共地</div>
 <div class="bottom10"><span id="notice11" role="status"></span><button class="primary" id="make17">核对并生成零跳线板</button></div></div></div>`)
 if($('#inventory41')){ $('#inventory41').hidden=!opt.inventory;$('#inventory41').onclick=()=>opt.inventory().catch(failure) }
 if(opt.sheets&&$('#checkSheets32'))$('#checkSheets32').onclick=()=>opt.sheets().catch(failure)
 const canvas=$('#paper14'),ctx=canvas.getContext('2d'),list=$('#results14'),status=$('#notice11')
 canvas.width=c.width;canvas.height=c.height
 $('#hand18').onclick=()=>Hand18.open(c,opt)
 $('#back17').onclick=()=>paperEditor(c)
 $('#full17').hidden=!opt.full;$('#full17').onclick=opt.full||null
 $('#prev17').hidden=!(opt.num>1);$('#next17').hidden=!(opt.num<opt.pages)
 $('#page17').textContent=opt.pages?opt.num+' / '+opt.pages:''
 $('#prev17').onclick=()=>opt.go(opt.num-1);$('#next17').onclick=()=>opt.go(opt.num+1)
 function draw(){
  ctx.drawImage(c,0,0)
  const n=Math.max(12,c.width/42);ctx.font='bold '+n+'px Arial';ctx.lineWidth=2
  list.replaceChildren()
  rows.forEach((r,i)=>{
   ctx.strokeStyle='#008273';ctx.strokeRect(r.x,r.y,r.w,r.h)
   ctx.fillStyle='#005955';ctx.fillRect(r.x-n*1.6,r.y,n*1.6,n*1.3);ctx.fillStyle='white';ctx.fillText(i+1,r.x-n*1.45,r.y+n)
   const div=document.createElement('div');div.className='fitrow17'
   const field=(name,val,fn)=>{
    const label=document.createElement('label'),input=document.createElement('input')
    label.textContent=name;input.value=val||'';input.maxLength=24
    input.oninput=()=>{fn(input.value.trim());$('#supply17').hidden=!LeadFit.pair(rows)}
    label.append(input);div.append(label)
   }
   field(i+1+'',r.ref,v=>r.ref=v)
   const sel=document.createElement('select')
   for(const type of ['resistor','diode','npn','pnp'])sel.add(new Option(meta[type][0],type,false,type===r.type))
   sel.onchange=()=>{r.type=sel.value;r.nets=meta[r.type][3].map((_,j)=>r.nets[j]||'');r.value='';delete r.lead;delete r.model;draw()}
   div.append(sel)
   field(r.type==='diode'?'V':r.type==='resistor'?'Ω':'β',r.value,v=>r.value=v)
   r.nets.forEach((net,j)=>field(meta[r.type][3][j],net,v=>r.nets[j]=v))
   if(LeadFit.packages[r.type])field('脚 mm',r.lead??LeadFit.packages[r.type][1],v=>r.lead=Number(v))
   const del=document.createElement('button');del.textContent='×';del.onclick=()=>{rows.splice(i,1);draw()};div.append(del)
   list.append(div)
  })
  $('#supply17').hidden=!LeadFit.pair(rows)
  status.textContent=rows.length+' 个候选 · 请核对漏检、交叉线和极性'
 }
 draw()
 $('#make17').onclick=()=>{
  try{
   const q=LeadFit.build(rows,{supply:Number($('#rail17').value),hz:Number($('#hz17').value),vpp:Number($('#vpp17').value)})
   replace(q);changeView('bb');$('#modal').close();show('板内跳线 0 根 · Ctrl+Z 撤销')
  }catch(e){status.textContent=e.message}
 }
}
