const Tooling=(()=>{
 'use strict'
 const F=Fixture,n=x=>+x.toFixed(6)
 function plot(q,hs,s,p,mode,issues,moved=[]){
  const b=q.board,{w,h}=F.dims(b),bad=new Set(issues.map(e=>e.hole))
  const panel=mode==='panel',jig=mode==='jig'
  const X=panel?s.width:jig?w+p.rim*2:w,Y=panel?s.height:jig?h+p.rim*2:h
  const u=Math.max(X/118,Y/78)
  let a=''
  function line(x,y,x2,y2,c,width=.22,style=''){
   a+=`<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${width*u}" ${style}/>`
  }
  function box(x,y,w,h,fill,stroke='#b5935b'){
   a+=`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${.24*u}"/>`
  }
  function circle(x,y,r,fill,c,attr=''){
   a+=`<circle cx="${x}" cy="${y}" r="${r}" stroke="${c}" fill="${fill}" stroke-width="${.24*u}" ${attr}/>`
  }
  function txt(x,y,str,c='#c2d4df',attr=''){
   a+=`<text x="${x}" y="${y}" text-anchor="middle" fill="${c}" font-size="${4*u}" font-family="Consolas, monospace" ${attr}>${esc(String(str))}</text>`
  }
  const cyan='#5dd3cc',neutral='#566c7b',warm='#fbc775'
  const dash=`stroke-dasharray="${u} ${u*.8}"`
  if(panel)box(0,0,X,Y,'#304154')
  if(jig){
   box(0,0,X,Y,'#24374a','#9daebe')
   box(p.rim-p.play,p.rim-p.play,w+2*p.play,h+2*p.play,'#132432',cyan)
  }
  const parts=panel?s.boards:[{x:jig?p.rim:0,y:jig?p.rim:0}]
  for(const {x,y} of parts){
   if(!jig)box(x,y,w,h,'#17353f')
   if(!panel&&!jig){
    const pins=pinPositions(q,'pcb'),pos=t=>F.point(b,t)
    for(const w of q.wires){
     if(w.unrouted)continue
     let t=pos(pins[w.a]),layer=w.layer
     for(const a of [...w.pcb,pins[w.b]]){
      const z=pos(a)
      line(t.x,t.y,z.x,z.y,moved.includes(w.id)?cyan:layer?'#669fff':'#e57169',.3556/u)
      if(a.via38){circle(z.x,z.y,.8636,'#d4b686','#c49660');circle(z.x,z.y,.5,'#0d1923','none');layer=1-layer}
      t=z
     }
    }
    for(const p of q.parts)if(p.room11||p.dimension8){
     const v=F.body(b,p);box(v.x-v.w/2,v.y-v.h/2,v.w,v.h,'#95adc926',neutral)
    }
    for(const p of Object.values(pins)){
     const t=pos(p);circle(t.x,t.y,.8636,'#c49660','#d4b686');circle(t.x,t.y,.44,'#0d1923','none')
    }
   }
   for(const t of hs){
    const cx=x+t.x,cy=y+t.y,c=bad.has(t.id)?'#ff705a':warm
    if(!panel&&!jig){
     circle(cx,cy,t.R+t.gap,'none',bad.has(t.id)?c:neutral,dash)
     circle(cx,cy,t.R,bad.has(t.id)?'#ff674533':'#edbd6420',c)
    }
    circle(cx,cy,t.r,'#0d1923',c)
    if(!panel){
     const d=t.r+1.2*u
     line(cx-d,cy,cx+d,cy,c,.15);line(cx,cy-d,cx,cy+d,c,.15)
     if(hs.length<=12)txt(cx+(t.x>w/2?-1:1)*(t.R+3*u),cy+u,t.id,c)
    }
   }
  }
  if(panel)for(const c of s.cuts)line(...c,cyan,.3,dash)
  for(const a of [0,X]){line(a,-8*u,a,-u,neutral);line(a-u,-5*u,a+u,-7*u,cyan,.38)}
  for(const a of [0,Y]){line(X+u,a,X+8*u,a,neutral);line(X+5*u,a+u,X+7*u,a-u,cyan,.38)}
  line(0,-6*u,X,-6*u,cyan);line(X+6*u,0,X+6*u,Y,cyan)
  txt(X/2,-8.2*u,n(X)+' mm',cyan)
  txt(X+11*u,Y/2,n(Y)+' mm',cyan,`transform="rotate(-90 ${X+11*u} ${Y/2})"`)
  line(0,Y,5*u,Y,'#fe8572',.5);line(0,Y,0,Y-5*u,cyan,.5)
  txt(0,Y+4*u,'0,0')
  return `<svg aria-label="机械尺寸图" class="pcb10" viewBox="${-7*u} ${-14*u} ${X+23*u} ${Y+21*u}">${a}</svg>`
 }
 function open(tab='board',received=null){
  if(project.eda)throw Error('请先将外部底图转为原生可编辑工程。')
  if(view!=='pcb')changeView('pcb')
  if(project.board.profile36&&!received){
   if(tab!=='board')throw Error('当前异形板暂不支持矩形拼板或治具，请导出板框 DXF')
   return Shape36.open()
  }
  const original=project,b=original.board,base=F.dims(b)
  const vals={...(b.mount11||F.defaults),...(b.sheet11||F.stock),...base,...received}
  const titles={board:'板框与安装孔',panel:'拼板工艺边',jig:'定位治具'}
  function fields(pairs){
   return pairs.map(([k,l])=>`<label>${l}<input id="f11-${k}" type="number" step="${['nx','ny','cols','rows'].includes(k)?1:'any'}" value="${n(vals[k])}"></label>`).join('')
  }
  modal('制造　/　机械设计',`<div class="instrument" id="panel10"><div id="tool11">
  <div id="tabs10">${Object.entries(titles).map(([k,v])=>`<button data-tool11="${k}">${v}</button>`).join('')}</div>
  <div class="split10"><div id="left10">
   <section data-group11="board">
   <div class="pair11">${fields([['w','板宽'],['h','板高']])}</div>
   <label id="on11"><input id="use11" type="checkbox" ${b.mount11?'checked':''}>非金属化安装孔</label>
   <div class="pair11" id="mount11">${fields([['nx','孔列数'],['ny','孔行数'],['dx','水平边距'],['dy','垂直边距'],['bore','孔径'],['boss','螺柱外径'],['gap','额外净距']])}</div>
   <label id="avoidLabel51"><input type="checkbox" id="avoid51">自动推挤螺柱附近的走线</label>
   </section>
   <section data-group11="panel"><div class="pair11">${fields([['cols','列数'],['rows','行数'],['rail','四边工艺边'],['slot','分板间距']])}</div><p>间距为零时共用分割线。拼板图供尺寸沟通，未复制铜层或添加连接桥。</p></section>
   <section data-group11="jig"><div class="pair11">${fields([['rim','治具边宽'],['play','单边余量']])}</div><p>按安装孔定位。外框、内槽和孔各自独立分层，槽深与公差请按实物确认。</p></section>
   <small>单位 mm　·　修改板框固定左上角</small>
   </div><div id="right10"><div id="plot11"></div><div id="read11"></div></div></div>
   <div class="bottom10"><span id="notice11" role="status"></span><button id="dxf11">导出 DXF</button><button id="apply11" class="primary">应用到工程</button></div>
  </div></div>`)
  const notice=$('#notice11'),read=$('#read11'),apply=$('#apply11'),save=$('#dxf11'),plotBox=$('#plot11')
  const field=k=>$('#f11-'+k),value=k=>field(k).valueAsNumber
  const parameters=o=>Object.fromEntries(Object.keys(o).map(k=>[k,value(k)]))
  const use=$('#use11'),avoid=$('#avoid51')
  let result=null
  function preview(){
   apply.disabled=save.disabled=true;result=null
   notice.textContent='';read.textContent='';plotBox.textContent=''
   for(const s of document.querySelectorAll('[data-group11]'))s.hidden=s.dataset.group11!==tab
   for(const t of document.querySelectorAll('[data-tool11]'))t.classList.toggle('on',t.dataset.tool11===tab)
   for(const k in F.defaults)field(k).disabled=!use.checked||(k==='dx'&&value('nx')===1)||(k==='dy'&&value('ny')===1)
   avoid.disabled=!use.checked
   save.textContent=({board:'板框',panel:'拼板',jig:'治具'})[tab]+' DXF'
   try{
    const w=value('w'),h=value('h')
    F.valid(w,'板宽',2.54,5000);F.valid(h,'板高',2.54,5000)
    const board={...b,w:w/F.mm,h:h/F.mm}
    if(received)delete board.profile36
    if(board.split12)Integrity.band(board,board.split12)
    if(board.cap11)Room.verifyCap(board)
    const p=parameters(F.stock)
    if(use.checked){
     board.mount11=parameters(F.defaults)
     if(value('nx')===1)board.mount11.dx=w/2
     if(value('ny')===1)board.mount11.dy=h/2
    }else delete board.mount11
    board.sheet11=p
    const q={...original,board},hs=F.holes(board),s=F.sheet(board,p),c=conductive(q),pins=pinPositions(c,'pcb')
    let plan=null,problem=''
    let issues=F.check(c,pins)
    if(issues.length&&avoid.checked&&use.checked){
     try{
      plan=Copper.avoidHoles(q)
      issues=F.check(conductive(plan.project),pins)
     }catch(e){problem=e.message}
    }
    const edges=Object.values(pins).concat(c.wires.filter(t=>!t.unrouted&&!t.implicit).flatMap(t=>t.pcb))
      .map(a=>F.point(board,a)).filter(a=>Math.min(a.x,a.y,w-a.x,h-a.y)<1.27-1e-6)
    plotBox.innerHTML=plot(plan?.project||q,hs,s,p,tab,issues,plan?.tracks)
    const rows=tab==='panel'?[['单板',n(w)+' × '+n(h)+' mm'],['拼板',s.boards.length+' 块'],['板材利用率',(s.yield*100).toFixed(2)+' %'],['分割线',s.cuts.length+' 条']]:
     tab==='jig'?[['内槽',n(w+p.play*2)+' × '+n(h+p.play*2)+' mm'],['定位孔',hs.length+' 个']]:
     [['左下原点','X →　Y ↑'],['安装孔',hs.length?hs.length+' × Ø '+board.mount11.bore+' mm':'无'],['已录本体尺寸',q.parts.filter(a=>a.room11||a.dimension8).length+' / '+q.parts.filter(a=>a.type!=='note'&&!a.via10).length]]
    read.innerHTML='<div class="metrics11">'+rows.map(([key,value])=>`<span>${key}</span><b>${value}</b>`).join('')+'</div>'+
     (tab==='board'?'<p>无实物尺寸时仅检查插入点、焊盘与走线。板框 DXF 只传递矩形尺寸，安装孔随 CAM 单独导出。</p>':'')+
     (received?`<p>导入 DXF　原板 ${n(base.w)} × ${n(base.h)} mm　忽略其他层 ${received.ignored} 项</p>`:'')
    if(plan?.tracks.length){
     const note=document.createElement('p')
     note.textContent='青色高亮 · '+plan.tracks.join('、')+'　增加 '+plan.extra.toFixed(2)+' mm。端点、层别和固定线保留。'
     read.prepend(note)
    }
    if(problem){notice.textContent=problem;return}
    if(edges.length){notice.textContent=edges.length+' 个焊盘或折点距板边不足 1.27 mm';return}
    if(issues.length){notice.textContent=issues[0].message+' 共 '+issues.length+' 处';return}
    result={board,wires:plan?.project.wires};apply.disabled=false
    if(tab==='jig'&&hs.length<2){notice.textContent='请先在板框页启用两个或更多安装孔。';return}
    save.disabled=false;notice.textContent=plan?.tracks.length?'推挤 '+plan.tracks.length+' 条 · 应用后可整组撤销':'可导出当前预览　·　应用后可撤销'
   }catch(e){notice.textContent=e.message}
  }
  for(const t of document.querySelectorAll('[data-tool11]'))t.onclick=()=>{tab=t.dataset.tool11;preview()}
  $('#left10').oninput=preview
  apply.onclick=()=>{
   preview();if(!result||project!==original)return
   commit(()=>{project.board=result.board;if(result.wires)project.wires=result.wires;fit()});$('#modal').close();show('机械尺寸已更新。')
  }
  save.onclick=async()=>{
   preview();if(!result||save.disabled)return
   try{
    const data=F.drawing(result.board,tab==='board'?'outline':tab,result.board.sheet11)
    await saveFile('TraceGarden-'+tab+'.dxf',new Blob([data],{type:'application/dxf'}))
   }catch(e){if(e.name!=='AbortError')notice.textContent=e.message}
  }
  preview()
 }
 return {open}
})()
