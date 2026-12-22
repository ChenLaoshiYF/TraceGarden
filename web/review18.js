function review18(source,data,opt={}){
 const rows=data.parts
 modal('原图对照　/　多引脚网络与排板',`<div id="panel10" class="instrument"><div id="tool11">
 <div class="buttons13"><button id="alt18">返回图像识别</button><button id="prev18">上一页</button><span id="page18"></span><button id="next18">下一页</button><button id="frame18">整页 / 电路</button><button id="more18">补器件</button><button id="audit18">检查网络</button></div>
 <div class="compare18"><canvas id="source18"></canvas><div id="rows18"></div></div>
 <div id="findings18" role="status"></div>
 <small>端点同名即连接。输入源默认 0，数值用 SI 基本单位。运放使用通用单极点模型。功能转接仅表示逻辑端点，实物需核脚序、供电、空闲通道及外接负载。</small>
 <div class="bottom10"><span id="notice18"></span><button id="make18" class="primary">核对后生成可编辑板</button></div></div></div>`)
 const canvas=$('#source18'),ctx=canvas.getContext('2d'),list=$('#rows18'),notice=$('#notice18')
 canvas.width=source.width;canvas.height=source.height
 const scale=opt.vector?source.width/opt.vector.width:1
 let crop=!!opt.vector,x0=0,y0=0
 function frame(){
  const all=rows.filter(r=>Number.isFinite(r.x)&&Number.isFinite(r.y))
  x0=crop&&all.length?Math.max(0,Math.floor(Math.min(...all.map(r=>r.x-r.w/2))*scale)-80):0
  y0=crop&&all.length?Math.max(0,Math.floor(Math.min(...all.map(r=>r.y-r.h/2))*scale)-90):0
  canvas.width=crop&&all.length?Math.max(1,Math.min(source.width,Math.ceil(Math.max(...all.map(r=>r.x+r.w/2))*scale)+115)-x0):source.width
  canvas.height=crop&&all.length?Math.max(1,Math.min(source.height,Math.ceil(Math.max(...all.map(r=>r.y+r.h/2))*scale)+90)-y0):source.height
  overlay(-1)
 }
 $('#frame18').onclick=()=>{crop=!crop;frame()}
 frame()
 $('#alt18').onclick=opt.back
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
   const sel=document.createElement('select')
   const kinds={amp:'运放',ic:'集成电路',bjt:'三极管待定',npn:'NPN',pnp:'PNP',resistor:'电阻 Ω',capacitor:'电容 F',diode:'二极管 V',inductor:'电感 H',input:'输入端',battery:'电源 V',ground:'地',led:'LED',switch:'开关'}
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
    r.type=sel.value
    r.pins=r.type==='amp'?['IN+','IN−','VS−','VS+','OUT']:r.type==='ic'?['1','2','3','4']:meta[r.type]?.[3]?.slice()||['1','2']
    r.nets=r.pins.map((_,j)=>r.nets[j]||'')
    r.value=['pnp','npn'].includes(r.type)?'100':''
    render()
   }
   if(['ic','amp','npn','pnp'].includes(r.type))field('型号',r.model,s=>r.model=s,true)
   if(!['ic','amp','input','ground'].includes(r.type))field(['npn','pnp'].includes(r.type)?'β':'数值',r.value,s=>r.value=s,true)
   if(['amp','ic','npn','pnp'].includes(r.type)){
    const small=document.createElement('small')
    updatePins=()=>{
    const pinout=Assembly18.adapter(r)
    small.textContent=pinout.name+' · '+pinout.pads.map((n,k)=>r.pins[k]+' → '+n).join('  ')
    }
    updatePins();div.append(small)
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
 $('#more18').onclick=()=>{
  if(rows.length>=60)return
  rows.push({type:'resistor',ref:'RX'+(rows.length+1),value:'',model:'',x:50+rows.length*5,y:100,w:12,h:4,pins:['1','2'],nets:['','']})
  render();list.scrollTop=list.scrollHeight
 }
 $('#audit18').onclick=audit
 $('#make18').onclick=()=>{
  try{
   if(rows.some(r=>r.type==='amp'&&r.nets[2]===r.nets[3]))throw Error('运放正负电源同网，请先改正')
   if(rows.some(r=>r.type==='bjt'))throw Error('请先确认三极管极性')
   const {q,jumpers}=Assembly18.build(rows)
   replace(q);changeView('bb');$('#modal').close()
   show('待核对工程 · 板内跳线 '+jumpers+' 根 · 检查器查看引脚')
  }catch(e){notice.textContent=e.message}
 }
 render()
}
