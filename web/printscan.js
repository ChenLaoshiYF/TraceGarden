// Offline PDF extraction and geometry checks for upright printed symbols.
// Keep component evidence separate from electrical endpoints and placement.
const Inventory41=(()=>{
 const ref=/^(?:DL|PC|SJ|SIM|PB|M|R|RP|RN|C|D|L|FB|Q|T|TR|IC|U|J|JP|X|Y|F|SW|S|LED|Z|TVS|TP|CN|BZ|RV|K|P)[1-9]\d{0,3}$/
 const models=/\b(?:MSPM\w{3,18}|UCC\d{3,7}\w*|INA\d{2,5}[A-Z0-9]*|TMCS\d{3,5}[A-Z0-9]*|(?:TPS|LM|OPA|TLV|DRV|ADS|SN|ATMEGA|STM32|ESP32)\d{2,6}[A-Z0-9-]*)\b/gi
 async function scan(file){
  const rows=[],failed=[]
  let pages=1,catalog=false
  for(let page=1;page<=Math.min(16,pages);page++){
   try{
    const a=await PrintScan.extract(file,page)
    pages=a.pages
    const words=Eagle34.inventory(a.vector),freq=new Map()
    for(const w of words){const id=w.s.trim().toUpperCase();freq.set(id,1+(freq.get(id)||0))}
    if(page===1)catalog=/orderables/i.test(a.text)&&/description|package|pin/i.test(a.text)
    const seen=new Map()
    for(const w of words){
     const s=w.s.trim(),id=s.toUpperCase()
     const add=(type,value)=>{
      const key=type+':'+value
      if(seen.has(key)){seen.get(key).hits++;return}
      const item={page,type,value,hits:1,x:w.x,y:w.y,source:w.stroke32?'笔画':'文本'}
      rows.push(item);seen.set(key,item)
     }
     if(!catalog){
      // Keep drawing sections, repeated net labels and assembly references distinct.
      const segment=id.match(/^((?:RN|RP|RA|Q|IC|U)\d+)[A-H]$/)
      const named=/^(?:TP_[A-Z0-9_]+|ICSP\d*|RESET-EN|[A-Z]{2,4}-\d{1,2})$/
      if(a.vector.paths.length>80){
       if(segment&&(/^R/.test(id)||words.some(t=>t.s.trim().toUpperCase()===segment[1]+'B')))add('位号待核',segment[1])
       else if(ref.test(id)||named.test(id)){
        const vicinity=()=>words.filter(t=>t!==w&&Math.hypot(t.x-w.x,t.y-w.y)<w.h*7).map(t=>t.s.trim().toUpperCase())
        const nearby=/^(?:[DSTFLM]|P[BC]|[A-Z]+-)\d+$/.test(id)?vicinity():[]
        const has=rx=>nearby.some(x=>rx.test(x))
        const supplyPart=has(/^(?:MF-?[FM]?SMF|PRTR|M[1-9]$|BLM|MH2029|\d+U?H$|PTC|PMEG|CD1206|PESD|FDN\d|PMV\d|BAT54|1N\d)/)
        const pinCluster=has(/^(?:D\d+[~*\/-]|D\d+\/|IO\d|[GS]\d$|P[BCD]\d+$|[?Q]\d+[AB]$)/)
        // Mixed-case vertical legal text can decode as an isolated switch.
        const marginNoise=w.stroke32&&/^S\d+$/.test(id)&&
         (w.x>a.vector.width*.9||w.y>a.vector.height*.9)&&!has(/SWITCH|BUTTON|PUSH|TACT|SPST|SPDT/)
        const header=/^P[ABCD]\d+$/.test(id)&&has(/MOSI|MISO|SCK|SCL|SDA|UART/)
        const port=marginNoise||header||/^P\d/.test(id)||(/^[A-Z]+-\d+$/.test(id)&&has(/MHZ|MH\?|PF$/))||w.ink==='#008000'||w.ink==='#808000'||
         (/^P[BC]\d+$/.test(id)&&(+id.slice(2)>2||freq.get(id)>1&&pinCluster))||
         (/^S\d+$/.test(id)&&(pinCluster||freq.get(id)>1||has(/\?/)))||
         (/^D\d+$/.test(id)&&pinCluster&&!supplyPart)||
         (/^M\d+$/.test(id)&&has(/^D\d+$/))||
         (/^L\d+$/.test(id)&&!supplyPart&&has(/^(?:RN\d+[A-D]|PAS \d)/))
        const shared=/^[DTFL]\d+$/.test(id)&&freq.get(id)>1&&!supplyPart
        add(marginNoise?'边注待查':port?'端口或插座待核':shared?'重名引脚或位号':'位号待核',id)
       }else if(/^(?:BATT[+-]|D\d*[+-]|GND|GROUND|RESET|L|ON|TX|RX|RST|ESCL|ESDA|EWK|VUSB|VSUB|USB_ID|SWCLK|SWDIO|BOOT0|TXD|RXD|PGND|GPIO\d+)$/.test(id))add('信号或同名器件',id)
      }
      if(!a.vector.stroke32){
       if(/^(?:Fuse|Shunt|Mosfet|OptoCoupler|LED|Battery|Charger|AC-DC|Flyback|control IC)$/i.test(s))add('框图功能标注',s)
       if(id==='R'){
        const sub=words.find(t=>/^(?:SHUNT|PULL-UP)$/i.test(t.s)&&t.x>w.x&&t.x-w.x<28&&Math.abs(t.y-w.y)<5)
        if(sub)add('符号标注','R'+sub.s.toUpperCase())
       }
       if(/(?:current path of|voltage of)\s+S\d+\b/i.test(s))add('图注位号',s.match(/\bS\d+\b/i)[0])
      }
     }
     if(catalog&&/^[A-Z][A-Z0-9-]{5,30}$/.test(s)&&/\d{3}/.test(s))add('订货号',s)
     else if(!catalog)for(const m of s.matchAll(models))if(!/^SN74$/i.test(m[0]))add('文中型号',m[0])
    }
   }catch{failed.push(page)}
  }
  return {rows,failed,pages,catalog,truncated:pages>16}
 }
 function reconcile(rows,q){
  const refNets=new Map(),ids=new Set()
  for(const p of q.parts){
   const e=p.eda
   if(!e?.ref||!e.numbers||!e.nets)continue
   for(const [i,n] of e.nets.entries()){
    if(!n||n.startsWith('NC41_'))continue
    const k=e.ref+'\0'+e.numbers[i]
    if(ids.has(k))throw Error('板图有重复焊盘编号，需核对 '+e.ref)
    ids.add(k)
    if(!refNets.has(e.ref))refNets.set(e.ref,[])
    refNets.get(e.ref).push([e.numbers[i],n])
   }
  }
  if(!refNets.size)throw Error('没有可核对的板图接点')
  const by=new Map()
  for(const r of rows)if(['位号待核','重名引脚或位号','信号或同名器件','端口或插座待核'].includes(r.type)){
   if(!by.has(r.value))by.set(r.value,[])
   by.get(r.value).push(r)
  }
  const list=[]
  for(const [id,pins]of refNets){
   const evidence=by.get(id)||[]
   const kind=evidence.some(r=>r.type==='位号待核')?'位号同名':evidence.length?'信号重名待查':'仅板图'
   list.push({id,kind,pins,pages:evidence.map(r=>r.page)})
  }
  for(const [id,ev]of by)if(!refNets.has(id)&&ev.some(r=>r.type==='位号待核'||r.type==='重名引脚或位号'))list.push({id,kind:'板图未对应',pins:[],pages:ev.map(r=>r.page)})
  return list
 }
 async function pair(file,rows,back){
  const {project:q,warnings}=await Formats.read(file)
  validate(q)
  const list=reconcile(rows,q)
  const refs=list.filter(r=>r.pins.length),same=list.filter(r=>r.kind==='位号同名').length
  modal('板图与 PDF 对照','<div class="instrument"><button id="back42">返回清单</button> <button id="export42">导出逐脚对照</button> <button id="copy42">另存板图工程</button><p>'+esc(file.name)+' · '+refs.length+' 个有网络位号，'+same+' 个与候选同名。请核对板号和修订。网络取自板图，不将未对应项写入线路。</p><p>'+esc(warnings.join(' · '))+'</p><div style="max-height:50vh;overflow:auto"><table><thead><tr><th>位号</th><th>依据</th><th>PDF 页</th><th>板图接点</th></tr></thead><tbody>'+list.map(t=>'<tr>'+[t.id,t.kind,t.pages.join(', '),t.pins.length].map(x=>'<td style="padding:3px 10px">'+esc(String(x))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></div>')
  $('#back42').onclick=()=>back().catch(failure)
  $('#copy42').onclick=()=>saveFile('board-reference.tgarden',new Blob([JSON.stringify(q)],{type:'application/json'})).catch(failure)
  $('#export42').onclick=()=>{
   const lines=list.flatMap(t=>(t.pins.length?t.pins:[['','']]).map(p=>[t.id,t.kind,t.pages.join(' '),...p].map(v=>/^[=+@-]/.test(v)?"'"+v:v)))
   saveFile('board-contacts.csv',new Blob(['\uFEFF',csvText([['位号','依据','页','焊盘','板图网络'],...lines])],{type:'text/csv'})).catch(failure)
  }
 }
 async function open(file,back){
  const {rows,failed,pages,catalog,truncated}=await scan(file)
  const header=['页','类别','原图标识','出现次数','来源','X pt','Y pt']
  const lines=rows.map(r=>[r.page,r.type,r.value,r.hits,r.source,r.x.toFixed(2),r.y.toFixed(2)])
  modal('跨页器件清单 · '+rows.length+' 条证据','<div class="instrument"><button id="return41">返回识图</button> <button id="csv41">导出 CSV</button> <button id="cad42">对照原厂板图</button><input id="brd42" type="file" hidden accept=".brd,.net,.kicad_pcb"><p>'+
   (catalog?'订货目录，不含可直接排板的电路。':'位号可能与信号名重合，文中型号可能只是备选。同页同名合并显示，出现次数不代表用量。')+
   ' 未确认脚序与网络，不参与自动接线。'+(failed.length?' 未读页 '+failed.join('、'):'')+(truncated?' 仅检查前 16 页，共 '+pages+' 页。':'')+'</p><div id="source41">点击位号查看原图</div><canvas id="detail41" width="540" height="134" hidden style="max-width:100%"></canvas><div style="overflow:auto;max-height:42vh"><table><thead><tr>'+header.map(k=>'<th>'+k+'</th>').join('')+'</tr></thead><tbody>'+lines.map((l,i)=>'<tr>'+l.map((k,j)=>'<td style="padding:4px 12px">'+(j===2?'<button data-pin41="'+i+'">'+esc(String(k))+'</button>':esc(String(k)))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></div>')
  let revision=0,cache
  for(const button of document.querySelectorAll('#content [data-pin41]'))button.onclick=async()=>{
   const row=rows[Number(button.dataset.pin41)],canvas=$('#detail41'),ticket=++revision
   try{
    if(cache?.page!==row.page){
     const page=await PrintScan.extract(file,row.page)
     if(ticket!==revision||!canvas.isConnected)return
     cache={page:row.page,image:page.full,w:page.vector.width,h:page.vector.height}
    }
    const x=row.x*cache.image.width/cache.w,y=row.y*cache.image.height/cache.h
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(cache.image,Math.round(canvas.width/2-2*x),Math.round(canvas.height/2-2*y),cache.image.width*2,cache.image.height*2)
    ctx.strokeStyle='#c14018';ctx.lineWidth=2
    ctx.beginPath();ctx.arc(canvas.width/2,canvas.height/2,23,0,Math.PI*2);ctx.stroke()
    canvas.hidden=false
    $('#source41').textContent='第 '+row.page+' 页 · '+row.value+' · 首个证据位置'
   }catch(e){if(ticket===revision&&canvas.isConnected)failure(e)}
  }
  $('#cad42').hidden=catalog
  $('#cad42').onclick=()=>$('#brd42').click()
  $('#brd42').onchange=e=>{const f=e.target.files[0];if(f)pair(f,rows,()=>open(file,back)).catch(failure)}
  $('#return41').onclick=()=>back().catch(failure)
  $('#csv41').onclick=()=>saveFile('PDF-evidence.csv',new Blob(['\uFEFF',csvText([header,...lines])],{type:'text/csv;charset=utf-8'})).catch(failure)
 }
 return {scan,open,reconcile,pair}
})()

const PrintScan=(()=>{
 let modules
 async function extract(file,num=1){
  if(!modules)modules=PDF_MODULES.map(s=>URL.createObjectURL(new Blob([Uint8Array.from(atob(s),x=>x.charCodeAt(0))],{type:'text/javascript'})))
  const pdf=await import(modules[0])
  pdf.GlobalWorkerOptions.workerSrc=modules[1]
  const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useWasm:false,maxImageSize:16000000})
  try{
   const doc=await task.promise,page=await doc.getPage(num),view=page.getViewport({scale:1})
   const c=document.createElement('canvas'),ctx=c.getContext('2d')
   const viewport=page.getViewport({scale:1500/Math.max(view.width,view.height)})
   c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height)
   await page.render({canvasContext:ctx,viewport}).promise
   const content=await page.getTextContent(),text=content.items.map(a=>a.str).join('').replace(/\s/g,'')
   const ops=await page.getOperatorList(),images=[]
   for(let i=0;i<ops.fnArray.length;i++)if(ops.fnArray[i]===pdf.OPS.paintImageXObject){
    const [key,w,h]=ops.argsArray[i]
    if(w<130||h<130||Math.max(w,h)>1800)continue
    const objects=key.startsWith('g_')?page.commonObjs:page.objs
    const img=objects.has(key)?objects.get(key):await new Promise(resolve=>{
     const timer=setTimeout(()=>resolve(null),1000)
     objects.get(key,value=>{clearTimeout(timer);resolve(value)})
    })
    if(!img?.bitmap&&!img?.data)continue
    const a=document.createElement('canvas');a.width=w;a.height=h
    const g=a.getContext('2d');g.fillStyle='white';g.fillRect(0,0,w,h)
    if(img.bitmap)g.drawImage(img.bitmap,0,0)
    else if(img.data.length===w*h*3||img.data.length===w*h*4){
     const d=g.createImageData(w,h),n=img.data.length/(w*h)
     for(let j=0;j<w*h;j++)d.data.set([img.data[j*n],img.data[j*n+1],img.data[j*n+2],255],4*j)
     g.putImageData(d,0,0)
    }else continue
    images.push(a)
    if(images.length===4)break
   }
   return {c:images.sort((a,b)=>b.width*b.height-a.width*a.height)[0]||c,text,pages:doc.numPages,hasBitmap:ops.fnArray.some(k=>[pdf.OPS.paintImageXObject,pdf.OPS.paintInlineImageXObject,pdf.OPS.paintImageMaskXObject,pdf.OPS.paintImageXObjectRepeat].includes(k)),full:c,vector:Eagle34.capture(Vector18.capture(page,content,ops,pdf.OPS))}
  }finally{await task.destroy()}
 }
 function assignments(text){
  const rows=[]
  const save=(ref,n,u)=>{const v=Number(n)*({'':1,k:1000,M:1e6}[u]);if(Number.isFinite(v)&&v>0)rows.push([ref,v])}
  for(const m of text.matchAll(/(R\d+)\s*=\s*(\d+(?:\.\d+)?)\s*([kM]?)\s*[ΩΩ]/g))save(m[1],m[2],m[3])
  const compact=text.replace(/\s/g,'')
  for(const m of compact.matchAll(/(?:choo?se|select)both(R\d+)and(R\d+)(?:as|tobe)(\d+(?:\.\d+)?)([kM]?)[ΩΩ]/gi)){
   if(m[4]==='m')continue
   for(const r of [m[1],m[2]])save(r.toUpperCase(),m[3],m[4].replace('K','k'))
  }
  for(const m of compact.matchAll(/(R\d+)(?:canbe|is)calculatedtoequal(\d+(?:\.\d+)?)([kM]?)[ΩΩ]/g))save(m[1],m[2],m[3])
  for(const m of compact.matchAll(/(R\d+)is(\d+(?:\.\d+)?)[×*](\d+(?:\.\d+)?)([kM]?)[ΩΩ]=(\d+(?:\.\d+)?)([kM]?)[ΩΩ]/g)){
   const units={'':1,k:1000,M:1e6}
   if(Math.abs(+m[2]*+m[3]*units[m[4]]-m[5]*units[m[6]])<1e-6)save(m[1],m[5],m[6])
  }
  return rows
 }
 function regulatorValues(vector,diagram){
  const words=vector.words,targets=new Map(),values=[]
  for(const w of diagram.words){
   const m=w.s.match(/^V(POS|NEG)\s+([+−–-]?\d+(?:\.\d+)?)\s*V$/i)
   if(m)targets.set(m[1].toUpperCase()[0],Number(m[2].replace(/[−–]/g,'-')))
  }
  if(targets.size!==2)return values
  for(const header of words.filter(w=>/^Desired Output$/i.test(w.s))){
   const r1=words.find(w=>w.s==='R1'&&w.x>header.x&&Math.abs(w.y-header.y)<2)
   const r2=r1&&words.find(w=>w.s==='R2'&&w.x>r1.x&&Math.abs(w.y-header.y)<2)
   if(!r2)continue
   for(const row of words.filter(w=>w.y>header.y&&w.y-header.y<header.h*6&&Math.abs(w.x-header.x)<header.w/3)){
    const m=row.s.match(/^([+−–-]?\d+(?:\.\d+)?)\s*(m?)V$/)
    if(!m)continue
    const voltage=Number(m[1].replace(/[−–]/g,'-'))*(m[2]?1e-3:1)
    const rail=[...targets].find(([,v])=>Math.abs(v-voltage)<1e-8)?.[0]
    if(!rail)continue
    for(const h of [r1,r2]){
     const entry=words.find(w=>Math.abs(w.y-row.y)<2&&Math.abs(w.x-h.x)<header.w/3)
     const v=entry?.s.match(/^(\d+(?:\.\d+)?)\s*([kM]?)\s*[ΩΩ]$/)
     if(v)values.push({ref:h.s+rail,number:v[1],value:Number(v[1])*({'':1,k:1000,M:1e6}[v[2]])})
    }
   }
  }
  return values
 }
 // Split two-column panels only at explicit figure captions. Each run
 // builds an independent graph, including its own ground and supply labels.
 function panels(v){
  const captions=v.words.filter(t=>/^Fig(?:ure)?\.?\s+\d+(?:[-.]\d+)*\.(?:\s|$)/i.test(t.s))
  if(captions.length!==2)return []
  const mid=v.width/2
  if(!captions.some(t=>t.x<mid-30)||!captions.some(t=>t.x>mid+30))return []
  const panels=[]
  for(const c of captions){
   const side=x=>x>12&&x<v.width-12&&(x<mid)===(c.x<mid)
   const top=Math.max(0,...v.words.filter(t=>side(t.x)&&t.y<c.y-c.h&&t.s.length>30&&t.h>=c.h*.9).map(t=>t.y+t.h*.5))
   if(c.y-top<48)return []
   const inside=(x,y)=>side(x)&&y>top&&y<c.y-c.h*.55
   const paths=v.paths.filter(p=>[...p.lines,...p.curves].flat().every(q=>inside(...q)))
   if(paths.length<10)return []
   const a=Vector18.analyze({...v,region19:true,panel31:true,paths,words:v.words.filter(t=>inside(t.x,t.y))})
   const name=c.s.match(/^.*?\d+(?:[-.]\d+)*/)[0]
   a.warnings.unshift('按图注分离 '+name+'，未跨图合并电源、地或位号。请核对选区。')
   for(const r of a.parts)r.unverified23=true
   panels.push({name,a})
  }
  return panels.sort((a,b)=>b.a.parts.length-a.a.parts.length)
 }
 async function analyze(file,num=1){
  const page=await extract(file,num),figures=panels(page.vector)
  if(figures.length&&figures[0].a.parts.length)return {...page,a:figures[0].a,figures}
  const a=Vector18.analyze(page.vector)
  const fallback={...page,a}
  const missing=a.parts.filter(p=>p.type==='resistor'&&!p.value&&/^R\d+$/.test(p.ref))
  if(missing.length&&page.pages>1){
   const sources=new Map()
   for(let k=1;k<=Math.min(6,page.pages);k++){
    if(k===num)continue
    let pageData
    try{pageData=await extract(file,k)}catch{continue}
    const text=pageData.vector.words.map(t=>t.s).join(' ')+' '+pageData.text
    for(const [ref,value] of assignments(text)){
     if(!sources.has(ref))sources.set(ref,new Map())
     sources.get(ref).set(value,k)
    }
   }
   for(const p of missing){
    const values=sources.get(p.ref)
    if(!values)continue
    const choices=[...values].map(([v,k])=>v+' Ω（第 '+k+' 页）').join('、')
    if(values.size===1&&p.unverified23&&a.parts.filter(t=>t.ref===p.ref).length===1){
     p.value=String(values.keys().next().value)
     p.sourcePage=values.values().next().value
     a.warnings.push(p.ref+' 预填 '+choices+'，待核对同一电路和增益档位。')
     continue
    }
    a.warnings.push(p.ref+' 跨页赋值 '+choices+'。请核对增益档位与图号后填写。')
   }
  }
  if(a.parts.some(p=>p.ref==='ULDO')&&a.parts.some(p=>p.printedNumber)&&page.pages>1){
   const matches=new Map()
   for(let k=1;k<=Math.min(6,page.pages);k++){
    if(k===num)continue
    let other
    try{other=await extract(file,k)}catch{continue}
    for(const v of regulatorValues(other.vector,page.vector)){
     const r=a.parts.find(p=>p.ref===v.ref&&p.printedNumber!==undefined&&Number(p.printedNumber)===Number(v.number))
     if(!r)continue
     if(!matches.has(r.ref))matches.set(r.ref,new Map())
     matches.get(r.ref).set(v.value,k)
    }
   }
   for(const p of a.parts){
    const m=matches.get(p.ref)
    if(m?.size!==1)continue
    p.value=String(m.keys().next().value)
    p.sourcePage=m.values().next().value
    a.warnings.push(p.ref+' 阻值 '+p.value+' Ω，图中数字与第 '+p.sourcePage+' 页对应输出电压表一致。')
   }
  }
  if(page.c===page.full||a.parts.length)return fallback
  const seed=Raster20.identify(page.c)
  if(!seed?.rs.length)return fallback
  const key=r=>JSON.stringify([r.amps.map(a=>[a.dir,a.code]),r.rs.map(b=>b.vertical).sort(),r.circles.map(b=>b.kind).sort()])
  let text=page.text,match=null
  const pages=[{page,r:seed,num}]
  for(let k=1;k<=Math.min(page.pages,6);k++){
   if(k===num)continue
   let other
   try{other=await extract(file,k)}catch{continue}
   text+=' '+other.text
   const r=other.c!==other.full&&Raster20.identify(other.c)
   if(r&&key(seed)===key(r))pages.push({page:other,r,num:k})
  }
  for(const entry of pages){
   const a=Raster20.read(entry.r,text)
   if(!a)continue
   const signature=JSON.stringify(a.parts.map(p=>[p.ref,p.model,p.value,p.nets]))
   if(match&&match.signature!==signature)return fallback
   a.warnings.unshift('第 '+num+' 页 → 第 '+entry.num+' 页带值图，型号与电源按前六页文字交叉核对。')
   match={...entry.page,a,signature,raster:entry.num}
  }
  return match||fallback
 }
 // Keep the normal scan bounded. A TOC may point directly to a later
 // schematic. Ignore unrelated numeric table cells and out-of-range pages.
 function schematicPages(vector,pages){
  const hints=new Set()
  for(const t of vector.words){
   if(!/(?:schematic|circuit diagram|原理图|电路图)/i.test(t.s))continue
   const row=vector.words.filter(z=>z.x>=t.x&&Math.abs(z.y-t.y)<t.h*.45).sort((a,b)=>a.x-b.x).map(z=>z.s).join(' ')
   const match=row.match(/(?:\.{3,}|…+|·{3,})\s*(\d{1,4})\s*$/)
   if(match&&+match[1]>1&&+match[1]<=pages)hints.add(+match[1])
   if(hints.size>=5)break
  }
  return [...hints]
 }
 async function locate(file){
  const first=await analyze(file,1)
  if(first.a.parts.length)return {...first,selected:1}
  let best=null,score=0
  // Never mix endpoints across pages. Rank by connected symbols, not text volume.
  const hints=schematicPages(first.vector,first.pages)
  const scan=new Set([...hints,...Array.from({length:Math.min(first.pages-1,9)},(_,i)=>i+2)])
  let dense=0,strokes=0
  for(const k of scan){
   try{
    const page=await extract(file,k),a=Vector18.analyze(page.vector)
    if(Eagle34.detail(page.vector,k))return {...page,a,selected:k,figures:[]}
    if(hints.includes(k)&&page.vector.paths.length>Math.max(strokes,80)){
     dense=k;strokes=page.vector.paths.length
    }
    const counts=new Map()
    for(const p of a.parts)for(const n of p.nets)if(n&&!/^\?/.test(n))counts.set(n,1+(counts.get(n)||0))
    const joined=[...counts.values()].filter(n=>n>1).length
    if(a.parts.length<2||!joined)continue
    const rank=joined*3+a.parts.filter(p=>p.model||p.value).length
    if(rank>score){score=rank;best=k}
   }catch{continue}
  }
  if(!best&&dense){
   const page=await analyze(file,dense)
   page.a.warnings.unshift('按目录定位原理图，尚未提取完整网络。')
   return {...page,selected:dense}
  }
  if(!best)return {...first,selected:1}
  const result=await analyze(file,best)
  result.a.warnings.unshift('首页未定位器件，已按共用网络和标注选取第 '+best+' 页。请确认图号。')
  return {...result,selected:best}
 }
 // Only promote a selected panel to a draft. Cross-check visible chips
 // independently of the single-page detector before offering auto-placement.
 async function coverage(file,a){
  if(!a.parts.length||(!a.frame34&&a.parts.some(p=>p.unverified23))||a.missing33)return []
  let report
  try{report=await Sheets32.read(file)}
  catch{a.warnings.unshift('跨页检查未成功，需逐项核对。');for(const r of a.parts)r.unverified23=true;return []}
  const missing=[]
  for(const {page,d} of Sheets32.units33(report.pages)){
   if(d.excluded33||d.pins.length<8)continue
   const model=d.model.toUpperCase()
   if(a.parts.some(r=>r.model?.toUpperCase()===model&&r.nets.filter(Boolean).length>=d.pins.length))continue
   missing.push('P'+page.page+' '+model+' ('+d.pins.length+' 脚)')
  }
  if(missing.length||report.truncated){
   a.missing33=missing
   a.warnings.unshift('当前只识别了局部。'+(missing.length?'未覆盖 '+missing.slice(0,6).join('、')+'。':'')+(report.truncated?'其余页面未扫描。':'')+'请先看“芯片与跨页”。')
   for(const r of a.parts)r.unverified23=true
  }
  return missing
 }
 async function open(file,num){
  const {c,text,pages,full,vector,a,raster,selected,figures}=num?await analyze(file,num):await locate(file)
  num=num||selected
  let draft
  try{draft=Eagle34.fromPage(vector,num)}catch(e){a.warnings.unshift('矢量图复核 · '+e.message)}
  if(draft)return Eagle34.load(draft)
  await coverage(file,a)
  const options={text,num,pages,figures,inventory:()=>Inventory41.open(file,()=>open(file,num)),sheets:()=>Sheets32.open(file,()=>open(file,num)),go:n=>open(file,n).catch(failure)}
  if(raster)return review18(c,a,{...options,num:raster,back:()=>review17(c,options)})
  if(a.parts.length)return review18(full,a,{...options,vector,back:()=>review17(c,options)})
  review17(c,{...options,full:c!==full?()=>review17(full,options):null})
 }
 function scan(im){
  const {mask:m,w,h}=im,out=Paper.printed(im).map(b=>({...b,type:'resistor'}))
  const ink=(x,y)=>m[Math.round(x)+Math.round(y)*w]||0
  const unique=(x,y,r)=>!out.some(b=>Math.hypot(b.x+b.w/2-x,b.y+b.h/2-y)<r)
  // Additional threshold passes recover narrow gaps filled by JPEG ringing.
  if(Math.max(w,h)<1000)for(const cutoff of [186,150,215]){
   const mask=im.g.map(v=>Number(v<cutoff))
   for(const b of Paper.printed({...im,mask})){
    if(unique(b.x+b.w/2,b.y+b.h/2,Math.max(b.w,b.h)*.5))
     out.push({...b,type:'resistor'})
   }
  }
  // Horizontal base conductor ending at a vertical bar inside a circle.
  for(let y=10;y<h-10;y++)for(let i=1;i<w-1;i++){
   if(!ink(i,y))continue
   const l=i
   while(i+1<w&&ink(i+1,y))i++
   if(i-l<14)continue
   for(const dir of [1,-1]){
    const x=dir===1?i:l
    if(!ink(x,y-6)||!ink(x,y+6))continue
    for(let d=17;d<Math.min(120,i-l+24);d++){
     if(!ink(x+d*dir,y))continue
     const r=Math.round(d*.66),cx=x+dir*(d-r)
     if(cx-r<2||cx+r>=w-2||y<r+4||y+r+4>=h||!unique(cx,y,r))continue
     let fit=0
     for(let a=0;a<32;a++){
      const u=Math.cos(a*Math.PI/16),v=Math.sin(a*Math.PI/16)
      if([-1,0,1].some(k=>ink(cx+(r+k)*u,y+(r+k)*v)))fit++
     }
     if(fit<27)continue
     const arms=[-1,1].map(s=>{
      let count=0,sum=0,best=0,pin
      for(let j=1;j<r*.83;j++){
       for(let k=Math.ceil(.31*r);k<.83*r;k++)if(ink(x+j*dir,y+s*k)){count++;sum+=j}
       let n=0
       for(let k=r+2;k<=r+7;k++)n+=ink(x+j*dir,y+s*k)
       if(n>best){pin=x+j*dir;best=n}
      }
      return {count,mean:sum/count,pin,best,s}
     }).sort((a,b)=>b.count-a.count)
     const [e,c]=arms
     if(e.count<c.count*1.22||Math.min(e.best,c.best)<4)continue
     // Compare the two wings of the arrow relative to the diagonal emitter.
     let wing=0
     for(let j=Math.round(.25*r);j<=Math.round(.49*r);j++)
      for(let k=Math.round(.52*r);k<=Math.round(.94*r);k++)
       wing+=(ink(x+j*dir,y+e.s*k)-ink(x+j*dir,y-e.s*k))*(k-r*.55-j*.5)
     const type=wing>0?'pnp':'npn'
     out.push({type,x:cx-r-1,y:y-r-1,w:2*r+3,h:2*r+3,axis:'y',ports:[[e.pin,y+e.s*(r+2)],[cx-dir*(r+2),y],[c.pin,y+c.s*(r+2)]]})
     break
    }
   }
  }
  // Filled triangle taper and cathode bar. Test both orientations.
  for(const hor of [false,true]){
   const bit=(x,y)=>hor?ink(y,x):ink(x,y)
   for(let y=6;y<(hor?w:h)-6;y++)for(let x=1;x<(hor?h:w)-1;x++){
    if(!bit(x,y))continue
    const a=x
    while(x+1<(hor?h:w)&&bit(x+1,y))x++
    const n=x-a+1,u=Math.round((a+x)/2)
    if(n<10||n>80)continue
    for(const s of [1,-1]){
     const test=(f,g)=>bit(u+g*n,y+s*Math.round(n*f))
     if(!test(-.25,0)||test(-.2,.21)||!test(.24,.21)||!test(.24,-.21)||!test(.5,0)||test(.68,.32))continue
     for(let k=Math.round(n*.68);k<n*1.22;k++){
      const z=y+s*k
      if(!bit(u-n*.38,z)||!bit(u+n*.38,z)||!bit(u,z+4*s))continue
      const b=Math.min(y,z)-1,len=k+3
      if(!unique(hor?b+len/2:u,hor?u:b+len/2,n*.8))break
      out.push({type:'diode',axis:hor?'x':'y',reverse:s<0,...(hor?{x:b,y:a-1,w:len,h:n+2}:{x:a-1,y:b,w:n+2,h:len})})
      break
     }
    }
   }
  }
  const items=out.slice(0,36)
  // Unrecognized IC outlines must not conduct. In the straight-stroke
  // mode cut all symbols and let the pin probes pick up the leads.
  const nets=Paper.traces(im,items.map(b=>({...b,printed16:true})))
  return items.map((b,i)=>({...b,ref:b.type==='resistor'?Ohm17(im,b,true):'',nets:b.reverse?nets[i].reverse():nets[i],value:b.type==='diode'?'0.7':b.ports?'100':Ohm17(im,b)}))
 }
 function read(c,text=''){
  const rows=scan(Paper.grayscale(c))
  for(const r of rows){
   if(r.ports){
    const m=text.match(new RegExp('(Q[0-9]{1,3})[^Q。]{0,10}'+r.type+'[^Q。]{0,8}?([A-Z]{1,4}[0-9]{3,6}[A-Z]?)','i'))
    if(m){r.ref=m[1].toUpperCase();r.model=m[2]}
   }
   if(r.type==='diode')r.model=text.match(/\b1N\d{3,5}[A-Z]?/i)?.[0]
  }
  const supply=Number(text.match(/(?:正负|±)(\d+(?:\.\d+)?)V/i)?.[1])
  const freq=text.match(/(\d+(?:\.\d+)?)(k?)Hz/i)
  const hz=freq?Number(freq[1])*(freq[2]?1000:1):1000
  const vpp=Number(text.match(/峰峰值(\d+(?:\.\d+)?)V/)?.[1])||1
  return {rows,supply:LeadFit.pair(rows)&&supply||0,hz,vpp}
 }
 return {coverage,panels,schematicPages,scan,extract,assignments,regulatorValues,analyze,locate,open,read}
})()
