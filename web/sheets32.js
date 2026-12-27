// Package evidence and net continuity from vector drawings, independent of a page's layout.
const Sheets32=(()=>{
 const names=/^(?:ATMEGA\d+[A-Z0-9()/-]*|328P(?:-[A-Z]+)?|ECC508|SARA-[A-Z0-9-]+|AT90\w+|ATTINY\w+|FT23\w+|RP2040|STM32[A-Z0-9-]+|(?:NINA|NORA)-[A-Z0-9-]+|ATSAM[A-Z0-9-]+|R7FA[A-Z0-9#-]+|ESP32[A-Z0-9-]*|NRF52\w+|PIC(?:16|18)\w+)$/i
 const ref=/^(?:U|IC)\d+[A-Z]?$/
 const symbols=/^(?:(?:[A-Z0-9]+_)*(?:TXD?|RXD?|SDA|SCL|MOSI|MISO|SCK|SCLK|SWDIO|SWCLK|RESETN?|VBUS|VUSB|USB_D[PM+-]|D[+-]|BOOT\d|GPIO\d{1,2}|P[A-K]\d{1,2}|D\d{1,2}|A\d{1,2})(?:_[A-Z0-9]+)*|[A-Z]\w+_(?:IN|OUT|INT|EN|CS|CLK|DATA|N|P|RX|TX|\d+))$/
 const range=(n,m)=>Array.from({length:m-n+1},(_,i)=>'GPIO'+(n+i))
 function packagePins(model){
  if(/^ATMEGA328P-P[U]?$/i.test(model))return Controllers.library.find(p=>p.name==='ATmega328P').pins.slice()
  if(/^ATMEGA32U4(?:-|$)/i.test(model))return 'PE6 UVCC D- D+ UGND UCAP VBUS PB0 PB1 PB2 PB3 PB7 RESET VCC GND XTAL2 XTAL1 PD0 PD1 PD2 PD3 PD5 GND AVCC PD4 PD6 PD7 PB4 PB5 PB6 PC6 PC7 PE2 VCC GND PF7 PF6 PF5 PF4 PF1 PF0 AREF GND AVCC'.split(' ')
  if(model==='RP2040')return ['IOVDD',...range(0,7),'IOVDD',...range(8,15),'TESTEN','XIN','XOUT','IOVDD','DVDD','SWCLK','SWDIO','RUN',...range(16,21),'IOVDD',...range(22,29),'IOVDD','ADC_AVDD','VREG_VIN','VREG_VOUT','USB_DM','USB_DP','USB_VDD','IOVDD','DVDD','QSPI_SD3','QSPI_SCLK','QSPI_SD0','QSPI_SD2','QSPI_SD1','QSPI_SS_N','GND']
  return []
 }
 const nearest=(xs,fn,limit=Infinity)=>{let best=null;for(const x of xs){const d=fn(x);if(d<limit){best=x;limit=d}}return best}
 function scan(v,page,trace){
  const words=v.words.filter(w=>w.s.length<100&&!/^(?:PI[A-Z]+\d+0|CO[A-Z]+\d|NL[A-Z])/.test(w.s)).slice(0,8000)
  const models=words.filter(w=>names.test(w.s))
  const boxes=[],wires=[],strokes=[]
  for(const p of v.paths){
   if(!p.lines.length||p.lines.length>12)continue
   const pts=p.lines.flat(),xs=pts.map(a=>a[0]),ys=pts.map(a=>a[1])
   const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys)
   if(p.lines.length>=4&&r-l>=32&&b-t>=34&&r-l<v.width*.55&&b-t<v.height*.8)boxes.push({l,r,t,b})
   for(const [[x,y],[X,Y]] of p.lines){
    if(Math.abs(x-X)>.14&&Math.abs(y-Y)>.14||Math.hypot(x-X,y-Y)<1)continue
    const line={x,y,X,Y,l:Math.min(x,X),r:Math.max(x,X),t:Math.min(y,Y),b:Math.max(y,Y)}
    if(['#008000','#000080','#0dab76'].includes(p.ink))wires.push(line)
    else if(['#800000','#c90d0c'].includes(p.ink))strokes.push(line)
   }
  }
  // Some Eagle sheets use four individual border strokes.
  const horiz=strokes.filter(s=>s.r-s.l>32&&s.r-s.l<v.width*.5).slice(0,450)
  for(const a of horiz)for(const z of horiz)if(z.y>a.y+34&&z.y-a.y<v.height*.7&&Math.abs(z.l-a.l)+Math.abs(z.r-a.r)<.3&&[a.l,a.r].every(x=>strokes.some(s=>Math.abs(s.t-a.y)+Math.abs(s.b-z.y)+Math.abs(s.x-x)<.4)))boxes.push({l:a.l,r:a.r,t:a.y,b:z.y})
  const dist=(x,y,b)=>Math.hypot(Math.max(b.l-x,0,x-b.r),Math.max(b.t-y,0,y-b.b))
  const inner=(w,b)=>dist(w.x,w.y,b)<.05
  const axes=words.filter(t=>/^(?:[1-9]\d{0,2}|3\*2|[A-Z]\d{1,2})$/.test(t.s))
  const devices=[]
  for(const model of models.slice(0,60)){
   const expected=packagePins(model.s.toUpperCase())
   const b=nearest(boxes,x=>dist(model.x,model.y,x)+.002*(x.r-x.l+x.b-x.t)+(expected.length&&x.b-x.t<68?12:0),42)
   const chip={page,model:model.s,source:model.stroke32?'轮廓':'文字',x:model.x,y:model.y,ref:'',pins:[],expected:expected.length,missing:[],conflicts:[]}
   const excluded=words.find(t=>/^(NOT USED|DNP|NOT FITTED)$/i.test(t.s)&&t.y>model.y&&t.y-model.y<=t.h*2&&Math.abs(t.x-model.x)<(model.w+t.w)*.38)
   if(excluded)chip.excluded33=excluded.s
   devices.push(chip)
   if(!b){chip.missing=expected.map((_,i)=>i+1);continue}
   const id=nearest(words.filter(w=>ref.test(w.s)),w=>dist(w.x,w.y,b)+Math.hypot(model.x-w.x,model.y-w.y)*.3,55)
   chip.ref=id?.s||''
   const radio=/^ATSAMW25H18-MR510PB$/i.test(model.s)
   if(radio&&!chip.ref){
    const labels=words.filter(w=>/^U[0-9]+A?$/.test(w.s)&&Math.abs(w.x-b.l)<14&&w.y<b.t&&w.y>b.t-10)
    if(labels.length===1)chip.ref=labels[0].s
   }
   const labels=words.filter(t=>inner(t,b)&&!ref.test(t.s)&&!names.test(t.s)&&/[A-Za-z]/.test(t.s))
   const used=new Set()
   for(const number of axes){
    if(inner(number,b)||dist(number.x,number.y,b)>14||!/^\d+$/.test(number.s)&&!/^STM32/.test(model.s)&&
       !(radio&&/^P[1-9][0-9]?$/.test(number.s)&&Number(number.s.slice(1))<=59)&&
       !(number.s==='3*2'&&model.s==='328P-MUR'))continue
    const side=number.x<b.l?'L':number.x>b.r?'R':number.y<b.t?'T':'B'
    const lr=side==='L'||side==='R'
    const io=s=>s.toUpperCase().replace(/\([^()]*\)/g,'').match(/GPIO\d+|P[A-F]\d+/)?.[0]
    const label=nearest(labels.filter(t=>!used.has(t)),t=>{
     const delta=lr?t.y-number.y:t.x-number.x
     const gap=lr?Math.abs(t.x-number.x):Math.abs(t.y-number.y)
     if(gap>72||Math.abs(delta)>5.6)return Infinity
     const pad=expected[+number.s-1]
     const offset=3.5
     const penalty=pad&&io(pad)&&io(t.s)&&io(pad)!==io(t.s)?3:0
     return penalty+Math.abs(delta-offset)+.015*gap
    },4.9)
    if(!label)continue
    const shared=number.s==='3*2'
    if(shared&&(model.s!=='328P-MUR'||label.s!=='GND'))continue
    const port=shared?'3':number.s
    if(chip.pins.some(p=>p.pad===port))continue
    const physical=expected[Number(port)-1]||''
    if(expected.length&&!physical)continue
    used.add(label)
    const x=lr?(side==='L'?b.l:b.r):label.x,y=lr?label.y:(side==='T'?b.t:b.b)
    const stub=nearest(strokes.filter(l=>lr?l.r-l.l>3&&l.r-l.l<24:l.b-l.t>3&&l.b-l.t<24),l=>Math.min(Math.hypot(l.x-x,l.y-y),Math.hypot(l.X-x,l.Y-y)),2)
    const p={pad:port,label:label.s,physical,x:stub?(side==='L'?stub.l:side==='R'?stub.r:stub.x):x,y:stub?(side==='T'?stub.t:side==='B'?stub.b:stub.y):y,side}
    if(io(physical)&&io(label.s)&&io(physical)!==io(label.s))chip.conflicts.push(port)
    // Nano V3.3: VQFN32 device MUR maps GND@1 to pads 3 and 33.
    // Keep the CAD-assisted pad distinct from OCR of the multiplier.
    if(shared)p.annotation33='3*2'
    chip.pins.push(p)
   }
   const shared=chip.pins.find(p=>p.annotation33==='3*2')
   if(shared&&chip.pins.length===32&&Array.from({length:32},(_,i)=>String(i+1)).every(id=>chip.pins.some(p=>p.pad===id))){
    chip.pins.push({...shared,pad:'33',label:'GND',physical:'VQFN32 · CAD 共脚 3 / 33',fromCad33:true})
   }
   chip.pins.sort((a,b)=>a.pad.localeCompare(b.pad,'en',{numeric:true}))
   chip.missing=expected.flatMap((s,i)=>chip.pins.some(p=>p.pad===String(i+1))?[]:[i+1])
  }
  // Join endpoints and T taps. A crossing without an endpoint remains isolated.
  const graph=wires.slice(0,3500),parent=graph.map((_,i)=>i)
  function find(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i}
  for(let i=0;i<graph.length;i++)for(let j=0;j<i;j++){
   const a=graph[i],b=graph[j]
   if(a.l>b.r+.16||a.r<b.l-.16||a.t>b.b+.16||a.b<b.t-.16)continue
   if(Math.min(dist(a.x,a.y,b),dist(a.X,a.Y,b),dist(b.x,b.y,a),dist(b.X,b.Y,a))<.16)parent[find(i)]=find(j)
  }
  if(trace)trace.lines=graph.map((s,i)=>({...s,net:find(i)}))
  const labels=[],byNet=new Map()
  for(const w of words){
   if(!symbols.test(w.s)||boxes.some(b=>inner(w,b)))continue
   const line=nearest(graph,s=>Math.abs(s.y-s.Y)<.16&&w.x>=s.l-2&&w.x<=s.r+2?Math.abs(s.y-w.y-3.6):Infinity,2.2)
   if(!line)continue
   const net=find(graph.indexOf(line))
   if(!byNet.has(net))byNet.set(net,new Set())
   byNet.get(net).add(w.s)
   labels.push({name:w.s,net,page,x:w.x,y:w.y})
  }
  for(const d of devices)for(const p of d.pins){
   const w=nearest(graph,s=>{
    const horizontal=['L','R'].includes(p.side)
    const delta=horizontal?Math.abs(p.y-s.y):Math.abs(p.x-s.x)
    if(delta>1.6||horizontal&&s.b-s.t>.16||!horizontal&&s.r-s.l>.16)return Infinity
    return dist(p.x,p.y,s)
   },8)
   if(!w)continue
   p.track=find(graph.indexOf(w))
   const group=byNet.get(p.track)
   if(group?.size===1)p.signal=[...group][0]
  }
  if(!devices.some(d=>d.pins.length)){
   const section=Blocks35.capture(v,page)
   if(section)devices.push(...section.parts)
  }
  return {page,words:v.words.length,recovered:v.stroke32||0,devices,labels,limited:wires.length>graph.length}
 }
 function links(pages){
  const groups=new Map()
  for(const p of pages)for(const t of p.labels){
   if(!groups.has(t.name))groups.set(t.name,[])
   const a=groups.get(t.name)
   if(!a.some(s=>s.page===t.page&&s.net===t.net))a.push(t)
  }
  return [...groups].filter(([,g])=>new Set(g.map(t=>t.page)).size>1).map(([name,ports])=>({name,ports,ambiguous:new Set(ports.map(t=>t.page)).size!==ports.length}))
 }
 // Merge only a unique signal/power pair that independently covers the
 // observed package. Annotation suffixes and ambiguous units stay separate.
 function units33(pages){
  const all=pages.flatMap(page=>page.devices.map(d=>({page,d})))
  const group=new Map(),skip=new Set(),joined=new Map()
  for(const {d} of all){
   if(d.model.toUpperCase()!=='ECC508'||!/^U[0-9]+[AB]$/.test(d.ref))continue
   const ref=d.ref.slice(0,-1)
   if(!group.has(ref))group.set(ref,[])
   group.get(ref).push(d)
  }
  for(const [ref,parts] of group){
   if(parts.length!==2||parts.some(d=>d.excluded33||d.conflicts.length))continue
   const a=parts.find(d=>d.ref===ref+'A'),b=parts.find(d=>d.ref===ref+'B')
   if(!a||!b||a.page===b.page||a.pins.length!==2||b.pins.length!==7)continue
   if(all.some(t=>t.d.ref===ref))continue
   const pins=parts.flatMap(d=>d.pins.map(p=>({...p,sourcePage:d.page}))).sort((x,y)=>Number(x.pad)-Number(y.pad))
   const expected=['NC','NC','NC','GND','SDA','SCL','NC','VCC','EP']
   if(!pins.every((p,k)=>p.pad===String(k+1)&&p.label===expected[k]&&p.sourcePage===(k===4||k===5?a.page:b.page)))continue
   joined.set(a,{...a,ref,pins,subunits:[a.ref,b.ref],expected:pins.length,missing:[]})
   skip.add(b)
  }
  // Combine an exact module variant only with a unique matching Ux/UxB
  // pair, disjoint pin designators and all 59 package terminals present.
  for(const {d:a} of all){
   if(a.model!=='ATSAMW25H18-MR510PB'||!/^U[0-9]+A?$/.test(a.ref))continue
   const ref=a.ref.replace(/A$/,'')
   const others=all.filter(t=>[ref,ref+'A',ref+'B'].includes(t.d.ref))
   const b=others.find(t=>t.d.ref===ref+'B')?.d
   if(others.length!==2||!b||b.model!==a.model||a.page===b.page||a.excluded33||b.excluded33||a.conflicts.length||b.conflicts.length)continue
   const pins=[a,b].flatMap(d=>d.pins.map(p=>({...p,sourcePage:d.page}))).sort((x,y)=>Number(x.pad.slice(1))-Number(y.pad.slice(1)))
   if(pins.length!==59||!pins.every((p,i)=>p.pad==='P'+(i+1)))continue
   if(!b.pins.every(p=>['GND','VBAT','VCC'].includes(p.label))||!a.pins.length||!b.pins.length)continue
   joined.set(a,{...a,ref,pins,subunits:[a.ref,b.ref],expected:pins.length,missing:[]})
   skip.add(b)
  }
  return all.filter(t=>!skip.has(t.d)).map(({page,d})=>({page,d:joined.get(d)||d}))
 }
 async function read(file){
  const pages=[]
  let count=1
  for(let i=1;i<=Math.min(12,count);i++){
   const d=await PrintScan.extract(file,i)
   count=d.pages
   pages.push(scan(d.vector,i))
  }
  return {pages,count,links:links(pages),truncated:count>pages.length}
 }
 function projectFrom(report,merge=[]){
  const q=blank('PDF · 芯片与跨页信号复核')
  q.breadboard=false
  const used=new Set(),pins=new Map()
  for(const {page,d} of units33(report.pages)){
   if(d.excluded33||!d.pins.length||d.conflicts.length||q.parts.length>=80)continue
   const list=packagePins(d.model.toUpperCase())
   const mapping=list.length?list:d.pins.map(p=>p.pad+' '+p.label)
   const t=template(d.passive35||'custom',d.model+' · P'+page.page,mapping,d.passive35?d.value:0)
   const k=q.parts.length
   t.id='U'+(k+1)
   const pt=pos(200+k%3*480,200+Math.floor(k/3)*900)
   Object.assign(t,{bb:{...pt},sch:{...pt},pcb:{...pt},evidence32:d})
   q.parts.push(t)
   d.pins.forEach((pin,i)=>{
    if(pin.track===undefined)return
    const index=list.length?Number(pin.pad)-1:i
    const group=merge.includes(pin.signal)&&report.links.some(t=>!t.ambiguous&&t.name===pin.signal)?'port:'+pin.signal:(pin.sourcePage??page.page)+'/'+pin.track
    const key=t.id+':'+index,a=pins.get(group)
    if(!a)pins.set(group,key)
    else if(a!==key&&!used.has(key)){
     used.add(key)
     q.wires.push({a,b:key,id:'W'+(q.wires.length+1),bb:[],pcb:[],sch:[],layer:0,unrouted:true,color:'#008b99'})
    }
   })
  }
  if(!q.parts.length)throw Error('未找到脚号可核对的器件')
  return validate(q)
 }
 // Resolve ports by (page, conductor), never by text alone.
 function candidates(report){
  if(report.truncated||report.kind!=='board'||report.pages.some(p=>p.limited))return []
  const keys=new Map(),aliases=new Map()
  for(const page of report.pages){
   for(const l of page.labels){
    const k=page.page+'/'+l.net
    if(!aliases.has(k))aliases.set(k,new Set())
    aliases.get(k).add(l.name)
   }
  }
  for(const {d}of units33(report.pages)){
   if(d.excluded33||d.conflicts.length)continue
   for(const pin of d.pins){
    if(pin.track===undefined||!pin.signal)continue
    const k=(pin.sourcePage??d.page)+'/'+pin.track
    if(aliases.get(k)?.size===1&&aliases.get(k).has(pin.signal))keys.set(k,pin.signal)
   }
  }
  return report.links.filter(g=>!g.ambiguous&&g.ports.length>1&&
   !/^(?:V|GND|AGND|DGND|A\d+$|D\d+$|P[A-K]\d+$|RESET|BOOT)/i.test(g.name)&&
   g.ports.every(t=>keys.get(t.page+'/'+t.net)===g.name)).map(g=>g.name)
 }
 // Altium vector PDFs include CO (component) and PI (pad) annotations.
 // Recover only unambiguous references. Crossing tracks do not join unless
 // a segment ends at the crossing. Keep each sheet's namespace separate.
 function tagged(v,page){
  const refs=new Set(),groups=new Map(),pieces=[]
  const words=v.words.filter(w=>w.s.length<96)
  for(const w of words){
   const m=/^CO([A-Z]{1,4}\d{1,4})$/.exec(w.s)
   if(m)refs.add(m[1])
   const split=/^CO((?:U|IC)\d{1,4})[A-Z]$/.exec(w.s)
   if(split)refs.add(split[1])
   if(/^COJ[A-Z]{2,12}$/.test(w.s))refs.add(w.s.slice(2))
  }
  if(!refs.size)return []
  for(const w of words){
   if(!w.s.startsWith('PI'))continue
   const options=[]
   for(let k=4;k<w.s.length-1;k++)if(w.s[k]==='0'&&refs.has(w.s.slice(2,k))&&/^[A-Z0-9]{1,5}$/.test(w.s.slice(k+1)))options.push(k)
   if(options.length!==1)continue
   const k=options[0],ref=w.s.slice(2,k),pad=w.s.slice(k+1)
   if(!groups.has(ref))groups.set(ref,new Map())
   const pins=groups.get(ref),prev=pins.get(pad)
   if(!prev)pins.set(pad,{pad,x:w.x,y:w.y,label:'',h:w.h,w:w.w})
   else if(Math.hypot(prev.x-w.x,prev.y-w.y)>1)prev.conflict=true
  }
  for(const p of v.paths)if(!p.fill&&!p.dashed&&p.ink==='#000080')for(const [[x,y],[u,z]]of p.lines){
   if(Math.hypot(u-x,z-y)<1||Math.min(Math.abs(u-x),Math.abs(z-y))>.1)continue
   pieces.push({x,y,u,z})
  }
  if(pieces.length>3500)return []
  const parent=pieces.map((_,i)=>i)
  function root(i){while(parent[i]!==i)i=parent[i];return i}
  function dist(x,y,p){
   return Math.hypot(Math.max(0,Math.min(p.x,p.u)-x,x-Math.max(p.x,p.u)),Math.max(0,Math.min(p.y,p.z)-y,y-Math.max(p.y,p.z)))
  }
  for(const [i,a] of pieces.entries())for(let j=0;j<i;j++){
   const b=pieces[j]
   if(Math.min(dist(a.x,a.y,b),dist(a.u,a.z,b),dist(b.x,b.y,a),dist(b.u,b.z,a))<.15)parent[root(i)]=root(j)
  }
  const result=[]
  for(const [ref,set]of groups){
   const pins=[...set.values()]
   if(!pins.length||pins.some(p=>p.conflict))continue
   for(const p of pins){
    const match=new Set()
    for(const [i,l]of pieces.entries()){
     const dx=p.w>p.h?Math.min(p.w/2,10):0,dy=p.h>p.w?Math.min(p.h/2,10):0
     if(Math.min(dist(p.x,p.y,l),dist(p.x+dx,p.y+dy,l),dist(p.x-dx,p.y-dy,l))<1.15)match.add(root(i))
    }
    if(match.size===1)p.track='tag'+[...match][0]
   }
   result.push({ref,page,model:ref,pins,conflicts:[],source:'PDF 焊盘标记',tagged:true})
  }
  return result
 }
 function taggedProject(report){
  const q=blank('PDF · 逐页焊盘与可见导线（待核）')
  q.breadboard=false
  const nets=new Map()
  for(const sheet of report.pages)for(const dev of sheet.tags||[]){
   const part=template('custom',dev.ref+' · P'+dev.page,dev.pins.map(p=>p.pad),0)
   part.id='P'+dev.page+'_'+dev.ref
   const n=q.parts.length
   const pt=pos(180+n%12*360,160+Math.floor(n/12)*550)
   Object.assign(part,{sch:{...pt},pcb:{...pt},bb:{...pt},evidence32:dev})
   q.parts.push(part)
   for(const [i,p]of dev.pins.entries()){
    if(!p.track)continue
    const net=dev.page+'/'+p.track,b=part.id+':'+i,a=nets.get(net)
    if(!a)nets.set(net,b)
    else q.wires.push({id:'W'+(q.wires.length+1),a,b,bb:[],pcb:[],sch:[],layer:0,unrouted:true,color:'#008b99'})
   }
  }
  if(!q.parts.length)throw Error('无明确的器件与焊盘标记')
  return validate(q)
 }
 async function review(file){
  const pages=[],index=[]
  let count=1,kind='board'
  for(let i=1;i<=Math.min(16,count);i++){
   const d=await PrintScan.extract(file,i),v=d.vector
   count=d.pages
   if(i===1){
    if(/orderables/i.test(d.text)&&/description|package|pin/i.test(d.text))kind='catalog'
    else if(/texasinstruments|applicationbrief|applicationreport|www\.ti\.com/i.test(d.text))kind='note'
   }
   const aux=Module36.auxiliary(d)
   const p=aux||kind==='catalog'?{page:i,devices:[],labels:[],recovered:0}:scan(v,i)
   pages.push(p)
   const figures=[]
   if(!aux&&kind==='note'){
    const panels=PrintScan.panels(v)
    for(const {name,a} of panels.length?panels:[{name:'整页',a:Vector18.analyze(v)}]){
     const nets=new Map()
     for(const part of a.parts)for(const n of part.nets||[])if(n&&!/^\?/.test(n))nets.set(n,(nets.get(n)||0)+1)
     if(a.parts.length)figures.push({name,refs:a.parts.map(t=>t.ref),groups:[...nets.values()].filter(n=>n>1).length})
    }
   }
   if(!aux&&kind==='board')p.tags=tagged(v,i)
   index.push({page:i,aux,figures,tagPins:(p.tags||[]).reduce((s,d)=>s+d.pins.length,0),bitmap:!!d.hasBitmap,paths:v.paths.length,devices:p.devices.length,pins:p.devices.reduce((n,t)=>n+t.pins.length,0)})
  }
  const report={pages,count,index,kind,truncated:count>pages.length,links:links(pages)}
  report.suggested=candidates(report)
  return report
 }
 async function open(file,back){
  const report=await review(file)
  const devices=units33(report.pages).map(t=>t.d)
  modal('图纸检查　/　芯片、脚序与跨页信号','<section class="instrument" id="sheets32"><p>扫描 '+report.pages.length+' / '+report.count+' 页　·　轮廓恢复 '+report.pages.reduce((s,p)=>s+p.recovered,0)+' 个标注　·　'+devices.length+' 处型号。下列结果为部分电路，缺脚及未知封装需核对。</p>'+
   '<p>'+({board:'板图候选',catalog:'订货目录，不生成接线',note:'应用资料，图例按页隔离'})[report.kind]+'</p>'+report.index.map(r=>'<div>P'+r.page+'　'+(r.aux?'空页或授权页':r.devices+' 个器件 / '+r.pins+' 脚 '+r.figures.map(f=>esc(f.name)+' · '+f.refs.length+' 候选 / '+f.groups+' 网络').join('　'))+'</div>').join('')+
   devices.map(d=>'<details><summary>P'+d.page+'　'+esc(d.ref)+(d.subunits?'　'+d.subunits.join(' + '):'')+'　'+esc(d.model)+(d.excluded33?'　图面标注 '+esc(d.excluded33)+'，不装配':'')+'　'+d.source+'　·　'+d.pins.length+' 个图示脚'+(d.expected?' / 封装 '+d.expected:'')+'　·　冲突 '+d.conflicts.length+'</summary><pre>'+esc(d.pins.map(p=>(p.sourcePage?'P'+p.sourcePage+'  ':'')+p.pad.padStart(4)+'    '+p.label.padEnd(24)+'   '+(p.physical||'未映射')+'   '+(p.signal||'')).join('\n'))+'</pre></details>').join('')+
   '<h3>跨页信号</h3><p>仅勾选原图中已确认共网的信号。多义端口保留隔离。地与电源不按名称跨页短接。</p>'+
   report.links.map((g,i)=>'<label><input type="checkbox" value="'+i+'" '+(g.ambiguous||report.kind!=='board'?'disabled':'')+'> '+esc(g.name)+(report.suggested.includes(g.name)?'（两端有引脚）':'')+'　'+g.ports.map(p=>'P'+p.page).join(' / ')+'</label>').join('')+
   (report.index.some(r=>r.tagPins)?'<button id="tags51">另建焊盘草图 · '+report.index.reduce((s,r)=>s+r.tagPins,0)+' 脚</button> 各页隔离，未核实的接点保持开路。':'')+
   '<p><button id="return32">返回原图</button> <button id="import32" class="primary">导入芯片与已核对网络</button></p></section>')
  if($('#tags51'))$('#tags51').onclick=()=>{try{replace(taggedProject(report));$('#modal').close();changeView('sch')}catch(e){show(e.message)}}
  $('#return32').onclick=()=>back().catch(failure)
  $('#import32').onclick=()=>{try{const selected=[...document.querySelectorAll('#sheets32 input:checked')].map(x=>report.links[+x.value].name);const q=projectFrom(report,selected);replace(q);$('#modal').close();changeView('sch');show('已导入部分网络，请核对缺失器件、引脚和未布线端子')}catch(e){show(e.message)}}
 }
 return {tagged,taggedProject,review,candidates,scan,packagePins,links,read,open,projectFrom,units33}
})()
