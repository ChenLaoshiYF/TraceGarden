// Multi-view detection with a separate extended locator. Never infer the
// polarity of an ambiguous hand-drawn BJT or the pin order of an unknown IC.
const Hand18=(()=>{
function tiles(im){
 const found=[],{w,h,g}=im,W=Math.round(w*.56),H=Math.round(h*.56)
 for(const x of [0,w-W])for(const y of [0,h-H]){
  const data=new Uint8Array(W*H)
  for(let j=0;j<H;j++)data.set(g.subarray((y+j)*w+x,(y+j)*w+x+W),j*W)
  for(const b of locatePaper({w:W,h:H,g:data},Joint20,-.9)){
   if(b.x<4||b.y<4||b.x+b.w>=W-4||b.y+b.h>=H-4)continue
   b.x+=x;b.y+=y
   const p=Paper.predict(Paper.sample(im,b))
   found.push({...b,type:b.category,votes:1,margin:b.score,agreement:p.type===b.category})
  }
 }
 return found
}
 function find(im,all=false){
  const {w,h,g}=im,clusters=[]
  for(const transpose of [false,true])for(const [mx,my] of [[false,false],[true,false],[false,true],[true,true]]){
   const data=mx||my||transpose?new Uint8Array(w*h):g
   if(data!==g)for(let y=0;y<h;y++)for(let x=0;x<w;x++)data[transpose?x*h+y:y*w+x]=g[(my?h-y-1:y)*w+(mx?w-x-1:x)]
   for(const r of locatePaper({w:transpose?h:w,h:transpose?w:h,g:data},ExtendedNet,-1.35)){
    if(transpose)[r.x,r.y,r.w,r.h]=[r.y,r.x,r.h,r.w]
    if(mx)r.x=w-r.x-r.w
    if(my)r.y=h-r.y-r.h
    const u=r.x+r.w/2,v=r.y+r.h/2
    const m=clusters.find(t=>Math.hypot((t.u-u)/r.w,(t.v-v)/r.h)<.5)
    if(m)m.boxes.push(r)
    else clusters.push({u,v,boxes:[r]})
   }
  }
  const result=[]
  for(const b of locatePaper(im)){
   const candidate=Paper.predict(Paper.sample(im,b))
   if(Paper.kinds.includes(candidate.type))result.push({...b,type:candidate.type,votes:1,margin:candidate.margin})
  }
  for(const {boxes} of clusters){
   const mean=k=>Math.round(boxes.reduce((n,b)=>n+b[k],0)/boxes.length)
   const x=mean('x'),y=mean('y'),b={x,y,w:Math.min(w-x,mean('w')),h:Math.min(h-y,mean('h'))}
   if(boxes.length<3&&Math.max(...boxes.map(t=>t.score))<.4)continue
   const pred=Paper.predict(Paper.sample(im,b))
   if(pred.type==='other')continue
   const overlap=result.findIndex(a=>{
    const area=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y))
    return area>.4*Math.min(a.w*a.h,b.w*b.h)
   })
   if(overlap>=0){
    const other=result[overlap]
    if(other.type===pred.type&&boxes.length>=2){
     for(const k of ['x','y','w','h'])other[k]=Math.round((other[k]+b[k])/2)
     other.w=Math.min(other.w,im.w-other.x);other.h=Math.min(other.h,im.h-other.y)
     other.votes+=boxes.length
    }
    if(boxes.length<3||other.margin>=pred.margin||other.type===pred.type)continue
    result.splice(overlap,1)
   }
   result.push({...b,type:pred.type,axis:b.w>b.h?'x':'y',votes:boxes.length,margin:pred.margin})
  }
  const base=result.filter(t=>(t.votes>=3||t.margin>1.6)&&(all||t.votes>=6||t.margin>2)).sort((a,b)=>b.votes-a.votes||b.margin-a.margin).slice(0,36)
  const extra=[]
  for(const b of locatePaper(im,Joint20,all?-1.1:-.25)){
   const same=base.find(t=>Math.hypot((t.x+t.w/2-b.x-b.w/2)/b.w,(t.y+t.h/2-b.y-b.h/2)/b.h)<.45)
   if(same){
    if(same.type!==b.category&&b.score>.65&&same.margin<2.4)same.type=b.category
    continue
   }
   const pred=Paper.predict(Paper.sample(im,b))
   if(pred.type===b.category||b.score>.3||all&&b.score>-.15)extra.push({...b,type:b.category,votes:1,margin:b.score})
  }
  const items=[...base,...extra.sort((a,b)=>b.score-a.score)].slice(0,60)
  if(Math.min(w,h)>=320)for(const t of tiles(im).sort((a,b)=>b.score-a.score)){
   if(t.score<0&&(!t.agreement||t.score<-.65))continue
   if(items.some(p=>Math.hypot((t.x+t.w/2-p.x-p.w/2)/t.w,(t.y+t.h/2-p.y-p.h/2)/t.h)<.45))continue
   const strong=t.agreement&&t.score>=.25
   if(strong||all)items.push({...t,tiled:true,votes:strong?6:1,margin:0})
   if(items.length>=96)break
  }
  return items
 }
 // Find separated contact runs around the symbol. Keep coordinates in the
 // same image as the masks so that a redraw never shifts the contacts.
 function contacts(im,b){
  const pts=[]
  for(const side of [0,1,2,3]){
   const n=side%2?b.w:b.h
   const at=(i,d)=>side===0?[b.x-d,b.y+i]:side===1?[b.x+i,b.y-d]:side===2?[b.x+b.w-1+d,b.y+i]:[b.x+i,b.y+b.h-1+d]
   let start=-1,end=-1
   for(let i=0;i<=n;i++){
    let hits=0
    for(let d=1;d<=6;d++){
     const [x,y]=at(i,d)
     if(x>=0&&x<im.w&&im.mask[y*im.w+x])hits++
    }
    if(hits>=3&&i<n){if(start<0)start=i;end=i}
    else if(start>=0&&(i===n||i-end>2)){
     pts.push(at(Math.round((start+end)/2),2));start=-1
    }
   }
  }
  return pts
 }
 function read(im){
  const parts=find(im,true),count={}
  for(const b of parts){
   const t=b.type,k=({chip:'U',bjt:'Q',amp:'U',ground:'G'})[t]||meta[t]?.[1]||'X'
   b.ref=k+(count[k]=(count[k]||0)+1);b.model=''
   b.value=t==='diode'?'0.7':''
   if(['chip','bjt','amp','ground'].includes(t)){
    b.ports=contacts(im,b)
    const n=({bjt:3,amp:5,ground:1})[t]||Math.max(2,Math.min(32,b.ports.length))
    b.ports=b.ports.slice(0,n)
    b.pins=Array.from({length:n},(_,i)=>'P'+(i+1))
    if(t==='amp')b.pins=['IN+','IN−','VS−','VS+','OUT']
    if(t==='chip')b.type='ic'
    if(t==='bjt')b.value='100'
   }else b.pins=meta[t]?.[3]?.slice()||['1','2']
  }
  const weak=parts.filter(b=>b.votes<6&&b.margin<=2)
  const strong=parts.filter(b=>!weak.includes(b))
  // Suppressed boxes must not cut a visible wire in the default result.
  const table=Paper.traces(im,strong)
  parts.forEach(b=>{
   const row=table[strong.indexOf(b)]
   b.nets=b.pins.map((_,j)=>row?.[j]||'')
   b.x+=b.w/2;b.y+=b.h/2
  })
  return {parts:strong,weak,warnings:['低置信补选项需手动接线。手绘候选需要复核。P1 起按左、上、右、下边缘顺序读取。端口序号不是电极功能，请对照原图把网络重排到对应功能并确认数值。']}
 }
 function open(c,opt={}){
  const data=read(Paper.grayscale(c))
  review18(c,data,{...opt,hand:true,back:()=>paperEditor(c)})
 }
 return {read,find,open}
})()
