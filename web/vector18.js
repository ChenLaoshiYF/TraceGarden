// Read PDF drawing operations in page coordinates, independent of screen DPI.
const Vector18=(()=>{
 const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
 const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2]
 function capture(page,content,ops,O){
  const view=page.getViewport({scale:1}),stack=[],paths=[],words=[]
  let m=view.transform,dashed=false,ink=""
  function transform(a){
   const [x,y,u,v,p,q]=m
   return [x*a[0]+u*a[1],y*a[0]+v*a[1],x*a[2]+u*a[3],y*a[2]+v*a[3],x*a[4]+u*a[5]+p,y*a[4]+v*a[5]+q]
  }
  for(const t of content.items){
   if(!t.str?.trim())continue
   const [x,y,,,a,b]=transform(t.transform),size=Math.hypot(x,y)||1
   words.push({s:t.str.trim(),x:a+(x*t.width+y*t.height)*.5/size,y:b+(y*t.width-x*t.height)*.5/size,h:t.height||size,w:t.width})
  }
  for(let i=0;i<ops.fnArray.length;i++){
   const code=ops.fnArray[i],args=ops.argsArray[i]
   if(code===O.save||code===O.paintFormXObjectBegin){stack.push([m,dashed,ink]);if(code===O.paintFormXObjectBegin&&args[0])m=transform(args[0])}
   else if(code===O.restore||code===O.paintFormXObjectEnd){[m,dashed,ink]=stack.pop()||[view.transform,false,""]}
   else if(code===O.setStrokeRGBColor)ink=String(args[0])
   else if(code===O.setDash)dashed=!!args[0]?.length
   else if(code===O.transform)m=transform(args)
   else if(code===O.constructPath&&paths.length<(words.length?12000:46000)){
    const data=args[1]?.[0]
    if(!data?.length||data.length>2400||args[0]===O.endPath)continue
    let j=0,from,start
    function point(){
     const x=data[j++],y=data[j++]
     return [m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]]
    }
    const lines=[],curves=[]
    while(j<data.length){
     const k=data[j++]
     if(k===0){from=start=point();continue}
     if(!from||k>4)break
     if(k===2){point();point()}
     if(k===3)point()
     const to=k===4?start:point()
     if(dist(from,to)>.01)(k===2||k===3?curves:lines).push([from,to])
     from=to
    }
    if(lines.length||curves.length)paths.push({lines,curves,dashed,ink,fill:args[0]!==O.stroke&&args[0]!==O.closeStroke})
   }
  }
  return {words,paths,width:view.width,height:view.height}
 }
 const point=t=>[t.x,t.y]
 const near=(a,b,t=.85)=>dist(a,b)<t
 const center=l=>mid(l[0],l[1])
 const length=l=>dist(...l)
 const horizontal=l=>Math.abs(l[0][1]-l[1][1])<.16
 const vertical=l=>Math.abs(l[0][0]-l[1][0])<.16
 const box=ps=>{
  const xs=ps.map(p=>p[0]),ys=ps.map(p=>p[1])
  const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys)
  return {l,r,t,b,x:(l+r)/2,y:(t+b)/2,w:r-l,h:b-t}
 }
 const closest=(arr,cost)=>arr.reduce((best,x)=>!best||cost(x)<cost(best)?x:best,null)
 function num(s){
  const a=s?.replace(/[−–]/g,'-').match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*(MEG|[TGMKkmuµμnpf]?)(?:Ω|[Oo]hm|[FVHA])?\s*$/)
  if(!a)return ''
  const n=Number(a[1])*({'':1,MEG:1e6,M:1e6,G:1e9,T:1e12,K:1e3,k:1e3,m:.001,u:1e-6,µ:1e-6,μ:1e-6,n:1e-9,p:1e-12,f:1e-15}[a[2]])
  return String(+n.toPrecision(10))
 }
 function analyze(v){
  const words=v.words,notes=words.find(w=>/Design Notes|^Notes$/i.test(w.s)&&w.y>315)
  const desc=words.find(w=>/Design Description|^Description$/i.test(w.s)&&w.y>140)
  // Landscape CAD sheets often carry matching numbered grid ticks along
  // both long edges. Their drawing area moves with the printed border.
  const ticks=words.slice(0,12).filter(t=>/^\d{1,2}$/.test(t.s))
  const frame=!v.region19&&!v.panel31&&v.width>v.height&&ticks.length>=6&&[0,2,4].every(i=>{
   const a=ticks[i],b=ticks[i+1]
   return a.s===b.s&&Math.abs(a.x-b.x)<2&&Math.abs(a.y-b.y)>v.height*.8
  })&&new Set(ticks.slice(0,6).map(t=>t.s)).size===3
  const top=frame?Math.min(ticks[0].y,ticks[1].y):0
  const low=frame?top:desc?desc.y:Math.min(215,v.height*.28)
  const high=frame?Math.max(ticks[0].y,ticks[1].y):notes?.y||v.height-45
  const inside=o=>v.region19||o.y>low&&o.y<high&&(frame||o.x>15&&o.x<v.width-15)
  const text=words.filter(inside).map(t=>({...t})),labels=[],parts=[],warnings=[],used=new Set()
  // A PDF can store a designator, its subscript and value as three runs.
  // Join a horizontal value and a smaller, lowered functional subscript.
  // Only combine runs on the same baseline, never adjacent numeric columns.
  for(const t of text.filter(t=>/^[RC]$/.test(t.s))){
   const sub=text.find(s=>/^(?:[gfs]\d{1,2}|fil(?:t)?\d*|fINA)$/i.test(s.s)&&s.h<t.h*.92&&
    s.x>t.x&&s.x-t.x<t.h*1.9&&s.y>t.y&&s.y-t.y<t.h*.65)
   if(!sub)continue
   const val=closest(text.filter(s=>s.x>sub.x&&s.x-sub.x<t.h*3.1&&Math.abs(s.y-t.y)<t.h*.27&&num(s.s)!==''),s=>s.x-sub.x)
   if(val){
    const left=t.x-t.w/2,right=val.x+val.w/2
    t.x=(left+right)/2;t.w=right-left;t.s+=sub.s+' '+val.s
   }
  }
  for(const t of text.filter(t=>/^[RC]$/.test(t.s))){
   const sub=text.find(s=>/^[A-Z]\d?$/.test(s.s)&&s.x>t.x&&s.x-t.x<t.h*1.2&&s.y>t.y&&s.y-t.y<t.h*.65&&s.h<t.h)
   if(!sub)continue
   const val=closest(text.filter(s=>s.x>sub.x&&s.x-sub.x<t.h*3&&Math.abs(s.y-t.y)<t.h*.32&&num(s.s)!==''),s=>s.x-sub.x)
   if(val)labels.push({...t,x:(t.x+val.x)/2,w:val.x-t.x+val.w,ref:t.s+sub.s,family:t.s,raw:val.s})
  }
  for(const t of text.filter(t=>t.s==='V')){
   const f=text.find(a=>/^(CC|EE|dd|ss|ref|pu|s|cm)$/i.test(a.s)&&a.x>t.x&&a.x-t.x<t.h*1.6&&Math.abs(a.y-t.y)<t.h*.6)
   if(!f)continue
   const val=text.find(a=>num(a.s)&&a.x>f.x&&a.x-f.x<t.h*2.1&&Math.abs(a.y-t.y)<t.h*.4)
   t.s+=f.s+(val?' '+val.s:'')
  }
  for(const t of text){
   if(/^BATT\s+[-+.0-9]/i.test(t.s))t.s=t.s.replace(/^BATT/i,"Vbatt")
   const a=t.s.match(/^((?:SD|[RCULDQT])\d+[a-zA-Z]?|[RC](?:flt|filt?|[fgs])\d{1,2}(?=\s+\d|$)|[RC]flt(?=$)|[RC][a-zA-Z]{1,9}(?=\s+\d)|V(?:[a-zA-Z_0-9+-]*))\s*(.*)$/)
   if(!a||t.s.length>35)continue
   const ref=a[1],family=ref.startsWith('SD')?'D':ref[0]
   let raw=a[2].trim()
   if(!raw&&family!=='V'){
    const b=closest(text.filter(z=>z!==t&&Math.abs(z.y-t.y)<t.h*1.4&&Math.abs(z.x-t.x)<t.h*6&&
      (family==='U'?/^[A-Z]+\d/.test(z.s):num(z.s)!=='')),z=>dist(point(z),point(t)))
    if(b)raw=b.s
   }
   if(family==='V'&&!num(raw))continue
   labels.push({...t,ref,family,raw})
  }
  // Split functional subscripts (C LOAD, R ISO) are graphical runs, not values.
  for(const t of text.filter(t=>/^[RC]$/.test(t.s))){
   const sub=text.find(s=>/^(LOAD|ISO|LINE[+−-])$/i.test(s.s)&&s.x>t.x&&s.x-t.x<t.h*2.3&&s.y>t.y&&s.y-t.y<t.h*.65)
   if(!sub)continue
   const val=closest(text.filter(s=>s.y>t.y&&s.y-t.y<t.h*1.85&&Math.abs(s.x-t.x)<t.h*1.4&&num(s.s)&&
     (t.s==='C'?/F$/.test(s.s):!/[FVA]$/.test(s.s))),s=>dist(point(t),point(s)))
   labels.push({...t,ref:t.s+sub.s.toUpperCase().replace('−','-'),family:t.s,raw:val?.s||''})
  }
  for(const w of text.filter(t=>/^AMC23C14$/i.test(t.s))){
   if(['IN','REF','GND1','GND2','VDD1','VDD2','OUT1','OUT2'].every(name=>text.some(s=>s.s===name&&dist(point(w),point(s))<110))){
    labels.push({...w,ref:'UISO',family:'U',raw:'AMC23C14'})
   }
  }
  const isolated=labels.some(t=>t.raw==='AMC23C14')
  if(isolated)for(const t of text.filter(w=>/^Z\d+$/.test(w.s))){
   const value=text.find(w=>/^\d+(?:\.\d+)?\s*V$/.test(w.s)&&Math.abs(t.x-w.x)<t.h&&w.y>t.y&&w.y-t.y<t.h*2)
   labels.push({...t,ref:t.s,family:'D',raw:value?.s||''})
  }
  // A family-labelled level translator can be built with separate single-channel devices.
  const adc=text.some(w=>w.s==='ADS8319')&&text.some(w=>w.s==='INP')&&text.some(w=>w.s==='INM')&&text.some(w=>/OPA365$/.test(w.s))
  const translator=adc||text.some(t=>/^(?:U\d+\s+)?OPA[xX]206A?$/.test(t.s))&&text.some(t=>/^[-−]15\s*V$/i.test(t.s))
  const ldo=text.some(w=>w.s==='TPS7A3901')&&['INP','INN','OUTP','OUTN','GND','FBP','FBN','BUF'].every(name=>text.some(w=>w.s===name))
  const excluded=new Set()
  const converters=text.filter(t=>/^ADS(?:7057|8910B|8860|8568)$/.test(t.s)&&
   text.some(z=>/^(?:AINP|INP|CH_xx)$/.test(z.s)&&dist(point(z),point(t))<94))
  const precision=converters.length>0
  const marks=labels.filter(l=>'RCU'.includes(l.family))
  const inferred=!marks.length
  if(inferred){
   for(const t of text.filter(t=>/^[RC]$/.test(t.s))){
    const sub=closest(text.filter(s=>/^(?:\d{1,3}|[A-Z]{1,6})$/.test(s.s)&&s.x>t.x&&s.x-t.x<t.h*2.7&&s.y>t.y&&s.y-t.y<t.h*.75&&s.h<t.h),s=>dist(point(s),point(t)))
    if(!sub)continue
    const val=closest(text.filter(s=>/^\d+(?:\.\d+)?\s*[kmMµμunp]?[FΩ]?$/.test(s.s)&&dist(point(t),point(s))<t.h*5&&s!==sub&&s.h>=t.h*.95),s=>dist(point(s),point(t))+(Math.abs(s.y-t.y)<2?0:Math.abs(s.x-t.x)*.9))
    // A numbered subscript can be valid even when the value is on another page.
    const numbered=/^\d{1,3}$/.test(sub.s)&&Math.abs(sub.x-sub.w/2-t.x-t.w/2)<t.h*.35
    const below=numbered&&text.find(s=>s!==sub&&s.h>=t.h*.8&&s.y>t.y+t.h*.7&&s.y<t.y+t.h*1.7&&Math.abs(t.x-s.x)<t.h&&num(s.s)!=='')
    if(v.panel31&&/^(?:SHUNT|LIMIT|SENSE|DELAY)$/i.test(sub.s)){
     const suffix=val&&/^\d$/.test(val.s)&&Math.abs(val.y-sub.y)<sub.h*.5?val.s:''
     labels.push({...t,ref:t.s+sub.s+suffix,family:t.s,raw:''});marks.push(labels.at(-1))
     continue
    }
    if(!val&&!numbered)continue
    labels.push({...t,ref:t.s+sub.s,family:t.s,raw:below?.s||val?.s||''})
    marks.push(labels.at(-1))
   }
   for(const t of text.filter(t=>/^(?:DAC|XTR|TPS7A|TPS|INA|SN|LDO|LM|ADS|REF)\d{3,}[A-Z0-9-]*$/i.test(t.s))){
    if(!text.some(s=>/^(?:VDD|GND|VOUT|OUT|EN|AVDD)$/.test(s.s)&&dist(point(s),point(t))<160))continue
    labels.push({...t,ref:'U'+(marks.length+1),family:'U',raw:t.s})
    marks.push(labels.at(-1))
   }
   if(marks.length)warnings.push('位号分离或缺失，按空间匹配。必须对照原图检查漏件和脚序。')
  }
  // Some schematics print only engineering values. Require multiple
  // explicit capacitances and a chip label before using synthetic refs.
  const anonymous=!marks.length&&!v.panel31&&text.filter(t=>/^\d+(?:\.\d+)?[pnuµμ]F$/.test(t.s)).length>=3&&
   text.some(t=>/^(?:THS|OPA|ADS|INA)\d{3,}[A-Z0-9-]*$/.test(t.s))
  if(anonymous){
   const values=text.filter(t=>/^\d+(?:\.\d+)?(?:[kMΩ]|[pnuµμ]F)?$/.test(t.s)&&t.h<10)
   for(const t of values){
    const family=t.s.endsWith('F')?'C':'R'
    labels.push({...t,ref:family,family,raw:t.s})
   }
   warnings.push('图纸只有数值，按符号距离预填。位号为临时编号，请核对器件、单位与引脚。')
  }
  if(!marks.length&&!v.panel31&&!anonymous)return {parts,warnings:['未找到带位号的矢量电路'],labels}
  const ymin=v.panel31?0:Math.min(...labels.map(a=>a.y))-125,ymax=inferred?high:Math.max(...labels.map(a=>a.y))+125
  const adcShapes=[],dacShapes=[],lines=[],diags=[],tri=[],rects=[],round=[],dots=[],junctions=[]
  for(const p of v.paths){
   const bb=box([...p.lines,...p.curves].flat())
   if(!inside(bb)||bb.y<ymin||bb.y>ymax||bb.w>v.width*.95)continue
   if(isolated&&p.dashed)continue
   const ls=p.lines
   if(p.curves.length>=3&&(Math.abs(bb.w-bb.h)<1.5||
      translator&&!p.fill&&(p.curves.length===6||adc&&p.curves.length===4)&&Math.abs(bb.w-bb.h)<Math.max(bb.w,bb.h)*.18)){

    if(p.fill&&bb.w<8)dots.push(Object.assign(point(bb),{radius:Math.min(bb.w,bb.h)/2}))
    if(bb.w>6&&bb.w<48&&!p.fill)round.push(bb)
    continue
   }
   if(!ls.length||p.curves.length)continue
   if(precision&&ls.length===5&&near(ls[0][0],ls[4][1],.35)&&
     converters.some(t=>t.x>bb.l&&t.x<bb.r&&t.y>bb.t&&t.y<bb.b))continue
   if(adc&&ls.length===5&&near(ls[0][0],ls[4][1],.35)&&bb.h>20&&
     ls.filter(vertical).length===1&&ls.filter(horizontal).length===2&&text.some(w=>w.s==='ADS8319'&&w.x>bb.l&&w.x<bb.r&&w.y>bb.t&&w.y<bb.b)){
    if(!adcShapes.some(a=>near(point(a),point(bb))))adcShapes.push(bb)
    continue
   }
   if(ls.length===5&&near(ls[0][0],ls[4][1],.35)&&bb.h>15&&ls.filter(vertical).length===1&&ls.filter(horizontal).length===2&&
      text.some(w=>w.s==='DAC'&&w.x>bb.l&&w.x<bb.r&&w.y>bb.t&&w.y<bb.b)){
    dacShapes.push(bb);continue
   }
   if(ls.length===4&&near(ls[0][0],ls[3][1],.35)&&Math.min(bb.w,bb.h)<1&&ls.every(l=>vertical(l)||horizontal(l))){
    if(!p.fill&&bb.w>2)lines.push([[bb.l,bb.y],[bb.r,bb.y]])
    continue
   }
   if(ls.length===4&&near(ls[0][0],ls[3][1],.3)&&Math.min(bb.w,bb.h)>2&&ls.every(l=>vertical(l)||horizontal(l))){
    const sensor=text.find(t=>/^(NTC|PTC)$/i.test(t.s)&&dist(point(t),point(bb))<Math.max(bb.w,bb.h)*1.85)
    if(sensor&&Math.max(bb.w,bb.h)>Math.min(bb.w,bb.h)*1.8){
     if(!parts.some(p=>near(point(p),point(bb)))){
      const ports=bb.h>bb.w?[[bb.x,bb.t],[bb.x,bb.b]]:[[bb.l,bb.y],[bb.r,bb.y]]
      parts.push({...bb,ref:'RT'+(1+parts.length),type:'resistor',model:sensor.s,value:'',ports,pins:['1','2']})
      warnings.push(sensor.s+' 请填写工作温度下的实测阻值')
     }
     continue
    }
   }
   if(ls.length===1&&!p.fill&&!horizontal(ls[0])&&!vertical(ls[0])&&bb.w>3&&bb.w<14&&Math.abs(bb.w-bb.h)<.15&&v.paths.some(q=>q.lines.length===1&&vertical(q.lines[0])&&q.lines[0].some(z=>ls[0].some(t=>near(z,t,.22))))&&v.paths.some(q=>q.lines.length===1&&horizontal(q.lines[0])&&q.lines[0].some(z=>ls[0].some(t=>near(z,t,.22))))){
    lines.push(ls[0]);continue
   }
   if(ls.length===3&&near(ls[0][0],ls[2][1],.35)&&bb.w>3&&bb.h>3){
    const side=ls.find(l=>vertical(l)||horizontal(l))
    if(side&&ls.filter(l=>!vertical(l)&&!horizontal(l)).length===2){
     if(!junctions.some(a=>near(point(a),point(bb))))junctions.push({...bb,side,tip:ls.flat().find(z=>side.every(q=>!near(q,z)))})
     if(bb.w<=10||bb.h<=10)continue
    }
   }
   if(ls.length>=3&&near(ls[0][0],ls.at(-1)[1],.35)&&bb.w>10&&bb.h>10){
    if(ls.length===3&&ls.some(vertical)&&ls.filter(l=>!vertical(l)&&!horizontal(l)).length===2){
     if(!tri.some(a=>near(point(a),point(bb))))tri.push({...bb,ls})
     continue
    }
    if(ls.length===4&&ls.every(l=>horizontal(l)||vertical(l))){
     if(!rects.some(a=>near(point(a),point(bb))))rects.push(bb)
     continue
    }
   }
   if(p.fill||ls.length>30)continue
   for(const l of ls){
    if(length(l)<.35)continue
    if(horizontal(l)||vertical(l))lines.push(l)
    else if(length(l)<18)diags.push(l)
   }
  }
  if(lines.length>(frame?3200:1700)||diags.length>1300||labels.length>(frame?220:120))return {parts,warnings:['图形数量超出单图限制'],labels}
  const bind=(family,o,range,offset=0)=>{
   const cost=t=>Math.hypot(Math.max(0,Math.abs(t.x-o.x)-t.w*.38),t.y-o.y-offset)
   const t=closest(labels.filter(t=>t.family===family&&!used.has(t)),cost)
   if(!t||cost(t)>range)return null
   used.add(t);return t
  }
  const add=(type,tag,bb,ports,pins,value,model='')=>{
   const base=tag?.ref||({amp:'U',ic:'U',resistor:'R',capacitor:'C',battery:'V',input:'IN',ground:'GND'}[type]||'X')
   let ref=base,i=1
   while(parts.some(p=>p.ref===ref))ref=base+'_'+(++i)
   parts.push({...bb,ref,type,value,model,ports,pins})
  }
  for(const b of dacShapes){
   const model=closest(text.filter(w=>/^DAC121S101QML-SP$/i.test(w.s)&&w.x>b.l&&w.x<b.r+b.w*.3&&Math.abs(w.y-b.b)<b.h*.55),w=>dist(point(b),point(w)))
   if(!model)continue
   const pin=(axis,edge)=>closest(lines.filter(l=>vertical(l)===(axis===1)&&length(l)>3).flat().filter(p=>Math.abs(p[axis]-edge)<1.6&&
    (axis===1?p[0]>b.l&&p[0]<b.r:Math.abs(p[1]-b.y)<1.5)),p=>dist(point(b),p))
   const ports=[pin(1,b.t),pin(0,b.r),pin(1,b.b)]
   if(!ports.every(Boolean))continue
   add('ic',{ref:'UDAC'},b,ports,['VA','VOUT','GND'],'',model.s)
   warnings.push('DAC 仅画出模拟端，需补齐 SYNC、SCLK、DIN 和电源去耦。')
  }
  for(const b of adcShapes){
   const names=['INP','INM']
   const ports=names.map(name=>{
    const tag=text.find(w=>w.s===name&&w.x>b.l&&w.x<b.r&&w.y>b.t&&w.y<b.b)
    if(!tag)return null
    return closest(lines.filter(horizontal).flat().filter(p=>p[0]>=b.l&&p[0]<b.x&&Math.abs(p[1]-tag.y)<tag.h*.75),p=>dist(p,point(tag)))
   })
   if(ports.every(Boolean)&&!near(ports[0],ports[1])){
    add('ic',{ref:'UADC'},b,ports,names,'','ADS8319')
    warnings.push('ADS8319 图中仅有模拟输入，需补齐供电、参考、数字接口和去耦。')
   }
  }
  // ADC symbols can be a pentagon or five separate paths. Follow only
  // leads aligned with printed port names. Never invent serial connections.
  for(const model of converters){
   // A separately drawn case also needs all three orthogonal edges
   // removed, or its supply, ground and reference pins become one net.
   for(const r of lines.filter(l=>vertical(l)&&length(l)>24&&l[0][0]>model.x&&
     l[0][0]-model.x<76&&Math.abs(center(l)[1]-model.y)<length(l)*.24)){
    const edges=r.map(pt=>lines.find(l=>horizontal(l)&&length(l)>24&&l.some(p=>near(p,pt))&&Math.min(l[0][0],l[1][0])<model.x))
    if(edges.every(Boolean)&&Math.abs(length(edges[0])-length(edges[1]))<1)for(const l of [r,...edges])excluded.add(l)
   }
   const names=[],ports=[]
   const side=text.filter(t=>/^(?:AIN[PM]|IN[PM]|CH_xx)$/.test(t.s)&&t.x<model.x&&
    model.x-t.x<90&&Math.abs(t.y-model.y)<56)
   for(const t of side){
    const ends=lines.filter(l=>horizontal(l)&&length(l)>3).map(l=>l[0][0]>l[1][0]?l[0]:l[1])
    const tap=closest(ends.filter(p=>Math.abs(p[1]-t.y)<t.h*1.1&&p[0]<t.x&&t.x-p[0]<t.h*6),p=>dist(p,point(t)))
    if(!tap)continue
    names.push(t.s);ports.push(tap)
   }
   if(!names.length)continue
   for(const t of text.filter(t=>/^(?:GND|AVDD|DVDD|RVDD|VREF|HVDD|HVSS)$/i.test(t.s)&&
    Math.abs(t.x-model.x)<56&&Math.abs(t.y-model.y)<56)){
    const below=t.s==='GND'
    const candidates=lines.filter(l=>vertical(l)&&length(l)>3&&Math.abs(l[0][0]-t.x)<t.h*1.4)
     .flat().filter(p=>(p[1]-t.y)*(below?1:-1)>0&&Math.abs(p[1]-t.y)<t.h*3.4)
    const tap=closest(candidates,p=>dist(p,point(t)))
    if(!tap||names.includes(t.s.toUpperCase()))continue
    names.push(t.s.toUpperCase());ports.push(tap)
   }
   const bb=box([...ports,[model.x+model.w*.65,model.y+model.h],[model.x,model.y-model.h]])
   add('ic',{ref:'UADC'},bb,ports,names,'',model.s)
   warnings.push(model.s+' 仅提取图中可见端子，需核对供电、数字接口、封装与去耦。')
  }
  // A component outline does not carry current. Find isolated zigzag chains.
  const pending=new Set(diags)
  for(const first of pending){
   const chain=[first];pending.delete(first)
   for(const l of chain)for(const b of pending)if(l.some(p=>b.some(q=>near(p,q,.24)))){chain.push(b);pending.delete(b)}
   if(chain.length<6||chain.length>24)continue
   const b=box(chain.flat()),hor=b.w>b.h
   if(Math.max(b.w,b.h)<2*Math.min(b.w,b.h)||Math.min(b.w,b.h)<1.5)continue
   const t=bind('R',b,Math.max(15,b.w,b.h)*1.6)||bind('R',b,Math.max(30,b.w,b.h)*1.15)
   const ports=hor?[[b.l,b.y],[b.r,b.y]]:[[b.x,b.t],[b.x,b.b]]
   add('resistor',t,b,ports,['1','2'],num(t?.raw))
  }
  if(precision){
   // Jointly match adjacent labels to parallel devices, independent of
   // PDF drawing order. Penalise combinations which invert their order.
   const resistors=parts.filter(p=>p.type==='resistor')
   const tags=labels.filter(t=>t.family==='R')
   const cost=(r,t)=>Math.hypot(r.x-t.x,r.y-t.y)
   for(const a of resistors)for(const b of resistors){
    if(a===b||Math.abs(a.x-b.x)>3||a.y>=b.y||b.y-a.y>32)continue
    const u=tags.find(t=>a.ref===t.ref),v=tags.find(t=>b.ref===t.ref)
    if(u&&v&&u.y>v.y&&cost(a,v)+cost(b,u)<cost(a,u)+cost(b,v)){
     for(const k of ['ref','value'])[a[k],b[k]]=[b[k],a[k]]
    }
   }
  }
  if(dacShapes.length){
   // Some schematics print the designator and resistance on opposite sides.
   const tags=labels.filter(t=>t.family==='R'),assigned=new Set()
   for(const r of parts.filter(p=>p.type==='resistor')){
    const cost=t=>Math.hypot((r.w>r.h?2:1)*(t.x-r.x),(r.w>r.h?1:2)*(t.y-r.y))
    const tag=closest(tags.filter(t=>!assigned.has(t)),cost)
    if(!tag||cost(tag)>tag.h*3.6)continue
    assigned.add(tag);used.add(tag);r.ref=tag.ref
    const other=text.filter(t=>/^\d+(?:\.\d+)?[kM]Ω?$/.test(t.s)&&Math.abs(t.x-r.x)<tag.h*.8&&(t.y-r.y)*(tag.y-r.y)<0&&Math.abs(t.y-r.y)<tag.h*2.5)
    r.value=num(tag.raw)||(other.length===1?num(other[0].s):'')
   }
  }
  const on=(p,l,d=1.05)=>horizontal(l)?Math.abs(p[1]-l[0][1])<d&&Math.abs(p[0]-center(l)[0])<=length(l)/2+d:
    Math.abs(p[0]-l[0][0])<d&&Math.abs(p[1]-center(l)[1])<=length(l)/2+d
  // Resolve pairs of adjacent vertical resistors with offset labels.
  const upright=parts.filter(p=>p.type==='resistor'&&p.h>p.w)
  for(const a of upright)for(const b of upright){
   if(a.x>=b.x||b.x-a.x>2*a.h||Math.abs(a.y-b.y)>1)continue
   const l=labels.find(t=>t.ref===a.ref),r=labels.find(t=>t.ref===b.ref)
   if(!l||!r||l.x<=r.x||Math.abs(l.y-r.y)>l.h)continue
   ;[a.ref,b.ref]=[b.ref,a.ref]
   ;[a.value,b.value]=[b.value,a.value]
  }
  const bars=lines.filter(l=>length(l)>2&&length(l)<48)
  const touched=(p,vert)=>lines.some(l=>vertical(l)===vert&&l.some(a=>near(p,a,1.5)))
  const grounds=[],taps=[]
  if(anonymous){
   for(const j of junctions){
    if(!horizontal(j.side)||!j.tip||Math.abs(j.w-2*j.h)>.4)continue
    const p=center(j.side)
    if(lines.some(l=>vertical(l)&&Math.abs(center(l)[0]-p[0])<.25&&
      Math.min(l[0][1],l[1][1])<p[1]&&Math.max(l[0][1],l[1][1])>p[1]))grounds.push(p)
   }
   for(const model of text.filter(t=>/^ADS\d{3,}$/.test(t.s))){
    const pins=[],ports=[]
    for(const c of text.filter(t=>/^ADC [AB]$/.test(t.s)&&Math.abs(t.x-model.x)<60&&Math.abs(t.y-model.y)<190)){
     const candidates=lines.filter(l=>horizontal(l)&&length(l)>12).map(l=>l[0][0]>l[1][0]?l[0]:l[1])
      .filter(p=>c.x>p[0]&&c.x-p[0]<c.h*5&&Math.abs(p[1]-c.y)<c.h*1.6)
     if(candidates.length!==2)continue
     ports.push(...candidates.sort((a,b)=>a[1]-b[1]))
     pins.push(c.s.slice(-1)+'_TOP',c.s.slice(-1)+'_BOTTOM')
    }
    if(ports.length===4){
     add('ic',{ref:'UADC'},box([...ports,[model.x+model.w,model.y]]),ports,pins,'',model.s)
     warnings.push(model.s+' 只保留输入端的上、下位置，极性与物理脚号未确认。')
    }
   }
  }
  // A stack of four alternating plates may be a variable common-mode
  // supply. Check it before treating two unequal plates as a ground.
  if(precision)for(const a of bars.filter(horizontal)){
   const [x,y]=center(a),n=length(a)
   if(n<5||n>25||excluded.has(a)||!touched([x,y],true))continue
   const plate=(dy,ratio)=>bars.find(l=>horizontal(l)&&Math.abs(center(l)[0]-x)<.32&&Math.abs(center(l)[1]-y-n*dy)<n*.07&&Math.abs(length(l)/n-ratio)<.07)
   const stack=[a,plate(.32,.5),plate(.64,1),plate(.96,.5)]
   if(!stack.every(Boolean)||!touched(center(stack[3]),true))continue
   const cm=text.find(t=>/^CM$/i.test(t.s)&&dist(point(t),[x,y])<n*2.8)
   if(!cm)continue
   stack.forEach(l=>excluded.add(l))
   add('input',{ref:'VCM'},box(stack.flat()),[center(a),center(stack[3])],['+','−'],'','共模电压输入')
  }
  for(const a of bars){
   const x=center(a),n=length(a),hor=horizontal(a)
   if(!touched(x,hor)||excluded.has(a))continue
   if(hor&&n>8&&n<22){
    const short=bars.find(l=>horizontal(l)&&Math.abs(center(l)[0]-x[0])<.3&&Math.abs(length(l)/n-.265)<.04&&Math.abs((center(l)[1]-x[1])/n-.42)<.06)
    const middle=short&&bars.find(l=>horizontal(l)&&Math.abs(length(l)/n-.65)<.03&&near(center(l),mid(x,center(short)),.3))
    if(middle){grounds.push(x);excluded.add(a);excluded.add(short);excluded.add(middle);continue}
   }
   // Double-cell batteries: two long plates, intervening short plates,
   // and an actual lead after the last plate. Ignore decorative paths.
   if(hor&&n>=4&&n<26){
    const mate=bars.find(l=>l!==a&&horizontal(l)&&Math.abs(center(l)[0]-x[0])<.34&&
     Math.abs(length(l)/n-1)<.065&&Math.abs(dist(center(l),x)/n-.48)<.11&&!excluded.has(l))
    if(mate){
     const delta=center(mate)[1]-x[1],end=[x[0],x[1]+1.5*delta]
     const short=bars.some(l=>horizontal(l)&&Math.abs(length(l)/n-.61)<.15&&dist(center(l),[x[0],x[1]+delta/2])<.68)
     if(short&&touched(end,true)&&!lines.some(l=>vertical(l)&&on(x,l,.18)&&on(end,l,.18))){
      const bb=box([...a,...mate]),tag=bind('V',bb,n*3.7)
      const name=closest(text.filter(t=>/^V(?:cm|i[0-9]*|in|ac)$/i.test(t.s)),t=>dist(point(t),point(bb)))
      if(tag||name&&dist(point(name),point(bb))<n*2.65){
       if(tag)add('battery',tag,bb,[x,end],['+','−'],num(tag.raw))
       else add('input',{ref:name.s},bb,[x,end],['+','−'],'',name.s)
       excluded.add(a);excluded.add(mate)
       continue
      }
     }
    }
   }
   for(const b of bars){
    if(b===a||excluded.has(a)||horizontal(b)!==hor)continue
    const y=center(b),d=dist(x,y)/n
    if(d<.14||d>.85||Math.abs(x[hor?0:1]-y[hor?0:1])>Math.max(.28,n*.083))continue
    if(hor&&(Math.abs(length(b)/n-.5)<.095||Math.abs(length(b)/n-2/3)<.04&&bars.some(k=>horizontal(k)&&Math.abs(center(k)[0]-x[0])<.3&&Math.abs(Math.abs(center(k)[1]-x[1])-n*.5)<.6&&Math.abs(length(k)/n-1/3)<.05))&&Math.abs(d-.25)<.08){
     grounds.push(x);excluded.add(a);excluded.add(b)
    }
    if(Math.abs(length(b)/n-1)>.06||excluded.has(b)||excluded.has(a))continue
    const bb=box([...a,...b]),ports=[x,y].sort((l,r)=>l[hor?1:0]-r[hor?1:0])
    if(d>.27&&touched(y,hor)){
     let t=bind('C',bb,n*(precision?3.25:2.7))
     if(!t&&ldo){
      const value=closest(text.filter(w=>/^\d+(?:\.\d+)?\s*[pnuµμm]?F$/.test(w.s)&&!used.has(w)),w=>dist(point(w),point(bb)))
      if(value&&dist(point(value),point(bb))<n*2.6){
       used.add(value);t={ref:'C',raw:value.s}
      }
     }
     if(!t)continue
     add('capacitor',t,bb,ports,['1','2'],num(t.raw))
    }else if(d<.535&&hor){
     const end=[x[0],x[1]+Math.sign(y[1]-x[1])*n*.68]
     if(!touched(end,true))continue
     if(parts.some(t=>['input','battery'].includes(t.type)&&dist(point(t),point(bb))<n*.65))continue
     const tag=bind('V',bb,n*3.7)
     if(!tag){
      const name=closest(text.filter(t=>/^V[a-zA-Z0-9_]+$/.test(t.s)),t=>dist(point(t),point(bb)))
      const val=closest(text.filter(t=>num(t.s)),t=>dist(point(t),point(bb)))
      if(val&&dist(point(val),point(bb))<n*2){
       add('battery',null,bb,[x,end],['+','−'],num(val.s));excluded.add(a);excluded.add(b);continue
      }
      if(name&&dist(point(name),point(bb))<n*2.4){
       add('input',{ref:name.s},bb,[x,end],['+','−'],'',name.s);excluded.add(a);excluded.add(b);continue
      }
     }
     add('battery',tag,bb,[x,end],['+','−'],num(tag?.raw))
    }else continue
    excluded.add(a);excluded.add(b)
   }
  }
  // A diode drawing can contain a continuous centre stroke. Split it at
  // the symbol, otherwise its anode and cathode are merged by the tracer.
  for(const b of junctions){
   const hor=vertical(b.side),a=center(b.side),k=b.tip
   if(!k||!bars.some(l=>vertical(l)===hor&&near(center(l),k,.45)&&Math.abs(length(l)-length(b.side))<1))continue
   const shunt=labels.find(t=>!used.has(t)&&t.family==='U'&&/^TLV431[AB]?$/i.test(t.raw)&&dist(point(t),point(b))<4*b.h)
   if(shunt&&!hor){
    const ref=lines.flat().find(p=>Math.abs(p[1]-b.y)<.45&&Math.abs(Math.abs(p[0]-b.x)-b.w/2)<.45)
    if(ref){
     used.add(shunt)
     add('ic',shunt,b,[ref,k,a],['REF','K','A'],'',shunt.raw)
     warnings.push(shunt.ref+' 按 DBZ 三脚转接，请核实封装。无闭环稳压仿真模型。')
     continue
    }
   }
   const t=bind('D',b,Math.max(b.w,b.h)*2.8)
   if(!t)continue
   for(const l of lines.slice()){
    if(horizontal(l)!==hor||!on(a,l,.4)||!on(k,l,.4))continue
    excluded.add(l)
    for(const p of l){
     const q=dist(a,p)<dist(k,p)?a:k
     if(!near(p,q))lines.push([p,q])
    }
   }
   add('diode',t,b,[a,k],['A','K'],t.ref.startsWith('SD')?'0.3':'0.7',t.raw)
   warnings.push(t.ref+' 正向压降暂取 '+parts.at(-1).value+' V')
   const i=tri.findIndex(t=>near(point(t),point(b)))
   if(i>=0)tri.splice(i,1)
  }
  const ammeters=[]
  for(const b of round){
   let ports=[[b.x,b.t],[b.x,b.b]]
   // A filled source can hide an unbroken vertical stroke. Cut it at
   // both contacts before grouping nets, including duplicate strokes.
   const source=labels.find(t=>t.family==='V'&&dist(point(t),point(b))<b.w*1.6&&num(t.raw)!=='')
   const load=text.find(t=>/^I_LOAD$/i.test(t.s)&&dist(point(t),point(b))<b.w*2)
   if(source||load){
    for(const l of lines.slice()){
     if(!vertical(l)||!ports.every(p=>on(p,l,.4)))continue
     excluded.add(l)
     for(const p of l){
      const q=p[1]<b.y?ports[0]:ports[1]
      if(!near(p,q,.3))lines.push([p,q])
     }
    }
    if(source&&ports.every(p=>touched(p,true))&&text.some(t=>t.s==='+'&&dist(point(t),point(b))<b.w*.48)){
     used.add(source)
     add('battery',source,b,ports,['+','−'],num(source.raw))
     continue
    }
   }
   if(translator){
    const contact=ports.map(p=>closest(lines.filter(vertical).flat().filter(q=>dist(p,q)<Math.max(2,b.w*.14)),q=>dist(p,q)))
    if(contact.every(Boolean))ports=contact
   }
   if(!ports.every(p=>touched(p,true))){
    ports=[[b.l,b.y],[b.r,b.y]]
    if(!ports.every(p=>touched(p,false)))continue
   }
   const name=closest(text.filter(t=>/^[VI][a-z0-9_]*$/i.test(t.s)),z=>dist(point(z),point(b)))
   const dc=closest(text.filter(t=>/^I[a-zA-Z_0-9]*\s+\d/i.test(t.s)),t=>dist(point(t),point(b)))
   const tag=name&&dist(point(name),point(b))<b.w*2?{ref:name.s}:null
   const meter=text.find(t=>/^[VA]$/.test(t.s)&&dist(point(t),point(b))<b.w*.33)
   if(meter){
    if(meter.s==='A')ammeters.push(ports)
    warnings.push(meter.s==='A'?'串联电流表按理想短接处理，需另接仪表':'检测到电压表，需另接测量端子')
    continue
   }
   const arrow=junctions.find(t=>near(point(t),point(b),b.w*.23)&&t.w<b.w*.7&&t.h<b.h*.7&&t.tip)
   if(!arrow&&tag&&/^I$/i.test(tag.ref)&&text.some(t=>/^V$/.test(t.s)&&dist(point(t),point(b))<b.w*1.7))tag.ref='Vin'
   if(dc&&dist(point(dc),point(b))<b.w*2.25){
    const [ref,...v]=dc.s.split(/\s+/)
    if(num(v.join(''))){
     if(arrow&&dist(ports[0],arrow.tip)<dist(ports[1],arrow.tip))ports.reverse()
     add('current',{ref},b,ports,['+','−'],num(v.join('')))
     continue
    }
   }
   if(arrow){
    if(dist(ports[0],arrow.tip)<dist(ports[1],arrow.tip))ports.reverse()
    if(!tag||!/^I/i.test(tag.ref)){add('input',{ref:'Iin'},b,ports,['+','−'],'','电流输入');continue}
   }
   if(precision&&junctions.some(t=>t.tip&&dist(point(t),point(b))<b.w*.4&&t.w<b.w*.55&&t.h<b.h*.55)){
    const tip=junctions.find(t=>t.tip&&dist(point(t),point(b))<b.w*.4&&t.w<b.w*.55&&t.h<b.h*.55).tip
    if(dist(ports[0],tip)<dist(ports[1],tip))ports.reverse()
    add('input',{ref:'Iin'},b,ports,['+','−'],'','电流输入')
    continue
   }
   const voltageTag=tag||{ref:'Vin'}
   add('input',voltageTag,b,ports,['+','−'],'',voltageTag.ref)
   if(translator)parts.at(-1).adjustableSignal=true
  }
  for(const b of tri){
   // Some exporters repeat the outline in three individual strokes.
   const side=b.ls.find(vertical)
   for(const l of lines)if(vertical(l)&&l.every(p=>side.some(q=>near(p,q,2))))excluded.add(l)
   const section=text.find(s=>/^[AB]$/.test(s.s)&&dist(point(s),point(b))<b.h*.3)
   if(anonymous&&section&&text.some(w=>w.s==='THS4552')){
    const left=lines.filter(l=>horizontal(l)&&l.some(p=>Math.abs(p[0]-b.l)<.5&&Math.abs(p[1]-b.y)<b.h*.45))
     .flat().filter(p=>Math.abs(p[0]-b.l)<.5)
    const right=lines.filter(l=>horizontal(l)&&l.some(p=>p[0]>b.l&&p[0]<b.r&&Math.abs(p[1]-b.y)<b.h*.45))
     .flat().filter(p=>p[0]>b.l&&p[0]<b.r)
    const pair=ends=>[-1,1].map(d=>closest(ends.filter(p=>(p[1]-b.y)*d>1),p=>Math.abs(p[1]-b.y)))
    const ports=[...pair(left),...pair(right)]
    const top=text.find(t=>/^[+−–-]$/.test(t.s)&&t.y<b.y&&t.y>b.t&&t.x>b.l&&t.x<b.x)
    if(ports.every(Boolean)&&top){
     const pins=top.s==='+'?['IN+','IN-','OUT-','OUT+']:['IN-','IN+','OUT+','OUT-']
     add('ic',{ref:'U1'+section.s},b,ports,pins,'','THS4552')
     warnings.push('THS4552 '+section.s+' 为双通道内部单元，需合并封装并核实公共电源和共模端。')
     continue
    }
   }
   let t=bind('U',b,b.h*2.7)
   if(!t){
    const quarter=text.find(s=>/^¼\s*TLV1704-SEP$/i.test(s.s)&&dist(point(s),point(b))<b.h*1.5)
    if(quarter)t={raw:quarter.s.replace(/^¼\s*/,'')}
    const m=closest(text.filter(s=>/^(?:TLV|OPA|LMV|THS)\d+/i.test(s.s)),s=>dist(point(s),point(b)))
    if(m&&dist(point(m),point(b))<b.h*2.2)t={raw:m.s}
   }
   const special=closest(text.filter(w=>/^(?:INA826|THS4551)$/.test(w.s)),w=>dist(point(w),point(b)))
   if(special&&dist(point(special),point(b))<b.h*1.25)t={raw:special.s}
   const base=b.ls.find(vertical)[0][0],tip=base===b.l?b.r:b.l
   const signs=text.filter(t=>/^[-+−]$/.test(t.s)&&Math.abs(t.x-base)<b.w*.26&&Math.abs(t.y-b.y)<b.h*.49)
   const minus=signs.find(t=>t.s!=='+'),plus=signs.find(t=>t.s==='+')
   if(!minus&&!plus&&!/^TLV40[2345]1/i.test(t?.raw||''))warnings.push((t?.ref||'运放')+' 缺输入极性')
   const positiveTop=minus?minus.y>b.y:plus?.y<b.y
   const inputs=[b.y-b.h/3,b.y+b.h/3].map(y=>[base,y])
   if(translator||dacShapes.length||t?.raw==='TLV1704-SEP'||t?.raw==='OPA2192-Q1'){
    for(const p of inputs){
     const q=closest(lines.filter(horizontal).flat().filter(z=>Math.abs(z[0]-base)<1),z=>dist(z,p))
     if(q&&dist(p,q)<b.h*.1)p[1]=q[1]
    }
   }
   if(!positiveTop)inputs.reverse()
   const offset=base+(tip-base)/3
   const stubs=lines.filter(l=>vertical(l)&&Math.abs(center(l)[0]-offset)<b.w*.23&&
    l.some(p=>Math.abs(p[1]-b.t)<.5)&&lines.some(u=>vertical(u)&&Math.abs(u[0][0]-l[0][0])<.25&&u.some(p=>Math.abs(p[1]-b.b)<.5)))
   const powerEnds=lines.filter(l=>vertical(l)&&Math.abs(center(l)[0]-offset)<b.w*.23).flat()
   const pick=y=>closest(powerEnds.filter(z=>Math.abs(z[1]-y)<b.h*.125),z=>Math.abs(z[1]-y)+Math.abs(z[0]-offset)*.15)
   const top=pick(b.t),bottom=pick(b.b)
   const rail=stubs.length?stubs[0][0][0]:top&&bottom&&Math.abs(top[0]-bottom[0])<.4?top[0]:offset
   const power=text.find(t=>t.s==='+'&&Math.abs(t.x-rail)<b.w*.112&&Math.abs(t.y-b.y)<b.h*.47)
   const feeds=[bottom&&Math.abs(bottom[0]-rail)<.45?bottom:[rail,b.b],top&&Math.abs(top[0]-rail)<.45?top:[rail,b.t]]
   if(dacShapes.length){
    const stubs=lines.filter(l=>vertical(l)&&Math.abs(center(l)[0]-b.x)<b.w*.22&&length(l)>3&&length(l)<b.h*.45)
    const lead=sign=>stubs.filter(l=>(center(l)[1]-b.y)*sign>0&&Math.abs(center(l)[1]-b.y)<b.h*.6)
    const upper=lead(-1),lower=lead(1)
    if(upper.length===1&&lower.length===1&&Math.abs(center(upper[0])[0]-center(lower[0])[0])<.4){
     feeds[0]=lower[0].reduce((a,b)=>a[1]>b[1]?a:b)
     feeds[1]=upper[0].reduce((a,b)=>a[1]<b[1]?a:b)
    }
   }else if(!power||power.y>b.y)feeds.reverse()
   if(!power&&grounds.some(g=>Math.abs(g[0]-rail)<b.w*.55&&Math.abs(g[1]-b.y)<b.h*1.33)){
    const gr=closest(grounds,g=>dist(g,[rail,b.y]))
    if(gr[1]>b.y&&feeds[0][1]<b.y)feeds.reverse()
   }
   if(!power)warnings.push((t?.ref||'运放')+' 请核查供电极性')
   if(/^TLV40[2345]1/i.test(t?.raw||'')&&touched([base,b.y],false)){
    add('ic',t,b,[[base,b.y],...feeds,[tip,b.y]],['IN','V-','V+','OUT'],'',t.raw)
    warnings.push(t.ref+' 内置基准，DSBGA 需专用转接')
    continue
   }
   if(t?.raw==='TLV1704-SEP'){
    add('ic',t,b,[...inputs,...feeds,[tip,b.y]],['IN+','IN-','V-','V+','OUT'],'',t.raw)
    warnings.push('四路比较器采用通道 1，需核对空闲通道、上拉与外接负载。')
    continue
   }
   if(t?.raw==='THS4551'||t?.raw==='INA826'){
    // Pin groups on the two sloping edges do not terminate at the apex.
    const ina=t.raw==='INA826',d=b.h
    const tap=(x,y,vert=false)=>{
     const match=closest(lines.filter(l=>(vert?vertical(l):horizontal(l))&&length(l)>1.2).flat(),p=>dist(p,[x,y]))
     return match&&dist(match,[x,y])<d*.085?match:[x,y]
    }
    const left=ina?[.1,.2,.8,.9]:[1/6,.5,5/6]
    const ports=left.map(f=>tap(base,b.t+d*f))
    const pins=ina?['IN-','RG1','RG2','IN+']:positiveTop?['IN+','VOCM','IN-']:['IN-','VOCM','IN+']
    const upper=tap(offset,b.t+d/6,true),lower=tap(offset,b.b-d/6,true)
    const positiveSupply=power?power.y<b.y:!ina
    pins.push(positiveSupply?'VS+':'VS-',positiveSupply?'VS-':'VS+')
    ports.push(upper,lower)
    const x=base+(tip-base)*2/3
    if(ina){
     pins.push('REF','OUT');ports.push(tap(x,b.y+d/6,true),[tip,b.y])
    }else{
     pins.push(positiveTop?'OUT-':'OUT+',positiveTop?'OUT+':'OUT-')
     for(const sign of [-1,1]){
      const y=b.y+sign*d/6
      const verticalLead=lines.find(l=>vertical(l)&&Math.abs(l[0][0]-x)<d*.03&&l.some(p=>Math.abs(p[1]-y)<d*.03))
      ports.push(tap(x,y,!!verticalLead))
     }
    }
    add('ic',t,b,ports,pins,'',t.raw)
    parts.at(-1).unverified23=true
    warnings.push(ina?'INA826 仪表放大器，核对增益电阻、参考端和电桥。':'THS4551 全差分放大器，检查双输出与 VOCM，另核对 PD。')
    continue
   }
   let model=t?.raw||''
   if(translator){
    const name=closest(text.filter(w=>/^(?:U\d+\s+)?OPA[xX](?:206A?|328)$/.test(w.s)),w=>dist(point(w),point(b)))
    if(name&&dist(point(name),point(b))<b.w*2.2){
     model=/328$/.test(name.s)?'OPA328':'OPA206'
     warnings.push((t?.ref||'运放')+' 采用 '+model+' 单通道封装，原文为系列标注。')
    }
   }
   add('amp',t,b,[...inputs,...feeds,[tip,b.y]],['IN+','IN−','VS−','VS+','OUT'],'',model)
  }
  for(const l of lines.filter(vertical)){
   const b=center(l),d=length(l)
   if(d<4||d>40)continue
   const arms=diags.map(a=>Math.abs(a[0][0]-b[0])<.25?a:[a[1],a[0]]).filter(([p,q])=>
    Math.abs(p[0]-b[0])<.25&&Math.abs(p[1]-b[1])<d*.4&&Math.abs(q[0]-b[0])>d*.55&&Math.abs(q[1]-b[1])>d*.44)
   if(arms.length!==2||Math.abs(arms[0][1][0]-arms[1][1][0])>.3)continue
   const tag=bind('T',box(arms.flat()),d*3.5)||bind('Q',box(arms.flat()),d*3.5)
   if(!tag)continue
   const arrow=v.paths.find(p=>p.fill&&p.lines.length===3&&arms.some(a=>dist(point(box(p.lines.flat())),center(a))<d*.36))
   if(!arrow){used.delete(tag);continue}
   const t=arrow.lines.map(l=>l[0]),e=dist(point(box(t)),center(arms[0]))<d*.36?0:1
   const tip=closest(t,x=>-t.reduce((s,y)=>s+dist(x,y),0))
   const tail=mid(...t.filter(x=>x!==tip))
   const type=dist(tip,arms[e][1])<dist(tail,arms[e][1])?'npn':'pnp'
   add(type,tag,box(arms.flat()),[arms[e][1],b,arms[1-e][1]],['E','B','C'],'100',tag.raw)
  }
  for(const b of rects){
   const sense=text.find(s=>/^INA240A[1-4]$/.test(s.s)&&s.x>b.l&&s.x<b.r&&s.y>b.t&&s.y<b.b)
   const timer=text.find(s=>/^TLC555(?:-Q1)?$/i.test(s.s)&&s.x>b.l&&s.x<b.r&&s.y>b.t&&s.y<b.b)
   if(isolated){
    const iso=labels.find(t=>t.raw==='AMC23C14'&&!used.has(t)&&Math.abs(t.x-b.x)<b.w*.25&&Math.abs(t.y-b.t)<15)
    if(iso){
     const pins=['VDD1','IN','REF','GND1','GND2','OUT1','OUT2','VDD2']
     const ports=pins.map((name,i)=>{
      const x=i<4?b.l:b.r
      const tag=text.find(w=>w.s===name&&w.x>b.l&&w.x<b.r&&w.y>b.t&&w.y<b.b)
      if(!tag)return null
      return lines.filter(horizontal).flat().find(p=>Math.abs(p[0]-x)<1&&Math.abs(p[1]-tag.y)<tag.h*.6)
     })
     if(ports.every(Boolean)&&new Set(ports.map(p=>p.join(','))).size===8){
      used.add(iso)
      add('ic',iso,b,ports,pins,'',iso.raw)
      continue
     }
    }
   }
   if(ldo){
    const model=text.find(w=>w.s==='TPS7A3901'&&w.x>b.l&&w.x<b.r&&w.y>b.t&&w.y<b.t+20)
    if(model){
     const names=['INP','GND','INN','OUTP','FBP','OUTN','FBN','BUF']
     const ports=names.map((name,i)=>{
      const x=i<3?b.l:b.r
      const tag=text.find(w=>w.s===name&&w.x>b.l&&w.x<b.r&&w.y>b.t&&w.y<b.b)
      if(!tag)return null
      return closest(lines.filter(horizontal).flat().filter(p=>Math.abs(p[0]-x)<1&&Math.abs(p[1]-tag.y)<tag.h*.65),p=>Math.abs(p[1]-tag.y))
     })
     if(ports.every(Boolean)&&new Set(ports.map(p=>p.join(','))).size===8){
      add('ic',{ref:'ULDO'},b,ports,names,'','TPS7A3901')
      warnings.push('TPS7A3901 图中未画出 EN、NR/SS、散热焊盘，请按实际封装复核。')
      continue
     }
    }
   }
   const t=sense?{ref:'USENSE',raw:sense.s}:timer?{ref:'U555',raw:timer.s}:bind('U',b,Math.max(b.w,b.h)*1.55)
   if(!t)continue
   const ports=[],pins=[]
   const numbered=/^(?:TPS7A3901|SN6505B)$/i.test(t.raw)
   if(numbered&&t.x>=b.l&&t.x<=b.r&&Math.abs(b.t-t.y)<15){
    const names=/^SN/i.test(t.raw)?['D1','VCC','D2','GND','EN','CLK']:['INP','EN','NR/SS','GND','INN','OUTN','FBN','BUF','FBP','OUTP','PAD']
    for(const [i,name] of names.entries()){
     const label=text.find(s=>s.s===name&&s.x>b.l&&s.x<b.r&&s.y>b.t&&s.y<b.b)
     if(!label)continue
     const number=text.find(s=>s.s===String(i+1)&&dist(point(s),point(label))<22)
     if(!number)continue
     const k=closest(lines.filter(l=>length(l)>6).flat().filter(p=>dist(p,point(number))<6),p=>dist(p,point(number)))
     if(k){ports.push(k);pins.push(name)}
    }
    if(ports.length>=3){
     add('ic',t,b,ports,pins,'',t.raw)
     warnings.push(t.raw+' 已配对 '+pins.length+'/'+names.length+' 脚，需复核整流与隔离网络')
     continue
    }
   }
   if(inferred&&(t.x<b.l||t.x>b.r||t.y<b.t-18||t.y>b.b+18)){used.delete(t);continue}
   const tol=inferred?7:1.3
   for(const l of lines)for(const p of l){
    if(inferred&&(length(l)<5||horizontal(l)&&p[0]>b.l-1&&p[0]<b.r+1||vertical(l)&&p[1]>b.t-1&&p[1]<b.b+1))continue
    if(inferred&&l.some(q=>q!==p&&Math.hypot(q[0]-b.x,q[1]-b.y)<Math.hypot(p[0]-b.x,p[1]-b.y)))continue
    if(!((Math.min(Math.abs(p[0]-b.l),Math.abs(p[0]-b.r))<tol&&p[1]>=b.t&&p[1]<=b.b&&horizontal(l))||
       (Math.min(Math.abs(p[1]-b.t),Math.abs(p[1]-b.b))<tol&&p[0]>=b.l&&p[0]<=b.r&&vertical(l))))continue
    if(ports.some(q=>near(q,p,1)))continue
    const name=closest(text.filter(t=>t.x>=b.l&&t.x<=b.r&&t.y>=b.t&&t.y<=b.b&&t.s.length<=16),t=>dist(p,point(t)))
    ports.push(p);pins.push(name&&dist(p,point(name))<b.w*.36?name.s:'P'+ports.length)
   }
   if(sense&&ports.length>=3)warnings.push(sense.s+' 电流检测，分流电阻的低阻倍率与共模源需另核对。')
   if(timer&&ports.length<8)warnings.push('555 图中未画出 '+['GND','TRIG','OUT','RESET','CONT','THRES','DISCH','VDD'].filter(s=>!pins.includes(s)).join('、')+'，请补齐后再装配')
   if(ports.length>=3&&ports.length<=32)add('ic',t,b,ports,pins,'',t.raw)
   else used.delete(t)
  }
  if(isolated){
   for(const tag of text){
    const supply=tag.s.match(/^(\d+(?:\.\d+)?)\s*V field supply$/i)
    if(!supply)continue
    const plus=text.find(w=>w.s==='+'&&Math.abs(w.y-tag.y)<tag.h&&Math.abs(w.x-tag.x)<tag.w)
    const minus=plus&&text.find(w=>/^[−–-]$/.test(w.s)&&Math.abs(w.x-plus.x)<1&&w.y>plus.y&&w.y-plus.y<tag.h*2)
    if(!minus)continue
    const stroke=lines.find(l=>vertical(l)&&Math.abs(center(l)[0]-plus.x)<1&&Math.abs(center(l)[1]-tag.y)<tag.h&&length(l)>2*tag.h&&length(l)<7*tag.h)
    if(!stroke)continue
    const [top,bottom]=[...stroke].sort((a,b)=>a[1]-b[1])
    if(top[1]>=plus.y||bottom[1]<=minus.y)continue
    excluded.add(stroke)
    add('battery',{ref:'VFIELD'},box([top,bottom,[plus.x-length(stroke)/2,tag.y],[plus.x+length(stroke)/2,tag.y]]),[top,bottom],['+','−'],supply[1])
   }
   const low=text.find(w=>/^Low-side supply/i.test(w.s))
   if(low)warnings.push(low.s+' 是范围，未指定低侧电源工作电压。')
  }
  // Printed application notes often omit supply pins and split labels into
  // lowerscript runs. Snap inputs to the actual two distinct drawn leads.
  if(v.panel31){
   for(const a of parts.filter(p=>p.type==='amp'&&p.ports.length===5)){
    const base=a.ports[0][0]
    const leads=lines.filter(l=>horizontal(l)&&!excluded.has(l)&&length(l)>2).flat()
     .filter(([x,y])=>Math.abs(x-base)<.7&&Math.abs(y-a.y)<a.h*.45)
    const top=leads.filter(t=>t[1]<a.y),bottom=leads.filter(t=>t[1]>a.y)
    if(top.length===1&&bottom.length===1){
     const upper=a.ports[0][1]<a.ports[1][1]
     a.ports.splice(0,2,...(upper?[top[0],bottom[0]]:[bottom[0],top[0]]))
    }
   }
   const subs=[]
   for(const r of text.filter(w=>w.s==='R')){
    const suffix=text.filter(z=>/^(?:I|F|G|IN|FB|SHUNT|SENSE|LOAD|LIMIT)$/i.test(z.s)&&z.x>r.x&&z.x-r.x<r.h*2.2&&z.y>r.y&&z.y-r.y<r.h*.61&&z.h<r.h)
    if(suffix.length!==1)continue
    if(text.some(w=>w.s.includes('=')&&Math.abs(w.y-r.y)<r.h*.42))continue
    subs.push({...r,ref:'R'+suffix[0].s.toUpperCase()})
   }
   const matches=[]
   for(const a of parts.filter(p=>p.type==='resistor'&&!p.value)){
    for(const r of subs){
     const dx=Math.abs(r.x-a.x),dy=Math.abs(r.y-a.y),vert=a.h>a.w
     if((vert?dy:dx)>Math.max(a.h,a.w)*.56||(vert?dx:dy)>r.h*2.65)continue
     matches.push({a,r,d:vert?dx+2*dy:dy+2*dx})
    }
   }
   const chosen=new Map(),taken=new Set()
   for(const {a,r} of matches.sort((a,b)=>a.d-b.d)){
    if(chosen.has(a)||taken.has(r.ref))continue
    chosen.set(a,r.ref);taken.add(r.ref)
   }
   if(new Set(parts.map(p=>chosen.get(p)||p.ref)).size===parts.length){
    for(const [p,ref] of chosen)p.ref=ref
    for(const t of labels)if(taken.has(t.ref))used.add(t)
   }
   // A three-bar earth has a stem ending on the longest bar. Never join
   // parallel rails unless both shorter strokes descend and are centered.
   const bars33=lines.filter(l=>horizontal(l)&&length(l)>2&&length(l)<25)
   for(const l of bars33){
    const [x,y]=center(l),w=length(l)
    const lower=bars33.filter(u=>Math.abs(center(u)[0]-x)<.45&&center(u)[1]>y+.4&&center(u)[1]<y+w*.53&&length(u)<w*.9).sort((a,b)=>center(a)[1]-center(b)[1])
    if(lower.length!==2||length(lower[0])<=length(lower[1])||Math.abs(center(lower[1])[1]+y-2*center(lower[0])[1])>.55)continue
    if(lines.some(u=>vertical(u)&&u.some(z=>near(z,[x,y],.55)))&&!grounds.some(z=>near(z,[x,y],.6)))grounds.push([x,y])
   }
   for(const b of rects){
    if(!text.some(t=>/^LOAD$/i.test(t.s)&&Math.abs(t.x-b.x)<b.w*.32&&Math.abs(t.y-b.y)<b.h*.36&&b.w<t.w*3))continue
    const pins=[b.t,b.b].map(y=>lines.filter(vertical).flat().filter(z=>Math.abs(z[0]-b.x)<b.w*.15&&Math.abs(z[1]-y)<.85))
    if(!pins.every(k=>k.length===1))continue
    const ports=pins.map(k=>k[0])
    add('ic',{ref:'LOAD'},b,ports,['IN','RETURN'],'','LOAD')
    warnings.push('LOAD 为外接负载端子，未指定阻抗。')
    const up=lines.find(l=>l.includes(ports[0])),tip=up.find(z=>z!==ports[0])
    if(!tip||tip[1]>=ports[0][1])continue
    const bat=text.find(t=>/^BATTERY$/i.test(t.s)&&Math.abs(t.x-tip[0])<t.h&&t.y<tip[1]&&tip[1]-t.y<t.h*2)
    if(bat&&grounds.length===1){
     add('battery',{ref:'VBAT'},box([[bat.x-bat.w/2,bat.y-bat.h/2],[bat.x+bat.w/2,bat.y+bat.h/2]]),[tip,grounds[0]],['+','−'],'')
     warnings.push('电池仅标正端，回流地为候选，电压未给出。')
    }
   }
  }
  const wires=lines.filter(l=>!excluded.has(l))
  const parent=wires.map((_,i)=>i)
  function root(i){while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}return i}
  function link(a,b){parent[root(a)]=root(b)}
  for(let i=0;i<wires.length;i++)for(let j=0;j<i;j++){
   const a=wires[i],b=wires[j]
   // Split strokes meeting across a perpendicular through-wire are crossings
   // unless the drawing actually shows a filled junction dot.
   if(isolated&&horizontal(a)!==horizontal(b)){
    const pass=(l,m)=>l.some((p,k)=>on(p,m,.35)&&m.every(q=>dist(p,q)>2)&&!dots.some(d=>near(d,p,1))&&
     wires.some(s=>s!==l&&vertical(s)===vertical(l)&&s.some((q,h)=>near(q,p,.35)&&
      (s[1-h][vertical(l)?1:0]-p[vertical(l)?1:0])*(l[1-k][vertical(l)?1:0]-p[vertical(l)?1:0])<0)))
    if(pass(a,b)||pass(b,a))continue
   }
   if(a.some(p=>on(p,b))||b.some(p=>on(p,a)))link(i,j)
   else if(horizontal(a)===horizontal(b)&&Math.min(length(a),length(b))>4){
    const axis=horizontal(a)?1:0
    if(Math.abs(a[0][axis]-b[0][axis])>.12)continue
    for(const p of a)for(const q of b)if(near(p,q,1.48)){
     const m=mid(p,q)
     if(!parts.some(r=>m[0]>=r.l&&m[0]<=r.r&&m[1]>=r.t&&m[1]<=r.b)){
      link(i,j)
      warnings.push('同轴短缝已补连，请核对坐标 '+Math.round(m[0])+','+Math.round(m[1]))
     }
    }
   }
  }
  const at=p=>{
   const exact=wires.findIndex(l=>on(p,l,.32))
   return exact<0?wires.findIndex(l=>on(p,l,1.4)):exact
  }
  if(v.panel31)for(const l of wires){
   if(!horizontal(l)&&!vertical(l))continue
   for(const p of l){
    const nearby=wires.filter(u=>vertical(u)!==vertical(l)&&on(p,u,1.05)&&u.every(q=>dist(q,p)>2))
    if(nearby.length===1&&!parts.some(a=>p[0]>a.l&&p[0]<a.r&&p[1]>a.t&&p[1]<a.b))link(wires.indexOf(l),wires.indexOf(nearby[0]))
   }
  }
  for(const pair of ammeters){
   const [a,b]=pair.map(at)
   if(a>=0&&b>=0)link(a,b)
  }
  for(const p of dots){
   const n=at(p)
   if(n>=0)wires.forEach((l,i)=>{if(on(p,l)||l.some(q=>dist(q,p)<=p.radius+.32&&Math.abs(q[vertical(l)?0:1]-p[vertical(l)?0:1])<.32))link(n,i)})
  }
  const tagNet=new Map()
  for(const a of bars){
   if(excluded.has(a)||!touched(center(a),horizontal(a))||vertical(a)&&length(a)>7)continue
   const n=length(a),p=center(a)
   const t=closest(text.filter(t=>/^V(?:[+-]|cc|ee|dd|ss|ref|s|pu|cm|bias)$/i.test(t.s)),t=>dist(point(t),p))
   if(!t||dist(p,point(t))>n*2.7||!horizontal(a)&&Math.abs(t.y-p[1])>t.h*.7)continue
   const key=t.s.toUpperCase(),id=at(p)
   if(id<0)continue
   if(tagNet.has(key))link(id,tagNet.get(key))
   tagNet.set(key,id)
  }
  for(const t of text.filter(t=>/^V(?:[+-]|cc|ee|dd|ss|ref|s|pu|cm|bias)$/i.test(t.s))){
   const key=t.s.toUpperCase()
   const candidates=wires.filter(vertical).flat().filter(p=>dist(p,point(t))<Math.max(8,t.h*1.7)&&Math.abs(p[0]-t.x)<t.h*.8&&
     wires.filter(l=>on(p,l,.3)).length===1)
   const p=closest(candidates,a=>dist(a,point(t)))
   if(!p)continue
   const id=at(p)
   if(id<0)continue
   if(tagNet.has(key))link(id,tagNet.get(key))
   tagNet.set(key,id)
  }
  for(const t of labels.filter(t=>!used.has(t)&&/^V(cc|dd|ee|ss|ref|pu)$/i.test(t.ref))){
   const key=t.ref.toUpperCase()
   const p=closest(wires.filter(vertical).flat().filter(z=>Math.abs(z[0]-t.x)<t.h*.75&&dist(z,point(t))<t.h*1.85),z=>dist(z,point(t)))
   if(!p)continue
   const id=at(p)
   if(id<0)continue
   const other=tagNet.get(key)
   if(other!==undefined)link(id,other)
   tagNet.set(key,id)
  }
  for(const part of parts.filter(p=>p.type==='battery'&&p.ref==='VS')){
   const idx=at(part.ports[0])
   if(idx>=0&&tagNet.has('VS'))link(idx,tagNet.get('VS'))
  }
  if(dacShapes.length)for(const j of junctions){
   if(!horizontal(j.side)||!j.tip||j.tip[1]<=j.side[0][1]||Math.abs(j.w-2*j.h)>.5||j.w>22)continue
   const contact=center(j.side)
   if(touched(contact,true)&&!touched(j.tip,true))grounds.push(contact)
  }
  if(adc)for(const tag of text.filter(t=>t.s==='GND')){
   const bar=closest(bars.filter(l=>horizontal(l)&&length(l)<12&&touched(center(l),true)&&
    Math.abs(center(l)[0]-tag.x)<tag.h&&Math.abs(center(l)[1]-tag.y)<tag.h*2),l=>dist(center(l),point(tag)))
   if(bar)grounds.push(center(bar))
  }
  const g=grounds.map(at).filter(i=>i>=0)
  for(const i of g)link(i,g[0])
  const groups=new Map()
  if(g.length)groups.set(root(g[0]),'GND')
  for(const [s,i] of tagNet)if(!groups.has(root(i)))groups.set(root(i),s)
  for(const part of parts){
   part.nets=part.ports.map(p=>{
    const id=at(p)
    if(id<0)return ''
    const k=root(id)
    if(!groups.has(k))groups.set(k,'N'+(groups.size+1))
    return groups.get(k)
   })
  }
  // A named supply can itself carry the voltage, without a battery.
  // Only synthesize that source at a matching terminal bar and real ground.
  for(const t of labels.filter(t=>!used.has(t)&&/^V(cc|dd|ee|ss|ref|pu)$/i.test(t.ref))){
   const bar=closest(bars.filter(l=>horizontal(l)&&!excluded.has(l)&&touched(center(l),true)&&at(center(l))>=0),l=>dist(center(l),point(t)))
   const tap=bar&&dist(center(bar),point(t))<=Math.max(12,t.h*2.5)?bar:wires.find(l=>vertical(l)&&l.some(z=>Math.abs(z[0]-t.x)<t.h*.75&&dist(z,point(t))<t.h*1.65))
   if(!tap||!g.length)continue
   const id=root(at(center(tap))),net=groups.get(id)
   if(!net||net==='GND'||parts.some(p=>p.type==='battery'&&p.nets.includes(net)))continue
   add('battery',t,box(tap),[center(tap),grounds[0]],['+','−'],num(t.raw))
   parts.at(-1).nets=[net,'GND']
   used.add(t)
  }
  if(ldo&&g.length){
   const regulator=parts.find(p=>p.ref==='ULDO')
   if(regulator){
    for(const [name,index] of [['VIN+',0],['VIN-',2]]){
     const tag=labels.find(t=>t.ref===name&&num(t.raw))
     if(!tag)continue
     const bar=closest(bars.filter(l=>horizontal(l)&&length(l)<12&&touched(center(l),true)&&at(center(l))>=0&&Math.abs(center(l)[0]-tag.x)<tag.w/2+4),l=>dist(center(l),point(tag)))
     if(!bar||dist(center(bar),point(tag))>tag.h*2)continue
     const net=groups.get(root(at(center(bar)))),value=Number(num(tag.raw))
     if(net!==regulator.nets[index]||net==='GND'||!value)continue
     add('battery',{ref:value>0?'VINP':'VINN'},box(bar),[center(bar),grounds[0]],['+','−'],String(Math.abs(value)))
     const p=parts.at(-1)
     p.nets=value>0?[net,'GND']:['GND',net]
     if(value<0)p.ports.reverse()
    }
    for(const r of parts.filter(p=>p.type==='resistor'&&/^R[12][PN]$/.test(p.ref))){
     const tag=text.find(t=>t.s===r.ref)
     const bad=tag&&text.find(t=>/^[Nn][üŸ]\x03?$/.test(t.s)&&t.x>tag.x&&Math.abs(t.y-tag.y)<tag.h*.6&&t.x-tag.x<tag.h*8)
     if(bad){r.printedNumber=r.value;r.value='';warnings.push(r.ref+' 阻值单位乱码，按跨页表格核对。')}
    }
   }
  }
  if(precision){
   for(const t of text.filter(w=>w.s==='Vocm')){
    const value=text.find(w=>/^\d+(?:\.\d+)?V$/.test(w.s)&&Math.abs(w.x-t.x)<t.h&&Math.abs(w.y-t.y)<t.h*1.6)
    const ref=parts.find(p=>p.model==='THS4551'&&dist(point(p),point(t))<p.w*1.5)
    const k=ref?.pins.indexOf('VOCM')
    if(!value||!g.length||!(k>=0)||!ref.nets[k]||ref.nets[k]==='GND')continue
    add('battery',{ref:'VOCM'},box([[t.x,t.y],[value.x,value.y]]),[ref.ports[k],grounds[0]],['+','−'],num(value.s))
    parts.at(-1).nets=[ref.nets[k],'GND']
   }
  }
  if((translator||precision)&&g.length){
   // A signed voltage next to a terminal bar refers to a DC supply relative to the drawn ground.
   const supplies=new Map()
   for(const t of text){
    const m=(precision?t.s.replace(/^(?:\([Vv]s?[+-]\)|AVDD)\s*/,''):t.s).match(/^([+−–-]?\d+(?:\.\d+)?)\s*V$/)
    if(!m)continue
    const value=Number(m[1].replace(/[−–]/g,'-'))
    if(!Number.isFinite(value)||value===0)continue
    const candidates=bars.filter(l=>length(l)<18&&(horizontal(l)&&touched(center(l),true)||(adc||precision)&&vertical(l)&&touched(center(l),false))&&at(center(l))>=0&&
      Math.abs(center(l)[0]-t.x)<t.w/2+t.h*.5&&Math.abs(center(l)[1]-t.y)<t.h*(precision?2.55:1.8))
    const bar=closest(candidates,l=>dist(center(l),point(t)))
    if(!bar)continue
    const net=groups.get(root(at(center(bar))))
    if(!net||net==='GND')continue
    if(supplies.has(net)&&supplies.get(net)!==value){warnings.push('供电标注冲突，请确认');continue}
    supplies.set(net,value)
    if(parts.some(p=>p.type==='battery'&&p.nets.includes(net)))continue
    add('battery',{ref:'VRAIL'},box(bar),[center(bar),grounds[0]],['+','−'],String(Math.abs(value)))
    const p=parts.at(-1)
    p.nets=value>0?[net,'GND']:['GND',net]
    if(value<0)p.ports.reverse()
   }
   if(adc&&v.words.some(w=>w.s==='Power Supplies')){
    const header=v.words.find(w=>w.s.toLowerCase()==='cc'&&v.words.some(t=>t.s==='V'&&Math.abs(w.x-t.x)<10&&Math.abs(w.y-t.y)<5))
    const value=header&&v.words.find(w=>/^\d+(?:\.\d+)?V$/.test(w.s)&&w.y>header.y&&w.y-header.y<20&&Math.abs(w.x-header.x)<20)
    const cc=value&&Number(value.s.slice(0,-1))
    const rails=parts.filter(p=>p.type==='amp').flatMap(p=>p.nets.slice(2,4)).filter(net=>supplies.get(net)===cc)
    const distinct=[...new Set(rails)]
    if(distinct.length>1&&cc>0){
     const shared=distinct[0]
     for(const net of distinct.slice(1)){
      const i=parts.findIndex(p=>p.type==='battery'&&p.nets[0]===net&&p.nets[1]==='GND'&&Number(p.value)===cc)
      if(i<0)continue
      parts.splice(i,1)
      for(const p of parts)p.nets=p.nets.map(n=>n===net?shared:n)
     }
     warnings.push('供电表的 VCC '+cc+' V 对应两颗运放，已合并公共供电。')
    }
   }
   for(const p of parts.filter(p=>p.type==='amp')){
    const voltage=n=>n==='GND'?0:supplies.get(n)
    const lo=voltage(p.nets[2]),hi=voltage(p.nets[3])
    if(Number.isFinite(lo)&&Number.isFinite(hi)&&lo>hi)for(const a of [p.nets,p.ports])[a[2],a[3]]=[a[3],a[2]]
    if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo===hi)p.unverified23=true
   }
  }
  for(const p of parts.filter(p=>p.type==='amp')){
   const [lo,hi]=p.nets.slice(2,4)
   const positive=n=>parts.some(a=>a.type==='battery'&&a.nets[0]===n&&a.nets[1]==='GND'&&Number(a.value)>0)
   if(hi==='GND'&&positive(lo)||lo==='VCC'&&hi==='VSS'){
    for(const a of [p.nets,p.ports])[a[2],a[3]]=[a[3],a[2]]
   }
  }
  for(const t of labels)if(!used.has(t)&&'RCUQTLD'.includes(t.family))warnings.push(t.ref+' 未配对')
  for(const p of parts.filter(p=>p.type==='amp')){
   if(/^(INA|AD8[24])/i.test(p.model))warnings.push(p.ref+' 仪表放大器需另核增益和参考脚')
   if(/^LMV981/i.test(p.model))warnings.push(p.ref+' 缺少 SD 关断脚，勿直接装配')
  }
  for(const label of text){
   if(/^(PTC|NTC|Electret|INA138|thermistor|LED|microphone)/i.test(label.s))warnings.push(label.s.slice(0,24)+' 检查是否漏件')
  }
  // Match isolated device labels only. A missing active part can leave a plausible passive network.
  const absent=new Set(text.map(t=>t.s).filter(s=>/^(?:AMC\d{4}|LM7705|TPS7A3901|ADS8319|THS4551|INA826|INA240A[1-4])[A-Z0-9]*$/i.test(s)&&!parts.some(p=>p.model?.toUpperCase()===s.toUpperCase())))
  for(const name of absent)warnings.push(name+' 型号有标注但无匹配器件，请补全芯片及脚序')
  if(dacShapes.length){
   for(const p of parts.filter(p=>p.type==='amp'&&!p.model)){
    const model=text.find(w=>/^LMP7704-SP$/i.test(w.s)&&dist(point(p),point(w))<p.w*1.8)
    if(model)p.model=model.s
   }
   warnings.push('请核对 DAC 参考源和运放通道，禁止按默认通道直接装配。')
  }
  if(isolated)warnings.push('隔离比较器的两侧电源与地必须分别核对，稳压管反向击穿未模拟。')
  if(anonymous)for(const tag of text.filter(t=>/^ADS\d{3,}/.test(t.s)))warnings.push(tag.s+' 需补齐 ADC 通道与数字接口。')
  if(precision||isolated||ldo||adc||absent.size||dacShapes.length)for(const p of parts)p.unverified23=true
  if(inferred)for(const p of parts){
   p.unverified23=true
   if(p.model==='TPS7A3901'){
    const a=p.pins.indexOf('INP'),b=p.pins.indexOf('INN')
    if(a>=0&&b>=0&&p.nets[a]===p.nets[b]){
     p.nets[a]=p.nets[b]=''
     warnings.push('正负输入被追踪为同网，已清空，需复核整流支路')
    }
   }
  }
  if(frame&&parts.length){
   for(const p of parts)p.unverified23=true
   warnings.push('按制图边框扩展扫描，密集图纸仍需逐项核对，已禁止直接装配。')
  }
  return {parts,warnings,labels,grounds,frame34:!!frame}
 }
 return {capture,analyze}
})()
