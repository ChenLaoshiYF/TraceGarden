// Offline library checkpoints, legacy Fritzing IDs and supplier status watches.
const Revisions=(()=>{
 'use strict'
 const clone=o=>JSON.parse(JSON.stringify(o))
 function list(key){
  const v=stored(key,[])
  return Array.isArray(v)?v:[]
 }
 function save(key,value){
  if(!storeLocal(key,value))throw Error('本机存储空间不足，未覆盖现有记录。')
 }
 function oldID(text){
  const key=text.trim()
  if(!key||key.length>256||/[<>\u0000-\u001f]/.test(key))throw Error('编号应为 1 至 256 个有效字符。')
  return key
 }
 function alias(old,target){
  old=oldID(old);target=oldID(target)
  const d=byModule.get(target)
  if(!d?.pins?.length||d.pins.length!==d.connectorIds?.length||d.group==='obsolete')throw Error('请选择含完整引脚的现行库编号。')
  if(old===target||byModule.has(old)&&byModule.get(old).group!=='obsolete')throw Error('不能覆盖现行元件。')
  const rows=list('aliases13').filter(t=>t.old!==old)
  if(rows.length>=256)throw Error('本机最多 256 条映射。')
  save('aliases13',rows.concat({old,target}))
 }
 function resolve(id,refs){
  const row=list('aliases13').find(t=>t.old===id)
  if(!row)return
  const prior=byModule.get(id),d=byModule.get(row.target)
  if(prior&&prior.group!=='obsolete')return
  if(!d?.connectorIds?.length||d.group==='obsolete')throw Error('映射目标已失效 '+id)
  if(prior&&prior.connectorIds?.length!==d.connectorIds.length||[...refs,...(prior?.connectorIds||[])].some(k=>!d.connectorIds.includes(k)))throw Error('旧编号 '+id+' 的连接器与映射目标不一致，已停止替换。')
  return d
 }
 function checkpoint(title){
  const name=oldID(title).slice(0,60)
  const all=list('library13')
  if(all.length>=30)throw Error('已有 30 个版本，请先移除不需要的旧记录。')
  const snapshot={name,stamp:Date.now(),items:clone(myParts),stars:clone(favorites),aliases:list('aliases13')}
  if(JSON.stringify(snapshot).length>750000)throw Error('个人库快照过大，请先导出工程备份。')
  save('library13',all.concat(snapshot))
 }
 function checkout(index){
  const record=list('library13')[index]
  if(!record||!Array.isArray(record.items)||!Array.isArray(record.stars)||!Array.isArray(record.aliases))throw Error('版本记录不完整。')
  const prev=[myParts,favorites,list('aliases13')]
  const keys=['parts','stars','aliases13']
  checkpoint('签出前 · '+new Date().toLocaleString())
  try{
   ;[record.items,record.stars,record.aliases].forEach((v,i)=>save(keys[i],v))
  }catch(e){keys.forEach((k,i)=>storeLocal(k,prev[i]));throw e}
  myParts=record.items;favorites=record.stars;currentBin=null;cat='常用';$('#query').value='';library()
 }
 function subscribe(id){
  const codes=list('watch13'),key=oldID(id)
  if(!codes.includes(key)){
   if(codes.length>=500)throw Error('最多关注 500 个编号。')
   save('watch13',codes.concat(key))
  }
 }
 const levels={ACTIVE:'在产',NRND:'不推荐新设计',EOL:'停产通知',OBSOLETE:'已停产'}
 function update(text){
  const db=new Map(list('notices13').map(o=>[o.id,o])),changed=[]
  const rows=text.trim().split(/\r?\n/),seen=new Set()
  if(rows.length>1000)throw Error('每次更新最多 1000 条。')
  for(const [i,line] of rows.entries()){
   const cells=line.split(/[,\t，]/).map(x=>x.trim())
   if(i===0&&cells[0]?.toLowerCase()==='id'&&cells[1]?.toLowerCase()==='status')continue
   const [id,state,source,date]=cells
   if(cells.length!==4||!source||source.length>128||!Object.hasOwn(levels,state)||!/^\d{4}-\d\d-\d\d$/.test(date)||
      !Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||seen.has(id))throw Error('请核对第 '+(i+1)+' 行的编号、状态、来源与日期。')
   seen.add(oldID(id))
   const was=db.get(id)
   if(was?.date>date)throw Error('较旧通知不能覆盖现有记录 '+id)
   const item={id,state,source,date,unread:was?.unread||false}
   if(was?.state!==state){
    item.unread=true;changed.push(id)
   }
   db.set(id,item)
  }
  if(db.size>3000)throw Error('累计通知超过 3000 条。')
  save('notices13',[...db.values()])
  return changed
 }
 function notices(){
  const watched=new Set(list('watch13'))
  return list('notices13').filter(t=>watched.has(t.id))
 }
 function signal(){
  const n=notices().filter(t=>t.unread).length
  if(n)show('物料关注有 '+n+' 条变更。请在元件库版本与通知中核对。')
 }
 function open(tab='version'){
  const initial=component()?.moduleId||''
  const tabs={version:'个人库版本',aliases:'旧编号映射',watch:'停产与变更'}
  modal('元件库　/　版本与通知',`<div class="instrument" id="panel10"><div id="tool11">
  <div id="tabs10">${Object.entries(tabs).map(([k,v])=>`<button data-lib13="${k}">${v}</button>`).join('')}</div>
  <div class="split10"><div id="left10"></div><div id="right10" class="rows13"></div></div>
  <div class="bottom10"><span id="notice11" role="status"></span></div></div></div>`)
  const a=$('#left10'),b=$('#right10'),status=$('#notice11')
  const run=fn=>()=>{try{const msg=fn();render();status.textContent=msg||'已保存到本机。'}catch(e){status.textContent=e.message}}
  const bind=(id,fn)=>$('#'+id).onclick=run(fn)
  const remove=(key,index)=>save(key,list(key).filter((_,i)=>i!==index))
  const row=(id,desc,actions)=>`<div><div><b>${esc(id)}</b><p>${esc(desc)}</p></div>${actions}</div>`
  function render(){
   status.textContent=''
   for(const t of document.querySelectorAll('[data-lib13]'))t.classList.toggle('on',t.dataset.lib13===tab)
   if(tab==='version'){
    a.innerHTML=`<label>版本名称<input id="name13" maxlength="60"></label><button class="wide primary" id="save13">保存当前个人库</button>
    <p>自定义元件 ${myParts.length}　收藏 ${favorites.length}　旧编号映射 ${list('aliases13').length}</p>
    <p>签出前自动保留当前版本。内置库和已放置元件保持原状。版本只存在本机。</p>`
    b.innerHTML=list('library13').map((t,i)=>row(t.name,new Date(t.stamp).toLocaleString()+'　'+t.items.length+' 个元件　'+t.stars.length+' 个收藏　'+t.aliases.length+' 条映射',`<button id="get13-${i}">签出</button><button id="del13-${i}">移除</button>`)).reverse().join('')||'还没有个人库版本。'
    bind('save13',()=>checkpoint($('#name13').value))
    list('library13').forEach((_,i)=>{
     bind('get13-'+i,()=>checkout(i))
     $('#del13-'+i).onclick=e=>{e.target.textContent='确认移除';e.target.onclick=run(()=>remove('library13',i))}
    })
   }else if(tab==='aliases'){
    a.innerHTML=`<label>原工程的旧 moduleId<input id="old13" maxlength="256"></label>
    <label>目标库检索<input type="search" id="search13" value="${esc(initial)}"></label>
    <label>新元件<select id="part13"></select></label><div id="pins13"></div><button class="wide primary" id="link13">添加映射</button>
    <p>仅应用到此后导入的 Fritzing 工程。优先使用工程自带定义。请核对连接器编号、功能与极性。</p>`
    const select=$('#part13')
    const describe=()=>{$('#pins13').textContent=(byModule.get(select.value)?.connectorIds||[]).map((k,i)=>k+' '+byModule.get(select.value).pins[i]).slice(0,24).join(' · ')}
    $('#search13').oninput=()=>{
     const term=$('#search13').value.trim().toLowerCase()
     select.innerHTML=PARTS.filter(t=>t.group!=='obsolete'&&t.pins.length&&(t.moduleId+' '+t.name).toLowerCase().includes(term)).slice(0,80).map(t=>`<option value="${esc(t.moduleId)}">${esc(t.moduleId)} · ${esc(t.name)}</option>`).join('')
     describe()
    }
    $('#search13').oninput();select.onchange=describe
    bind('link13',()=>alias($('#old13').value,select.value))
    b.innerHTML=list('aliases13').map((t,i)=>row(t.old,'→ '+t.target,`<button id="del13-${i}">移除</button>`)).join('')||'未指定替代编号。'
    list('aliases13').forEach((_,i)=>bind('del13-'+i,()=>remove('aliases13',i)))
   }else{
    a.innerHTML=`<label>精确料号或库编号<input id="watch13" value="${esc(initial)}"></label><button id="watchAdd13" class="wide primary">关注编号</button>
    <label>供应商状态表<textarea id="source13" rows="5" maxlength="150000" placeholder="ID,Status,Source,Date"></textarea></label>
    <button class="wide" id="update13">更新本地通知</button><p>每行填写编号、状态、来源和日期，逗号分隔。日期格式 YYYY-MM-DD。状态 ACTIVE、NRND、EOL、OBSOLETE。只按本机导入数据提醒，未连接在线供应商。</p>`
    bind('watchAdd13',()=>subscribe($('#watch13').value))
    bind('update13',()=>{update($('#source13').value);return '关注编号有 '+notices().filter(t=>t.unread).length+' 条未读变更。'})
    const data=new Map(notices().map(t=>[t.id,t]))
    b.innerHTML=list('watch13').map((id,i)=>{
     const t=data.get(id)
     return row((t?.unread?'●　':'')+id,t?levels[t.state]+'　'+t.date+'　'+t.source:'暂无通知',`<button id="del13-${i}">取消关注</button>`)
    }).join('')||'没有关注的编号。'
    b.innerHTML+='<button id="seen13">全部标为已读</button>'
    list('watch13').forEach((_,i)=>bind('del13-'+i,()=>remove('watch13',i)))
    bind('seen13',()=>save('notices13',list('notices13').map(t=>data.has(t.id)?{...t,unread:false}:t)))
   }
  }
  for(const t of document.querySelectorAll('[data-lib13]'))t.onclick=()=>{tab=t.dataset.lib13;render()}
  render()
 }
 return {open,alias,resolve,checkpoint,checkout,subscribe,notices,update,signal}
})()
