const Merge=(()=>{
 'use strict'
 const copy=t=>JSON.parse(JSON.stringify(t)),same=(x,y)=>JSON.stringify(x)===JSON.stringify(y)
 const edge=t=>[t.a,t.b].sort().join('~')
 const signature=net=>[...net.pins].sort().join(' ')
 const nets=q=>Engine.analyze(conductive(q)).nets.map(signature)
 function plan(base,local,incoming,choices=new Map()){
  for(const q of [base,local,incoming])if(q.version!==1||q.eda)throw Error('只合并原生可编辑工程。')
  const conflicts=[],pending=[],changes=[],aliases=[]
  function pick(key,b,l,r){
   if(same(l,r)||same(b,r))return l
   if(same(b,l)){changes.push(key);return r}
   const action=choices.get(key)
   conflicts.push({key,base:b,local:l,remote:r,action})
   if(action!=='local'&&action!=='remote')pending.push(key)
   if(action==='remote'){changes.push(key);return r}
   return l
  }
  const keys=(...a)=>[...new Set(a.flatMap(x=>Object.keys(x)))]
  function fields(label,b,l,r,skip=[]){
   const data=[]
   for(const key of keys(l,r,b)){
    if(skip.includes(key))continue
    if(['__proto__','constructor','prototype'].includes(key))throw Error('记录带有保留字段。')
    const value=pick(label+' · '+key,b[key],l[key],r[key])
    if(value!==undefined)data.push([key,value])
   }
   return Object.fromEntries(data)
  }
  function records(key){
   const isWire=key==='wires',head=isWire?'走线 ':'元件 '
   const [before,here,there]=[base,local,incoming].map(q=>new Map(q[key].map(t=>[t.id,t])))
   const out=[],added=new Map()
   if(isWire)for(const [id,t] of here)if(!before.has(id)&&!t.pair10)added.set(edge(t),t)
   for(const id of new Set([...here.keys(),...there.keys(),...before.keys()])){
    const b=before.get(id),l=here.get(id),r=there.get(id)
    if(isWire&&!b&&!l&&r&&!r.pair10&&added.has(edge(r))){
     const t=added.get(edge(r))
     if(!there.has(t.id)&&t.layer===r.layer&&Boolean(t.unrouted)===Boolean(r.unrouted)&&
        ['bb','pcb','sch'].every(k=>same(t[k],t.a===r.a?r[k]:r[k].slice().reverse()))){
      aliases.push([id,t.id]);continue
     }
    }
    // Never splice two independently edited terminal pairs or silently combine
    // an edited package with another revision's pin numbering.
    const label=head+id
    let merged
    if(!b||!l||!r)merged=pick(label,b,l,r)
    else if(isWire){
     const link=w=>[w.a,w.b,w.layer,w.pcb,w.unrouted,w.routeLock,w.pair10]
     if((!same(link(b),link(l))||!same(link(b),link(r)))&&
       (b.a!==l.a||b.b!==l.b||b.a!==r.a||b.b!==r.b))merged=pick(label+' · 端点与路径',b,l,r)
     else merged=fields(label,b,l,r)
    }else{
     const pkg=p=>[p.type,p.pins,p.moduleId,p.connectorIds,p.buses]
     merged=!same(pkg(b),pkg(l))||!same(pkg(b),pkg(r))?pick(label+' · 封装',b,l,r):fields(label,b,l,r)
    }
    if(merged)out.push(merged)
   }
   return out
  }
  const out=fields('工程',base,local,incoming,['parts','wires','original','sourceInfo'])
  if(local.original)out.original=local.original
  if(local.sourceInfo)out.sourceInfo=local.sourceInfo
  out.parts=records('parts');out.wires=records('wires')
  const report={changes,aliases,conflicts,pending,added:[],removed:[],novel:[],merged:null}
  if(pending.length)return report
  try{
   const trial=validate(copy(out))
   const from=new Set(nets(local)),remote=new Set(nets(incoming)),to=new Set(nets(trial))
   report.added=[...to].filter(t=>!from.has(t));report.removed=[...from].filter(t=>!to.has(t))
   report.novel=report.added.filter(t=>!remote.has(t))
   const c=conductive(trial),a=Engine.analyze(c)
   const count=trial.parts.reduce((n,p)=>n+p.pins.length,0)
   if(Object.keys(a.pinNet).length!==count)throw Error('合并后网络分析不完整。')
   const diagnostics=t=>new Set(t.issues.filter(o=>o.level==='error').map(o=>o.message))
   const prior=diagnostics(Engine.analyze(conductive(local)))
   report.errors=[...diagnostics(a)].filter(e=>!prior.has(e))
   report.geometry=Engine.check(c,pinPositions(c,'pcb'),a).length
   report.merged=trial
  }catch(e){report.failure=e.message}
  return report
 }
 function open(){
  const local=project
  if(local.eda)throw Error('请先转换为原生可编辑工程。')
  modal('工程　/　三方合并',`<div class="instrument" id="panel10"><div id="tool11">
   <div class="split10"><div id="left10">
    <button class="wide" id="base13">选择共同原稿</button><p id="baseName13">两台设备修改前的同一份工程</p>
    <button class="wide" id="other13">选择另一份改稿</button><p id="otherName13">当前工作区作为本机改稿</p>
    <input type="file" hidden id="pick13" accept=".tgarden">
    <p>只处理同源工程。按位号、线号和字段合并。端点与封装整体处理。保留本机原始导入附件，不复制另一份附件。</p>
    <p id="stats13"></p><label class="check11"><input id="accept13" type="checkbox">已核对网络和检查提示</label>
    <button class="wide" id="report13" disabled>导出变更清单</button>
   </div><div id="right10" class="rows13"></div></div>
   <div class="bottom10"><span id="notice11" role="status"></span><button id="apply11" class="primary" disabled>应用合并</button></div></div></div>`)
  const input=$('#pick13'),apply=$('#apply11'),accept=$('#accept13'),report=$('#report13'),status=$('#notice11'),body=$('#right10')
  let target='',seq=0,current=null
  const files={},choices=new Map()
  const short=v=>v===undefined?'已删除':JSON.stringify(v).slice(0,132)
  function clear(){
   apply.disabled=report.disabled=true;accept.checked=false
   current=null;body.textContent=status.textContent=$('#stats13').textContent=''
  }
  function render(){
   clear()
   if(!files.base||!files.other)return
   try{
    const data=plan(files.base,local,files.other,choices)
    const {changes,conflicts,pending,added,removed,novel,aliases}=data
    current=data
    const group=(label,items)=>items.length?'<h4>'+label+'　'+items.length+'</h4><pre>'+esc(items.slice(0,100).join('\n'))+'</pre>':''
    body.innerHTML=conflicts.map((item,i)=>`<div><div><b>${esc(item.key)}</b><p>原稿　${esc(short(item.base))}<br>本机　${esc(short(item.local))}<br>另一份　${esc(short(item.remote))}</p>
    <select data-choice13="${i}"><option value="">逐项选择</option><option value="local" ${item.action==='local'?'selected':''}>保留本机</option><option value="remote" ${item.action==='remote'?'selected':''}>采用另一份</option></select></div></div>`).join('')+
     group('新增错误',data.errors||[])+group('合并后新组合的引脚',novel)+group('新增网络',added)+group('移除网络',removed)+group('同路径重复线号',aliases.map(v=>v.join(' → ')))+group('应用字段',changes)
    for(const el of body.querySelectorAll('[data-choice13]'))el.onchange=()=>{
     const top=body.scrollTop
     choices.set(conflicts[+el.dataset.choice13].key,el.value);render();body.scrollTop=top
    }
    $('#stats13').textContent='更改 '+changes.length+' 项　冲突 '+conflicts.length+' 项　待选择 '+pending.length
    report.disabled=false
    status.textContent=pending.length?'请选择每处冲突的处理方式。':data.failure||('新增 '+added.length+' 网，移除 '+removed.length+' 网。PCB 检查提示 '+data.geometry+' 项。')
    accept.disabled=!data.merged
   }catch(e){status.textContent=e.message}
  }
  async function read(file,key){
   if(!file)return
   clear();choices.clear();delete files[key]
   const ticket=++seq
   try{
    if(file.size>16*1024*1024||!file.name.toLowerCase().endsWith('.tgarden'))throw Error('请选择 16 MiB 以内的原生工程。')
    const data=validate(JSON.parse(await file.text()))
    if(ticket!==seq||!body.isConnected)return
    files[key]=data;$('#'+key+'Name13').textContent=file.name+' · '+data.name+' · '+data.parts.length+' 个元件'
    render()
   }catch(e){if(ticket===seq){$('#'+key+'Name13').textContent='读取失败';status.textContent=e.message}}
  }
  for(const k of ['base','other'])$('#'+k+'13').onclick=async()=>{
   try{target=k;if(window.traceFiles)await read(await window.traceFiles.open(),k);else input.click()}catch(e){if(e.name!=='AbortError')status.textContent=e.message}
  }
  input.onchange=()=>{read(input.files[0],target);input.value=''}
  accept.onchange=()=>{apply.disabled=!current?.merged||!accept.checked}
  report.onclick=()=>{
   const {merged,conflicts,...data}=current
   const brief={...data,conflicts:conflicts.map(t=>[t.key,t.action||'pending'])}
   saveFile('merge-report.json',new Blob([JSON.stringify(brief,null,2)],{type:'application/json'})).catch(failure)
  }
  apply.onclick=()=>{
   if(!current?.merged||local!==project||!accept.checked)return
   replace(current.merged);$('#modal').close();show('合并已应用。可撤销后重新选择。')
  }
  accept.disabled=true
 }
 return {open,plan}
})()
