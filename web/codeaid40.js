// Small editor commands use native text insertion to keep browser undo and IME support.
const CodeAid40=(()=>{
 'use strict'
 const box=$('#findBar40'),editor=$('#editor'),field=$('#findText40'),hint=$('#findHint40')
 let jumping=false
 function focus(start,end=start){
  editor.focus({preventScroll:true})
  editor.setSelectionRange(start,end)
  const before=editor.value.slice(0,start),top=before.split('\n').length-1
  const h=+parseFloat(getComputedStyle(editor).lineHeight)||23
  editor.scrollTop=Math.max(0,(top+1)*h-editor.clientHeight*.42)
  const ctx=document.createElement('canvas').getContext('2d')
  ctx.font=getComputedStyle(editor).font
  const x=ctx.measureText(before.slice(before.lastIndexOf('\n')+1).replace(/\t/g,' '.repeat(Settings40.get('tab')))).width
  editor.scrollLeft=Math.max(0,x-editor.clientWidth*.4)
  editor.dispatchEvent(new Event('scroll'));editor.dispatchEvent(new Event('keyup'))
 }
 function line(row,col=1,selectLine=false){
  const lines=editor.value.split('\n')
  if(!Number.isInteger(row)||row<1||row>lines.length||!Number.isInteger(col)||col<1)return false
  const base=lines.slice(0,row-1).reduce((n,s)=>n+s.length+1,0)
  const at=base+Math.min(col-1,lines[row-1].length)
  focus(at,selectLine?base+lines[row-1].length:at)
  return true
 }
 function open(goto=false){
  if(view!=='code')return
  box.hidden=false;hint.textContent=''
  const changed=jumping!==goto
  jumping=goto
  const selected=editor.value.slice(editor.selectionStart,editor.selectionEnd)
  if(goto||changed)field.value=''
  if(!goto&&selected&&!selected.includes('\n'))field.value=selected.slice(0,200)
  field.placeholder=goto?'行号或行:列':'在当前草图中查找'
  field.setAttribute('aria-label',field.placeholder)
  $('#findBack40').hidden=goto
  $('#findNext40').textContent=goto?'跳转':'下一个'
  field.focus();field.select()
 }
 function close(){box.hidden=true;editor.focus({preventScroll:true})}
 function find(reverse=false){
  if(!field.value)return
  if(jumping){
   const m=field.value.trim().match(/^(\d+)(?:[：:](\d+))?$/)
   if(!m||!line(Number(m[1]),Number(m[2]||1)))hint.textContent='行号无效'
   else close()
   return
  }
  const term=field.value,src=editor.value
  const at=reverse?(editor.selectionStart?src.lastIndexOf(term,editor.selectionStart-1):-1):src.indexOf(term,editor.selectionEnd)
  const next=at>=0?at:reverse?src.lastIndexOf(term):src.indexOf(term)
  if(next<0){hint.textContent='未找到';return}
  hint.textContent=at<0?'已回绕':''
  focus(next,next+term.length)
 }
 function insert(text){
  if(!document.execCommand('insertText',false,text)){
   editor.setRangeText(text,editor.selectionStart,editor.selectionEnd,'end')
   editor.dispatchEvent(new Event('input',{bubbles:true}))
  }
 }
 function lines(op){
  const src=editor.value,start=editor.selectionStart,end=editor.selectionEnd
  const lo=src.lastIndexOf('\n',start-1)+1
  const stop=src.indexOf('\n',Math.max(start,end-1))
  const hi=stop===-1?src.length:stop,original=src.slice(lo,hi)
  const rows=original.split('\n'),width=Settings40.get('tab')
  const comment=op==='comment',uncomment=comment&&rows.every(s=>/^\s*(?:\/\/|$)/.test(s))
  const text=rows.map(s=>{
   if(comment)return uncomment?s.replace(/^(\s*)\/\/ ?/,'$1'):s.replace(/^(\s*)/,'$1// ')
   return op==='indent'?' '.repeat(width)+s:s.replace(new RegExp('^(?:\\t| {1,'+width+'})'),'')
  }).join('\n')
  if(original===text)return
  editor.setSelectionRange(lo,hi);insert(text)
  if(start===end){
   const col=Math.max(lo,start+text.length-original.length)
   editor.setSelectionRange(col,col)
  }else editor.setSelectionRange(lo,lo+text.length)
 }
 function key(e){
  if(view!=='code'||$('#modal').open||e.isComposing)return
  const k=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey
  if(ctrl&&(k==='f'||k==='g')){e.preventDefault();open(k==='g');return}
  if(!box.hidden&&k==='escape'&&(e.target===field||e.target===editor)){e.preventDefault();close();return}
  if(!box.hidden&&k==='f3'){e.preventDefault();find(e.shiftKey);return}
  if(e.target!==editor)return
  if(ctrl&&k==='/'){e.preventDefault();lines('comment');return}
  if(k==='tab'&&!ctrl&&!e.altKey){
   e.preventDefault()
   const src=editor.value,a=editor.selectionStart,b=editor.selectionEnd
   if(e.shiftKey||src.slice(a,b).includes('\n')){lines(e.shiftKey?'outdent':'indent');return}
   const col=a-src.slice(0,a).lastIndexOf('\n')-1
   insert(' '.repeat(Settings40.get('tab')-col%Settings40.get('tab')))
  }else if(k==='enter'&&!ctrl&&!e.altKey&&!e.shiftKey){
   const src=editor.value.slice(0,editor.selectionStart),prefix=src.slice(src.lastIndexOf('\n')+1)
   const pad=prefix.match(/^[\t ]*/)[0]+(/\{\s*$/.test(prefix)?' '.repeat(Settings40.get('tab')):'')
   if(pad){e.preventDefault();insert('\n'+pad)}
  }
 }
 function init(){
  document.addEventListener('keydown',key,true)
  field.onkeydown=e=>{
   if(e.key==='Enter'){e.preventDefault();e.stopPropagation();find(e.shiftKey)}
  }
  $('#findNext40').onclick=()=>find()
  $('#findBack40').onclick=()=>find(true)
  $('#findClose40').onclick=close
 }
 return {init,open,line,close:()=>{box.hidden=true}}
})()
