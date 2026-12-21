const Lettering=(()=>{
 'use strict'
 const choices=['Segoe UI','Microsoft YaHei UI','Arial','Consolas','Noto Sans CJK SC','Roboto','Helvetica Neue','sans-serif','serif','monospace']
 const valid=s=>typeof s==='string'&&/^[\w .\-\u3400-\u9fff]{1,64}$/u.test(s)
 const ctx=document.createElement('canvas').getContext('2d')
 function present(font){
  if(!valid(font))return false
  if(['sans-serif','serif','monospace'].includes(font))return true
  const size=f=>{ctx.font='40px '+f;return ctx.measureText('Wim82xAe电子图纸').width}
  return choices.slice(-3).some(base=>Math.abs(size('"'+font+'",'+base)-size(base))>.01)
 }
 function family(font){
  return (valid(font)?font+',':'')+'Segoe UI,Microsoft YaHei,sans-serif'
 }
 function art(p){
  const font=family(p.font13),lines=[]
  ctx.font='550 11px '+font
  const fits=t=>ctx.measureText(t).width<=117
  let line=''
  for(const word of p.name.match(/[a-zA-Z0-9_.-]+|\s+|./gu)||[]){
   if(line&&!fits(line+word)){lines.push(line.trim());line=''}
   if(!line&&/^\s+$/u.test(word))continue
   for(const c of word){
    if(line&&!fits(line+c)){lines.push(line);line=''}
    line+=c
   }
   if(lines.length>3)break
  }
  if(line)lines.push(line.trim())
  if(lines.length>3){
   let last=Array.from(lines[2])
   while(last.length&&!fits(last.join('')+'…'))last.pop()
   lines[2]=last.join('')+'…'
  }
  return '<title>'+esc(p.name)+'</title>'+rect(-65,-26,130,52,2,'#ffe7a1')+
   lines.slice(0,3).map((s,i)=>label(0,4+(i-(Math.min(lines.length,3)-1)/2)*14,s,11,'#604925').replace('Segoe UI,Microsoft YaHei,sans-serif',font)).join('')
 }
 function open(){
  const notes=project.parts.filter(p=>p.type==='note')
  if(!notes.length)throw Error('请先添加注释或导入带注释的 Fritzing 工程。')
  const fonts=[...new Set(notes.map(p=>p.sourceFont13||'默认'))]
  const options=list=>list.map(s=>'<option>'+esc(s)+'</option>').join('')
  modal('注释　/　缺失字体与替换',`<div id="panel10" class="instrument"><div id="tool11"><div class="split10">
   <div id="left10"><label>原始字体<select id="sourceFont13">${options(fonts)}</select></label>
   <label>本机替代字体<select id="targetFont13">${options(choices.filter(present))}</select></label>
   <p>按本机字体度量估计可用性。预览使用实际注释宽度，替换后原字体名仍保留。最多显示前 30 条。</p>
   </div><div id="right10" class="rows13"></div></div>
   <div class="bottom10"><span id="notice11"></span><button id="apply11" class="primary">应用到同源注释</button></div></div></div>`)
  const src=$('#sourceFont13'),dest=$('#targetFont13'),rows=()=>notes.filter(p=>(p.sourceFont13||'默认')===src.value)
  function display(){
   const list=rows()
   $('#notice11').textContent=(src.value==='默认'?'未声明字体':present(src.value)?'本机可用':'本机可能缺失，将回退')+'　·　'+list.length+' 条'
   $('#right10').innerHTML=list.slice(0,30).map(p=>`<div class="fonts13"><div>${p.id}　当前<svg viewBox="-67 -28 134 56">${art(p)}</svg></div>
    <div>替换预览<svg viewBox="-67 -28 134 56">${art({...p,font13:dest.value})}</svg></div></div>`).join('')
  }
  src.onchange=dest.onchange=display
  $('#apply11').onclick=()=>{commit(()=>{for(const p of rows())p.font13=dest.value});$('#modal').close()}
  display()
 }
 return {valid,art,open,present}
})()
