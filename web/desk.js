'use strict'
function openDesk(){
 const E=Engineering,parts=project.parts.filter(p=>p.type!=='note')
 const tabs=['原型接线','板图分析','公差仿真','测试巡检','采购备料','网络审查','器件核对']
 modal('工程分析 · '+project.name,'<div id="desk"><div id="deskTabs">'+tabs.map((s,i)=>'<button data-page="'+i+'">'+s+'</button>').join('')+'</div><div id="deskBody"></div><output id="deskError"></output></div>')
 const body=$('#deskBody'),error=$('#deskError')
 const num=(n,d=2)=>Number(n).toFixed(d)
 const fmt=n=>Number(n.toPrecision(5))
 const btn=(id,title)=>'<button class="op" id="'+id+'">'+title+'</button>'
 const input=(id,title,value)=>'<label>'+title+'<input id="'+id+'" value="'+esc(value)+'" maxlength="160"></label>'
 const options=(list,id)=>list.map(a=>'<option '+(id===a?'selected':'')+'>'+esc(a)+'</option>').join('')
 const select=(id,title,list,item)=>'<label>'+title+'<select id="'+id+'">'+options(list,item)+'</select></label>'
 const bar=(...items)=>'<div class="bar">'+items.join('')+'</div>'
 const table=(head,rows)=>'<div class="tableBox"><table><thead><tr>'+head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
 const plain=rows=>table(rows[0],rows.slice(1).map(r=>r.map(esc)))
 const val=id=>$('#'+id).value.trim()
 const safe=fn=>async e=>{error.textContent='';try{await fn(e)}catch(err){if(err.name!=='AbortError')error.textContent=err.message}}
 const on=(id,fn,event='onclick')=>$('#'+id)[event]=safe(fn)
 const csv=(name,rows)=>saveFile(name+'.csv',new Blob([csvText(rows)],{type:'text/csv'}))
 const report=(name,s)=>saveFile(name+'.svg',new Blob([s],{type:'image/svg+xml'}))
 function persist(key,value){
  commit(()=>{project.workshop={...project.workshop,[key]:value}})
  show('已写入当前工程 · 请另存 .tgarden 以便跨设备使用')
 }
 function proto(){
  body.innerHTML=bar(input('extra','两端合计余量 mm',15),btn('makeList','计算'),btn('jumpers','备料 CSV'),btn('stepSvg','本步装配图 SVG'))+
    (project.breadboard?bar(input('holeCode','孔号','A1'),btn('locate','反查网络'),'<b id="socketNet"></b>'):'')+
    '<div id="wirePlan"></div>'
  if(project.breadboard)on('locate',()=>{$('#socketNet').textContent=E.socket(project,analysis,val('holeCode')).map(r=>r.join(' → ')).join('，')||'此孔组无引脚'})
  function calculate(){
   const {rows,intersections,score}=E.assembly(project,Number(val('extra')))
   const list=[['步骤','线号','起点','终点','颜色','平面 mm','备料 mm','交叉'],...rows.map((r,i)=>[i+1,r.id,r.a,r.b,r.color,num(r.flat),r.cut,r.cross])]
   $('#wirePlan').innerHTML='<p>按内置面包板比例估算，向上取整至 5 mm。共 '+rows.length+' 根 · '+rows.reduce((s,r)=>s+r.cut,0)+' mm · 严格交叉 '+intersections+' 次 · 有遮挡风险的跳线 '+score+'%</p>'+
     (rows.length?'<div class="bar"><b id="stepTitle"></b><input type="range" min="1" max="'+rows.length+'" value="1" id="step"></div><div id="stepArt"></div>':'')+plain(list)
   on('jumpers',()=>csv('jumpers',list))
   $('#stepSvg').disabled=!rows.length
   if(!rows.length)return
   let picture
   function drawStep(){
    const n=Number(val('step')),r=rows[n-1],{l,t,w,h}=bounds('bb')
    $('#stepTitle').textContent=n+' / '+rows.length+'　'+r.a+' → '+r.b+'　'+r.cut+' mm'
    const previous=pins
    try{
     pins=pinPositions(project,'bb')
     const art=(project.breadboard?bbArt:'')+parts.map(p=>paintPart(p,'bb',true)).join('')+
      '<g opacity=".35">'+project.wires.slice(0,n-1).map(w=>paintWire(w,'bb',true)).join('')+'</g>'+paintWire(project.wires[n-1],'bb',true)
     picture='<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[l,t-28,w,h+28].join(' ')+'">'+defs+label(l+w/2,t-9,$('#stepTitle').textContent,14)+art+'</svg>'
     $('#stepArt').innerHTML=picture
    }finally{pins=previous}
   }
   on('step',drawStep,'oninput');on('stepSvg',()=>report('assembly-'+val('step'),picture));drawStep()
  }
  on('makeList',calculate);calculate()
 }
 function pcb(){
  if(project.eda)throw Error('板图分析仅支持内置封装，外部几何请在源软件复核。')
  const b=project.board
  body.innerHTML=bar(input('bw','板宽 mm',num(b.w*.254,6)),input('bh','板高 mm',num(b.h*.254,6)),btn('previewBoard','预演板框'),btn('resizeBoard','应用尺寸'))+
   '<div id="boardResult"></div>'+bar(select('partRot','旋转预演',parts.map(p=>p.id),selected),'<b id="turnCost"></b>')+
   bar(btn('probeCsv','夹具孔位 CSV'),btn('repair','维修定位图 SVG'),btn('orient','旋转坐标表 CSV'))+'<div id="repairMap"></div>'
  const live=E.board(computed)
  const map=(title,arr,chart)=>{
   const max=Math.max(1,...arr)
   return '<section><b>'+title+'</b><div class="'+(chart?'hist':'thermal')+'">'+arr.map((n,i)=>'<span title="分区 '+(i+1)+'" style="'+(chart?'background:linear-gradient(to top,#8bc3ff '+num(100*n/max)+'%,#eff5fc 0)':'background:hsl('+(210-200*n/max)+' 78% 82%)')+'">'+(chart?n:num(n,1))+'</span>').join('')+'</div></section>'
  }
  function preview(){
   $('#resizeBoard').disabled=true
   const result=E.board(computed,Number(val('bw')),Number(val('bh')))
   $('#boardResult').innerHTML='<p>保持左上角不变。净距不足 0.25 mm 的焊盘或折点 '+result.outside.length+' 处。图表按从左到右、从上到下的 4 × 4 分区统计，折线按长度采样。</p>'+
    '<div class="boardCharts">'+map('焊盘分区数量',result.zones,true)+map('布线拥塞 · 区内累计线长 mm',result.traffic,false)+'</div>'+
    (result.outside.length?plain([['位号或导线','最小净距 mm'],...result.outside.map(([i,n])=>[i,num(n)])]):'')
   $('#resizeBoard').disabled=!!result.outside.length
  }
  on('previewBoard',preview);on('bw',preview,'oninput');on('bh',preview,'oninput');preview()
  on('resizeBoard',()=>{preview();if($('#resizeBoard').disabled)return
   commit(()=>{b.w=Number(val('bw'))/.254;b.h=Number(val('bh'))/.254;fit()});pcb()
  })
  const cost=()=>{const [a,c]=E.rotation(computed,val('partRot'));$('#turnCost').textContent='相连端点直线合计　'+num(a)+' → '+num(c)+' mm（顺时针 90°）'}
  on('partRot',cost,'onchange');if(parts.length)cost()
  on('probeCsv',()=>csv('fixture',[['Pin','Net','X_mm','Y_mm','Edge_mm'],...live.pads.map(p=>[p.id,analysis.pinNet[p.id],...p.xy.map(n=>num(n,6)),num(p.edge,4)])]))
  on('orient',()=>csv('rotation',[['Ref','CW_deg','CCW_deg','X_mm','Y_mm'],...parts.map(p=>[p.id,(p.pcb.r%360+360)%360,(-p.pcb.r%360+360)%360,num((p.pcb.x-b.x)*.254,6),num((b.y+b.h-p.pcb.y)*.254,6)])]))
  const pts=pinPositions(project,'pcb'),box=bounds('pcb')
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="280mm" height="190mm" viewBox="'+[box.l,box.t-24,box.w,box.h+24].join(' ')+'">'+
   label(box.l+box.w/2,box.t-5,project.name+'  ·  TOP  ·  mm  ·  '+num(b.w*.254)+' × '+num(b.h*.254),11)+
   rect(b.x,b.y,b.w,b.h,0,'#f7fbff','stroke="#526477"')+parts.map(p=>{
    const signs=({led:['A','K'],diode:['A','K'],battery:['+','−']})[p.type]
    return label(p.pcb.x,p.pcb.y-16,p.id,9,'#14304a')+p.pins.map((_,i)=>{
     const a=pts[p.id+':'+i]
     return dot(a.x,a.y,3.4,signs&&i===0?'#c64629':'#235478')+label(a.x,a.y+2,signs?.[i]||String(i+1),5,'#fff')
    }).join('')
   }).join('')+'</svg>'
  $('#repairMap').innerHTML='<p>当前板框 · 顶视图 · 红色标示 LED / 二极管阳极或电源正极。图中脚序从 1 起，夹具表使用工程内部从 0 起的引脚键。打印前核对实物。</p>'+svg
  on('repair',()=>report('service-top',svg))
 }
 function simulation(){
  const vars=parts.filter(p=>['battery','resistor'].includes(p.type)&&p.value>0).map(p=>p.id)
  const target=Object.keys(analysis.readings).filter(k=>Number.isFinite(analysis.readings[k].current))
  if(vars.length<2||!target.length||!analysis.ok)throw Error('请先建立包含两个正值电阻或电源、且可以求解的直流电路。')
  body.innerHTML=bar(select('vx','横轴',vars,vars[0]),select('vy','纵轴',vars,vars[1]),select('sense','测量电流',target,parts.find(p=>p.type==='led')?.id),input('tol','公差 ± %',5),input('seed','随机种子',42),btn('solveBatch','扫描 177 点'))+
    '<div id="simData"></div>'
  function solve(){
   $('#simData').innerHTML=''
   const x=val('vx'),y=val('vy'),z=val('sense')
   const r=E.experiment(computed,x,y,z,Number(val('tol')),Number(val('seed')))
   const lo=Math.min(...r.grid.flat()),hi=Math.max(...r.grid.flat())
   const head=[y+' / '+x,...r.x.map(fmt)]
   const matrix=r.grid.map((row,i)=>[fmt(r.y[i]),...row.map(v=>'<span class="heat" style="background:hsl('+num(214-198*(v-lo)/(hi-lo||1))+' 75% 83%)">'+fmt(v)+'</span>')])
   $('#simData').innerHTML='<p>直流工作点 · 电源 V，电阻 Ω，'+esc(z)+' 电流 mA。蓝色为低值，橙色为高值。</p>'+table(head,matrix)+
    '<p>独立均匀公差 · 蒙特卡洛 128 次 · P5 / P50 / P95（mA）</p><strong>'+r.quantiles.map(fmt).join('　/　')+'</strong>'+bar(btn('gridCsv','热图 CSV'),btn('sampleCsv','随机样本 CSV'))
   on('gridCsv',()=>csv('sweep-'+z,[[y+' / '+x,...r.x],...r.grid.map((a,i)=>[r.y[i],...a])]))
   on('sampleCsv',()=>csv('samples-'+z,[[x,y,z+' mA'],...r.samples]))
  }
  body.oninput=()=>{$('#simData').innerHTML=''}
  on('solveBatch',solve);solve()
 }
function tests(){
  const nets=E.plan(computed,analysis),old=project.workshop?.inspection||{}
  if(!nets.length)throw Error('当前工程无可检查的网络')
  const states=['未测','通过','断路','短路','待复核']
  body.innerHTML=bar(input('meter','仪器编号',old.meter||''),input('cal','校准记录 / 日期',old.cal||''),btn('keepTest','记录到工程'),btn('sheet','通断表 CSV'))+
   '<p>断电并确认储能已释放后再测通断。每组从首脚逐一测至其他脚。单脚网络仅记录探针。测量记录按引脚集合匹配，网络连接改变后须重测。</p><strong id="coverage"></strong>'+
   table(['网络','指定探针','断电通断检查','实测 V','巡检结果','现场备注'],nets.map((n,i)=>{
    const rec=old.records?.[n.key]||{}
    return [esc(n.net),select('probe'+i,'',['未指定',...n.pins],rec.probe),
     n.pairs.map(a=>a.map(esc).join(' ↔ ')).join('<br>')||'单脚',
     input('volts'+i,'',rec.volts??''),select('result'+i,'',states,rec.result),input('note'+i,'',rec.note||'')]
   }))+'<p>网络覆盖率按已指定探针计算。记录到工程后启动仿真，可在检查器查看固定网络电压。巡检结果由操作者填写，保存工程后可随 .tgarden 文件传回桌面。</p>'
  const read=()=>nets.map((n,i)=>({probe:val('probe'+i),volts:val('volts'+i),result:val('result'+i),note:val('note'+i)}))
  function update(){
   const rows=read(),count=rows.filter(r=>r.probe!=='未指定').length
   $('#coverage').textContent='探针覆盖 '+count+' / '+nets.length+' · '+num(100*count/nets.length,1)+'%　已巡检 '+rows.filter(r=>r.result!=='未测').length+' 组'
  }
  body.onchange=update;update()
  on('keepTest',()=>{
   const rows=read()
   if(rows.some(r=>r.volts&&!Number.isFinite(Number(r.volts))))throw Error('实测电压请填写数字')
   const meter=val('meter'),cal=val('cal')
   if(cal&&!meter)throw Error('请填写校准记录对应的仪器编号')
   persist('inspection',{meter,cal,date:new Date().toISOString(),records:Object.fromEntries(nets.map((n,i)=>[n.key,rows[i]]))})
  })
  on('sheet',()=>{
   const data=read()
   return csv('continuity',[['网络','引脚 A','引脚 B','探针','实测 V','组结果','备注','仪器','校准'],...nets.flatMap((n,i)=>
    (n.pairs.length?n.pairs:[[n.pins[0],'']]).map(pair=>[n.net,...pair,data[i].probe,data[i].volts,data[i].result,data[i].note,val('meter'),val('cal')]))])
  })
 }
 function supply(){
  const previous=project.workshop?.supply||{}
  const rows=bomRows().slice(1).map(([refs,,name,value,moduleId,color])=>{
   const ids=refs.split(', '),key=JSON.stringify([name,value,moduleId,color])
   return {ids,key,name,value,color,old:previous.entries?.[key]||{}}
  })
  if(!rows.length)throw Error('物料清单为空')
  body.innerHTML=bar(input('sets','生产套数',previous.count||1),input('variant','装配版本',previous.variant||'A'),btn('quote','计算采购'),btn('storeQuote','记录到工程'))+
   '<p>取消勾选位号可设为不装配（DNP）。输入同一币种的阶梯含税单价，例如 1:0.25,100:0.16。按整包和阶梯总价择低，不计运费。</p>'+
   table(['物料','装配位号','库存','包装量','供应商','阶梯价'],rows.map(({ids,name,value,color,old},i)=>[
    esc(name)+'<br>'+esc(value)+' '+esc(color),ids.map(id=>'<label><input type="checkbox" id="fit-'+id+'" '+(Array.isArray(old.skip)&&old.skip.includes(id)?'':'checked')+'>'+esc(id)+'</label>').join(''),
    input('stock'+i,'',old.stock??0),input('pack'+i,'',old.pack??1),input('vendor'+i,'',old.vendor||''),input('price'+i,'',old.tiers||'')]))+'<div id="orders"></div>'
  function calculate(){
   const count=Number(val('sets')),variant=val('variant')
   const items=rows.map(({ids,name,value,color,key},i)=>({ids,key,name,value,color,stock:Number(val('stock'+i)),pack:Number(val('pack'+i)),vendor:val('vendor'+i)||'待指定',tiers:val('price'+i),skip:ids.filter(id=>!document.getElementById('fit-'+id).checked)}))
   const orders=E.procure(items,count)
   const header=['供应商','物料','规格','颜色','装配','DNP','需求','缺料','采购','结余','金额','阶梯比较']
   const data=orders.map(o=>[o.vendor,o.name,o.value,o.color,o.ids.filter(id=>!o.skip.includes(id)).join(' '),o.skip.join(' '),o.needed,o.shortage,o.order.qty,o.remaining,o.order.total===null?'未报价':num(o.order.total,4),o.offers.map(a=>a.qty+' × '+a.price).join(' / ')])
   $('#orders').innerHTML='<p>已报价合计 '+num(orders.reduce((n,o)=>n+(o.order.total||0),0))+' · 未报价 '+orders.filter(o=>o.order.total===null).length+' 项</p>'+plain([header,...data])+bar(btn('allOrders','装配与备料 CSV'),btn('split','按供应商拆单 ZIP'))
   on('allOrders',()=>csv('materials',[['版本',...header],...data.map(r=>[variant,...r])]))
   on('split',async()=>{
    const suppliers=[...new Set(data.filter(r=>r[8]>0).map(r=>r[0]))]
    if(!suppliers.length)throw Error('库存充足，无需采购')
    const files=Object.fromEntries(suppliers.map((s,i)=>['order-'+(i+1)+'.csv',csvText([header,...data.filter(r=>r[0]===s&&r[8]>0)])]))
    await saveFile('orders.zip',await Fritzing.zip(files))
   })
   return {count,variant,entries:Object.fromEntries(items.map(o=>[o.key,o]))}
  }
  body.oninput=()=>{$('#orders').innerHTML=''}
  on('storeQuote',()=>persist('supply',calculate()));on('quote',calculate);calculate()
 }
 function audit(){
  const review=E.review(project)
  body.innerHTML='<p>直流求解 '+(review.solved?'完成':'失败')+' · '+review.nets+' 个网络 · '+review.findings.length+' 条提示。覆盖模型、PCB 规则与未布线连接。</p>'+
   plain([['级别','对象','详情'],...review.findings.map(f=>[f.level,f.id||'—',f.message])])+
   bar(btn('fixPcb','生成 PCB 修复候选'),btn('roundtrip','FZZ 转换前后比对'),btn('saveReview','审查 JSON'))+
   '<div id="fixDetails"></div><p>在内存中导出并重新解析 FZZ，按位号、零基引脚号与网络成员集合比较。仅核对连通性，不验证图形、器件参数与仿真模型。</p><div id="netDiff"></div>'
  if(Array.isArray(project.importIssues)&&project.importIssues.length)body.insertAdjacentHTML('afterbegin','<details><summary>SPICE 隔离条目 · 不参与计算</summary>'+plain([['合并续行后的行号','原因'],...project.importIssues.slice(0,500).map(i=>[i?.line,i?.reason])])+'</details>')
  let diff
  on('fixPcb',()=>{
   const {before,after,moved,improved,copy}=E.repair(project)
   const rows=[['PCB 规则提示',before.checks,after.checks],['未布线',before.unconnected,after.unconnected],['板宽 mm',num(before.width),num(after.width)],['板高 mm',num(before.height),num(after.height)]]
   $('#fixDetails').innerHTML=plain([['项目','原图','重排并布线后'],...rows])+'<p>网络成员一致。移动 '+moved.length+' 个对象 · '+esc(moved.slice(0,40).join(', '))+'。将替换当前板框和走线，仍需复核封装与板厂规则。</p>'+(improved?btn('commitPcb','应用候选 · 可撤销'):'无明确改善，保留原图。')
   if(improved)on('commitPcb',()=>{
    commit(()=>{project=copy})
    $('#modal').close();changeView('pcb')
   })
  })
  on('roundtrip',async()=>{
   const out=$('#netDiff')
   out.textContent='正在重读 FZZ…'
   const blob=await Fritzing.write(project)
   const converted=await Fritzing.read(new File([blob],'roundtrip.fzz'))
   converted.project.breadboard=false
   const q=conductive(converted.project)
   const next=Engine.analyze({...q,parts:q.parts.filter(p=>p.type!=='note')})
   diff=E.compare(analysis,next)
   out.innerHTML='<strong>'+(diff.equivalent?'网络等价':'网络成员存在差异')+' · 一致 '+diff.matched+' 组</strong>'+plain([['变化','引脚集合'],...diff.removed.map(s=>['原有',s]),...diff.added.map(s=>['转换后',s])])
  })
  $('#netDiff').insertAdjacentHTML('afterend','<h3>实测通断分组</h3><p>按实测结果每行输入一组相通的引脚，用空格分隔。须列出全部引脚且不重复，内部编号从 0 开始。</p><textarea id="observed" rows="4" placeholder="BT1:0 R1:0"></textarea>'+btn('compareObserved','与设计网表比对')+'<div id="observedDiff"></div>')
  on('compareObserved',()=>{
   $('#observedDiff').innerHTML=''
   const groups=val('observed').split(/\r?\n/).filter(s=>s.trim()).map(s=>({pins:s.trim().split(/[\s,，]+/)}))
   const ids=groups.flatMap(g=>g.pins)
   if(new Set(ids).size!==ids.length||ids.length!==Object.keys(analysis.pinNet).length||ids.some(s=>!Object.hasOwn(analysis.pinNet,s)))throw Error('引脚缺失、重复或未知')
   const r=E.compare(analysis,{nets:groups})
   $('#observedDiff').innerHTML='<strong>'+(r.equivalent?'实测与设计一致':'实测与设计不一致')+'</strong>'+plain([['来源','差异引脚组'],...r.removed.map(s=>['设计',s]),...r.added.map(s=>['实测',s])])
  })
  on('saveReview',()=>saveFile('review.json',new Blob([JSON.stringify({review,diff},null,2)],{type:'application/json'})))
 }
function bench(){
  const names=['黑','棕','红','橙','黄','绿','蓝','紫','灰','白','金','银']
  const readings=parts.filter(p=>Number.isFinite(analysis.readings[p.id]?.power))
  body.innerHTML='<h3>色环电阻 · 手动录入</h3>'+bar(select('nBands','色环数',['4','5'],'4'),input('ohm','实测 Ω',''),btn('decode','交叉核对'))+
   '<div class="bar" id="stripes"></div><div id="matches"></div><hr><h3>直流功率余量</h3><p>按器件实际规格输入允许功率（mW）。仅比较当前工作点的功率绝对值，不含脉冲、温升和降额。</p>'+
   bar(btn('rankPower','按余量排序'),btn('savePower','记录额定值'))+
   '<div id="margins"></div>'+table(['位号','当前 mW','允许 mW'],readings.map((p,i)=>[p.id,num(Math.abs(analysis.readings[p.id].power)*1000,4),input('limit'+i,'',project.workshop?.limits?.[p.id]??'')]))
  const decode=()=>{
   const colors=Array.from($('#stripes').querySelectorAll('select'),s=>s.selectedIndex)
   const rows=bandCandidates(colors),m=val('ohm')
   $('#matches').innerHTML=''
   if(m&&(!Number.isFinite(+m)||+m<0))throw Error('实测值须为非负数')
   if(!rows.length)throw Error('未得到有效读法，请检查色环和公差环')
   $('#matches').innerHTML=plain([['方向','阻值 Ω','公差','实测核对'],...rows.map(r=>[r.direction,fmt(r.ohms),r.tol+'%',m?(Math.abs(+m-r.ohms)<=r.ohms*r.tol/100+1e-10?'范围内':'超差'):'待测'])])
  }
  const stripes=()=>{
   const defaults=val('nBands')==='4'?[1,0,2,10]:[1,0,0,1,1]
   $('#stripes').innerHTML=defaults.map((n,i)=>select('ring'+i,'环 '+(i+1),names,names[n])).join('')
   decode()
  }
  on('nBands',stripes,'onchange');on('decode',decode)
  body.oninput=e=>{
   if(e.target.id.startsWith('limit'))$('#margins').innerHTML=''
   else $('#matches').innerHTML=''
  }
  function rank(){
   const limits={},rows=[]
   readings.forEach((p,i)=>{
    const s=val('limit'+i);if(!s)return
    if(!Number.isFinite(+s)||+s<=0)throw Error('额定功率须为正数')
    limits[p.id]=+s
    rows.push([p.id,100*(1-Math.abs(analysis.readings[p.id].power)*1000/+s)])
   })
   $('#margins').innerHTML=plain([['位号','剩余 %','状态'],...rows.sort((a,b)=>a[1]-b[1]).map(([k,v])=>[k,num(v),v<0?'超限':'范围内'])])
   return limits
  }
  on('rankPower',rank);on('savePower',()=>persist('limits',rank()))
  stripes()
 }

 function page(i){
  body.innerHTML='';body.oninput=body.onchange=null
  $('#deskTabs').querySelectorAll('button').forEach((b,j)=>b.classList.toggle('active',i===j))
  ;[proto,pcb,simulation,tests,supply,audit,bench][i]()
  if([2,3,5,6].includes(i)&&analysis.unmodeled.length)body.insertAdjacentHTML('afterbegin','<div class="partialModel">部分模型 · 以下器件按开路处理，读数仅代表简化电路。'+esc(analysis.unmodeled.slice(0,24).join(', '))+'</div>')
 }
 $('#deskTabs').onclick=safe(e=>{if(e.target.dataset.page!==undefined)page(Number(e.target.dataset.page))})
 safe(()=>page(view==='pcb'?1:0))()
}
