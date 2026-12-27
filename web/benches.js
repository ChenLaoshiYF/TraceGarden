// Coordinates use the original 16-unit pitch. A bus connects many distinct contacts.
const Benches=(()=>{
 'use strict'
 const sizes={
  legacy:['教学板 · 420 孔',30,30],mini:['迷你板 · 170 孔',17,0,4],
  half:['半长板 · 400 孔',30,25],full:['全长板 · 830 孔',63,50],
  plain:['端子板 · 630 孔',63,0],rail:['电源条 · 100 孔',0,50],
  f400:["400 孔 · J 排在上",30,25,1],
  f830:["830 孔 · J 排在上",63,50,2],
  f840:["840 孔 · 中断电源轨",64,50,3],
  f420:["420 孔 · 旧式双电源轨",32,25,5],
  f270:["270 孔 · 上下单轨",23,20,6],
  f200:["200 孔 · 无电源轨",20,0,7]
 }
 const rows=[148,164,180,196,212,260,276,292,308,324]
 const key=p=>p.x+','+p.y
 // Match the printed labels and individual rail breaks of the imported board.
 const railKeys=kind=>kind==='f270'?[1,2]:kind==='rail'?[0,1]:[0,1,2,3]
 const defaultCuts=kind=>kind==='f840'?[...rails9]:[]
 const layouts=new Map()
 function profile(b){
  const code=sizes[b.kind][3]
  if(!code)return null
  const mask=b.cuts.reduce((m,y)=>m|(1<<rails9.indexOf(y)),0),key=code+':'+mask
  if(layouts.has(key))return layouts.get(key)
  const v=Engine.contacts('sockets',[code,mask])
  const cols=[],tracks=[[],[],[],[]],holes=new Map(),letters=[]
  for(let i=0;i<v.length;i+=7){
   const row=v[i],col=v[i+1],r=v[i+2],n=v[i+3]
   const letter='ABCDEFGHIJWXYZ'[row],source=code<=2?'pin'+col+letter:letter+col
   const part={column:r<10?col:n,row:r<10?letter:['T+','T-','B+','B-'][r-10],
      x:v[i+4],y:v[i+5],group:'FZ'+v[i+6],source}
   holes.set(source,part)
   if(r<10){(cols[n-1]||(cols[n-1]=[])).push(part);letters[r]=letter}
   else tracks[r-10].push(part)
  }
  const result={cols,tracks,holes,letters}
  layouts.set(key,result)
  return result
 }
 const primary=()=>({kind:'legacy',x:0,y:0,cuts:[]})
 const config=q=>q.benches14||[{...primary(),cuts:q.railCuts||[]}]
 const accessory=p=>p.external39||!p.foot39&&!!(p.freeEnd39||p.scope||p.generator||p.via10||['note','battery','ammeter','voltmeter','ohmmeter','ground','vcvs','current'].includes(p.type)||p.header14||developmentBoard(p)&&!p.dip14)
 function frame(b){
  const [,cols,rail]=sizes[b.kind]
  if(b.kind==='mini'&&b.profile39)return {x:b.x+152,y:b.y+124,w:289,h:224}
  if(sizes[b.kind][3]&&rail)return {x:b.x+144,y:b.y+68,w:16*(cols-1)+48,h:336}
  const span=cols||rail+Math.floor((rail-1)/5)
  return {x:b.x+120,y:b.y+(cols&&!rail?120:62),w:80+span*16,h:cols?(rail?344:232):70}
 }
 function verify(list){
  if(!Array.isArray(list)||list.length<1||list.length>12)throw Error('工作区可拼装 1 至 12 块板。')
  const all=[]
  for(const b of list){
   if(!b||!Object.hasOwn(sizes,b.kind)||![b.x,b.y].every(v=>Number.isInteger(v)&&Math.abs(v)<1e5)||!Array.isArray(b.cuts)||b.cuts.some(n=>!rails9.includes(n)))throw Error('面包板参数无效。')
   const f=frame(b)
   if(all.some(a=>a.x<f.x+f.w&&a.x+a.w>f.x&&a.y<f.y+f.h&&a.y+a.h>f.y))throw Error('面包板外壳相交，请调整拼接位置。')
   all.push(f)
  }
 }
 let cache
 function atlas(q){
  if(!q.breadboard&&cache?.sig==='off')return cache
  const list=q.breadboard?config(q):[],sig=q.breadboard?JSON.stringify(list):'off'
  if(cache?.sig===sig)return cache
  verify(list.length?list:[primary()])
  const cells=new Map(),groups=new Map(),names=new Map(),frames=[],slots=[null]
  let art=''
  list.forEach((b,i)=>{
   const [,cols,rail]=sizes[b.kind],f=frame(b),id='B'+(i+1),y0=f.y
   frames.push(f)
   let s=rect(f.x,y0+5,f.w,f.h,5,'#636762','filter="url(#shadow)"')+
    rect(f.x,y0+3,f.w,f.h,5,'#acaca8')+rect(f.x,y0,f.w,f.h,5,'url(#base)','stroke="#c6c7c3"')+
    rect(f.x+1.15,y0+.9,f.w-2.3,f.h-2,4,'none','stroke="#fff" stroke-opacity=".83"')
   if(cols&&rail)for(const y of [b.y+125,b.y+347])s+=rect(f.x+1,y-2,f.w-2,4,.7,'url(#board15)')
   for(const t of [f.x+6,f.x+f.w-6]){
    for(const sign of [-1,1]){
     const y=y0+f.h/2+sign*f.h*.215
     s+=rect(t-2,y-5,4,10,1.1,'#fbfbf6')+rect(t-2,y-5.8,4,10,1.1,'#b8b8b2')+rect(t-1.3,y-5,2.6,8,1,'#9c9d98')
    }
   }
   s+=label(f.x+18,y0+13,id,9,'#6c726d')
   const model=profile(b)
   function insert(col,row,x,y,bus,source){
    const name=id+'.'+row+col,group=id+'/'+bus
    const c={x:x+b.x,y:y+b.y,group,name,col,row,index:i}
    if(source)c.source39=source
    if(!groups.has(group))groups.set(group,[])
    c.strip=groups.get(group)[0]?.strip||groups.size
    c.slot=slots.length;slots.push(c)
    groups.get(group).push(c);cells.set(key(c),c);names.set(name,c)
    s+=' <use href="#socket" x="'+c.x+'" y="'+c.y+'" data-hole="'+name+'"/>'
   }
   if(cols){
    const w=f.w-4
    s+=rect(f.x+2,b.y+224,w,24,1,'#fff')+rect(f.x+2,b.y+224,w,22,1,'url(#channel15)')
    for(let j=0;j<cols;j+=5)s+=rect(b.x+166+j*16,b.y+225,4,20,.65,'#f9f8f445')+rect(b.x+165+j*16,b.y+225,1,20,.25,'#41433c29')
    for(const x of [f.x+22,f.x+f.w-22])rows.forEach((y,j)=>s+=label(x,b.y+y+3,(model?.letters||'ABCDEFGHIJ')[j],9,'#575958'))
    for(let j=0;j<cols;j++){
     const x=168+j*16
     const number=model?model.cols[j][0].column:j+1
     if(!j||number===1||j===cols-1||number%5===0)for(const y of [138,341])s+=label(b.x+x,b.y+y,number,9,'#595c59')
     if(model)for(const h of model.cols[j])insert(h.column,h.row,h.x,h.y,h.group,h.source)
     else rows.forEach((y,k)=>insert(j+1,'ABCDEFGHIJ'[k],x,y,(k<5?'A':'F')+(j+1)))
    }
   }
   if(rail)railKeys(b.kind).forEach(k=>{
    const track=model?.tracks[k],y=track?track[0].y:rails9[k]
    const split=b.cuts.includes(rails9[k]),gap=b.kind==='legacy'?0:1
    const x0=168+Math.floor(((cols||59)-rail-gap*Math.floor((rail-1)/5))/2)*16
    const x=j=>track?track[j].x:x0+16*(j+gap*Math.floor(j/5))
    const c=k%2?'#22649e':'#c72c22',half=Math.floor(rail/2)
    const yt=b.y+y+(k%2?11:-11),lo=b.x+x(0)-8,hi=b.x+x(rail-1)+8
    const mid=b.x+(x(half-1)+x(half))/2
    s+=path('M'+lo+' '+yt+(split?'H'+(mid-8)+' M'+(mid+8)+' '+yt:'')+'H'+hi,c,1.7)
    if(split)s+=label(mid,yt+3,'//',10,c)
    for(const t of [lo-15,hi+15])s+=label(t,y+b.y+4,k%2?'−':'+',13,c)
    if(track)for(const h of track)insert(h.column,h.row,h.x,h.y,h.group,h.source)
    else for(let j=0;j<rail;j++)insert(j+1,['T+','T-','B+','B-'][k],x(j),y,'R'+k+(split&&j>=half?'r':'l'))
   })
   art+=s
  })
  const xy=new Float64Array(cells.size*2)
  for(const h of cells.values()){xy[2*h.slot-2]=h.x;xy[2*h.slot-1]=h.y}
  return cache={cells,groups,names,art,frames,sig,slots,xy}
 }
 function contact(a,pt){return pt&&a.cells.get(key(pt))}
 function hits(q,positions=pinPositions(q,'bb')){
  const a=atlas(q),used=new Map(),issues=[],bus=new Map()
  const landed=new Map()
  if(!q.breadboard)return {a,bus,used,issues,landed}
  const inHeader=q.parts.some(p=>p.docks39)?new Set(FzSeat39.docked(q,positions).map(e=>e[0])):null
  const entries=[],input=[a.cells.size,0]
  for(const p of q.parts){
   if(accessory(p))continue
   for(let i=0;i<p.pins.length;i++){
    if(inHeader?.has(p.id+':'+i)||p.aux39&&FzSeat39.aux(p,i))continue
    const id=p.id+':'+i,h=contact(a,positions[id])
    if(!h)continue
    const terminal=p.anchor14||p.foot39&&FzSeat39.alias(p,i)
    entries.push({p,id,h,terminal});landed.set(id,h)
    input.push(h.slot,h.strip,Number(!!terminal))
   }
  }
  input[1]=entries.length
  if(entries.length&&Engine.available){
   const groups=Engine.contacts('pins',input)
   for(let i=0;i<entries.length;i++){
    const {p,id,h,terminal}=entries[i],key=entries[groups[2*i]-1].h.group
    if(!bus.has(key))bus.set(key,[])
    bus.get(key).push(id)
    if(terminal)continue
    const prior=groups[2*i+1]
    if(prior)issues.push({id:p.id,level:'error',message:h.name+' 共孔 · '+id+' 与 '+entries[prior-1].id})
    else used.set(h.name,id)
   }
  }else if(!Engine.available)issues.push({level:'error',id:'',message:'暂时无法计算面包板触点。'})
  return {a,bus,used,issues,landed}
 }
 function model(p){
  if(p.docks39&&p.moduleId==='3234DBDC80leg')return [0,0,0,0,0]
  if(p.aux39&&p.moduleId==='multimeter_straight-red-probe_1')return [0,0,0,0,0]
  if(p.foot39&&p.type==='battery')return [0,0,0,0,0]
  if(p.foot39){
   const width=Math.max(...p.foot39.map(a=>Math.abs(a[0]))),height=Math.max(...p.foot39.map(a=>Math.abs(a[1])))
   const hw=Math.max(7,width-5),hh=Math.max(7,height-5)
   return [Math.round((p.bb?.r||0)/90),-hw,hw,-hh,hh]
  }
  if(Controllers.rail(p))return [Math.round((p.bb?.r||0)/90),...Controllers.bounds(p)]
  const led=p.type==='led'
  const w=p.smallCap19?12:p.adapter18?p.adapter18.count*4:p.span17?p.span17*8:p.type==='custom'?Math.max(18,Math.ceil(p.pins.length/2)*8):led?18:28
  const h=p.smallCap19||p.span17?6.999:p.adapter18?24.999:p.dip14?p.dip14*8-6.001:p.type==='custom'?24.999:13.999
  return [Math.round((p.bb?.r||0)/90)+(p.flex37?LeadFit.angle(p)/90:0),-w,w,led?-52:-h,led?-.001:h]
 }
 function spatial(a,task,count,data){
  const input=new Float64Array(2+a.xy.length+data.length)
  input[0]=a.cells.size;input[1]=count
  input.set(a.xy,2);input.set(data,2+a.xy.length)
  return Engine.contacts(task,input)
 }
 function plan(q,ps=pinPositions(q,'bb')){
  const {a,bus,used,issues,landed}=hits(q,ps),ends=new Map(),requests=[]
  const socketFor=id=>landed.get(id)||null
  const blocked=new Set(),covers=new Map()
  if(q.breadboard&&Engine.available){
   const bodies=q.parts.filter(p=>!accessory(p)&&p.type!=='junction')
   if(bodies.length){
    const rows=bodies.flatMap(p=>[p.bb.x,p.bb.y,...model(p)])
    const cover=spatial(a,'coverage',bodies.length,rows)
    for(let i=0;i<cover.length;i++)if(cover[i]){
     const name=a.slots[i+1].name
     blocked.add(name);covers.set(name,bodies[cover[i]-1].id)
    }
   }
  }
  for(const p of q.parts.filter(Controllers.rail)){
   if(!q.breadboard)continue
   const holes=p.pins.map((_,i)=>socketFor(p.id+':'+i))
   const [lo,hi,top,bottom]=Controllers.bounds(p),side=p.bb.r%360?-1:1
   // Physical row labels reverse on the J-up boards. Check the two actual strips
   // against the central channel. The 0.6 inch modules land 8 units off centre.
   const board=holes[0]&&config(q)[holes[0].index]
   if(!board||holes.some(h=>!h||h.index!==holes[0].index)||p.bb.r%180||Math.abs(p.bb.y-board.y-236)!==8){
    issues.push({level:'error',id:p.id,message:p.id+' · '+(Controllers.isNano(p)?'Nano':p.name)+' 两排针需跨同一块板的中缝。'})
   }
   for(const [name,id] of used){
    const h=a.names.get(name)
    const dx=(h.x-p.bb.x)*side,dy=(h.y-p.bb.y)*side
    if(!id.startsWith(p.id+':')&&dx>=lo&&dx<=hi&&dy>=top&&dy<=bottom)
     issues.push({level:'error',id:p.id,message:p.id+' · 模块下方有器件占用 '+name})
   }
  }
  const meters=new Map()
  for(const p of q.parts)if(Meter.test(p)){
   const a=p.bb.r*Math.PI/180
   p.pins.forEach((_,i)=>{
    const id=p.id+':'+i,t=ps[id],n=Meter.length(i)
    if(t)meters.set(id,{x:t.x-Math.round(n*Math.sin(a)),y:t.y+Math.round(n*Math.cos(a)),plug:true})
   })
  }
  const loose=new Set(q.parts.filter(p=>p.freeEnd39).map(p=>p.id+':0'))
  for(const w of q.wires){
   const pair={a:ps[w.a],b:ps[w.b]}
   for(const k of ['a','b']){
    const t=ps[w[k]]
    if(t&&loose.has(w[k]))pair[k]={...t,loose39:true}
    if(t&&meters.has(w[k]))pair[k]=meters.get(w[k])
   }
   ends.set(w.id,pair)
   if(!q.breadboard)continue
   const base=requests.length
   for(const end of ['a','b']){
    const h=socketFor(w[end]),name=w.seat14?.[end]
    const other=end==='a'?'b':'a',bend=end==='a'?w.bb[0]:w.bb.at(-1)
    requests.push({w,end,h,name,pair,target:bend||pair[other]||h,ref:bend?0:base+(end==='a'?2:1)})
   }
  }
  // Reserve manual plugs before settling unassigned ends on a copper strip.
  function choose(list){
   const input=[a.cells.size,list.length]
   for(const h of a.cells.values())input.push(h.x,h.y,h.strip,used.has(h.name)?1:blocked.has(h.name)?2:0)
   for(const {h,name,target,ref} of list){
    const manual=name?(a.names.get(name)?.slot||a.slots.length):0
    input.push(h?.slot||0,manual,target?.x||0,target?.y||0,ref||0)
   }
   return Engine.contacts('plugs',input)
  }
  if(requests.length&&Engine.available){
   const chosen=choose(requests)
   for(const fixed of [true,false])requests.forEach(({w,end,h,name,pair},i)=>{
    if(!!name!==fixed)return
    const slot=chosen[i]
    if(slot===0)return
    if(slot>0){
     pair[end]=a.slots[slot];used.set(pair[end].name,w.id)
     return
    }
    pair[end]=null
    if(!name){
     issues.push({level:'error',id:w.id,message:w.id+' · '+h.name+' 同组无空孔。请移走元件或改用跨板转接。'})
    }else{
     const why=slot===-1?'已不存在':slot===-2?'与引脚不在同一铜条':slot===-3?'被 '+used.get(name)+' 占用':'被外壳遮挡'
     issues.push({level:'error',id:w.id,message:w.id+' 固定插孔 '+name+' '+why+'。请移动器件，或在跳线属性中解除固定。'})
    }
   })
  }
  function free(h,target){
   const slot=choose([{h,target}])[0]
   return slot>0?a.slots[slot]:null
  }
  return {a,bus,used,issues,landed,ends,free,socketFor,blocked,covers}
 }
 function points(w,layout,ps){
  const pair=layout?.ends.get(w.id)
  if(!pair)return [ps[w.a],...w.bb,ps[w.b]]
  if(!pair.a||!pair.b)return []
  const clean=p=>({x:p.x,y:p.y}),via=w.bb.map(clean)
  // Preserve the first and last orthogonal run after moving a plug to its own hole.
  const align=(p,t,h)=>{
   if(!t||!h.name&&!h.plug)return
   if(p.x===t.x)t.x=h.x
   else if(p.y===t.y)t.y=h.y
  }
  if(!w.physical37||!pair.a.name)align(ps[w.a],via[0],pair.a)
  if(!w.physical37||!pair.b.name)align(ps[w.b],via.at(-1),pair.b)
  if(!via.length&&pair.a.x!==pair.b.x&&pair.a.y!==pair.b.y&&pair.a.name&&pair.b.name){
   const x=(pair.a.x+pair.b.x)/2
   via.push({x,y:pair.a.y},{x,y:pair.b.y})
  }
  return [clean(pair.a),...via,clean(pair.b)]
 }
 // A DIP straddles the centre channel. Both rows must fit the same board.
 function mount(p,at,limit=Infinity,q=project){
  const a=atlas(q),layout=(typeof project!=='undefined'&&q===project&&drag?.seated37?.layout)||plan(q),n=p.pins.length/2
  let best,score=limit
  if((p.bb?.r||0)%180)return null
  const rail=Controllers.rail(p),bounds=rail&&Controllers.bounds(p),side=p.bb?.r%360?-1:1
  for(const b of config(q)){
   const count=sizes[b.kind][1]
   for(let i=0;i+n<=count;i++)for(const offset of (p.dip14===6?[-8,8]:[0])){
    const x=b.x+168+(i+(n-1)/2)*16,y=b.y+236+offset
    const cost=Math.hypot(x-at.x,y-at.y)
    if(cost>=score)continue
    let free=true
    if(rail)for(const [name,id] of layout.used){
     const h=a.names.get(name)
     const dx=(h.x-x)*side,dy=(h.y-y)*side
     if(!id.startsWith(p.id+':')&&dx>=bounds[0]&&dx<=bounds[1]&&dy>=bounds[2]&&dy<=bounds[3]){free=false;break}
    }
    for(let j=0;j<n&&free;j++)for(const side of [-1,1]){
     const h=contact(a,{x:b.x+168+(i+j)*16,y:y+side*p.dip14*8})
     const id=h&&layout.used.get(h.name)
     if(!h||id&&!id.startsWith(p.id+':')||!p.bb&&layout.blocked.has(h.name)){free=false;break}
    }
    if(free){best={x,y};score=cost}
   }
  }
  return best
 }
 function snap(p,at){
  if(!project.breadboard||!p||accessory(p))return null
  if(p.dip14)return mount(p,at,45)
  const a=atlas(project),pattern=localPins(p,'bb').filter((_,i)=>!p.aux39||!FzSeat39.aux(p,i))
  if(!Engine.available||!pattern.length)return null
  const r=(p.bb?.r||0)*Math.PI/180,c=Math.round(Math.cos(r)),s=Math.round(Math.sin(r))
  const points=pattern.flatMap(pt=>[at.x+c*pt.x-s*pt.y,at.y+s*pt.x+c*pt.y])
  const [dx,dy,seats]=spatial(a,'snap',pattern.length,points)
  if(seats)return {x:Math.round((at.x+dx)*2)/2,y:Math.round((at.y+dy)*2)/2}
  return null
 }
 function guard(old,q){
  if(!q.breadboard||!old.breadboard)return
  const prev=plan(old).issues.map(i=>i.message)
  const fresh=plan(q).issues.find(i=>!prev.includes(i.message))
  if(fresh)throw Error(fresh.message)
 }
 function ledger(q,layout=plan(q)){
  return [['跳线','端点一','插孔一','端点二','插孔二'],...q.wires.map(w=>{
   const pair=layout.ends.get(w.id),show=p=>p?(p.loose39?'悬空':p.name||'外接'):'未落孔'
   return [w.id,w.a,show(pair.a),w.b,show(pair.b)]
  })]
 }
 return {profile,railKeys,defaultCuts,atlas,contact,hits,plan,verify,config,sizes,frame,points,mount,snap,guard,ledger,accessory,model,spatial}
})()
let plugs14=null
