// Hand-drawn symbols are candidates only. The editable connection table is the input to layout.
const Paper=(()=>{
 'use strict'
 const kinds=['resistor','capacitor','diode','led','battery','inductor','switch']
 function grayscale(c){
  const w=c.width,h=c.height,rgba=c.getContext('2d').getImageData(0,0,w,h).data,g=new Uint8Array(w*h)
  for(let i=0;i<g.length;i++)g[i]=(77*rgba[i*4]+150*rgba[i*4+1]+29*rgba[i*4+2])>>8
  // Local contrast to tolerate shadows on a photographed page.
  const stride=w+1,sums=new Uint32Array((h+1)*stride),mask=new Uint8Array(w*h)
  for(let y=0;y<h;y++){
   let acc=0
   for(let x=0;x<w;x++)sums[(y+1)*stride+x+1]=sums[y*stride+x+1]+(acc+=g[x+y*w])
  }
  const d=Math.max(9,Math.round(Math.min(w,h)/43))
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const l=Math.max(0,x-d),t=Math.max(0,y-d),r=Math.min(w,x+d),b=Math.min(h,y+d)
   const mean=(sums[b*stride+r]-sums[b*stride+l]-sums[t*stride+r]+sums[t*stride+l])/((r-l)*(b-t))
   mask[x+y*w]=Number(g[x+y*w]<mean-19)
  }
  return {w,h,g,mask}
 }
 function sample(im,b){
  const out=new Float32Array(576),counts=new Float32Array(576)
  for(let j=0;j<b.h;j++)for(let i=0;i<b.w;i++){
   const x=24*i/b.w,y=24*j/b.h,X=x+24/b.w,Y=y+24/b.h
   for(let u=Math.floor(x);u<Math.min(24,X);u++)for(let v=Math.floor(y);v<Math.min(24,Y);v++){
    const area=(Math.min(X,u+1)-Math.max(x,u))*(Math.min(Y,v+1)-Math.max(y,v))
    out[u+24*v]+=area*im.g[(b.y+j)*im.w+b.x+i];counts[u+24*v]+=area
   }
  }
  for(let i=0;i<576;i++)out[i]/=counts[i]||1
  const sorted=out.slice().sort(),hi=sorted[500],range=Math.max(15,hi-sorted[17])
  return out.map(z=>Math.min(1,Math.max(0,(hi-z)/range)))
 }
 function predict(input){
  const {layers,labels}=PaperNet,logits=new Float32Array(labels.length)
  let rotated=input
  for(let t=0;t<4;t++){
   let src=rotated,n=24,k=1
   for(const [weights,bias] of layers.slice(0,3)){
    const m=n>>1,dest=new Float32Array(m*m*bias.length)
    for(let o=0;o<bias.length;o++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
     let s=bias[o]
     for(let c=0;c<k;c++){
      let idx=(o*k+c)*9
      for(let j=y-1;j<=y+1;j++){
       if(j>=0&&j<n){
        const p=c*n*n+j*n+x
        if(x)s+=src[p-1]*weights[idx]
        s+=src[p]*weights[idx+1]
        if(x+1<n)s+=src[p+1]*weights[idx+2]
       }
       idx+=3
      }
     }
     const z=o*m*m+(y>>1)*m+(x>>1)
     if(s>dest[z])dest[z]=s
    }
    k=bias.length;n=m;src=dest
   }
   const [fc,bias]=layers[3]
   for(let i=0;i<logits.length;i++){
    let sum=bias[i]
    for(let j=0;j<src.length;j++)sum+=src[j]*fc[i*src.length+j]
    logits[i]+=sum*.25
   }
   rotated=rotated.map((_,i)=>rotated[(23-i%24)*24+Math.floor(i/24)])
  }
  const order=labels.map((type,i)=>({type,score:logits[i]})).sort((a,b)=>b.score-a.score)
  return {...order[0],margin:order[0].score-order[1].score}
 }
 // Remove symbol interiors before following the remaining continuous ink.
 function traces(im,boxes){
  const {w,h}=im,bits=im.mask.slice(),groups=new Int32Array(bits.length),queue=new Int32Array(bits.length)
  for(const b of boxes)for(let y=b.y;y<b.y+b.h;y++)bits.fill(0,y*w+b.x,y*w+b.x+b.w)
  if(boxes.some(b=>b.printed16)){
   // Suppress glyphs, outlines and slanted symbol edges. At a bare T or
   // crossing, avoid following a stroke into another symbol unless a dot is present.
   // A triangular amplifier outline is insulating, even where the
   // sloping edges are thick enough to look like horizontal runs.
   for(let x=2;x<w-2;x++)for(let y=1;y<h;y++){
    if(!bits[x+w*y])continue
    const start=y
    while(y+1<h&&bits[x+w*(y+1)])y++
    const len=y-start
    if(len<30||len>350)continue
    for(const sign of [-1,1]){
     const cx=Math.round((start+y)/2)
     for(let dx=Math.round(len*.72);dx<len*1.35;dx++){
      const tip=x+sign*dx
      if(tip<1||tip>=w||!bits[tip+w*cx])continue
      let match=0
      for(let k=1;k<10;k++){
       const col=x+sign*Math.round(dx*k/10)
       for(const s of [-1,1]){
        const j=col+Math.round(cx+s*(10-k)*len/20)*w
        if([-2,-1,0,1,2].some(d=>bits[j+d*w]))match++
       }
      }
      if(match<16)continue
      const margin=Math.ceil(len*.06)
      for(let j=start;j<=y;j++){
       const end=x+sign*Math.round(dx*(1-Math.abs(j-cx)*2/len))
       bits.fill(0,j*w+Math.max(0,Math.min(x,end)-margin),j*w+Math.min(w,Math.max(x,end)+margin+1))
      }
      break
     }
    }
   }
   const runs=new Uint8Array(bits.length)
   const min=Math.max(7,Math.round(Math.max(w,h)*.007))
   for(const hor of [true,false]){
    const step=hor?1:w,len=hor?w:h
    for(let j=0;j<(hor?h:w);j++){
     const origin=hor?w*j:j
     for(let i=0;i<len;i++){
      if(!bits[origin+i*step])continue
      const a=i
      while(i+1<len&&bits[origin+(i+1)*step])i++
      if(i-a+1>=min)for(let k=a;k<=i;k++)runs[origin+k*step]|=hor?1:2
     }
    }
   }
   // Repair sub-stroke raster seams only between long collinear traces.
   for(let y=14;y<h-14;y++)for(let x=14;x<w-14;x++){
    const i=y*w+x
    if(runs[i]||im.mask[i])continue
    for(const d of [1,w]){
     const k=d===1?1:2
     if(!(runs[i-d]&runs[i-12*d]&runs[i+3*d]&runs[i+12*d]&k))continue
     if(runs[i+d]&&!(runs[i+d]&k))continue
     runs[i]|=k;runs[i+d]|=k
    }
   }
   // A large junction disk can have overlapping X and Y runs at its rim.
   // Protect the entire disk, including the rim, when a solid core exists.
   const dots=new Uint8Array(bits.length)
   for(let y=10;y<h-10;y++)for(let x=10;x<w-10;x++){
    const i=y*w+x
    if(runs[i]!==3)continue
    let solid=true
    for(let v=-4;v<=4&&solid;v++)for(let u=-4;u<=4;u++)if(!im.mask[i+v*w+u]){solid=false;break}
    if(solid)for(let v=-9;v<=9;v++)dots.fill(1,i+v*w-9,i+v*w+10)
   }
   bits.set(runs)
   for(let y=12;y<h-12;y++)for(let x=12;x<w-12;x++){
    const i=y*w+x
    if(runs[i]!==3||dots[i])continue
    const throughX=(runs[i-5]&runs[i+5]&1),throughY=(runs[i-5*w]&runs[i+5*w]&2)
    if(!throughX&&!throughY)continue
    if(boxes.some(b=>b.ports)&&(!throughX||!throughY))continue
    // Dots expand in both directions relative to the incoming line.
    let width=0
    for(let v=-4;v<=4;v++){
     const step=throughX?w:1,axis=throughX?1:w
     width+=im.mask[i+v*step-11*axis]&im.mask[i+v*step+11*axis]
    }
    const radius=Math.max(2,Math.ceil(width*.58))
    let dot=false
    for(let dy=-2;dy<=2&&!dot;dy++)for(let dx=-2;dx<=2;dx++){
     const k=i+dy*w+dx
     if(!im.mask[k])continue
     if(im.mask[k-radius*w-radius]&&im.mask[k-radius*w+radius]&&im.mask[k+radius*w-radius]&&im.mask[k+radius*w+radius])dot=true
    }
    if(dot)continue
    for(let v=-3;v<=3;v++)for(let u=-3;u<=3;u++){
     const k=i+w*v+u
     bits[k]&=throughX&&throughY?0:throughX?1:2
    }
   }
  }
  let serial=0
  for(let i=0;i<bits.length;i++){
   if(!bits[i]||groups[i])continue
   serial++;let from=0,to=1;groups[i]=serial;queue[0]=i
   while(from<to){
    const j=queue[from++],x=j%w
    for(let v=-w;v<=w;v+=w)for(let u=-1;u<=1;u++){
     if(x+u<0||x+u>=w)continue
     const k=j+v+u
     if(bits[k]&&!groups[k]){groups[k]=serial;queue[to++]=k}
    }
   }
  }
  const labels=new Map()
  function name(id){
   if(!id)return ''
   if(!labels.has(id))labels.set(id,'N'+(labels.size+1))
   return labels.get(id)
  }
  return boxes.map(b=>b.ports?b.ports.map(([x,y])=>{
   for(let t=0;t<=2;t++)for(let v=-t;v<=t;v++)for(let u=-t;u<=t;u++){
    const id=groups[x+u+(y+v)*w]
    if(id)return name(id)
   }
   return ''
  }):[0,1].map(side=>{
   const hor=b.axis==='x',n=hor?b.h:b.w
   let weight=Infinity,best
   for(let i=0;i<n;i++)for(let j=0;j<7;j++){
    const x=b.x+(hor?(side?b.w+j:-1-j):i),y=b.y+(hor?i:(side?b.h+j:-1-j))
    if(x<0||y<0||x>=w||y>=h)continue
    const id=groups[x+y*w],score=j*2+Math.abs(i-n*.5)
    if(id&&score<weight){weight=score;best=id}
   }
   if(!best)return ''
   if(!labels.has(best))labels.set(best,'N'+(labels.size+1))
   return labels.get(best)
  }))
 }
 // Look for widened ink bounded by two long, approximately collinear leads.
 // A printed zigzag has five internal zero crossings and two straight leads.
 // Localize on the bitmap alone. The neural classifier still checks each crop.
 function printed(im){
  const {w,h,mask}=im,found=[]
  for(const hor of [true,false]){
   const width=hor?w:h,height=hor?h:w
   const ink=(x,y)=>mask[hor?x+y*w:y+x*w]
   for(let y=8;y<height-8;y++){
    const runs=[]
    for(let x=0;x<width;x++){
     if(!ink(x,y))continue
     const a=x
     while(x+1<width&&ink(x+1,y))x++
     runs.push([a,x])
    }
    for(let j=0;j+6<runs.length;j++){
     const a=runs[j],b=runs[j+6],start=a[1],end=b[0],step=(end-start)/6
     if(step<3||step>32||start-a[0]<step*.65||b[1]-end<step*.65||y<step+2||y>=height-step-2)continue
     let ok=true
     for(let i=1;i<6;i++){
      const [l,r]=runs[j+i]
      if(r-l>step*.75||Math.abs((l+r)/2-start-i*step)>step*.36){ok=false;break}
     }
     if(!ok)continue
     let score=0
     for(const sign of [-1,1]){
      let n=0
      for(let i=0;i<6;i++){
       const x=Math.round(start+(i+.5)*step),v=Math.round(y+sign*(i%2?1:-1)*step*.68)
       if(ink(x,v)||ink(x+1,v)||ink(x-1,v))n++
      }
      score=Math.max(score,n)
     }
     if(score<5)continue
     const l=Math.max(0,start-1),r=Math.min(width,end+2),t=Math.round(y-step-1),d=Math.round(y+step+1)
     const box=hor?{x:l,y:t,w:r-l,h:d-t,axis:'x'}:{x:t,y:l,w:d-t,h:r-l,axis:'y'}
     if(found.some(f=>Math.abs(f.x-box.x)<step&&Math.abs(f.y-box.y)<step))continue
     if(predict(sample(im,box)).type==='resistor')found.push({...box,printed16:true})
     if(found.length>=36)return found
    }
   }
  }
  return found
 }
 function suggest(im){
  const candidates=locatePaper(im)
  if(candidates.length)return candidates
  return leads(im)
 }
 function leads(im){
  const {w,h,mask}=im,out=[],scale=Math.max(.5,Math.min(w,h)/720)
  for(const hor of [true,false]){
   const dim=hor?w:h,n=hor?h:w,limit=Math.round(36*scale),tail=Math.round(19*scale)
   const pixel=(u,v)=>hor?mask[v*w+u]:mask[u*w+v]
   const support=(u,v)=>{for(let t=-2;t<=2;t++)if(pixel(u,v+t))return true;return false}
   for(let j=limit;j<n-limit;j+=2){
    let run=0
    for(let i=1;i<dim-tail;i++){
     if(support(i,j))run++;else run=0
     if(run<tail)continue
     let start=i+1
     if(support(start,j)&&!pixel(start,j+5)&&!pixel(start,j-5))continue
     let end=start,max=0,thin=0
     for(;end<Math.min(dim-1,start+limit*4);end++){
      let k=0
      for(let t=5;t<=limit;t++)if(pixel(end,j+t)||pixel(end,j-t))k=t
      if(k){thin=0;max=Math.max(max,k)}
      else if(support(end,j))thin++
      else thin=0
      if(thin>=tail)break
     }
     if(thin<tail||max<6*scale||end-start-thin<5*scale)continue
     const a=Math.max(0,start-4),b=Math.min(dim,end-thin+5),l=j-max,r=j+max
     const box=hor?{x:a,y:l,w:b-a,h:r-l,axis:'x'}:{x:l,y:a,w:r-l,h:b-a,axis:'y'}
     if(!out.some(t=>t.x<box.x+box.w&&box.x<t.x+t.w&&t.y<box.y+box.h&&box.y<t.y+t.h)){
      out.push(box)
      if(out.length===24)return out
     }
     run=0;i=end-thin
    }
   }
  }
  return out
 }
 function build(rows,name){
  if(!rows.length||rows.length>36)throw Error('选择 1 至 36 个已确认的双端器件。')
  const q=blank(name),net=new Map(),counts={}
  let sources=0
  q.benches14=Array.from({length:Math.ceil(rows.length/6)},(_,i)=>({kind:'legacy',x:i%2*560,y:Math.floor(i/2)*400,cuts:[]}))
  rows.forEach((row,i)=>{
   const {type,nets,value}=row
   if(!kinds.includes(type)||!nets.every(n=>n.trim()&&n.length<=32)||nets[0]===nets[1])throw Error('请检查第 '+(i+1)+' 项的器件与两端网络。')
   const prefix=meta[type][1],id=prefix+(counts[prefix]=(counts[prefix]||0)+1)
   const b=q.benches14[Math.floor(i/6)],x=i%3*160,y=Math.floor(i%6/3)*112
   const bb=type==='battery'?pos(Math.min(2,q.benches14.length)*560+275+Math.floor(sources/8)*288,164+sources++%8*160):pos(b.x+248+x,b.y+180+y)
   const p={...template(type),id,bb,sch:pos(135+i%4*210,110+Math.floor(i/4)*150,row.axis==='y'?90:0),pcb:pos(180+i%5*110,110+Math.floor(i/5)*90)}
   if(type!=='switch'){if(!value.trim())throw Error(id+' 需要确认标称值。');p.value=parseUnit(value)}
   else p.value=0
   q.parts.push(p)
   nets.forEach((n,k)=>{if(!net.has(n))net.set(n,[]);net.get(n).push(id+':'+k)})
  })
  let color=0
  for(const [tag,ids] of net){
   if(ids.length<2)throw Error(tag+' 只有一个端点，请检查断线或修改网络。')
   const supply=ids.find(id=>q.parts.some(p=>p.type==='battery'&&id.startsWith(p.id+':')))
   const ink=supply?colors[supply.endsWith(':0')?0:6]:colors[1+color%5]
   for(let i=1;i<ids.length;i++)q.wires.push({a:ids[i-1],b:ids[i],id:'w'+(q.wires.length+1),color:ink,layer:0,bb:[],sch:[],pcb:[],unrouted:true})
   color++
  }
  validate(q)
  const plan=Benches.plan(q)
  if(plan.issues.length)throw Error(plan.issues[0].message)
  for(const w of q.wires){
   const t=plan.ends.get(w.id)
   if(!t.a||!t.b||!!t.a.name===!!t.b.name)continue
   const source=t.a.name?t.b:t.a,port=t.a.name?t.a:t.b
   const y=source.y-(w.color===colors[0]?20:37)
   w.bb=[{x:source.x,y},{x:port.x,y}]
   if(t.a.name)w.bb.reverse()
  }
  const map=Engine.analyze(conductive(q)).pinNet,distinct=new Set()
  for(const ids of net.values()){
   const a=map[ids[0]]
   if(!a||distinct.has(a)||ids.some(k=>map[k]!==a))throw Error('布局出现意外短接或断路。')
   distinct.add(a)
  }
  return q
 }
 return {grayscale,sample,predict,traces,printed,suggest,leads,build,kinds}
})()
