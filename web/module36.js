// Keep the source sheet *inside* a preassembled part. A bare-board trial,
// a populated module and a set of individually inserted parts are different BOMs.
const Module36=(()=>{
 'use strict'
 const fail=s=>{throw Error('模块内部原理图 · '+s)}
 function inspect(p){
  const q=p.assembly36
  if(!Controllers.isNano(p)||!q?.pdf34||q.pdf34.detail||q.breadboard||q.eda||q.original||
     !Array.isArray(q.parts)||q.parts.length>80||q.parts.some(t=>!t||t.assembly36!==undefined)||
     !Array.isArray(q.wires)||q.wires.length>400)fail('无效或嵌套的模块')
  // Validation never repairs a missing connection or consults a reference netlist.
  validate(q)
  if(!Eagle34.unchanged(q))fail('内部连线或脚序与识别记录不一致')
  const pins=new Map(),pinsByNet=new Map(),devices=[],inferred=[],parent=new Map()
  let marks=0,contacts=0
  for(const t of q.parts){
   const e=t.evidence34
   if(!e||!Array.isArray(e.pins)||e.pins.length!==t.pins.length||
      !t.pins.length||e.model!==t.name||t.type!==(e.type||'custom')||t.value!==(e.value??0)||
      (e.marker?({'D+':'TP_DP','D-':'TP_DM'})[e.ref]:e.ref)!==t.id)fail('位号、型号或数值不符 '+t.id)
   if(e.marker)marks++
   const seen=new Set()
   const rows=e.pins.map((z,i)=>{
    const key=t.id+':'+i
    if(!z||typeof z.pad!=='string'||!z.pad||seen.has(z.pad)||t.pins[i]!==z.pad+(z.label?' '+z.label:''))fail('脚号冲突 '+key)
    seen.add(z.pad)
    const node={ref:e.ref,pad:z.pad,label:z.label||'',signal:z.net||null,source:z.fromCad33?'package':'diagram'}
    if(z.fromCad33){
     if(t.name!=='328P-MUR'||z.pad!=='33'||z.net!=='GND'||z.annotation33!=='3*2'||
        e.pins[2]?.pad!=='3'||e.pins[2].annotation33!=='3*2'||e.pins[2].net!=='GND')fail('底部焊盘缺乏共脚证据')
     inferred.push(e.ref+'.'+z.pad)
    }
    pins.set(key,node);parent.set(key,key)
    if(z.net!=null){
     if(typeof z.net!=='string'||!z.net||z.net.length>96)fail('无效网络 '+key)
     if(!pinsByNet.has(z.net))pinsByNet.set(z.net,[])
     pinsByNet.get(z.net).push(key)
     contacts++
    }
    return node
   })
   devices.push({id:t.id,ref:e.ref,model:t.name,marker:!!e.marker,pins:rows})
  }
  function root(k){
   while(k!==parent.get(k)){parent.set(k,parent.get(parent.get(k)));k=parent.get(k)}
   return k
  }
  for(const w of q.wires){
   const a=pins.get(w.a),b=pins.get(w.b)
   if(!a?.signal||a.signal!==b?.signal||a.signal!==w.net34||root(w.a)===root(w.b))fail('导线冲突 '+w.id)
   parent.set(root(w.a),root(w.b))
  }
  const nets=[]
  for(const [signal,ids] of pinsByNet){
   if(ids.length<2||ids.some(id=>root(id)!==root(ids[0])))fail('断开的网络 '+signal)
   nets.push({signal,contacts:ids.map(k=>pins.get(k))})
  }
  if(q.pdf34.markers!==marks||q.pdf34.terminals!==contacts||q.pdf34.netCount!==nets.length)fail('接点统计与导线不符')
  const headers=p.pins.map((signal,i)=>{
   const ref=i<15?'J2':'J1',pad=i<15?15-i:i-14
   const z=pins.get(ref+':'+(pad-1))
   if(z?.pad!==String(pad)||z.signal!==(signal==='5V'?'+5V':signal))fail('排针信号不符 '+ref+'.'+pad)
   return {index:i,ref,pad,signal:z.signal}
  })
  return {id:p.id,devices,nets,inferred,contacts,headers,markers:marks}
 }
 function mount(q,p){
  // Only a complete decoded module is eligible. The Nano family is not
  // identified by a filename, an input hash, a header count or a single IC.
  // Keep the same representation in memory, in undo history and on disk,
  // including optional track fields on NC contacts.
  const src=JSON.parse(JSON.stringify(q))
  const record={...p,assembly36:src}
  const report=inspect(record)
  if(!report.devices.some(d=>d.model==='328P-MUR'&&d.pins.length===33)||
     !report.devices.some(d=>d.model==='FT232RL'&&d.pins.length===28)||
     !report.devices.some(d=>d.model==='USB · 屏蔽端子'&&d.pins.length===9)||
     !report.devices.some(d=>d.model==='双排插针'&&d.pins.length===6)||
     report.devices.filter(d=>/^排针 1×15$/.test(d.model)).length!==2||
     report.devices.filter(d=>d.model.startsWith('4 × ')&&d.pins.length===8).length!==2||
     report.devices.filter(d=>!d.marker).length!==26||report.markers!==2||
     report.inferred.length!==1)fail('器件清单与 Nano V3.3 的结构不符')
  p.assembly36=src
 }
 function report(q,p,layout=Benches.plan(q)){
  const info=inspect(p)
  info.headers=info.headers.map(h=>{
   const hole=layout.socketFor(p.id+':'+h.index)
   const free=hole&&layout.free(hole,hole)
   return {...h,hole:hole?.name||null,free:free?.name||null}
  })
  return info
 }
 function list(q){
  const parts=q.parts.filter(p=>p.assembly36)
  if(!parts.length)return []
  const layout=Benches.plan(q)
  return parts.map(p=>report(q,p,layout))
 }
 function rows(info){
  const rows=[['网络','内部位号','封装脚','标注','来源','模块排针','占用孔','可接孔']]
  for(const n of info.nets){
   const ports=info.headers.filter(h=>h.signal===n.signal)
   for(const z of n.contacts)rows.push([n.signal,z.ref,z.pad,z.label,z.source==='package'?'封装共脚':'图示',ports.map(h=>h.ref+'.'+h.pad).join(' / '),ports.map(h=>h.hole||'离板').join(' / '),ports.map(h=>h.free||'无').join(' / ')])
  }
  return rows
 }
 function panel(p){
  if(!p?.assembly36)return ''
  const q=p.assembly36
  return '<div class="block"><h3>模块内部 · '+(q.parts.length-q.pdf34.markers)+' 件 / '+q.pdf34.netCount+' 网</h3><button class="wide" data-do="trace36">从排针追踪内部网络</button><button class="wide" data-do="sheet36">展开原理图副本</button><p class="muted">按整板插接。内部器件随工程保留，不重复计入外部仿真。</p></div>'
 }
 function open(p){
  const info=report(project,p)
  modal('排针与内部网络 · '+p.id,'<section id="trace36"><p>'+info.headers.length+' 针　'+info.nets.length+' 组网络　'+(info.contacts-info.inferred.length)+' 个图示接点　'+info.inferred.length+' 个封装共脚</p>'+
   '<div class="trace36tools"><input type="search" placeholder="查信号、位号或孔位" aria-label="查信号、位号或孔位"><button data-do="pins36">导出接点表</button></div>'+
   '<p class="muted">可接孔随插线更新。* 表示依据封装共脚推断，例如 '+esc(info.inferred.join('、'))+'。内部原理图保留 PDF 所示接线。</p>'+
   '<div id="matches36" role="status"></div><div class="scroll36" tabindex="0" role="region" aria-label="网络追踪表"><table><thead><tr><th>信号</th><th>排针</th><th>占用</th><th>可接</th><th>内部接点</th></tr></thead><tbody></tbody></table></div></section>')
  const input=$('#trace36 input')
  function draw(){
   const key=input.value.trim().toLowerCase()
   const rows=info.nets.map(n=>{
    const ports=info.headers.filter(h=>h.signal===n.signal)
    return [n.signal,ports.map(h=>h.ref+'.'+h.pad),ports.map(h=>h.hole||'离板'),ports.map(h=>h.free||'无'),
      n.contacts.map(z=>z.ref+'.'+z.pad+(z.source==='package'?'*':''))]
   }).filter(r=>r.join(' ').toLowerCase().includes(key))
   $('#matches36').textContent=rows.length+' / '+info.nets.length+' 组网络'
   $('#trace36 .scroll36').scrollTop=0
   $('#trace36 tbody').innerHTML=rows.map(r=>'<tr>'+r.map(t=>'<td>'+(Array.isArray(t)?t.map(esc).join('　')||'—':esc(t))+'</td>').join('')+'</tr>').join('')||'<tr><td colspan="5">没有匹配的接点</td></tr>'
  }
  input.oninput=draw;draw();input.focus()
 }
 async function auto(file){
  const first=await PrintScan.extract(file,1)
  if(first.pages>12)fail('超过自动核查范围，请指定页码')
  let source
  for(let i=1;i<=first.pages;i++){
   const page=i===1?first:await PrintScan.extract(file,i)
   if(auxiliary(page))continue
   if(source)fail('存在其他图页或未分配的文字，请先核对跨页连接')
   source={vector:page.vector,page:i}
  }
  if(!source)fail('未找到电路图页')
  const draft=Eagle34.fromPage(source.vector,source.page)
  if(!draft)fail('未识别到支持的完整模块')
  return Eagle34.carrier(draft)
 }
 // Ignore only empty sheets and stand-alone licence notices. A second
 // schematic, a pasted bitmap or an extra instruction must stop auto-folding.
 function auxiliary(page){
  if(page.hasBitmap||page.vector.paths.length>2||page.vector.paths.some(p=>p.lines.length>4||p.curves.length))return false
  const text=page.text.replace(/\s/g,'')
  if(!text)return !page.vector.paths.length
  return /^(?:thisproject['’]shardwareis)?licensedunderthecreativecommonsattribution-sharealike[0-9.]+internationallicense\.(?:toviewacopyofthislicense,visithttps?:\/\/creativecommons\.org\/licenses\/by-sa\/[0-9.]+\/(?:deed\.[a-z-]+)?\.?)?$/i.test(text)
 }
 return {mount,inspect,list,report,rows,panel,open,auto,auxiliary}
})()
