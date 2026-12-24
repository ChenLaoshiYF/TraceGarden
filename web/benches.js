// Coordinates use the original 16-unit pitch. A bus connects many distinct contacts.
const Benches=(()=>{
 'use strict'
 const sizes={
  legacy:['教学板 · 420 孔',30,30],mini:['迷你板 · 170 孔',17,0],
  half:['半长板 · 400 孔',30,25],full:['全长板 · 830 孔',63,50],
  plain:['端子板 · 630 孔',63,0],rail:['电源条 · 100 孔',0,50]
 }
 const rows=[148,164,180,196,212,260,276,292,308,324]
 const key=p=>p.x+','+p.y
 const primary=()=>({kind:'legacy',x:0,y:0,cuts:[]})
 const config=q=>q.benches14||[{...primary(),cuts:q.railCuts||[]}]
 const accessory=p=>!!(p.scope||p.generator||p.via10||['note','battery','ammeter','voltmeter','ohmmeter','ground','vcvs','current'].includes(p.type)||p.header14||developmentBoard(p)&&!p.dip14)
 function frame(b){
  const [,cols,rail]=sizes[b.kind]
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
  const cells=new Map(),groups=new Map(),names=new Map(),frames=[]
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
   function insert(col,row,x,y,bus){
    const name=id+'.'+row+col,group=id+'/'+bus
    const c={x:x+b.x,y:y+b.y,group,name,col,row,index:i}
    if(!groups.has(group))groups.set(group,[])
    groups.get(group).push(c);cells.set(key(c),c);names.set(name,c)
    s+=' <use href="#socket" x="'+c.x+'" y="'+c.y+'" data-hole="'+name+'"/>'
   }
   if(cols){
    const w=f.w-4
    s+=rect(f.x+2,b.y+224,w,24,1,'#fff')+rect(f.x+2,b.y+224,w,22,1,'url(#channel15)')
    for(let j=0;j<cols;j+=5)s+=rect(b.x+166+j*16,b.y+225,4,20,.65,'#f9f8f445')+rect(b.x+165+j*16,b.y+225,1,20,.25,'#41433c29')
    for(const x of [f.x+22,f.x+f.w-22])rows.forEach((y,j)=>s+=label(x,b.y+y+3,'ABCDEFGHIJ'[j],9,'#575958'))
    for(let j=0;j<cols;j++){
     const x=168+j*16
     if(!j||j===cols-1||(j+1)%5===0)for(const y of [138,341])s+=label(b.x+x,b.y+y,j+1,9,'#595c59')
     rows.forEach((y,k)=>insert(j+1,'ABCDEFGHIJ'[k],x,y,(k<5?'A':'F')+(j+1)))
    }
   }
   if(rail)rails9.slice(0,cols?4:2).forEach((y,k)=>{
    const split=b.cuts.includes(y),gap=b.kind==='legacy'?0:1
    const x0=168+Math.floor(((cols||59)-rail-gap*Math.floor((rail-1)/5))/2)*16
    const x=j=>x0+16*(j+gap*Math.floor(j/5))
    const c=k%2?'#22649e':'#c72c22',half=Math.floor(rail/2)
    const yt=b.y+y+(k%2?11:-11),lo=b.x+x(0)-8,hi=b.x+x(rail-1)+8
    const mid=b.x+(x(half-1)+x(half))/2
    s+=path('M'+lo+' '+yt+(split?'H'+(mid-8)+' M'+(mid+8)+' '+yt:'')+'H'+hi,c,1.7)
    if(split)s+=label(mid,yt+3,'//',10,c)
    for(const t of [lo-15,hi+15])s+=label(t,y+b.y+4,k%2?'−':'+',13,c)
    for(let j=0;j<rail;j++)insert(j+1,['T+','T-','B+','B-'][k],x(j),y,'R'+k+(split&&j>=half?'r':'l'))
   })
   art+=s
  })
  return cache={cells,groups,names,art,frames,sig}
 }
 function contact(a,pt){return pt&&a.cells.get(key(pt))}
 function hits(q,positions=pinPositions(q,'bb')){
  const a=atlas(q),used=new Map(),issues=[],bus=new Map()
  for(const p of q.parts){
   if(accessory(p))continue
   for(let i=0;i<p.pins.length;i++){
    const id=p.id+':'+i,h=contact(a,positions[id])
    if(!h)continue
    if(!bus.has(h.group))bus.set(h.group,[])
    bus.get(h.group).push(id)
    if(p.anchor14)continue
    if(used.has(h.name))issues.push({id:p.id,level:'error',message:h.name+' 共孔 · '+id+' 与 '+used.get(h.name)})
    else used.set(h.name,id)
   }
  }
  return {a,bus,used,issues}
 }
 function plan(q,ps=pinPositions(q,'bb')){
  const {a,bus,used,issues}=hits(q,ps),ends=new Map(),pending=[]
  const socketFor=id=>{
   const h=contact(a,ps[id])
   return h&&bus.get(h.group)?.includes(id)?h:null
  }
  const blocked=new Set()
  if(q.breadboard)for(const p of q.parts){
   if(accessory(p)||p.type==="junction")continue
   const {x,y,r}=p.bb,rot=r%180!==0
   const size=Controllers.isNano(p)?136:p.smallCap19?12:p.adapter18?p.adapter18.count*4:p.span17?p.span17*8:p.type==='custom'?Math.max(18,Math.ceil(p.pins.length/2)*8):p.type==='led'?18:28
   const height=Controllers.isNano(p)?56:p.smallCap19?7:p.adapter18?25:p.span17?7:p.dip14?p.dip14*8-6:p.type==='custom'?25:p.type==='led'?55:14
   const L=rot?height:size,H=rot?size:height
   if(Controllers.isNano(p)){
    for(const h of a.cells.values())if(Math.abs(h.x-x)<=L&&Math.abs(h.y-y)<=H)blocked.add(h.name)
    continue
   }
   for(let u=-L;u<=L;u+=1){
    if(u%8)continue
    for(let v=-H;v<=H;v+=8){
     const px=x+u,py=y+v,h=contact(a,{x:Math.round((px-8)/16)*16+8,y:Math.round((py-4)/16)*16+4})
     if(!h)continue
     const dx=h.x-x,dy=h.y-y,tx=rot?dy:dx,ty=(rot?-dx:dy)*((r+360)%360>=180?-1:1)
     if(Math.abs(tx)<=size&&(p.type==='led'?ty<0&&ty>=-52:Math.abs(ty)<height))blocked.add(h.name)
    }
   }
  }
  for(const p of q.parts.filter(Controllers.isNano)){
   if(!q.breadboard)continue
   const holes=p.pins.map((_,i)=>socketFor(p.id+':'+i))
   if(holes.some(h=>!h)||new Set(holes.map(h=>h.index)).size!==1||p.bb.r%180||!['C','D'].includes(holes[p.bb.r%360?0:15]?.row)){
    issues.push({level:'error',id:p.id,message:p.id+' · Nano 两排针需跨同一块板的中缝。'})
   }
   for(const [name,id] of used){
    const h=a.names.get(name)
    if(!id.startsWith(p.id+':')&&Math.abs(h.x-p.bb.x)<=136&&Math.abs(h.y-p.bb.y)<=56)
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
  for(const w of q.wires){
   const pair={a:ps[w.a],b:ps[w.b]}
   for(const k of ['a','b']){
    const t=ps[w[k]]
    if(t&&meters.has(w[k]))pair[k]=meters.get(w[k])
   }
   ends.set(w.id,pair)
   if(!q.breadboard)continue
   for(const end of ['a','b']){
    const h=socketFor(w[end]),name=w.seat14?.[end]
    if(!name){if(h)pending.push({w,end,h,pair});continue}
    const manual=a.names.get(name)
    if(manual&&manual.group===h?.group&&!used.has(name)&&!blocked.has(name)){
     used.set(name,w.id);pair[end]=manual
    }else{
     // Never rewrite an explicitly chosen physical contact. Keep the electrical
     // edge available for repair even if an old file has a conflicting part.
     const why=!manual?'已不存在':manual.group!==h?.group?'与引脚不在同一铜条':used.has(name)?'被 '+used.get(name)+' 占用':'被外壳遮挡'
     pair[end]=null
     issues.push({level:'error',id:w.id,message:w.id+' 固定插孔 '+name+' '+why+'。请移动器件，或在跳线属性中解除固定。'})
    }
   }
  }
  function free(h,target){
   let best=null,score=Infinity
   for(const v of a.groups.get(h.group)){
    if(used.has(v.name)||blocked.has(v.name))continue
    const d=Math.hypot(v.x-h.x,v.y-h.y)+.65*Math.hypot(v.x-target.x,v.y-target.y)
    if(d<score){score=d;best=v}
   }
   return best
  }
  for(const {w,end,h,pair} of pending){
   const opposite=end==='a'?'b':'a',target=(end==='a'?w.bb[0]:w.bb.at(-1))||pair[opposite]||h
   const seat=free(h,target)
   if(!seat){
    pair[end]=null
    issues.push({level:'error',id:w.id,message:w.id+' · '+h.name+' 同组无空孔。请移走元件或改用跨板转接。'})
   }else{used.set(seat.name,w.id);pair[end]=seat}
  }
  return {a,bus,used,issues,ends,free,socketFor,blocked}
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
  align(ps[w.a],via[0],pair.a);align(ps[w.b],via.at(-1),pair.b)
  if(!via.length&&pair.a.x!==pair.b.x&&pair.a.y!==pair.b.y&&pair.a.name&&pair.b.name){
   const x=(pair.a.x+pair.b.x)/2
   via.push({x,y:pair.a.y},{x,y:pair.b.y})
  }
  return [clean(pair.a),...via,clean(pair.b)]
 }
 // A DIP straddles the centre channel. Both rows must fit the same board.
 function mount(p,at,limit=Infinity){
  const a=atlas(project),layout=plan(project),n=p.pins.length/2
  let best,score=limit
  if((p.bb?.r||0)%180)return null
  for(const b of config(project)){
   const count=sizes[b.kind][1]
   for(let i=0;i+n<=count;i++)for(const offset of (p.dip14===6?[-8,8]:[0])){
    const x=b.x+168+(i+(n-1)/2)*16,y=b.y+236+offset
    const cost=Math.hypot(x-at.x,y-at.y)
    if(cost>=score)continue
    let free=true
    if(Controllers.isNano(p))for(const [name,id] of layout.used){
     const h=a.names.get(name)
     if(!id.startsWith(p.id+':')&&Math.abs(h.x-x)<=136&&Math.abs(h.y-y)<=56){free=false;break}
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
  const a=atlas(project),pin=localPins(p,'bb')[0]
  if(!pin)return null
  const r=(p.bb?.r||0)*Math.PI/180,ox=Math.round(pin.x*Math.cos(r)-pin.y*Math.sin(r)),oy=Math.round(pin.x*Math.sin(r)+pin.y*Math.cos(r))
  let best,score=14
  for(const h of a.cells.values()){
   const dist=Math.hypot(h.x-at.x-ox,h.y-at.y-oy)
   if(dist<score){score=dist;best={x:h.x-ox,y:h.y-oy}}
  }
  return best
 }
 function guard(old,q){
  if(!q.breadboard||!old.breadboard)return
  const prev=plan(old).issues.map(i=>i.message)
  const fresh=plan(q).issues.find(i=>!prev.includes(i.message))
  if(fresh)throw Error(fresh.message)
 }
 function ledger(q,layout=plan(q)){
  return [['跳线','端点一','插孔一','端点二','插孔二'],...q.wires.map(w=>{
   const pair=layout.ends.get(w.id),show=p=>p?p.name||'外接':'未落孔'
   return [w.id,w.a,show(pair.a),w.b,show(pair.b)]
  })]
 }
 return {atlas,contact,hits,plan,verify,config,sizes,frame,points,mount,snap,guard,ledger,accessory}
})()
let plugs14=null
