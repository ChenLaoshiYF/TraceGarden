// Desktop automation surface. No eval, file system, CSS selectors or native commands.
const Live32=(()=>{
 let serial=0,seen='',active=false
 const results=new Map()
 function state(){
  const s=JSON.stringify(project)
  if(s!==seen){serial++;seen=s}
  return {name:project.name,rev:String(serial),view,boards:project.breadboard?Benches.config(project).length:0,parts:project.parts.length,wires:project.wires.length,panel:$('#scope32')?'scope':$('#modal').open?'dialog':null}
 }
 function draft(project,edits){
  if(!Array.isArray(edits)||!edits.length||edits.length>64)throw Error('无效编辑数')
  const q=JSON.parse(JSON.stringify(project))
  if(q.eda)throw Error('请先转换为可编辑工程')
  for(const e of edits){
   const p=q.parts.find(p=>p.id===e.id),w=q.wires.find(w=>w.id===e.id)
   if(p?.placeLock||w?.routeLock||w?.pair10)throw Error('元件或走线已锁定')
   if(e.op==='rename'&&typeof e.name==='string'&&e.name.trim())q.name=e.name.trim()
   else if(e.op==='set'&&p&&Number.isFinite(e.value)){
    if(['resistor','capacitor','inductor','pot'].includes(p.type)&&e.value<=0)throw Error('参数必须为正')
    p.value=e.value
   }else if(e.op==='add'&&Object.hasOwn(meta,e.kind)&&!['custom','note'].includes(e.kind)){
    const pt=pos(e.x,e.y)
    q.parts.push({...template(e.kind),id:e.id,bb:{...pt},sch:{...pt},pcb:{...pt},...(e.value===undefined?{}:{value:e.value})})
   }else if(e.op==='mcu'&&!p&&!w)Controllers.place(q,e)
   else if(e.op==='sketch'&&typeof e.source==='string'&&!e.source.includes('\0')&&e.source.length<=524288){
    if(e.id===undefined)q.code=e.source
    else if(Controllers.test(p))p.sketch40=e.source
    else throw Error('无对应的 MCU，工程主程序请省略 id。')
   }else if(e.op==='move'&&p&&['bb','sch','pcb'].includes(e.view)){
    if(p.anchor14&&e.view==='bb')throw Error('请用 tg_replug 移动线头。')
    if(e.view==='pcb'&&Layout.frozen(q).has(p.id))throw Error('关联锁定走线')
    Object.assign(p[e.view],{x:e.x,y:e.y})
   }
   else if(e.op==='moveLead'&&p)Leads37.form(q,e.id,e.pin,e.hole)
   else if(e.op==='wire'&&e.a!==e.b){
    if(q.wires.some(w=>w.a===e.a&&w.b===e.b||w.a===e.b&&w.b===e.a))throw Error('重复连线')
    q.wires.push({id:e.id,a:e.a,b:e.b,color:'#128b9f',layer:0,bb:[],pcb:[],sch:[],unrouted:true})
   }else if(e.op==='remove'&&(p||w)){
    const linked=z=>z===w||p&&[z.a,z.b].some(a=>a.startsWith(p.id+':'))
    if(q.wires.some(z=>linked(z)&&(z.routeLock||z.pair10)))throw Error('关联锁定走线')
    Physical37.remove(q,e.id,e.view===undefined||e.view==='bb')
   }else throw Error('操作或编号无效 '+e.op)
  }
  validate(q)
  if(edits.some(e=>e.op==='move'&&e.view==='bb'||['mcu','add','wire','remove','moveLead'].includes(e.op)))Physical37.reconcile(project,q)
  else Benches.guard(project,q)
  validate(q)
  return q
 }
 function preview(original,edits){
  const q=draft(original,edits)
  const describe=d=>{
   const raw=conductive(d),a=Engine.analyze(raw)
   const planned=d.breadboard?Benches.plan(d):null
   const contacts=planned?Benches.ledger(d,planned).slice(1):[]
   const pins=planned?Object.fromEntries(planned.used):{}
   const nets=a.nets.map(n=>n.pins.slice().sort().join('|'))
   const physical=d.parts.filter(p=>!['note','junction','ground'].includes(p.type)).length
   return {physical,wires:d.wires.length,contacts,pins,nets,sketches:{main:d.code?.length||0,devices:d.parts.filter(p=>p.sketch40!==undefined).map(p=>[p.id,p.sketch40.length])},open:d.parts.filter(p=>p.temporary37).map(p=>p.id),
    dc:{solved:a.ok,unmodeled:a.unmodeled},issues:planned?.issues||[],pcb:Engine.check(raw,pinPositions(d,'pcb'),a)}
  }
  const before=describe(original),after=describe(q)
  const earlier=new Set(before.nets),later=new Set(after.nets)
  const added=after.nets.filter(k=>!earlier.has(k)),removed=before.nets.filter(k=>!later.has(k))
  const was=new Map(before.contacts.map(t=>[t[0],t]))
  const stayed=[],moved=[],separated=[]
  for(const row of after.contacts){
   const old=was.get(row[0])
   if(!old)continue
   for(const i of [2,4]){
    if(!/^B\d+\./.test(old[i]))continue
    const label=row[0]+(i===2?'.a':'.b')
    if(old[i]===row[i])stayed.push(label)
    else moved.push({plug:label,from:old[i],to:row[i]})
    if(old[i-1]!==row[i-1])separated.push({plug:label,from:old[i-1],to:row[i-1]})
   }
  }
  return {before,after,plugs:{stayed,moved,separated},netChanges:{added,removed,equivalent:!added.length&&!removed.length}}
 }
 function edit(edits){
  const q=draft(project,edits)
  commit(()=>{project=q;selected='';cancelWire();running=false})
 }
 async function execute(name,a){
  const s=state()
  if((['tg_board','tg_replug','tg_new','tg_route','tg_export','tg_edit','tg_preview','tg_history','tg_open','tg_save','tg_example'].includes(name)||name==='tg_fixture'&&a.apply===true)&&s.rev!==a.rev)throw Error('工程已变更，请重新读取 tg_state')
  if((['tg_board','tg_replug','tg_new','tg_route','tg_export','tg_edit','tg_preview','tg_history','tg_open','tg_example','tg_view'].includes(name)||name==='tg_fixture'&&a.apply===true)&&(drag||routeStart||Leads37.active||$('#modal').open&&!(name==='tg_view'&&a.view==='close'&&$('#rack'))))throw Error('请先结束未完成的操作')
  switch(name){
   case 'tg_state':break
   case 'tg_mcu':{
    if(a.id===undefined)return {...s,models:Controllers.lookup(a.query,a.detail===true)}
    const u=project.parts.find(p=>p.id===a.id&&Controllers.test(p))
    if(!u)throw Error('未找到对应控制器。')
    const report=Benches.plan(project),coords=pinPositions(project,'bb')
    return {...s,device:{id:u.id,moduleId:u.moduleId,name:u.name,boards:Code40.ids(u),notes:Controllers.kit(u)?.notes||'',
     sketchLength:u.sketch40?.length||0,pins:u.pins.map((signal,i)=>{
      const key=u.id+':'+i
      return {key,signal,port:Controllers.port(u,i),net:analysis.pinNet[key],hole:report.socketFor(key)?.name||null,
       bb:coords[key],restriction:Controllers.restriction(u,i)}
     })}}
   }
   case 'tg_new':{
    const q=blank(String(a.name));q.breadboard=a.breadboard!==false;replace(q);break
   }
   case 'tg_replug':Replug32.moveTo(a.id,a.end,a.hole);break
   case 'tg_fixture':{
    if(project.eda)throw Error('请先将外部底图转为原生可编辑工程。')
    const shape=a.mount??project.board.mount11
    if(!shape)throw Error('需要安装孔阵列参数。')
    const board={...project.board,mount11:Object.fromEntries(Object.keys(Fixture.defaults).map(k=>[k,shape[k]]))}
    const holes=Fixture.holes(board)
    const q=validate({...structuredClone(project),board})
    const plan=a.shove===true?Copper.avoidHoles(q):{project:q,tracks:[],extra:0}
    const {c,pins,errors}=Copper.context(plan.project)
    const conflicts=Fixture.check(c,pins)
    if(a.apply===true){
     if(conflicts.length)throw Error(conflicts[0].message)
     commit(()=>{project=plan.project;cancelWire();running=false})
    }
    return {...state(),holes,conflicts,issues:errors,tracks:plan.tracks,extraMm:plan.extra,
      routes:plan.project.wires.filter(w=>plan.tracks.includes(w.id)).map(({id,layer,pcb})=>({id,layer,pcb}))}
   }
   case 'tg_route':{
    const result=await Route38.run({passes:a.passes,drill:a.drill,keep:a.keep,arrange:a.arrange,grow:a.grow},true)
    const {routes,...report}=result
    return {...state(),...report,remaining:computed.wires.filter(w=>w.unrouted||w.implicit).map(w=>w.id)}
   }
   case 'tg_bom':return {...s,rows:bomRows(),...(project.parts.some(p=>p.assembly36)?{modules:Module36.list(project)}:{}),...(project.breakout35?{socketMap:Seat35.summary(project)}:{}),connections:project.breadboard?Benches.ledger(project):[]}
   case 'tg_export':{
    if(a.format==='pio'){
     const t=Code40.byId.get(a.board),u=a.id?project.parts.find(p=>p.id===a.id&&Controllers.test(p)):null
     if(!t||a.id&&(!u||!Code40.ids(u).includes(t.id)))throw Error('请指定匹配的板卡配置。')
     const source=u?u.sketch40:project.code
     if(!source?.trim())throw Error('尚无该器件的程序。')
     const blob=Code40.projectZip(t,source)
     if(blob.size>8000000)throw Error('导出工程过大。')
     return {...s,data:encodeBytes(await blob.arrayBuffer())}
    }
    if(!['csv','cir','net','fzz','fab','kicad_sch','kicad_pcb','outline_svg','outline_dxf'].includes(a.format))throw Error('不支持的导出格式')
    const blob=await exportFile(a.format,true)
    if(blob.size>8000000)throw Error('导出超过 8 MB，请在编辑器中另存')
    return {...s,data:encodeBytes(await blob.arrayBuffer())}
   }
   case 'tg_project':case 'tg_save':return {...s,project}
   case 'tg_import':{
    const file=new File([Uint8Array.from(atob(a.data),c=>c.charCodeAt(0))],a.file)
    const ext=a.file.split('.').pop().toLowerCase()
    if(['svg','dxf'].includes(ext)){
     if(a.apply===true)throw Error('请用 tg_board 应用预检的板框坐标')
     const {rings,ignored}=Contours36[ext](await file.text())
     return {...s,sha256:a.digest,outline:{rings,...Profile36.metrics(rings),ignored,unit:'mm',origin:'top-left'}}
    }
    const fz=['fz','fzz'].includes(ext)
    if(a.physical&&!fz)throw Error('实体孔导入仅适用于 FZ / FZZ')
    const {project:logical,warnings,view:v,assembly}=await (fz?Fritzing.read(file,{physical:true}):Formats.read(file))
    const physical=a.physical===true
    if(physical&&!assembly?.project)throw Error(assembly?.reason||'没有带连线的面包板')
    if(physical&&a.apply===true&&assembly.changes.length&&a.acceptChanges!==true)throw Error('请核对预检的调整清单，再传 acceptChanges=true')
    const q=physical?assembly.project:logical
    q.breadboard=physical;q.original={ext,data:a.data}
    validate(q)
    const result={name:q.name,parts:q.parts.length,wires:q.wires.length,view:v||'bb',warnings}
    if(assembly){
     const {mode,details,changes,reason}=assembly
     result.assembly={mode,details,changes,reason,physical}
     if(physical)warnings.unshift('实物副本不含原 PCB 走线，请另存并核对引脚。')
    }
    if(q.board.profile36)result.outline={rings:q.board.profile36,...Profile36.metrics(q.board.profile36),unit:'mm',origin:'top-left'}
    if(a.apply===true){
     if(a.sha256!==a.digest||!a.digest||a.rev!==state().rev||drag||routeStart||$('#modal').open)throw Error('文件摘要或工程状态已变动，请重新预检并读取 tg_state')
     replace(q);changeView(result.view)
    }
    return {...state(),sha256:a.digest,converted:result}
   }
   case 'tg_open':replace(validate(JSON.parse(a.data.replace(/^\uFEFF/,''))));break
   case 'tg_example':replace(validate(structuredClone(DUPLEX32)));break
   case 'tg_view':
    if([...views,'code'].includes(a.view))changeView(a.view)
    else if(a.view==='rack')Rack.open()
    else if(a.view==='scope')return {...await Lab32.scope(),...state()}
    else if(a.view==='close'){if($('#rack'))$('#modal').close();else Lab32.hide()}
    else throw Error('视图无效')
    break
   case 'tg_preview':return {...s,...preview(project,a.edits)}
   case 'tg_edit':edit(a.edits);break
   case 'tg_history':
    if(!['undo','redo'].includes(a.action))throw Error('无效历史操作')
    undo(a.action==='redo');break
   case 'tg_inspect':return {...s,issues:problems,unmodeled:analysis.unmodeled,nets:analysis.nets,contacts:project.breadboard?Object.fromEntries(Benches.plan(project).used):{}}
   case 'tg_dc':
    if(a.devices===true){
     if(a.regulator||a.sweep||a.sketch||a.usb!==undefined||a.outputs!==undefined)throw Error('器件模型不能叠加端口扫描或其他激励模式')
     const {dc,title,sources,copy}=Devices51.experiment(project,{supply:a.supply===true,settings:a.settings,ports:a.ports})
     return {...s,dc,title,sources,...(a.copy===true?{project:copy}:{})}
    }
    if(a.ports!==undefined||a.settings!==undefined||a.supply!==undefined||a.copy!==undefined)throw Error('模型设置与外接夹具需启用 devices')
    if(a.regulator===true){
     if(a.sweep||a.sketch||a.usb!==undefined||a.outputs!==undefined)throw Error('稳压试算不可叠加其他激励')
     return {...s,regulator:Reg35.run(project)}
    }
    if(a.sweep===true){
     if(a.sketch||a.usb!==undefined||a.outputs!==undefined)throw Error('端口扫描不能叠加其他激励')
     return {...s,sweep:Probe35.sweep(project)}
    }
    if(a.sketch===true){
     if(a.usb!==undefined||a.outputs!==undefined)throw Error('程序试算不能叠加手动端口或 USB 参数')
     return {...s,scenario:'教学程序单周期 · GPIO 5 V 串 33 Ω，PWM 高低态电流加权，不模拟定时器',trace:Sketch34.simulate(project,project.code)}
    }
    return {...s,dc:Lab32.dc(project,a.usb,a.outputs)}
   case 'tg_run':{
    const data=await Lab32.sample(structuredClone(project),a)
    if(a.spectrum===true)data.analysis=Compute51.compact(await Compute51.analyze(data,a))
    if(a.summaryOnly===true)delete data.samples
    return {...s,...data}
   }
   case 'tg_lesson':{
    const {project:example,...readings}=Lesson36.solve(a)
    return {...s,readings,...(a.project===true?{project:example}:{})}
   }
   case 'tg_board_copy':{
    await Engine.ready
    const r=Rules51.convert(Uint8Array.from(atob(a.data),c=>c.charCodeAt(0)),a)
    if(r.bytes.length>12000000)throw Error('副本过大，请在编辑器中另存。')
    return {...s,data:encodeBytes(r.bytes.buffer),report:r.report}
   }
   case 'tg_drc':{
    if(a.originalRules===true){
     if(a.previewRoute)throw Error('检查原铜层与预演编辑布线请分两次调用。')
     return {...s,originalRules:Rules51.audit(project)}
    }
    const q=structuredClone(computed),pins=pinPositions(project,'pcb')
    const before=Engine.check(q,pins)
    const remaining=()=>q.wires.filter(w=>w.unrouted||w.implicit).map(w=>w.id)
    if(!a.previewRoute)return {...s,issues:before,remaining:remaining()}
    const result=await Route38.run({passes:a.passes,drill:a.drill,keep:a.keep,arrange:a.arrange,grow:a.grow},false)
    const {before:prior,...preview}=result
    return {...s,...preview,before,prior}
   }
   case 'tg_board':
   case 'tg_outline':{
    if(name==='tg_board'&&[a.rings,a.kind,a.width,a.height].every(v=>v===undefined))throw Error('需要指定板框或尺寸')
    if(name==='tg_outline'&&project.eda&&project.board.profile36&&[a.rings,a.kind,a.width,a.height,a.radius].every(v=>v===undefined)){
     const rings=project.board.profile36
     return {...s,outline:{rings,...Profile36.metrics(rings),unit:'mm',origin:'top-left',reference:true}}
    }
    const result=Shape36.resolve(project,a)
    if(name==='tg_board')Shape36.apply(result.board)
    return {...state(),outline:{...result,rings:Profile36.loops(result.board),unit:'mm',origin:'top-left'}}
   }
   case 'tg_pdf':{
    const file=new Blob([Uint8Array.from(atob(a.data),c=>c.charCodeAt(0))])
    if(a.reviewPages===true){
     if(a.asModule||a.placement!==undefined||a.vectorPage!==undefined)throw Error('逐页复核请单独调用')
     const report=await Sheets32.review(file)
     const out={kind:report.kind,index:report.index,links:report.links,suggested:report.suggested,truncated:report.truncated,partial:true}
     if(report.kind==='board'&&!report.truncated){
      try{out.draft=Sheets32.projectFrom(report,report.suggested)}catch(e){out.reason=e.message}
     }
     if(report.index.some(t=>t.tagPins)){
      try{out.tagDraft=Sheets32.taggedProject(report)}catch(e){out.tagError=e.message}
     }
     return out
    }
    if(a.asModule&&a.placement!==undefined)throw Error('请选择整板或转接试排方式')
    if(a.asModule===true&&a.vectorPage===undefined)return {project:await Module36.auto(file)}
    if(a.placement!==undefined&&a.vectorPage===undefined){const module=await Module36.auto(file);return await Seat35.assemble(module.parts[0].assembly36,a.placement)}
    if(a.vectorPage===undefined)return await Sheets32.read(file)
    if(!Number.isSafeInteger(a.vectorPage)||a.vectorPage<1)throw Error('页码应从 1 开始')
    const {vector}=await PrintScan.extract(file,a.vectorPage)
    const draft=Eagle34.fromPage(vector,a.vectorPage)
    if(!draft)throw Error('本页未取得可核对的器件与网络')
    if(a.placement!==undefined)return {project:await Seat35.choose(draft,a.placement)}
    return {project:a.asModule===true?Eagle34.carrier(draft):draft}
   }
   default:throw Error('未知命令')
  }
  return state()
 }
 async function submit(key,data){
  if(active){results.set(key,JSON.stringify({error:'编辑器忙'}));return}
  active=true
  try{
   const {name,args}=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(data),x=>x.charCodeAt(0))))
   results.set(key,JSON.stringify(await execute(name,args)))
  }catch(e){results.set(key,JSON.stringify({error:e.message}))}
  finally{active=false;setTimeout(()=>results.delete(key),32000)}
 }
 return {preview,submit,take:key=>{const v=results.get(key);results.delete(key);return v??null}}
})()
