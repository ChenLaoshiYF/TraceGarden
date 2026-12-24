// Presentation and inspection only. Geometry, pins and solver inputs stay in world coordinates.
const Studio=(()=>{
 'use strict'
 let representation='bb',lastPart=null,compact=stored('list15',false),ruler=stored('ruler15',true)
 const collapsed=new Set()
 function list(){
  document.body.classList.toggle('list15',!!compact)
  const b=$('#density15')
  b.innerHTML=icon(compact?'grid':'list',16);b.title=compact?'切换为图形库':'切换为紧凑列表'
  b.setAttribute('aria-label',b.title)
 }
 // The UI redraws its buttons after commands. Delegate interactions to stable parents.
 function toolbars(){
  const tip=document.createElement('div')
  tip.id='tip31';tip.hidden=true;tip.setAttribute('role','tooltip');document.body.append(tip)
  let timer,owner
  function hide(){
   clearTimeout(timer);tip.hidden=true
   if(owner){owner.title=owner.dataset.help31;delete owner.dataset.help31;owner=null}
  }
  function show(b,delay){
   if(!b||b===owner||!b.title)return
   hide();owner=b;b.dataset.help31=b.title;b.removeAttribute('title')
   timer=setTimeout(()=>{
    if(!b.isConnected)return hide()
    const r=b.getBoundingClientRect(),words=b.dataset.help31.split(/(?: · | )(?=Ctrl[+ ]|Del$|[A-Z0-9]$|空格$|F8$)/)
    tip.textContent=words[0]
    if(words[1]){const k=document.createElement('kbd');k.textContent=words[1];tip.append(k)}
    tip.hidden=false
    tip.style.left=Math.max(5,Math.min(innerWidth-tip.offsetWidth-5,r.left+r.width/2-tip.offsetWidth/2))+'px'
    tip.style.top=(r.bottom+tip.offsetHeight+8<innerHeight?r.bottom+6:r.top-tip.offsetHeight-6)+'px'
   },delay)
  }
  for(const id of ['tools','rail10','headtools','zoombar','commands','views']){
   const bar=$('#'+id)
   bar.addEventListener('pointerover',e=>{if(e.pointerType==='mouse')show(e.target.closest('button'),420)})
   bar.addEventListener('pointerout',e=>{if(owner&&!owner.contains(e.relatedTarget))hide()})
   bar.addEventListener('focusin',e=>{if(e.target.matches('button:focus-visible'))show(e.target,150)})
   bar.addEventListener('focusout',hide)
   bar.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||!e.target.matches('button'))return
    const keys=id==='rail10'?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight']
    if(![...keys,'Home','End'].includes(e.key))return
    const buttons=[...bar.querySelectorAll('button:enabled')].filter(b=>b.offsetWidth)
    const i=buttons.indexOf(e.target),n=buttons.length
    if(i<0)return
    e.preventDefault();e.stopPropagation()
    buttons[e.key==='Home'?0:e.key==='End'?n-1:(i+(e.key===keys[0]?-1:1)+n)%n].focus()
   })
   if(id!=='tools'&&id!=='commands')continue
   function check(){
    bar.classList.toggle('more31',bar.scrollWidth-bar.scrollLeft-bar.clientWidth>2)
    bar.classList.toggle('back31',bar.scrollLeft>2)
   }
   for(const dir of [-1,1]){
    const b=document.createElement('button')
    b.className=dir>0?'next31':'prev31';b.innerHTML=icon('right',16)
    b.title=dir>0?'向右查看更多工具':'向左查看工具';b.setAttribute('aria-label',b.title)
    b.onclick=()=>bar.scrollBy(dir*Math.max(96,bar.clientWidth*.65),0)
    bar.after(b)
   }
   bar.addEventListener('scroll',check)
   bar.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.shiftKey||!e.deltaY||bar.clientWidth>=bar.scrollWidth)return
    e.preventDefault();bar.scrollLeft+=e.deltaY
   },{passive:false})
   if(typeof ResizeObserver!=='undefined')new ResizeObserver(check).observe(bar)
   else window.addEventListener('resize',check)
   new MutationObserver(()=>{check();if(owner&&!owner.isConnected)hide()}).observe(bar,{childList:true,subtree:true})
  }
  document.addEventListener('pointerdown',hide,true)
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide()},true)
  window.addEventListener('blur',hide);window.addEventListener('resize',hide)
 }
 function modes(){
  toolbars()
  list()
  document.body.classList.toggle('pattern15',stored('pattern15',false))
  const labels=root=>{
   for(const el of root.querySelectorAll('button[title]:not([aria-label])')){
    if(!el.textContent.trim())el.setAttribute('aria-label',el.title)
   }
  }
  labels(document)
  const observer=new MutationObserver(items=>{
   for(const item of items)for(const el of item.addedNodes)if(el.nodeType===1){
    if(el.matches('button[title]:not([aria-label])')&&!el.textContent.trim())el.setAttribute('aria-label',el.title)
    labels(el)
   }
  })
  for(const el of document.querySelectorAll('#modal,#catalog,#details,#tools,#lower,#layerdock,#headtools,#checker'))observer.observe(el,{childList:true,subtree:true})
  $('#density15').onclick=()=>{compact=!compact;storeLocal('list15',compact);list()}
  $('#details').addEventListener('click',e=>{
   const b=e.target.closest('[data-preview15],[data-group15]')
   if(!b)return
   if(b.dataset.preview15){
    representation=b.dataset.preview15
    const holder=$('#insight15')
    if(holder&&component())holder.innerHTML=inspect(component())
   }else{
    const k=b.dataset.group15,hide=!collapsed.has(k)
    if(hide)collapsed.add(k);else collapsed.delete(k)
    b.parentElement.classList.toggle('shut15',hide);b.setAttribute('aria-expanded',String(!hide))
   }
  })
  $('#editor').addEventListener('scroll',scrollCode)
  $('#editor').addEventListener('input',code)
  for(const ev of ['keyup','click','select'])$('#editor').addEventListener(ev,caret)
 }
 function inspect(p){
  if(lastPart!==p){lastPart=p;representation='bb'}
  if(!p.pins.length||p.type==='junction')representation='bb'
  let image
  if(representation==='bb')image=preview(p,false)
  else{
   const sch=representation==='sch',a=localPins(p,representation)
   const w=Math.max(sch?62:30,...a.map(t=>Math.abs(t.x)))+10,h=Math.max(sch?38:16,...a.map(t=>Math.abs(t.y)))+8
   image=`<svg viewBox="${-w} ${-h} ${w*2} ${h*2}">${sch?symbolArt(p):footprint(p)}${a.map(({x,y})=>sch?dot(x,y,3,'#fff','stroke="#156b6a"'):dot(x,y,3.4,'url(#gold)')+dot(x,y,1.57,'#0d1b1b')).join('')}</svg>`
  }
  const controls=p.pins.length&&p.type!=='junction'?['bb','sch','pcb'].map((s,i)=>`<button data-preview15="${s}" aria-pressed="${representation===s}">${['实物','符号','焊盘'][i]}</button>`).join(''):''
  const id=esc(p.id),family=esc(p.package14||p.mcu14||meta[p.type][6])
  return `<div class="hero" data-sample="${representation}">${image}<span class="ref15">${id}</span><span class="meta15">${p.pins.length} PIN</span></div><div id="variants15">${controls}</div><div class="parttitle">${esc(partTitle(p))}<small>${family}${byModule.has(p.moduleId)?' · 近似封装':''}</small></div>`
 }
 function details(){
  for(const heading of document.querySelectorAll('#details > .block > h3:only-of-type')){
   const key=heading.textContent,open=!collapsed.has(key)
   if(!key||heading.children.length)continue
   const b=document.createElement('button')
   b.dataset.group15=key;b.setAttribute('aria-expanded',String(open))
   b.innerHTML=icon('down',14)+esc(key)
   heading.parentElement.classList.toggle('shut15',!open);heading.replaceWith(b)
  }
  const p=component()
  if(p&&view==='bb'&&project.breadboard){
   const plan=Benches.hits(project),lookup=new Map(Array.from(plan.used,([h,k])=>[k,h]))
   for(const el of document.querySelectorAll('#details button[data-focus]')){
    const h=lookup.get(el.dataset.focus)
    if(!h)continue
    const a=document.createElement('code')
    a.textContent=h;a.className='seat15';el.insertBefore(a,el.lastChild)
   }
  }
  if(view==='code')code()
 }
 function ticks(){
  const xbar=$('#measureX15'),ybar=$('#measureY15')
  const enabled=ruler&&view!=='code'&&stage.clientWidth>=620&&stage.clientHeight>470
  xbar.hidden=ybar.hidden=!enabled
  if(!enabled)return
  const pcb=view==='pcb',bb=view==='bb',b=project.board
  const unit=pcb?.254:bb?2.54/16:1
  const origin=pcb?[b.x,b.y+b.h]:bb?[168,148]:[0,0]
  const sign=pcb?-1:1
  let minor=bb?2.54:pcb?1:10
  while(minor*scale/unit<10)minor*=2
  for(const [i,bar] of [xbar,ybar].entries()){
   const total=i?stage.clientHeight:stage.clientWidth
   const step=minor*scale/unit
   const base=total/2+(origin[i]-(i?cy:cx))*scale
   let s=''
   for(let j=Math.ceil(-base/step);j<=(total-base)/step;j++){
    const k=base+j*step,val=+(j*minor*(i?sign:1)).toFixed(2)
    s+=`<i class="${j%5?'':'major'}" style="${i?'top':'left'}:${k}px">${j%5?'':'<span>'+val+'</span>'}</i>`
   }
   bar.innerHTML=s
  }
 }
 function tools(){
  return `<button id="focus15" data-do="focus15" aria-label="临时全屏画布" aria-pressed="${document.body.classList.contains('full15')}" title="临时全屏画布 F8">${document.body.classList.contains('full15')?'恢复':'专注'}</button><button id="ruler15"  data-do="ruler15" title="标尺" aria-label="标尺" aria-pressed="${ruler}">${icon('ruler15',17)}</button>`+(view==='pcb'?`<button id="mount15" data-do="mount15" title="仅预览常用器件的近似外形，不改变制造数据" aria-pressed="${populated15}">装配预览</button>`:view==='bb'?`<button data-do="ref15"  id="refs15" aria-pressed="${!hideReferences15}" title="显示或隐藏未选器件位号">位号</button>`:'')
 }
 function toggle(type){
  if(type==='focus15'){
   document.body.classList.remove('parts','inspect')
   document.body.classList.toggle('full15')
   if(view==='code')$('#editor').blur()
   if(document.body.classList.contains('full15'))canvas.focus()
  }else if(type==='pattern15'){
   const on=document.body.classList.toggle('pattern15')
   storeLocal('pattern15',on);show(on?'导线纹理已开启':'导线纹理已关闭')
  }else if(type==='ruler15'){ruler=!ruler;storeLocal('ruler15',ruler)}
  else if(type==='mount15')populated15=!populated15
  else hideReferences15=!hideReferences15
  refresh()
 }
 function caret(){
  const e=$('#editor'),before=e.value.slice(0,e.selectionStart)
  $('#position15').textContent='行 '+(before.split('\n').length)+'    列 '+(before.length-before.lastIndexOf('\n'))
 }
 function scrollCode(){
  const e=$('#editor')
  $('#numbers15').scrollTop=e.scrollTop
  $('#syntax15').scrollTop=e.scrollTop;$('#syntax15').scrollLeft=e.scrollLeft
 }
 function code(){
  const el=$('#editor'),src=el.value
  const pretty=src.length<100000
  el.classList.toggle('token15',pretty)
  const tokens=/(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b(?:void|auto|int|long|char|if|else|for|while|constexpr|return|float|const|unsigned|bool|static|break|switch|case|double|byte)\b|#\w+)|(\b(?:[A-Z_]+|0x[\da-fA-F]+|\d+\.?\d*)\b)|(\b\w+(?=\s*\())/g
  let html='',idx=0,m
  if(pretty)while((m=tokens.exec(src))){
   const cls=m[1]?'comment':m[2]?'literal':m[3]?'keyword':m[4]?'number':'function'
   html+=esc(src.slice(idx,m.index))+'<span class="'+cls+'">'+esc(m[0])+'</span>'
   idx=tokens.lastIndex
  }
  $('#syntax15').innerHTML=pretty?html+esc(src.slice(idx))+'\n':''
  $('#numbers15').textContent=pretty?src.split('\n').map((_,i)=>i+1).join('\n')+'\n':''
  scrollCode();caret()
 }
 function dialog(title){
  const d=$('#modal'),box=$('#content'),help=title.endsWith('工作区指南')
  d.classList.toggle('guide15',help)
  const output=title==='导出',lab=title==='设计工具 · 本机计算'
  d.classList.toggle('pick15',output||lab)
  if(help){
   const bar=document.createElement('nav')
   bar.id='chapters15'
   for(const heading of box.querySelectorAll('h3')){
    const b=document.createElement('button')
    b.textContent=heading.textContent
    b.onclick=()=>{box.scrollTop=heading.offsetTop-box.offsetTop-54}
    bar.appendChild(b)
   }
   box.prepend(bar)
  }
  if(!(output||lab))return
  const buttons=Array.from(box.querySelectorAll('.action'))
  const group=(label,first)=>{
   if(!first)return
   const head=document.createElement('h3')
   head.textContent=label;first.before(head)
  }
  if(output){
   group('工程与图纸',buttons[0]);group('交换格式',box.querySelector('[data-do=kicad_pcb]'))
   group('制造文件',box.querySelector('[data-do=fab]'))
  }else{
   group('分析与识别',buttons[0]);group('核对与输出',box.querySelector('[data-do=check]'))
  }
  const find=document.createElement('input'),empty=document.createElement('span')
  find.type='search';find.id='searchTask15'
  find.placeholder=output?'搜索格式或扩展名':'搜索设计工具'
  find.setAttribute('aria-label',find.placeholder)
  empty.textContent='没有匹配项';empty.hidden=true;box.prepend(find,empty)
  find.oninput=()=>{
   const key=find.value.trim().toLowerCase()
   for(const b of buttons)b.hidden=!b.textContent.toLowerCase().includes(key)
   for(const h of box.querySelectorAll('h3')){
    let el=h.nextElementSibling
    while(el&&el.matches('button[hidden]'))el=el.nextElementSibling
    h.hidden=!el||!el.matches('button')
   }
   empty.hidden=buttons.some(b=>!b.hidden)
  }
  find.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){
   e.preventDefault();e.stopPropagation()
   const found=buttons.filter(b=>!b.hidden)
   if(found.length===1)found[0].click()
   else if(found.length)found[0].focus()
  }}
 }
 return {dialog,modes,ticks,inspect,details,tools,toggle}
})()
