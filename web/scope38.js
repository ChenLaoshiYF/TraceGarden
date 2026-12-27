// Display measurements computed by Rust on the samples returned by Lab32.
// A tick's electrical state is sampled just after its analog substeps.
const Scope38=(()=>{
 const colors=['#ffd068','#64deff','#7ce5b2','#d4a5ff','#ffac65','#67caf7','#ffa6cd','#96ecdf','#f2d581','#85e4ba']
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
 const time=s=>Math.abs(s)<.001?+(s*1e6).toFixed(4)+' µs':Math.abs(s)<1?+(s*1e3).toFixed(4)+' ms':+s.toFixed(6)+' s'
 const value=(x,u)=>x==null?'—':+x.toPrecision(5)+' '+u
 function csv({channels,samples,hz}){
  const title=s=>'"'+(/^[=+\-@\t\r]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"'
  const list=['tick,time_s,'+channels.map(c=>title(c.name+' ['+c.unit+']')).join(',')]
  for(let i=0;i<samples.length;i++)list.push([i+1,(i+1)/hz,...samples[i]].join(','))
  return list.join('\r\n')+'\r\n'
 }
 function frame(width,height,count){
  const cols=width>630?2:1,rows=Math.ceil(count/cols),w=width/cols,gutter=w>365?123:67
  return {cols,rows,w,gutter,len:Math.max(8,w-gutter-76),dy:(height-6)/rows}
 }
 // Keep first/last/min/max in chronological order per display column. Break
 // the polyline across missing samples. Cursor values still use raw data.
 function envelope(samples,i,start,end,width){
  const indices=[],stride=Math.max(1,Math.floor((end-start+1)/Math.max(1,width)))
  for(let j=start;j<=end;){
   const cap=Math.min(end+1,j+stride)
   while(j<cap){
    if(!Number.isFinite(samples[j][i])){
     if(indices.at(-1)!==-1)indices.push(-1)
     j++;continue
    }
    const first=j
    let low=j,high=j
    while(++j<cap&&Number.isFinite(samples[j][i])){
     if(samples[j][i]<samples[low][i])low=j
     if(samples[j][i]>samples[high][i])high=j
    }
    indices.push(first)
    for(const k of [Math.min(low,high),Math.max(low,high),j-1])if(k!==indices.at(-1))indices.push(k)
   }
  }
  return indices
 }
 function mount(pane,data){
  const {hz,ticks,samples,channels,warnings}=data
  const c=pane.querySelector('canvas')
  const status=pane.querySelector('strong'),report=$('#warn32')
  const notice=document.createElement('div')
  notice.id='scopeNotice38';notice.setAttribute('role','status');notice.hidden=true
  c.before(notice)
  c.tabIndex=0
  c.setAttribute('aria-label','时序波形。左右键逐拍移动，空格依次放置 A、B 游标，Esc 清除。')
  const bar=document.createElement('div')
  bar.id='time38'
  bar.innerHTML='<output id="read38" aria-live="off"></output><button id="clear38" title="清除游标，恢复全程">复位</button><button id="minus38" aria-label="缩小时间轴">−</button><button id="plus38" aria-label="放大时间轴">+</button>'
  pane.appendChild(bar)
  const read=$('#read38')
  let start=0,end=ticks-1,hover=null,a=null,b=null
  let selectedRange=null,display=[]
  const shown=x=>x!==null&&x>=start&&x<=end
  function render(){
   const W=c.clientWidth,H=c.clientHeight
   if(!W||!H)return
   const f=devicePixelRatio||1
   if(c.width!==Math.round(W*f)||c.height!==Math.round(H*f)){c.width=Math.round(W*f);c.height=Math.round(H*f)}
   const g=c.getContext('2d')
   g.setTransform(f,0,0,f,0,0);g.clearRect(0,0,W,H)
   const {cols,rows,w,gutter,len,dy}=frame(W,H,channels.length)
   const range=[start,end,Math.round(len*f)].join(':')
   if(range!==selectedRange){
    selectedRange=range
    display=channels.map((_,i)=>envelope(samples,i,start,end,Math.round(len*f)))
   }
   const order=cols===2&&channels.length===10?[0,1,2,3,8,4,5,6,7,9]:channels.map((_,i)=>i)
   const index=hover??b??a
   status.textContent=index==null?'时序 · 峰值':time((index+1)/hz)
   read.textContent=(a==null?time((end-start)/hz/8)+'/格 · 点按设 A':
      'A '+time((a+1)/hz)+(b==null?' · 点按设 B':'  B '+time((b+1)/hz)+'  Δ '+time((b-a)/hz)))
   if(W<405&&a!=null&&b!=null)read.textContent='Δt '+time((b-a)/hz)+' · 测量看差值'
   bar.dataset.range=start+'-'+end
   bar.dataset.cursor=[a??'',b??'',hover??''].join(',')
   $('#minus38').disabled=start===0&&end===ticks-1
   $('#plus38').disabled=end-start<=7
   $('#clear38').disabled=a==null&&hover==null&&$('#minus38').disabled
   order.forEach((i,row)=>{
    const ch=channels[i],scale=ch.unit==='A'?1000:1,u=scale===1?' V':' mA'
    const left=Math.floor(row/rows)*w,top=(row%rows)*dy+3,x=left+gutter,y=top+dy-3
    const lo=Math.min(ch.min*scale||0,0),hi=Math.max(ch.max*scale||0,scale===1?5:10)
    const cx=t=>x+len*(t-start)/(end-start)
    const cy=v=>y-(dy-6)*(v-lo)/(hi-lo)
    g.strokeStyle='#2d424f';g.lineWidth=1;g.beginPath()
    for(let j=0;j<=8;j++){const t=x+len*j/8;g.moveTo(t,top+1);g.lineTo(t,y+2)}
    g.moveTo(x,cy(0));g.lineTo(x+len,cy(0));g.stroke()
    g.strokeStyle=g.fillStyle=colors[i%colors.length]
    g.font='11px Consolas,monospace'
    const [id,pin]=ch.name.split(':')
    const part=project.parts.find(t=>t.id===id),alias=part?.pins[+pin]?.split('/')[0]
    const label=gutter>80&&part?.mcu14?part.name+' '+alias:part?.mcu14?id+' '+alias:part?.type==='capacitor'?id+' RC':id
    g.fillText(label,left+8,top+dy*.68,gutter-12)
    const val=index==null?ch.max:samples[index][i]
    g.fillText(val==null?'OL':(val*scale).toFixed(2)+u,x+len+8,top+dy*.68,66)
    g.lineWidth=1.35;g.beginPath()
    let pen=false
    for(const j of display[i]){
     if(j===-1){pen=false;continue}
     const v=samples[j][i]
     if(pen)g.lineTo(cx(j),cy(v*scale));else g.moveTo(cx(j),cy(v*scale))
     pen=true
    }
    g.stroke()
    for(const [j,color] of [[hover,'#e5eef4'],[a,'#e9c652'],[b,'#62d8ff']]){
     if(!shown(j))continue
     g.fillStyle=color;g.fillRect(cx(j),top,1,dy)
    }
   })
  }
  function point(e){
   const {w,gutter,len}=frame(c.clientWidth,c.clientHeight,channels.length)
   const x=clamp(e.clientX-c.getBoundingClientRect().left,0,c.clientWidth-.01)
   return start+Math.round(clamp((x%w-gutter)/len,0,1)*(end-start))
  }
  function zoom(factor,center=hover??b??a??Math.round((start+end)/2)){
   const span=clamp(Math.round((end-start+1)*factor),8,ticks)-1
   start=clamp(Math.round(center-span/2),0,ticks-span-1);end=start+span
   if(!shown(hover))hover=null
   render()
  }
  function place(i){
   if(a==null||b!=null){a=i;b=null}else b=i
   hover=null;render()
  }
  function clear(){
   a=b=hover=null;start=0;end=ticks-1;render()
  }
  c.onpointermove=e=>{if(e.pointerType==='touch'&&!e.buttons)return;hover=point(e);render()}
  c.onpointerleave=()=>{hover=null;render()}
  c.onclick=e=>{place(point(e));c.focus({preventScroll:true})}
  c.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY<0?.5:2,point(e))},{passive:false})
  c.onkeydown=e=>{
   if(e.ctrlKey||e.metaKey||e.altKey)return
   const i=hover??b??a??start
   if(e.key==='Escape')clear()
   else if(e.key===' '||e.key==='Enter')place(i)
   else if(e.key==='+'||e.key==='=')zoom(.5,i)
   else if(e.key==='-')zoom(2,i)
   else if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){
    hover=e.key==='Home'?start:e.key==='End'?end:clamp(i+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?10:1),start,end)
    render()
   }else return
   e.preventDefault();e.stopPropagation()
  }
  $('#clear38').onclick=clear
  $('#plus38').onclick=()=>zoom(.5)
  $('#minus38').onclick=()=>zoom(2)
  report.textContent=warnings.length?'测量 · '+warnings.length+' 提示':'测量'
  report.title='全程测量、游标差与 CSV · '+warnings.join('\n')
  report.onclick=()=>{
   const heading=['通道','最小','最大','峰峰','均值','有效值','上升沿均频','高电平占比','有效点']
   const labelOrder=cols=>innerWidth<720&&b!=null?[cols[0],...cols.slice(-3),...cols.slice(1,-3)]:cols
   const line=(cols,tag)=>'<tr>'+labelOrder(cols).map((v,i)=>'<'+tag+(tag==='th'?' scope="col"':'')+'>'+esc(String(v))+'</'+tag+'>').join('')+'</tr>'
   if(a!=null)heading.push('A')
   if(b!=null)heading.push('B','B − A')
   const body=channels.map((ch,i)=>{
    const tip=v=>value(v,ch.unit)
    const cells=[ch.name,tip(ch.min),tip(ch.max),tip(ch.peakToPeak),tip(ch.mean),tip(ch.rms),
     value(ch.frequencyHz,'Hz'),ch.highFraction==null?'—':(ch.highFraction*100).toFixed(2)+'%',ch.valid+'/'+ticks]
    if(a!=null)cells.push(tip(samples[a][i]))
    if(b!=null){
     const left=samples[a][i],right=samples[b][i]
     cells.push(tip(right),tip(left==null||right==null?null:right-left))
    }
    return line(cells,'td')
   }).join('')
   const cursor=a==null?'在波形上依次点击设置 A 和 B 游标。':'A '+time((a+1)/hz)+(b==null?'':' · B '+time((b+1)/hz)+' · Δt '+time((b-a)/hz))
   modal('时序测量 · 全部 '+ticks+' 个采样点','<section id="meter38"><p>'+cursor+'</p>'+
    '<div tabindex="0" class="metrics38"><table><thead>'+line(heading,'th')+'</thead><tbody>'+body+'</tbody></table></div>'+
    '<p>采样率 '+esc(value(hz,'Hz'))+' · 参考端 '+esc(data.reference)+' · '+esc(data.solver)+' · '+data.substeps+' 模拟子步</p>'+
    '<p>有效值含直流分量。频率按相邻上升沿的平均间隔估算。高电平按全程幅度中点以上的时间统计。缺样时不估频率和占比，短记录和混叠可能影响结果。</p>'+
    (warnings.length?'<pre>'+esc(warnings.join('\n'))+'</pre>':'')+
    '<div class="capture51"><button id="spectrumOpen51">频谱与通道延迟</button><button id="export38" class="primary">导出原始采样 CSV</button>'+
    '<label>记录长度 <select id="records51">'+[...new Set([ticks,256,512,1024,2048,4096,8192,16384,32768])].sort((a,b)=>a-b).map(t=>'<option value="'+t+'" '+(t===ticks?'selected':'')+'>'+t+' 拍</option>').join('')+'</select></label><button id="capture51">重新采样</button></div></section>')
   $('#spectrumOpen51').onclick=()=>Compute51.panel(data)
   $('#capture51').onclick=()=>{
    const length=+$('#records51').value
    $('#modal').close()
    Lab32.scope(data.substeps,length).catch(failure)
   }
   $('#export38').onclick=()=>saveFile('trace-'+ticks+'-samples.csv',new Blob([csv(data)],{type:'text/csv;charset=utf-8'})).catch(failure)
  }
  return render
 }
 return {csv,frame,mount,envelope}
})()
