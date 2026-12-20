const Transfer=(()=>{
 'use strict'
 async function inspect(file){
  if(!file?.size||file.size>16*1024*1024)throw Error('需要 1 B 至 16 MiB 的文件')
  const ext=file.name.split('.').pop().toLowerCase()
  if(/^fzz?$/.test(ext)){
   const {exposed,sourceVersion}=await Fritzing.inspect(file)
   return {format:'Fritzing',version:sourceVersion.slice(0,60),pathAlerts:exposed}
  }
  if(/^ms1[0-9]$/.test(ext))return {format:'Multisim',version:'Schema '+Multisim.parse(new Uint8Array(await file.arrayBuffer())).version}
  const header=await file.slice(0,65536).text()
  if(ext==='tgarden'||ext==='json'&&/"version"\s*:\s*1\b/.test(header)&&/"parts"\s*:/.test(header)){
   const q=JSON.parse(await file.text())
   return {format:'TraceGarden',version:String(q.version),pathAlerts:q.sourceInfo?.pathAlerts||0}
  }
  if(!Formats.supports(file.name))throw Error('此格式暂不支持批量转换')
  const version=header.match(/\(version\s+["']?([\w.+-]+)|<eagle\b[^>]*?\bversion=["']([\w.+-]+)|^Version\s+(\d+)/im)
  return {format:ext.toUpperCase(),version:version?.slice(1).find(Boolean)||'未声明'}
 }
 async function convert(item){
  const {file,info}=item
  let q,warnings=[]
  if(info.format==='TraceGarden'){
   q=JSON.parse(await file.text())
   if(q.version!==1)throw Error('不支持此工程版本')
  }else{
   const result=await (info.format==='Fritzing'?Fritzing:Formats).read(file)
   q=result.project;warnings=result.warnings;q.breadboard=false
  }
  validate(q)
  const {original,...detached}=q
  return {text:JSON.stringify(detached),warnings}
 }
 async function batch(queue){
  const files=Object.create(null),report=[]
  let limit=0
  for(const [i,item] of queue.entries()){
   const row={file:item.file.name,source:item.info}
   report.push(row)
   try{
    if(item.error)throw Error(item.error)
    const {text,warnings}=await convert(item)
    const data=new TextEncoder().encode(text)
    if(data.length>16*1024*1024||limit+data.length>14*1024*1024)throw Error('超过单项 16 MiB 或队列 14 MiB 输出上限')
    limit+=data.length
    row.output=String(i+1).padStart(3,'0')+'.tgarden'
    row.warnings=warnings.slice(0,50)
    files[row.output]=data
   }catch(e){row.error=String(e.message||e).slice(0,200)}
  }
  files['report.json']=JSON.stringify(report,null,2)
  return {zip:Fritzing.zip(files),report}
 }
 function open(){
  modal('文件迁移',`<div id="transfer" class="instrument"><div class="iband"><button id="enqueue" class="primary">添加文件</button><input type="file" hidden multiple id="batchFiles"><button id="convertAll">批量转换 ZIP</button><button id="compareQueue">版本对比 / 合并物料</button><button id="emptyQueue">清空</button></div>
   <small>预检不替换画布。最多 32 份。转换包只包含独立工程与报告，保留源码和笔记，分享前请复核。</small>
   <div id="queue6"></div><div id="version7"></div><div role="status" id="transfer6"></div></div>`)
  const queue=[],status=$('#transfer6'),root=$('#transfer')
  const table=$('#queue6'),fileInput=$('#batchFiles')
  function render(){
   table.innerHTML=queue.map(({file,info,error},i)=>`<div class="queueRow">
    <div><b>${esc(file.name)}</b><br><small>${Math.ceil(file.size/1024)} KiB</small></div>
    <div>${error?esc(error):esc(info.format)+'　'+esc(info.version)}${info?.pathAlerts?'<br><strong>疑似私人路径 × '+esc(info.pathAlerts)+'</strong>':''}</div>
    <button data-loaditem="${i}" ${error?'disabled':''}>打开</button><button data-dropitem="${i}">移除</button></div>`).join('')
   $('#version7').innerHTML=''
   $('#compareQueue').disabled=queue.filter(o=>o.info).length<2
   $('#convertAll').disabled=!queue.some(o=>o.info)
   status.textContent='已预检 '+queue.length+' 份，异常 '+queue.filter(o=>o.error).length+' 份'
  }
  function task(fn){
   return async e=>{
    if(root.inert)return
    root.inert=true
    try{await fn(e)}catch(err){if(err.name!=='AbortError')status.textContent=err.message}
    finally{root.inert=false}
   }
  }
  async function add(files){
   for(const file of files){
    if(!file)continue
    if(queue.length>=32){status.textContent='队列已满，请分批处理。';break}
    try{queue.push({file,info:await inspect(file)})}
    catch(e){queue.push({file,error:e.message})}
    render()
   }
  }
  table.onclick=task(async e=>{
   const {loaditem,dropitem}=e.target.dataset
   if(dropitem!==undefined){queue.splice(+dropitem,1);render()}
   if(loaditem!==undefined){
    const item=queue[+loaditem]
    if(!item.info)return
    $('#modal').close()
    try{await importFile(item.file)}catch(e){failure(e)}
   }
  })
  $('#enqueue').onclick=task(async()=>window.traceFiles?add([await window.traceFiles.open()]):fileInput.click())
  fileInput.onchange=task(async()=>{await add(fileInput.files);fileInput.value=''})
  $('#compareQueue').onclick=task(async()=>{
   const files=[],labels=[]
   let size=0
   for(const item of queue){
    if(!item.info)throw Error('请先移除异常条目。')
    const {text}=await convert(item)
    size+=text.length
    if(size>8000000)throw Error('版本比较限合计 800 万字符，请精简队列。')
    files.push(JSON.parse(text))
    labels.push((files.length)+' · '+item.file.name)
   }
   const draw=rows=>'<div class="tableBox"><table>'+rows.map(r=>'<tr>'+r.map(s=>'<td>'+esc(s)+'</td>').join('')+'</tr>').join('')+'</table></div>'
   const material=[['物料','规格','模块','总量',...labels],...Quality.materials(files)]
   const delta=[['类别','位号','变化','初始值','最终值'],...Quality.changes(files[0],files.at(-1))]
   const host=$('#version7')
   host.innerHTML='<p>功能分类按器件类型推断。按相同位号对比首份和末份，不推断改名。备料按每份各一套汇总，未套用采购变体。</p>'+
    '<button id="saveDelta7">变化 CSV</button>'+draw(delta)+'<button id="saveParts7">合并物料 CSV</button>'+draw(material)
   const download=(name,rows)=>saveFile(name+'.csv',new Blob([csvText(rows)],{type:'text/csv'})).catch(failure)
   $('#saveDelta7').onclick=()=>download('changes',delta)
   $('#saveParts7').onclick=()=>download('materials',material)
   status.textContent='已比较 '+files.length+' 版 · 变化 '+(delta.length-1)+' 个位号 · 共 '+(material.length-1)+' 种物料'
  })
  $('#emptyQueue').onclick=()=>{queue.length=0;render()}
  $('#convertAll').onclick=task(async()=>{
   status.textContent='转换中…'
   const {zip,report}=await batch(queue)
   if(!root.isConnected||!$('#modal').open)return
   const count=report.filter(o=>o.output).length
   status.textContent='成功 '+count+' 份，失败 '+(report.length-count)+' 份，详情见 report.json'
   await saveFile('migration.zip',zip)
  })
  render()
 }
 return {open,inspect,batch}
})()
