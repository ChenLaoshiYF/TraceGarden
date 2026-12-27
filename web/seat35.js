// Strip-aware breadboard projection. A socket position is not a package model.
const Seat35=(()=>{
 'use strict'
 const fail=msg=>{throw Error(msg)}
 const identity=q=>JSON.stringify([q.parts.map(p=>[p.id,p.type,p.value,p.name,p.pins,p.bb,p.adapter18,p.evidence34?.pins?.map(x=>x.net)]),q.wires.map(w=>[w.id,w.a,w.b,w.seat14,w.net34]),q.breakout35.links,q.benches14,q.breadboard])
 // Require a bijection between electrical islands and source labels, including NCs.
 function verify(q,ref){
  const computed=Engine.analyze(conductive(q)),forward=new Map(),back=new Map()
  for(const [key,net] of ref){
   const island=computed.pinNet[key]
   if(!island||forward.has(island)&&forward.get(island)!==net)fail('连接冲突 · '+key)
   if(back.has(net)&&back.get(net)!==island)fail('网络断开 · '+net)
   forward.set(island,net);back.set(net,island)
  }
 }
 function prepare(src){
  if(src.pdf34?.detail==='tabs')fail('缺少完整脚号和封装，不能直接装配')
  if(!src.pdf34||src.breadboard||src.parts.length>64||!src.wires.length)fail('需要已核对端点的矢量原理图')
  const ref=new Map()
  for(const p of src.parts){
   const e=p.evidence34
   if(!e||p.name!==e.model||e.pins?.length!==p.pins.length||p.type!==(e.type||'custom')||p.value!==(e.value??0))fail('器件与原图不符 · '+p.id)
   p.pins.forEach((s,i)=>{
    const k=p.id+':'+i,pad=e.pins[i]
    if(s!==pad.pad+(pad.label?' '+pad.label:''))fail('引脚定义已更改 · '+k)
    ref.set(k,pad.net||'NC:'+k)
   })
  }
  for(const w of src.wires)if(!w.net34||ref.get(w.a)!==ref.get(w.b)||ref.get(w.a)!==w.net34)fail('连接已更改 · '+w.id)
  verify(src,ref)
  const q=structuredClone(src)
  delete q.pdf34
  q.name=src.name+' · 转接试排'
  q.breadboard=true;q.wires=[]
  const fixed=[],flex=[],links=[]
  for(const t of q.parts){
   if(t.type==='custom'&&t.pins.length>1){
    if(t.pins.length===33&&t.name==='328P-MUR'){
     const ground=t.id+':2',ep=t.id+':32'
     if(t.evidence34.pins[32].pad!=='33'||ref.get(ep)!=='GND'||ref.get(ground)!=='GND')fail('须确认裸露焊盘接地')
     t.pins.pop();ref.delete(ep);links.push([t.id,'33','3','GND'])
    }
    const n=t.pins.length,count=Math.max(8,n+n%2)
    if(count>32)fail('转接座超过 32 脚 · '+t.id)
    t.adapter18={count,pads:t.pins.map((_,i)=>i+1)}
    fixed.push(t)
   }else if(t.type==='custom'||['resistor','capacitor','diode','led','switch'].includes(t.type)&&t.pins.length===2)flex.push(t)
   else fail('缺少装配模型 · '+t.id)
  }
  const boards=fixed.reduce((sum,t)=>sum+t.adapter18.count/2+2,0)>56||flex.length>16?2:1
  q.benches14=Array.from({length:boards},(_,i)=>({kind:'full',x:0,y:i*376,cuts:[]}))
  q.breakout35={links,source:src.name,partial:!!src.pdf34.detail}
  return {fixed,flex,ref,q,boards}
 }
 async function arrange(src,progress=()=>true){
  const {fixed,flex,ref,q,boards}=prepare(src)
  const atlas=Benches.atlas(q)
  const pick=(b,row,c)=>atlas.names.get('B'+(b+1)+'.'+row+c)
  const dist=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)
  let state=31017
  const rnd=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  function shuffle(xs){for(let i=xs.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[xs[i],xs[j]]=[xs[j],xs[i]]}return xs}
  function run(trial){
   const order=trial?shuffle(fixed.slice()):fixed.slice(),cursor=[3,3],taken=new Map(),nets=new Map(),parts=[]
   const add=(t,i,h)=>{
    const key=t.id+':'+i,n=ref.get(key)
    if(!h||taken.has(h.group)&&taken.get(h.group)!==n)fail('seat '+key)
    taken.set(h.group,n)
    if(!nets.has(n))nets.set(n,new Map())
    if(!nets.get(n).has(h.group))nets.get(n).set(h.group,{key,h})
   }
   for(const t of order){
    const b=boards===1||cursor[0]<=cursor[1]?0:1,half=t.adapter18.count/2
    const x=cursor[b];cursor[b]+=half+2
    if(x+half>63)return
    t.bb=pos(168+(x-1+(half-1)/2)*16,236+376*b,trial&&rnd()>.5?180:0)
    parts.push(t)
   }
   const pins=pinPositions({...q,parts},'bb')
   for(const t of parts)t.pins.forEach((_,i)=>add(t,i,Benches.contact(atlas,pins[t.id+':'+i])))
   const keep=new Set()
   for(const t of trial?shuffle(flex.slice()):flex){
    const one=t.pins.length===1,led=t.type==='led',cap=t.type==='capacitor',small=cap&&t.value<=1.001e-7
    const keys=t.pins.map((_,i)=>ref.get(t.id+':'+i))
    const spans=one?[0]:small?[1,2]:[t.type==='switch'?4:['diode','resistor'].includes(t.type)?6:2]
    let best,score=Infinity
    for(const span of spans)for(let b=0;b<boards;b++)for(const row of (one?['A','J']:['B','I']))for(let c=2;c+span<=62;c++){
     let blocked=false
     const zone=row==='A'?'B':row==='J'?'I':row
     for(let j=c;j<=c+span;j++)if(keep.has([b,zone,j].join())){blocked=true;break}
     if(blocked)continue
     for(const r of one?[0]:[0,180]){
      const a=pick(b,row,c),z=pick(b,row,c+span)
      const holes=one?[a]:r?[z,a]:[a,z]
      const bounds=led?(row==='I'?180:0):r
      if(led&&r!==bounds)continue
      let cost=0
      for(let j=0;j<holes.length;j++){
       const h=holes[j],n=keys[j],prev=taken.get(h.group)
       if(prev&&prev!==n){cost=Infinity;break}
       if(!prev){
        cost+=5000
        if(nets.has(n))cost+=Math.min(...[...nets.get(n).values()].map(t=>dist(t.h,h)))
       }
      }
      cost+=span*.5+rnd()*.1
      if(cost<score){score=cost;best={b,row,c,span,r,holes,x:(a.x+z.x)/2,y:a.y}}
     }
    }
    if(!best)return
    const {b,row,c,span,r,holes,x,y}=best
    for(let j=c-2;j<=c+span+2;j++)keep.add([b,row==='A'?'B':row==='J'?'I':row,j].join())
    if(small){delete t.smallCap19;if(span===1)t.smallCap19=true}
    t.bb=pos(x,y-(led?(r? -16:16):0),r)
    holes.forEach((h,i)=>add(t,i,h))
   }
   const layout=Benches.hits(q)
   if(layout.issues.length||layout.used.size!==ref.size)fail('器件针脚未全部落孔')
   for(const [g,ids] of layout.bus)if(ids.some(id=>ref.get(id)!==taken.get(g)))fail('孔位冲突 · '+ids.join(','))
   // Each strip island needs a free socket for every incident jumper.
   // Do not join two last sockets while another island still needs access.
   q.wires=[]
   const before=Benches.plan(q)
   const wires=[]
   for(const [net,group] of nets){
    if(group.size<2)continue
    const nodes=[...group.values()]
    let supply=0
    for(const node of nodes){
     const free=atlas.groups.get(node.h.group).filter(h=>!before.used.has(h.name)&&!before.blocked.has(h.name))
     if(!free.length)return
     node.rem=free.length
     node.island={free:free.length}
     supply+=node.rem
    }
    if(supply<2*(nodes.length-1))return
    const choices=[]
    for(const [i,a] of nodes.entries())for(const b of nodes.slice(i+1)){
     const cost=dist(a.h,b.h)+(a.h.index===b.h.index?0:540)
     choices.push({a,b,cost})
    }
    choices.sort((a,b)=>a.cost-b.cost)
    for(let n=nodes.length;n>1;n--){
     const edge=choices.find(({a,b})=>a.rem&&b.rem&&a.island!==b.island&&(n===2||a.island.free+b.island.free>2))
     if(!edge)return
     const {a,b}=edge
     a.rem--;b.rem--
     const old=b.island
     a.island.free+=old.free-2
     for(const node of nodes)if(node.island===old)node.island=a.island
     const color=net==='GND'?'#20252b':net==='+5V'?'#c42522':net==='VUSB'?'#b46823':net==='RESET'?'#8f54b8':'#157987'
     wires.push({a:a.key,b:b.key,id:'W'+(wires.length+1),bb:[],sch:[],pcb:[],color,layer:0,unrouted:true,net34:net})
    }
   }
   q.wires=wires
   const layout2=Benches.plan(q)
   if(layout2.issues.length)return
   let cross=0,mm=0
   for(const w of wires){
    const pair=layout2.ends.get(w.id)
    if(!pair.a?.name||!pair.b?.name)return
    cross+=Number(pair.a.index!==pair.b.index)
    mm+=dist(pair.a,pair.b)*2.54/16
    w.seat14={a:pair.a.name,b:pair.b.name}
   }
   return {trial,count:wires.length,mm:Math.round(mm),cross}
  }

  const options={},limit=boards===1?64:384
  let baseline,count=0,stamp=performance.now()
  const scores={short:t=>t.mm+92*t.cross,few:t=>t.count*1e6+t.mm+92*t.cross,balanced:t=>t.count*210+t.mm+92*t.cross}
  for(let i=0;i<limit;i++){
   if(performance.now()-stamp>45){
    if(!progress(i,limit))fail('已取消试排')
    await new Promise(resolve=>setTimeout(resolve,0))
    stamp=performance.now()
   }
   const result=run(i)
   if(!result)continue
   count++
   if(baseline==null)baseline=result.count
   let best
   for(const [mode,score] of Object.entries(scores)){
    if(options[mode]&&score(result)>=score(options[mode]))continue
    if(best==null)best=structuredClone({...result,q})
    options[mode]=best
   }
  }
  if(!count)fail('连续空孔不足，未改动源工程')
  for(const t of new Set(Object.values(options))){
   validate(t.q)
   verify(t.q,ref)
   const layout=Benches.plan(t.q)
   if(layout.issues.length||layout.used.size!==ref.size+2*t.count)fail('端点未全部落孔')
   Object.assign(t.q.breakout35,{stamp:identity(t.q),count,limit,baseline,pins:ref.size,mm:t.mm,cross:t.cross})
  }
  return options
 }
 async function choose(q,mode){
  if(!['short','few','balanced'].includes(mode))fail('无效的排板目标')
  return (await arrange(q))[mode].q
 }
 function summary(q){
  const l=Benches.plan(q),r=q.breakout35,ok=r.stamp===identity(q)
  if(!Array.isArray(r.links)||r.links.length>64)fail('转接信息无效')
  const rows=[['对象','类型','脚序或端点','信号','占孔','对应转接座脚或另一端孔位']]
  for(const p of q.parts)p.pins.forEach((s,i)=>{
   const k=p.id+':'+i,h=l.socketFor(k)
   rows.push([p.id,p.name,s,ok?p.evidence34.pins[i].net||'NC':'待复核',h?.name||'未落孔',p.adapter18?.pads[i]||''])
  })
  if(ok)for(const [ref,pad,gnd,net] of r.links)rows.push([ref,'座内连接假设',pad,net,'无独立孔',gnd])
  for(const w of q.wires){
   const pair=l.ends.get(w.id)
   rows.push([w.id,'跳线',w.a+' / '+w.b,ok?w.net34:'待复核',pair?.a?.name||'未落孔',pair?.b?.name||'未落孔'])
  }
  return rows
 }
 function inspector(q){
  const t=q.breakout35
  if(!t)return ''
  const fresh=t.stamp===identity(q)
  return '<div class="block"><h3>转接试排 · '+(fresh?'首次布局':'已修改')+'</h3><p class="muted">'+(fresh?q.wires.length+' 根跳线 · '+Number(t.cross)+' 根跨板 · 估算 '+Number(t.mm)+' mm':'网络或位置已变化，请复核端点')+'<br>通用转接座仅供拓扑核对，不代表实物封装。'+(t.links?.length?'含座内接地假设。':'')+'</p><button class="wide" data-do="seatsCSV">导出器件与跳线孔位表</button></div>'
 }
 async function dialog(){
  const src=project,before=JSON.stringify(src)
  modal('面包板 · 转接试排','<section id="seat35"><p>正在核对器件与引脚网络…</p><progress style="width:100%"></progress></section>')
  const panel=$('#seat35')
  const valid=()=>panel.isConnected&&$('#modal').open&&project===src
  try{
   const choices=await arrange(src,(i,n)=>{
    panel.querySelector('progress').value=i/n
    panel.querySelector('p').textContent='尝试布局 '+i+' / '+n+'　·　关闭可取消'
    return valid()
   })
   if(!valid())return
   const record=choices.balanced.q.breakout35
   const names={balanced:'均衡',few:'少跳线',short:'短走线'}
   panel.innerHTML='<p>'+record.limit+' 次试排，'+record.count+' 次通过占孔检查。采用 2.54 mm 插孔网格。</p><table><thead><tr><th>布局</th><th>跳线</th><th>跨板</th><th>正交估长</th><th>操作</th></tr></thead><tbody>'+
    Object.entries(names).map(([k,n])=>{
     const t=choices[k]
     return '<tr><td>'+n+'</td><td>'+t.count+'</td><td>'+t.cross+'</td><td>'+t.mm+' mm</td><td><button class="'+(k==='balanced'?'primary':'')+'" data-seat="'+k+'">使用</button></td></tr>'
    }).join('')+'</tbody></table><p>这是转接座的电气布局假设。长度未含弯线余量，未验证转接座实物尺寸。'+(record.links.length?'假设 328P 裸露焊盘 33 在座内接 3 脚地。':'')+(record.partial?'只包含局部电路。':'')+'另建工程，可撤销。</p>'
   panel.querySelectorAll('[data-seat]').forEach(btn=>btn.onclick=()=>{
    try{
     if(!valid()||before!==JSON.stringify(project))fail('原图已更改，请重新试排')
     $('#modal').close()
     replace(choices[btn.dataset.seat].q)
    }catch(e){failure(e)}
   })
  }catch(e){if(valid())failure(e)}
 }
 // Reconstruct the copper-strip partition independently of the solver.
 function audit(q,source){
  const module=Eagle34.carrier(structuredClone(source))
  const info=Module36.list(module)[0],layout=Benches.plan(q)
  if(!info||layout.issues.length||!q.breakout35||q.breakout35.stamp!==identity(q))fail('布线与排板记录不符')
  const parent=new Map(),used=new Set(),expected=new Map()
  function root(k){
   if(!parent.has(k))parent.set(k,k)
   while(parent.get(k)!==k)k=parent.get(k)
   return k
  }
  function hole(h){
   if(!h||used.has(h.name))fail('插孔缺失或重复')
   used.add(h.name)
   const match=/^B(\d+)\.([A-J])(\d+)$/.exec(h.name)
   if(!match)fail('不支持的导电条 '+h.name)
   return match[1]+'/'+(match[2]<'F'?'A':'F')+'/'+match[3]
  }
  for(const dev of info.devices)for(const t of dev.pins)expected.set(dev.id+'.'+t.pad,t.signal||'NC:'+dev.id+'.'+t.pad)
  const pins=new Map()
  for(const p of q.parts)for(const [i,label]of p.pins.entries()){
   const key=p.id+':'+i,id=p.id+'.'+label.split(' ')[0]
   if(!expected.has(id))fail('额外引脚 '+id)
   pins.set(key,{id,group:hole(layout.socketFor(key))})
  }
  for(const w of q.wires){
   const pair=layout.ends.get(w.id),a=hole(pair?.a),b=hole(pair?.b)
   if(pair.a.name!==w.seat14?.a||pair.b.name!==w.seat14?.b||a!==pins.get(w.a)?.group||b!==pins.get(w.b)?.group||root(a)===root(b))fail('跳线错孔或重复 '+w.id)
   parent.set(root(a),root(b))
  }
  const forward=new Map(),reverse=new Map(),seen=new Set()
  function check(id,g){
   const net=expected.get(id),island=root(g)
   if(seen.has(id)||!net||forward.has(net)&&forward.get(net)!==island||reverse.has(island)&&reverse.get(island)!==net)fail('断网或短路 '+id)
   forward.set(net,island);reverse.set(island,net);seen.add(id)
  }
  for(const {id,group}of pins.values())check(id,group)
  if(JSON.stringify(q.breakout35.links)!==JSON.stringify([['IC3','33','3','GND']]))fail('裸焊盘连接未确认')
  check('IC3.33',pins.get('IC3:2').group)
  if(seen.size!==expected.size||used.size!==layout.used.size)fail('存在未接入的引脚')
  return {networks:info.nets.length,terminals:info.contacts,isolated:seen.size-info.contacts,holes:used.size,jumpers:q.wires.length,boards:q.benches14.length}
 }
 async function assemble(source,mode='balanced',progress){
  if(!['short','few','balanced'].includes(mode))fail('无效的排板目标')
  const q=(await arrange(source,progress))[mode].q
  const verification=audit(q,source)
  return {project:q,verification}
 }
 async function automatic(){
  const source=project,snapshot=JSON.stringify(project)
  modal('Nano · 自动接线','<section id="auto43"><p>为独立转接座分配孔位和跳线。关闭此窗口可取消。</p><progress style="width:100%"></progress></section>')
  const box=$('#auto43'),valid=()=>box.isConnected&&$('#modal').open&&source===project
  try{
   const result=await assemble(source,'balanced',(n,total)=>{box.querySelector('progress').value=n/total;return valid()})
   if(!valid())return
   if(JSON.stringify(project)!==snapshot)fail('原图已修改，请重新接线')
   $('#modal').close()
   replace(result.project)
   const v=result.verification
   show(v.boards+' 块面包板 · '+v.jumpers+' 根跳线 · '+v.networks+' 网逐孔核对。贴片需转接，未验证实物。')
  }catch(e){if(valid())failure(e)}
 }
 return {prepare,arrange,choose,summary,inspector,dialog,audit,assemble,automatic}
})()
