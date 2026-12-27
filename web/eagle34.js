// Printed EAGLE symbols. Source coordinates are in PDF points. No board file,
// reference netlist, file name or page fingerprint is consulted by the decoder.
const Eagle34=(()=>{
 const originals=new WeakMap()
 function capture(raw){
  const v=Glyph32.recover(raw)
  if(v.stroke32&&raw.paths.length<50000)originals.set(v,raw)
  return v
 }
 const extra={
  '05161626263535302040':'J','00010123234141402326':'Y','006060060666':'z',
  '06424240402020222242':',','060003303050':'r','001010160626':'l',
  '26565665656262505020200202050526':'o','000505161635354646656560':'w',
  '56262605050101202050506161636303':'e','46161605050101101040406161636303':'e',
  '46262605050101202040406161636303':'e','46262605050202202040406262636303':'e',
  '46262604040101202040406161636303':'e','56262604040101202050506161636303':'e'
 }
 function glyphs(raw){
  const chars=[],words=[]
  const letter=g=>{
   const k=Glyph32.signature(g)
   if(/^060000[45]0[45]06[12]6[12]66$/.test(k))return 'n'
   if(/^000[45]0[45][12]6[12]6666660$/.test(k))return 'u'
   return extra[k]||Glyph32.map[k]||'?'
  }
  function fragment(paths){
   const pts=paths.flatMap(p=>p.lines.flat()),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
   return {paths,l:Math.min(...xs),r:Math.max(...xs),t:Math.min(...ys),b:Math.max(...ys)}
  }
  for(const red of [false,true])for(const rot of [false,true]){
   const paths=raw.paths.map(p=>({...p,ink:p.ink===(red?'#800000':'#505050')?'#505050':'',
    lines:rot?p.lines.map(l=>l.map(([x,y])=>[-y,x])):p.lines}))
   const groups=[]
   for(const g of Glyph32.groups(paths)){
    if(g.ink!=='#505050')continue
    // Some pen streams run the last pin number into a reference. Split
    // only when two valid letters on distinct baselines give one solution.
    if(!rot&&!red&&letter(g)==='?'&&g.paths.length>=6&&g.paths.length<=35){
     const options=[]
     for(let i=3;i<g.paths.length-2;i++){
      const a=fragment(g.paths.slice(0,i)),b=fragment(g.paths.slice(i))
      if(/^(?:[1-8]R|R[1-8])$/.test(letter(a)+letter(b))&&Math.abs(a.t+a.b-b.t-b.b)>4)options.push([a,b])
     }
     if(options.length===1){groups.push(...options[0]);continue}
    }
    groups.push(g)
   }
   const gs=groups.map(g=>({...g,s:letter(g)}))
   for(let i=0;i<gs.length;i++){
    const g=gs[i]
    if(g.s==='?')continue
    let text=''
    for(let j=i;j<gs.length&&j<i+12;j++){
     const h=gs[j]
     if(j>i&&(h.l<=gs[j-1].l||h.l-gs[j-1].l>6||Math.abs(h.b-g.b)>2))break
     text+=h.s
     const x=(g.l+h.r)/2,y=(g.t+g.b)/2
     const item={s:text,x:rot?y:x,y:rot?-x:y,half:(h.r-g.l)/2,rot,red}
     if(i===j)chars.push(item)
     if(/^\d+MHz$/.test(text)&&i&&/\d/.test(gs[i-1].s)&&g.l-gs[i-1].l<6&&Math.abs(g.b-gs[i-1].b)<1)continue
     if(/^(?:Red|Green|Yellow|J\d+|Y\d+|RP\d+[A-D]|D\d+|SS\d+P\d+L|\d+MHz)$/.test(text))words.push(item)
     if(!red&&/^\d+(?:,\d+)?[un]F(?:-\d+V)?$/.test(text)){
      if(i&&/[\d,]/.test(gs[i-1].s)&&g.l>gs[i-1].l&&g.l-gs[i-1].l<6&&Math.abs(g.b-gs[i-1].b)<2)continue
      if(text.endsWith('F')&&gs[j+1]?.s==='-'&&gs[j+1].l-h.l<6)continue
      words.push(item)
     }
    }
   }
  }
  return {words,chars}
 }
 function decode(v,page=1,raw=originals.get(v)){
  if(!raw||!v.words.some(w=>/^RP\d+[A-D]$/.test(w.s))||!v.words.some(w=>/STRIP|^VBUS$/.test(w.s)))return null
  const trace={},sheet=Sheets32.scan(v,page,trace)
  if(sheet.limited||!sheet.devices.some(d=>d.pins.length>=16)||!trace.lines?.length)return null
  const green=trace.lines
  if(v.paths.some(p=>p.dashed&&p.ink==='#008000'))throw Error('存在虚线网络，需核对')
  const red=v.paths.filter(p=>p.ink==='#800000'&&!p.dashed)
  const lines=red.flatMap(p=>p.lines.map(([[x,y],[X,Y]])=>({x,y,X,Y,l:Math.min(x,X),r:Math.max(x,X),t:Math.min(y,Y),b:Math.max(y,Y)})))
  if(lines.length>4500)throw Error('图面过密，请分区复核')
  const near=(x,y,t=.17)=>Math.abs(x-y)<t
  const edge=(x,y,u,v)=>lines.some(r=>near(r.x,x)&&near(r.y,y)&&near(r.X,u)&&near(r.Y,v)||near(r.X,x)&&near(r.Y,y)&&near(r.x,u)&&near(r.y,v))
  function at(x,y){
   const hits=new Set()
   for(const w of green)if(Math.hypot(Math.max(w.l-x,x-w.r,0),Math.max(w.t-y,y-w.b,0))<.16)hits.add(w.net)
   return hits.size===1?[...hits][0]:undefined
  }
  const {words:read,chars}=glyphs(raw)
  const words=v.words.concat(read,chars.filter(t=>!t.rot&&!t.red&&/^\d$/.test(t.s)))
  function closest(x,y,rx,max,list=words,box=false){
   let best
   for(const w of list){
    if(!rx.test(w.s))continue
    let dx=Math.abs(w.x-x),dy=Math.abs(w.y-y)
    if(box){if(w.rot)[dx,dy]=[dy,dx];dx=Math.max(0,dx-w.half)}
    const dist=Math.hypot(dx,dy)
    if(dist<max){max=dist;best=w}
   }
   return best?.s
  }
  const names=new Map(),sources=[]
  function mark(n,label,x,y){
   if(n==null)return
   if(names.has(n)&&names.get(n)!==label)throw Error('同一段导线上有不同的网络标记 '+label+' / '+names.get(n))
   names.set(n,label);sources.push({n,label,x,y})
  }
  for(const a of lines){
   if(!near(a.y,a.Y)||a.r-a.l<4)continue
   const x=(a.l+a.r)/2,y=a.y,w=a.r-a.l
   if(edge(x,y,x,y-w*5/6)&&[1,2,3].every(i=>edge(x-w*[0,1/3,1/6,1/24][i],y+i*w/6,x+w*[0,1/3,1/6,1/24][i],y+i*w/6))){
    if(!v.words.some(t=>Math.abs(t.x-x)<w&&t.y>y&&t.y<y+2*w&&/GND|VSS|COM/i.test(t.s)))mark(at(x,y-w*5/6),'GND',x,y)
   }else if([.875,.8125].some(ratio=>edge(a.l,y,x,y-w*ratio)&&edge(a.r,y,x,y-w*ratio))&&edge(x,y,x,y+w*1.25)){
    const labels=v.words.filter(t=>Math.abs(t.x-x)<w&&t.y<y-w*.88&&t.y>y-w*2.5&&/^(?:\+?\d{1,2}(?:\.\d+)?V|\dV\d|VIN|VUSB|VCC|VDD)$/.test(t.s))
    if(labels.length===1)mark(at(x,y+w*1.25),labels[0].s,x,y)
   }
  }
  for(const w of v.words){
   if(!/^(?:D\d+(?:\/(?:RX|TX|MOSI|MISO|SCK))?|A\d+|AREF|RESET|TX|RX)$/.test(w.s))continue
   // A signal legend must sit above a horizontal wire, never on a symbol.
   const aligned=green.filter(a=>near(a.t,a.b)&&Math.min(w.x+w.w/2,a.r)-Math.max(w.x-w.w/2,a.l)>Math.min(3,w.w*.45))
   const candidates=aligned.filter(a=>Math.abs(a.y-w.y-3.2)<1.5)
   // A label below the last parallel line is valid only if it has
   // no preferred upper association and touches one unambiguous track.
   if(!candidates.length)candidates.push(...aligned.filter(a=>Math.abs(w.y-a.y-4.65)<.4&&!names.has(a.net)))
   if(new Set(candidates.map(s=>s.net)).size===1)mark(candidates[0].net,w.s,w.x,w.y)
  }
  const parts=[],warnings=[]
  function add(ref,model,x,y,pins,more={}){
   if(!ref||!model||!pins.length||pins.some(p=>!p.pad)||new Set(pins.map(p=>p.pad)).size!==pins.length)throw Error('器件或脚号不完整 '+(ref||model))
   if(parts.some(p=>p.ref===ref))throw Error('重复位号 '+ref)
   parts.push({ref,model,x,y,pins,...more})
  }
  const pin=(pad,x,y,label='')=>({pad:String(pad),label,x,y,track:at(x,y)})
  for(const d of sheet.devices){
   if(d.excluded33||!d.pins.length)continue
   if(d.missing.length||d.conflicts.length)throw Error('芯片脚号不完整 '+d.model)
   const pins=d.pins.map(p=>({...p}))
   for(const p of pins){
    if(p.track!=null||p.side!=='L')continue
    for(const r of red){
     if(r.curves.length!==4||r.curves.some(([a,b],i)=>Math.hypot(b[0]-r.curves[(i+1)%4][0][0],b[1]-r.curves[(i+1)%4][0][1])>.16))continue
     const pts=r.curves.map(c=>c[0]),left=Math.min(...pts.map(a=>a[0]))
     if(p.x-left<2||p.x-left>8||!pts.some(([x,y])=>near(x,p.x)&&near(y,p.y)))continue
     const stub=lines.find(l=>near(l.r,left)&&near(l.t,p.y)&&near(l.b,p.y)&&l.l<left-2)
     if(stub&&names.get(at(stub.l,p.y))&&p.label.includes('/'+names.get(at(stub.l,p.y)))){
      // The bubble denotes inversion. The physical connection is the
      // outside end of the red lead, never the chip outline.
      p.track=at(stub.l,p.y);p.x=stub.l;p.y=stub.t;p.inverting=true
     }
    }
   }
   const mid=pins.reduce((s,p)=>s+p.x,0)/pins.length
   const ref=d.ref||closest(mid,Math.max(...pins.map(p=>p.y))+13,/^(?:U|IC)\d+$/,40)
   add(ref,d.model,mid,pins.reduce((s,p)=>s+p.y,0)/pins.length,pins)
  }

  const arrays=new Map()
  for(const a of lines)for(const vertical of [false,true]){
   if(vertical?!near(a.x,a.X):!near(a.y,a.Y))continue
   const width=vertical?a.b-a.t:a.r-a.l
   const x=(a.l+a.r)/2,y=(a.t+a.b)/2
   const pt=(u,v)=>vertical?[x+v,y+u]:[x+u,y+v]
   const bar=(u,v,r,s)=>edge(...pt(u,v),...pt(r,s))
   if(near(width,14.4)&&bar(-7.2,4.32,7.2,4.32)&&[-1,1].every(k=>bar(k*7.2,2.16,k*14.4,2.16))){
    const [cx,cy]=pt(0,2.16)
    const id=closest(cx,cy,/^RP\d+[A-D]$/,17),value=closest(cx,cy,/^\d+K$/,20)
    if(!id||!value)continue
    const ref=id.slice(0,-1)
    if(!arrays.has(ref))arrays.set(ref,[])
    const pins=[-1,1].map(k=>pin(closest(...pt(k*10.2,2.16),/^[1-8]$/,4.2)||'',...pt(k*14.4,2.16),id))
    arrays.get(ref).push({id,pins,x:cx,y:cy,value})
   }
   const polar=near(width,9.36)
   if(!polar&&!near(width,11.52))continue
   if(polar){
    if(!bar(-4.32,-2.16,4.32,-2.16)||!bar(0,-4.68,0,-11.88)||!bar(0,2.52,0,9.72))continue
   }else if(![1.44,2.88,4.32].every(q=>bar(-width/2,q,width/2,q))||!bar(0,-1.44,0,-8.64)||!bar(0,5.76,0,12.96))continue
   const [cx,cy]=pt(0,polar?-1.08:2.16)
   const ref=closest(cx,cy,/^C\d+$/,18),model=closest(cx,cy,/^\d+(?:,\d+)?[un]F(?:-\d+V)?$/,18,read,true)
   if(!ref||!model)throw Error('电容位号或容量不明确')
   const value=parseFloat(model.replace(',','.'))*(model.includes('nF')?1e-9:1e-6)
   // EAGLE emits the terminal paths in symbol order, even when a
   // non-polarized part has been rotated through 180 degrees. Confirm
   // both stubs are present. The marked + plate takes precedence.
   const contacts=[pt(0,polar?-11.88:-8.64),pt(0,polar?9.72:12.96)]
   if(!polar){
    const order=contacts.map(([u,v])=>lines.findIndex(s=>
     near(Math.hypot(s.X-s.x,s.Y-s.y),7.2)&&
     (near(s.x,u)&&near(s.y,v)||near(s.X,u)&&near(s.Y,v))))
    if(order.includes(-1))throw Error('电容引线缺失 '+ref)
    if(order[0]>order[1])contacts.reverse()
   }
   add(ref,model,cx,cy,contacts.map((point,i)=>pin(i+1,...point)),{value,polar,type:'capacitor'})
  }
  for(const [ref,units] of arrays){
   if(units.length!==4||new Set(units.map(u=>u.id)).size!==4)throw Error('排阻单元不全 '+ref)
   add(ref,'4 × '+units.map(u=>u.value).filter((s,i,a)=>a.indexOf(s)===i).join('/'),units[0].x,units[0].y,
    units.flatMap(u=>u.pins).sort((a,b)=>+a.pad- +b.pad),{units})
  }
  // Lines and pin numbers around connector bodies (single strip, two rows, shield).
  const headers=read.filter(w=>/^J\d+$/.test(w.s)&&!w.rot&&!w.red)
  const digit=(x,y,t=3)=>closest(x,y,/^\d{1,2}$/,t,v.words)
  for(const h of headers){
   const candidates=lines.filter(s=>near(s.t,s.b)&&s.t>h.y&&s.t<h.y+12&&s.l<h.x+1&&s.r>h.x-1&&s.r-s.l>15)
   const top=candidates.sort((a,b)=>a.t-b.t)[0]
   if(!top)continue
   const {l,r,t}=top,pins=[]
   let model
   if(near(r-l,21.6)){
    const left=edge(l-14.4,t+7.2,l,t+7.2)
    const x=left?l-14.4:r+14.4
    for(let k=1;k<=60;k++){
     const y=t+k*7.2
     if(!edge(x,y,left?l:r,y))break
     const num=digit((l+r)/2,y,4)
     if(+num!==k)throw Error('排针编号不连续 '+h.s+' / '+k+' / '+num)
     pins.push(pin(num,x,y))
    }
    model='排针 1×'+pins.length
   }else if(near(r-l,43.2)&&edge(l,t,l,t+28.8)){
    model='双排插针'
    for(const side of [0,1])for(let k=1;k<=3;k++){
     const x=side?r-10.8:l+10.8,y=t+7.2*k
     const num=digit(x,y-3.2,2.8)
     if(!num||!lines.some(a=>near(a.y,y)&&near(a.Y,y)&&(near(a.x,x)||near(a.X,x))))throw Error('双排插针缺编号')
     pins.push(pin(num,x,y))
    }
   }else if(near(r-l,43.2)&&edge(l,t,l,t+43.2)&&closest(l+14,t+7,/^VBUS$/,7)){
    model='USB · 屏蔽端子'
    for(const side of [0,1])for(let k=1;k<=5;k++){
     const x=side?r+14.4:l-14.4,y=t+7.2*k
     if(!edge(x,y,side?r:l,y))continue
     const num=digit(x+(side?-6:5),y-3.2)
     const label=closest(side?r-13:l+12,y,/^(?:D[+-]|GND|ID|VBUS|SH\d)$/,5,v.words)
     if(!num||!label)throw Error('USB 编号不明确 '+num)
     pins.push(pin(num,x,y,label))
    }
   }
   if(pins.length)add(h.s,model,h.x,t+30,pins.sort((a,b)=>+a.pad- +b.pad))
  }
  for(const a of lines){
   const {l,r,t,b}=a,x=(l+r)/2,y=(t+b)/2
   // Regulator with the tab rendered as its own numbered contact.
   if(near(r-l,36)&&near(t,b)&&edge(l,t,l,t+25.2)&&edge(r,t,r,t+25.2)){
    const ref=closest(l,t,/^IC\d+$/,14)
    const model=closest(x,t-6,/^LM1117\w*-\d[?.]\d$/,20)
    if(!ref||!model)continue
    const pins=[]
    for(const s of lines){
     if(near(s.t,s.b)&&s.t>t&&s.t<t+25.2&&near(s.r-s.l,7.2)&&(near(s.r,l)||near(s.l,r))){
      const input=near(s.r,l)
      pins.push(pin(digit((s.r+s.l)/2,s.t-3.2)||'',input?s.l:s.r,s.t,input?'IN':'OUT'))
     }
     if(near(s.l,s.r)&&s.l>l&&s.l<r&&near(s.t,t+25.2)&&near(s.b-s.t,7.2))pins.push(pin(digit(s.l-3.2,(s.b+s.t)/2)||'',s.l,s.b))
    }
    add(ref,model.replace('?','.'),x,t+12,pins.sort((a,b)=>+a.pad- +b.pad))
   }
   if(near(t,b)&&near(r-l,14.4)&&edge(l,t,l,t+5.04)&&edge(r,t,r,t+5.04)&&edge(l-7.2,t+2.52,l,t+2.52)){
    const ref=closest(x,t,/^F\d+$/,20)
    if(ref)add(ref,closest(x,t,/^MFF\w+$/,35),x,t+2.52,[pin(1,l-7.2,t+2.52),pin(2,r+7.2,t+2.52)])
   }
   if(near(t,b)&&near(r-l,8.64)&&edge(l,t,l,t+2.88)&&edge(r,t,r,t+2.88)&&edge(x-21.6,t+1.44,x-14.4,t+1.44)){
    const ref=closest(x,t,/^Y\d+$/,25)
    if(ref)add(ref,closest(x,t,/^\d+MHz$/,19,read),x,t+1.44,[pin(1,x,y+8.64),pin(2,x-21.6,y+1.44),pin(3,x,y-5.76)])
   }
   if(near(r-l,12.96)&&near(t,b)&&edge(l,t,l,t+5.04)&&edge(r,t,r,t+5.04)){
    const ref=closest(x,t,/^SW\d+$/,24)
    if(ref)add(ref,'常开开关',x,t,[pin(1,x-21.6,t+12.24),pin(2,x+21.6,t+12.24)],{type:'switch',value:0})
   }
   if(near(l,r)&&near(b-t,7.2)&&edge(l,t,l,t-7.2)&&edge(l,b,l,b+7.2)&&edge(l-3.6,t,l,b)&&edge(l+3.6,t,l,b)){
    const ref=closest(l+7,y,/^(?:RX|TX|PWR|LED\d+)$/,14)||closest(l+7,y,/^L$/,9,chars.filter(g=>g.rot&&!g.red))
    const color=closest(l+13,y,/^(Red|Green|Yellow)$/,11,read)
    if(ref)add(ref,color?color+' LED':'LED',l,y,[pin('A',l,t-7.2),pin('C',l,b+7.2)],{type:'led',value:2,assumed:'正向压降 2 V，待核对'})
   }
   if(near(t,b)&&near(r-l,16.2)&&edge(r,t,r+5.4,t-3.6)&&edge(r,t,r+5.4,t+3.6)&&edge(r+5.4,t,r+19.8,t)){
    const ref=closest(r,t,/^D\d+$/,13,read.filter(x=>x.red))
    if(ref)add(ref,closest(r,t,/^SS\d+P\d+L$/,14,read),r,t,[pin('P$2',r+19.8,t,'A'),pin('P$1',l,t,'K')],{type:'diode',value:.35,assumed:'正向压降 0.35 V，待核对'})
   }
  }
  for(const w of v.words.filter(w=>/^D[+-]$/.test(w.s))){
   const dot=red.find(r=>r.curves.length===4&&r.curves.some(([a])=>Math.hypot(a[0]-w.x,a[1]-w.y)<9))
   if(!dot)continue
   const x=dot.curves.reduce((s,[a])=>s+a[0],0)/4,y=dot.curves.reduce((s,[a])=>s+a[1],0)/4
   if(!edge(x,y-5.76,x,y-2.16))continue
   const p=pin('X',x,y-5.76)
   if(p.track!=null)add(w.s,'测试点',x,y,[p],{marker:true})
  }
  for(const d of parts)for(const p of d.pins){
   if(p.track!=null)p.net=names.get(p.track)||'#'+p.track
   else if(!d.model.match(/^(FT|328P|USB)/))warnings.push(d.ref+'.'+p.pad+' 未检测到导线')
  }
  // Keep physical pad numbers apart from application pin indices. A grouped
  // reference is one component even when it has several schematic units.
  for(const p of parts)if(p.pins.some(t=>t.fromCad33))warnings.push(p.ref+' 的底焊盘按已知封装共脚映射，非独立图示引脚')
  // Never replace a drawing with just a controller if a peripheral family
  // was visible but its geometry or units could not be resolved.
  const refs=new Set(parts.map(p=>p.ref))
  const missing=new Set()
  for(const w of v.words){
   if(/^(?:RP[0-9]+[A-D]|(?:C|R|SW|U|IC|F|J|L|Y)[0-9]+)$/.test(w.s)){
    const id=w.s.replace(/^(RP[0-9]+)[A-D]$/,'$1')
    if(!refs.has(id))missing.add(id)
   }
  }
  if(missing.size||parts.length===1||warnings.some(s=>s.includes('未检测到导线')))
   throw Error('未覆盖全部可见位号或引脚，保留原图复核：'+[...missing].slice(0,12).join('、'))
  return {parts,sources,warnings,page}
 }
 function projectFrom(report){
  const q=blank('PDF · 第 '+report.page+' 页 · 网络复核')
  q.breadboard=false
  const nets=new Map(),points=new Map(),cols=[0,0,0,0],index=new Map()
  const devices=report.parts.slice().sort((a,b)=>b.pins.length-a.pins.length||a.y-b.y||a.x-b.x)
  for(const [i,d] of devices.entries()){
   const id=d.marker?(d.ref==='D+'?'TP_DP':'TP_DM'):d.ref
   const legs=d.pins.map(t=>t.pad+(t.label?' '+t.label:''))
   const part=template(d.type||'custom',d.model,legs,d.value??0)
   const col=cols.indexOf(Math.min(...cols)),height=100+Math.ceil(legs.length/2)*20
   const sch=pos(220+col*410,60+cols[col]+height/2)
   cols[col]+=height
   const posX=i%5,posY=Math.floor(i/5)
   if(part.type==='led')part.color=({'Red LED':'#d03939','Green LED':'#22944b','Yellow LED':'#d59b14'})[d.model]||part.color
   Object.assign(part,{id,sch,bb:pos(220+posX*340,120+posY*170),pcb:pos(120+posX*225,80+posY*130),evidence34:d})
   q.parts.push(part);points.set(id,sch)
   d.pins.forEach((t,k)=>{
    if(!t.net)return
    if(!nets.has(t.net))nets.set(t.net,[])
    const key=id+':'+k
    nets.get(t.net).push(key);index.set(key,t.net)
   })
  }
  q.board={...q.board,x:0,y:0,w:1150,h:Math.ceil(devices.length/5)*130+60}
  for(const [name,keys] of nets){
   // A short spanning tree preserves all same-net terminals with N-1 links.
   const used=[keys[0]],pending=keys.slice(1)
   while(pending.length){
    let best=Infinity,a,b
    for(const start of used)for(const end of pending){
     const u=points.get(start.split(':')[0]),v=points.get(end.split(':')[0])
     const dist=Math.abs(u.x-v.x)+Math.abs(u.y-v.y)
     if(dist<best){a=start;b=end;best=dist}
    }
    q.wires.push({a,b,id:'W'+(q.wires.length+1),bb:[],sch:[],pcb:[],layer:0,unrouted:true,color:'#008b99',net34:name})
    pending.splice(pending.indexOf(b),1);used.push(b)
   }
  }
  if(devices.some(t=>t.assumed))report.warnings.push('LED 和二极管的正向压降为试算值，待核对')
  q.pdf34={page:report.page,markers:devices.filter(d=>d.marker).length,terminals:index.size,netCount:nets.size,
   warnings:report.warnings,stamp:stamp(q)}
  return validate(q)
 }
 function stamp(q){return JSON.stringify([q.parts.map(p=>[p.id,p.pins,p.sch.r]),q.wires.map(w=>[w.id,w.a,w.b,w.sch])])}
 function tags(q,pins,clean){
  if(!q.pdf34||q.pdf34.stamp!==stamp(q))return null
  const seen=new Set(),svg=[]
  for(const w of q.wires)for(const id of [w.a,w.b]){
   if(seen.has(id)||!pins[id]||typeof w.net34!=='string')continue
   seen.add(id)
   const part=q.parts.find(p=>p.id===id.split(':')[0])
   const {x,y}=pins[id],dir=x<part.sch.x?-1:1
   const name=w.net34,ground=name==='GND',power=/^\+|^\dV|^V(?:USB|IN)$/.test(name)
   const tone=ground?'#31596c':power?'#af4334':'#006a64'
   const hot=!clean&&(selected===w.id||focusNet&&analysis.pinNet[id]===focusNet)
   svg.push('<g '+(clean?'':'class="wirehit" data-wire="'+w.id+'"')+'><path d="M'+x+' '+y+'h'+dir*17+'" stroke="'+tone+'" stroke-width="'+(hot?3:1.5)+'"/><text x="'+(x+dir*21)+'" y="'+(y+4)+'" text-anchor="'+(dir<0?'end':'start')+'" font-family="Consolas,monospace" font-size="11" font-weight="600" fill="'+tone+'">'+esc(name.slice(0,18))+'</text></g>')
  }
  return svg.join('')
 }
 function detail(v,n){
  const section=Blocks35.capture(v,n)
  if(section){
   const q=projectFrom(section)
   q.name='PDF · 第 '+n+' 页 · 端口局部图'
   q.pdf34.detail='tabs'
   return q
  }
  if(!v.words.some(w=>/^CSD\d+[A-Z]\w+$/i.test(w.s)))return null
  try{
   const q=projectFrom(pump(v,n))
   q.name='PDF · 第 '+n+' 页 · 电荷泵局部图'
   q.pdf34.detail=true
   return q
  }catch{return null}
 }
 function fromPage(v,n){
  const local=detail(v,n)
  if(local)return local
  const r=decode(v,n)
  if(!r)return null
  return projectFrom(r)
 }
 function load(q){
  replace(q)
  changeView('sch')
  if(q.pdf34.detail==='tabs')return show('局部端口草稿 · 型号和封装未确认。未标脚号的端口保留原名，禁止直接装配。')
  if(q.pdf34.detail)return show('电荷泵局部草稿 · 双二极管合并封装，输入与输出标注请择一。未包含外围系统。')
  show('第 '+q.pdf34.page+' 页 · '+(q.parts.length-q.pdf34.markers)+' 个器件 · '+q.pdf34.markers+' 个测试点 · '+q.pdf34.netCount+' 组网络。仅逻辑连接，核对封装后再装配。')
 }
 // Fold a matching header interface onto a preassembled carrier, keeping the
 // original sheet separate. Never infer exposed header nets from pin order alone.
 function carrier(q){
  const bad=()=>{throw Error('Nano 排针、芯片或连接有变化，请重新核对原图。')}
  if(!q.pdf34||q.pdf34.stamp!==stamp(q)||!q.parts.some(p=>p.name==='328P-MUR')||!q.parts.some(p=>p.name==='FT232RL'))bad()
  const u=structuredClone(Controllers.nano),edges=new Map()
  for(const w of q.wires)for(const [a,b] of [[w.a,w.b],[w.b,w.a]]){
   if(!edges.has(a))edges.set(a,[])
   edges.get(a).push({id:b,net:w.net34})
  }
  const seen=new Map(),index=new Map(q.parts.map(p=>[p.id,p]))
  for(let i=0;i<u.pins.length;i++){
   const ref=i<15?'J2':'J1',pad=i<15?15-i:i-14,header=index.get(ref)
   const net=u.pins[i]==='5V'?'+5V':u.pins[i]
   if(header?.pins.length!==15||header.pins[pad-1]!==String(pad))bad()
   const start=ref+':'+(pad-1),walk=new Set([start])
   for(const key of walk){
    const [id,n]=key.split(':'),part=index.get(id)
    const proof=part?.evidence34?.pins?.[n]
    if(proof?.net!==net||part.name!==part.evidence34.model)bad()
    for(const step of edges.get(key)||[]){
     if(step.net!==net)bad()
     walk.add(step.id)
    }
   }
   if(walk.size<2||seen.has(net)&&!walk.has(seen.get(net)))bad()
   if(/^(D\d|A\d|AREF|RESET|GND|\+5V)/.test(net)&&![...walk].some(k=>index.get(k.split(':')[0]).name==='328P-MUR'))bad()
   seen.set(net,start)
  }
  const t=blank('Nano V3.3 · 整板插接')
  t.breadboard=true;t.benches14=[{kind:'half',x:0,y:0,cuts:[]}]
  Object.assign(u,{id:'U1',bb:pos(392,228),sch:pos(400,280),pcb:pos(200,140)})
  Module36.mount(q,u)
  t.parts.push(u)
  t.code='// 整板插接 · 已焊排针，USB 朝左。只展开外部端口，不模拟模块内部固件。'
  validate(t)
  const plan=Benches.plan(t)
  if(plan.issues.length||plan.used.size!==30||plan.bus.size!==30)bad()
  return t
 }
 return {inventory:v=>originals.has(v)?Glyph32.recover(originals.get(v),true).words:v.words,detail,carrier,capture,decode,projectFrom,fromPage,load,tags,unchanged:q=>q.pdf34?.stamp===stamp(q)}
})()
