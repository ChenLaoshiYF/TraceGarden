function review18(source,data,opt={}){
 const rows=data.parts
 modal('原图对照　/　多引脚网络与排板',`<div id="panel10" class="instrument"><div id="tool11">
 <div class="buttons13">${opt.sheets?'<button id="inventory41">跨页器件清单</button><button id="checkSheets32">芯片与跨页</button>':''}<button id="alt18">返回图像识别</button><button id="prev18">上一页</button><span id="page18"></span><button id="next18">下一页</button><button id="frame18">整页 / 电路</button><button id="weak19" hidden></button><button id="more18">补器件</button><button id="region19" hidden>框选电路</button><button id="audit18">检查网络</button></div>
 <div class="package19"><label><input type="checkbox" id="pair19"> 同型号共电源双运放合片</label>　<label><input type="checkbox" id="cap19"> ≤100 nF 采用 2.54 mm 脚距陶瓷电容</label></div>
 <div class="compare18"><canvas id="source18"></canvas><div id="rows18"></div></div>
 <div id="findings18" role="status"></div>
 <small>端点同名即连接。输入源默认 0，数值用 SI 基本单位。运放使用通用单极点模型。功能转接仅表示逻辑端点，实物需核脚序、供电、空闲通道及外接负载。</small>
 <div class="bottom10"><span id="notice18"></span><button id="make18" class="primary">核对后生成可编辑板</button></div></div></div>`)
 if($('#inventory41')){ $('#inventory41').hidden=!opt.inventory;$('#inventory41').onclick=()=>opt.inventory().catch(failure) }
 if(opt.sheets&&$('#checkSheets32'))$('#checkSheets32').onclick=()=>opt.sheets().catch(failure)
 const supply=rows.filter(r=>r.type==='battery')
 if(supply.length===1&&supply[0].nets[0]&&supply[0].nets[1]==='GND'&&rows.some(t=>t.type==='amp'&&!t.nets[2]&&!t.nets[3])){
  const b=document.createElement('button')
  b.id='supply33';b.textContent='补设单电源…'
  b.onclick=()=>{
   const s=supply[0]
   if(!rows.includes(s)||s.type!=='battery'||!s.nets[0]||s.nets[0]==='GND'||s.nets[1]!=='GND'||rows.filter(t=>t.type==='battery').length!==1)return
   if(!confirm('原图未标注运放供电。仅对两个电源脚都留空的运放，假设 VS− 接 GND、VS+ 接 '+s.nets[0]+'。请核实型号及电压后再排板。'))return
   for(const t of rows)if(t.type==='amp'&&!t.nets[2]&&!t.nets[3]){
    t.nets[2]='GND';t.nets[3]=s.nets[0];t.unverified23=true
   }
   data.warnings.push('运放供电由用户补设，非原图识别值。');render()
  }
  $('#tool11 .buttons13').append(b)
 }
 const canvas=$('#source18'),ctx=canvas.getContext('2d'),list=$('#rows18'),notice=$('#notice18')
 canvas.width=source.width;canvas.height=source.height
 const scale=opt.vector?source.width/opt.vector.width:1
 let crop=!!opt.vector,x0=0,y0=0
 function frame(){
  const all=rows.filter(r=>Number.isFinite(r.x)&&Number.isFinite(r.y))
  x0=crop&&all.length?Math.max(0,Math.floor(Math.min(...all.map(r=>r.x-r.w/2))*scale)-80):0
  y0=crop&&all.length?Math.max(0,Math.floor(Math.min(...all.map(r=>r.y-r.h/2))*scale)-90):0
  canvas.width=crop&&all.length?Math.max(1,Math.min(source.width,Math.ceil(Math.max(...all.map(r=>r.x+r.w/2))*scale)+169)-x0):source.width
  canvas.height=crop&&all.length?Math.max(1,Math.min(source.height,Math.ceil(Math.max(...all.map(r=>r.y+r.h/2))*scale)+90)-y0):source.height
  overlay(-1)
 }
 if(opt.figures?.length){
  const select=document.createElement('select')
  select.className='figure33'
  select.setAttribute('aria-label','选择独立子图')
  for(const {name,a} of opt.figures){
   const o=new Option(name+' · '+a.parts.length+' 项',name)
   o.disabled=!a.parts.length;o.selected=a===data;select.add(o)
  }
  const current=select.value
  select.onchange=()=>{
   if(!confirm('切换图号会替换当前复核表，是否继续？')){select.value=current;return}
   review18(source,opt.figures.find(f=>f.name===select.value).a,opt)
  }
  $('#frame18').before(select)
 }
 $('#frame18').onclick=()=>{crop=!crop;frame()}
 frame()
 $('#alt18').onclick=opt.back
 if(opt.vector){
  const button=$('#region19')
  let active=false,start=null
  button.hidden=false
  button.onclick=()=>{
   active=!active;start=null;crop=!active;frame()
   button.textContent=active?'取消框选':'框选电路'
   canvas.style.cursor=active?'crosshair':''
   canvas.style.touchAction=active?'none':'auto'
   if(active)notice.textContent='在左侧原图拖框，松开后重新识别所选区域'
   else audit()
  }
  const coord=e=>{
   const b=canvas.getBoundingClientRect(),z=Math.min(b.width/canvas.width,b.height/canvas.height)
   return [(e.clientX-b.left-b.width/2)/z+canvas.width/2,(e.clientY-b.top-b.height/2)/z+canvas.height/2]
  }
  canvas.onpointerdown=e=>{
   if(!active)return
   start=coord(e);canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
   if(!start)return
   overlay(-1);const [x,y]=coord(e)
   ctx.strokeStyle='#b74812';ctx.lineWidth=4;ctx.strokeRect(...start,x-start[0],y-start[1])
  }
  canvas.onpointercancel=()=>{start=null;overlay(-1)}
  canvas.onpointerup=e=>{
   if(!start)return
   const [a,b]=start,[x,y]=coord(e);start=null;overlay(-1)
   const inBox=(u,v)=>u*scale>=Math.min(a,x)&&u*scale<=Math.max(a,x)&&v*scale>=Math.min(b,y)&&v*scale<=Math.max(b,y)
   const v=opt.vector
   const res=Vector18.analyze({...v,region19:true,words:v.words.filter(t=>inBox(t.x,t.y)),paths:v.paths.filter(t=>[...t.lines,...t.curves].flat().every(p=>inBox(...p)))})
   if(!res.parts.length){notice.textContent='未找到可读器件，请扩大选区或改用图像识别';return}
   if(!confirm('选区识别出 '+res.parts.length+' 个候选，替换当前复核表？'))return
   review18(source,res,opt)
  }
 }
 $('#prev18').hidden=!(opt.num>1);$('#next18').hidden=!(opt.num<opt.pages)
 $('#prev18').onclick=()=>opt.go(opt.num-1);$('#next18').onclick=()=>opt.go(opt.num+1)
 $('#page18').textContent=opt.pages?opt.num+' / '+opt.pages:'手绘复核'
 function overlay(index){
  ctx.setTransform(1,0,0,1,-x0,-y0);ctx.drawImage(source,0,0)
  rows.forEach((r,i)=>{
   const a=scale*(r.x-r.w/2)-2,b=scale*(r.y-r.h/2)-2
   ctx.lineWidth=i===index?4:2;ctx.strokeStyle=i===index?'#de5b15':'#008578'
   ctx.strokeRect(a,b,scale*r.w+4,scale*r.h+4)
   if(i===index)r.ports?.forEach(([x,y],k)=>{
    ctx.fillStyle='#9f3000';ctx.font='bold 16px sans-serif';ctx.fillText(k+1,x*scale,y*scale)
   })
  })
 }
 function audit(){
  const alerts=data.warnings.slice(),groups=new Map()
  for(const r of rows)delete r.channel19
  if($('#pair19').checked){
   try{
    const combined=Assembly18.pack(rows).filter(r=>r.dual19)
    for(const t of combined)t.dual19.forEach((ref,index)=>{rows.find(r=>r.ref===ref).channel19=index?'B':'A'})
    alerts.unshift(combined.length?combined.map(t=>t.dual19[0]+' → A，'+t.dual19[1]+' → B · 4 脚负电源，8 脚正电源').join(' / '):'未找到可合片的双运放')
   }catch(e){alerts.unshift(e.message)}
  }
  for(const el of list.children)el.updateMap?.()
  for(const r of rows){
   if(r.type==='amp'&&(r.nets[2]===r.nets[3]||r.nets[0]===r.nets[1]))alerts.push(r.ref+' 供电或输入短接')
   if(!r.nets.length||r.nets.some(n=>!n))alerts.push(r.ref+' 缺端点')
   if(['amp','ic','npn','pnp'].includes(r.type)&&Assembly18.adapter(r).name.includes('待核'))alerts.push(r.ref+' 转接脚序待核')
   if(r.type==='bjt')alerts.push(r.ref+' 请选择 NPN 或 PNP')
   if(['battery','resistor','capacitor','diode','inductor'].includes(r.type)&&!r.value)alerts.push(r.ref+' 缺值')
   if(['amp','ic'].includes(r.type)&&!r.model)alerts.push(r.ref+' 缺型号')
   for(const n of r.nets)if(n)groups.set(n,(groups.get(n)||0)+1)
  }
  for(const [n,k] of groups)if(k===1&&n!=='GND')alerts.push(n+' 单端，核对外接')
  $('#findings18').textContent=alerts.join('　·　')||'已填写网络。请与原图逐脚比对。'
  notice.textContent=rows.length+' 个候选　'+groups.size+' 组网络'
 }
 function render(){
  list.replaceChildren();overlay(-1)
  rows.forEach((r,i)=>{
   const div=document.createElement('div');div.className='fitrow17'
   if('unverified23' in r){
    const check=document.createElement('input'),label=document.createElement('label')
    check.type='checkbox';check.checked=!r.unverified23
    check.onchange=()=>{r.unverified23=!check.checked}
    label.append(check,'已核对推断项');div.append(label)
   }
   if(r.tiled){const tag=document.createElement('small');tag.textContent='分块识别';div.append(tag)}
   if(r.weak19){const badge=document.createElement('small');badge.textContent='低置信 · 请核实';div.append(badge)}
   const sel=document.createElement('select')
   const kinds={amp:'运放',ic:'集成电路',bjt:'三极管待定',npn:'NPN',pnp:'PNP',resistor:'电阻 Ω',capacitor:'电容 F',diode:'二极管 V',inductor:'电感 H',input:'输入端',current:'恒流源 A',battery:'电源 V',ground:'地',led:'LED',switch:'开关'}
   if(r.model==='LOAD')kinds.ic='外接负载'
   for(const [type,name] of Object.entries(kinds))sel.add(new Option(name,type,false,type===r.type))
   let updatePins=()=>{}
   const field=(title,value,fn,wide=false)=>{
    const lab=document.createElement('label'),el=document.createElement('input')
    lab.textContent=title;el.value=value||'';el.maxLength=32;el.className=wide?'model18':''
    el.oninput=()=>{fn(el.value.trim());updatePins();audit()}
    lab.append(el);div.append(lab)
   }
   field('位号',r.ref,s=>r.ref=s)
   div.append(sel)
   sel.onchange=()=>{
    if(r.type==='ic'&&r.model==='LOAD'&&sel.value==='resistor')r.model=''
    r.type=sel.value
    r.pins=r.type==='amp'?['IN+','IN−','VS−','VS+','OUT']:r.type==='ic'?['1','2','3','4']:meta[r.type]?.[3]?.slice()||['1','2']
    r.nets=r.pins.map((_,j)=>r.nets[j]||'')
    r.value=['pnp','npn'].includes(r.type)?'100':''
    render()
   }
   if(['ic','amp','npn','pnp'].includes(r.type))field('型号',r.model,s=>r.model=s,true)
   if(!['ic','amp','input','ground'].includes(r.type))field(['npn','pnp'].includes(r.type)?'β':r.sourcePage?'数值 · P'+r.sourcePage:'数值',r.value,s=>r.value=s,true)
   if(['amp','ic','npn','pnp'].includes(r.type)){
    const small=document.createElement('small')
    updatePins=()=>{
     if(r.model==='LOAD'){small.textContent='外接端子 · 如为纯电阻，请选择电阻并填入实测值';return}
    const pinout=r.channel19==='B'?{name:'SOIC-8 → DIP · B',pads:[5,6,4,8,7]}:Assembly18.adapter(r)
    small.textContent=pinout.name+' · '+pinout.pads.map((n,k)=>r.pins[k]+' → '+n).join('  ')
    }
    div.updateMap=updatePins;updatePins();div.append(small)
   }
   const del=document.createElement('button');del.textContent='删除';del.onclick=()=>{rows.splice(i,1);render()};div.append(del)
   if(r.type==='ic'){
    const minus=document.createElement('button');minus.textContent='减脚';minus.onclick=()=>{if(r.pins.length>2){r.pins.pop();r.nets.pop();render()}};div.append(minus)
    const more=document.createElement('button');more.textContent='加脚';more.onclick=()=>{if(r.pins.length<32){r.pins.push('P'+(r.pins.length+1));r.nets.push('');render()}};div.append(more)
   }
   for(const [j,n] of r.nets.entries()){
    if(r.type==='ic')field('#'+(j+1),r.pins[j],s=>r.pins[j]=s)
    field(r.type==='ic'?'网':r.pins[j],n,s=>r.nets[j]=s)
   }
   div.addEventListener("focusin",()=>overlay(i));div.onmouseenter=()=>overlay(i)
   list.append(div)
  })
  audit()
 }
 if(data.weak?.length){
  const weak=$('#weak19')
  weak.hidden=false;weak.textContent='补看低置信候选 '+data.weak.length
  weak.onclick=()=>{
   for(const r of data.weak){r.weak19=true;rows.push(r)}
   weak.hidden=true;render();list.scrollTop=list.scrollHeight
  }
 }
 $('#more18').onclick=()=>{
  if(rows.length>=60)return
  rows.push({type:'resistor',ref:'RX'+(rows.length+1),value:'',model:'',x:50+rows.length*5,y:100,w:12,h:4,pins:['1','2'],nets:['','']})
  render();list.scrollTop=list.scrollHeight
 }
 $('#pair19').onchange=audit
 $('#audit18').onclick=audit
 $('#make18').onclick=()=>{
  try{
   if(rows.some(r=>r.type==='amp'&&r.nets[2]===r.nets[3]))throw Error('运放正负电源同网，请先改正')
   if(rows.some(r=>r.type==='bjt'))throw Error('请先确认三极管极性')
   const {q,jumpers}=Assembly18.build(rows,$('#pair19').checked,$('#cap19').checked)
   replace(q);changeView('bb');$('#modal').close()
   show('待核对工程 · 板内跳线 '+jumpers+' 根 · 检查器查看引脚')
  }catch(e){notice.textContent=e.message}
 }
 render()
}
