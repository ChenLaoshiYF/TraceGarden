// Desktop automation surface. No eval, file system, CSS selectors or native commands.
const Live32=(()=>{
 let serial=0,seen='',active=false
 const results=new Map()
 function state(){
  const s=JSON.stringify(project)
  if(s!==seen){serial++;seen=s}
  return {name:project.name,rev:String(serial),view,boards:project.breadboard?Benches.config(project).length:0,parts:project.parts.length,wires:project.wires.length,panel:$('#scope32')?'scope':$('#modal').open?'dialog':null}
 }
 function edit(edits){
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
   }else if(e.op==='move'&&p&&views.includes(e.view))Object.assign(p[e.view],{x:e.x,y:e.y})
   else if(e.op==='wire'&&e.a!==e.b){
    if(q.wires.some(w=>w.a===e.a&&w.b===e.b||w.a===e.b&&w.b===e.a))throw Error('重复连线')
    q.wires.push({id:e.id,a:e.a,b:e.b,color:'#128b9f',layer:0,bb:[],pcb:[],sch:[],unrouted:true})
   }else if(e.op==='remove'&&(p||w)){
    const linked=z=>z===w||p&&[z.a,z.b].some(a=>a.startsWith(p.id+':'))
    if(q.wires.some(z=>linked(z)&&(z.routeLock||z.pair10)))throw Error('关联锁定走线')
    q.parts=q.parts.filter(x=>x!==p);q.wires=q.wires.filter(z=>!linked(z))
   }else throw Error('操作或编号无效 '+e.op)
  }
  validate(q);Benches.guard(project,q)
  commit(()=>{project=q;selected='';cancelWire();running=false})
 }
 async function execute(name,a){
  const s=state()
  if(['tg_replug','tg_new','tg_route','tg_export','tg_edit','tg_history','tg_open','tg_save','tg_example'].includes(name)&&s.rev!==a.rev)throw Error('工程已变更，请重新读取 tg_state')
  if(['tg_replug','tg_new','tg_route','tg_export','tg_edit','tg_history','tg_open','tg_example','tg_view'].includes(name)&&(drag||routeStart||$('#modal').open&&!(name==='tg_view'&&a.view==='close'&&$('#rack'))))throw Error('请先结束未完成的操作')
  switch(name){
   case 'tg_state':break
   case 'tg_new':{
    const q=blank(String(a.name));q.breadboard=a.breadboard!==false;replace(q);break
   }
   case 'tg_replug':Replug32.moveTo(a.id,a.end,a.hole);break
   case 'tg_route':
    if(project.eda||project.wires.some(w=>w.pair10))throw Error('请手动复核特殊封装或差分对')
    route();return {...state(),remaining:computed.wires.filter(w=>w.unrouted||w.implicit).map(w=>w.id)}
   case 'tg_bom':return {...s,rows:bomRows(),...(project.breakout35?{socketMap:Seat35.summary(project)}:{}),connections:project.breadboard?Benches.ledger(project):[]}
   case 'tg_export':{
    if(!['csv','cir','net','fzz','fab','kicad_sch','kicad_pcb'].includes(a.format))throw Error('不支持的导出格式')
    const blob=await exportFile(a.format,true)
    if(blob.size>8000000)throw Error('导出超过 8 MB，请在编辑器中另存')
    return {...s,data:encodeBytes(await blob.arrayBuffer())}
   }
   case 'tg_project':case 'tg_save':return {...s,project}
   case 'tg_open':replace(validate(JSON.parse(a.data.replace(/^\uFEFF/,''))));break
   case 'tg_example':replace(validate(structuredClone(DUPLEX32)));break
   case 'tg_view':
    if([...views,'code'].includes(a.view))changeView(a.view)
    else if(a.view==='rack')Rack.open()
    else if(a.view==='scope')return {...await Lab32.scope(),...state()}
    else if(a.view==='close'){if($('#rack'))$('#modal').close();else Lab32.hide()}
    else throw Error('视图无效')
    break
   case 'tg_edit':edit(a.edits);break
   case 'tg_history':
    if(!['undo','redo'].includes(a.action))throw Error('无效历史操作')
    undo(a.action==='redo');break
   case 'tg_inspect':return {...s,issues:problems,unmodeled:analysis.unmodeled,nets:analysis.nets,contacts:project.breadboard?Object.fromEntries(Benches.plan(project).used):{}}
   case 'tg_dc':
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
   case 'tg_run':return {...s,...await Lab32.sample(structuredClone(project),a)}
   case 'tg_pdf':{
    const file=new Blob([Uint8Array.from(atob(a.data),c=>c.charCodeAt(0))])
    if(a.asModule&&a.placement!==undefined)throw Error('请选择整板或转接试排方式')
    if((a.asModule||a.placement!==undefined)&&a.vectorPage===undefined)throw Error('整板插接需要指定矢量页码')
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
 return {submit,take:key=>{const v=results.get(key);results.delete(key);return v??null}}
})()
