// CPU inference for the locally trained CGHD centre and extent detector.
function locatePaper(im,weights18=LocatorNet,threshold18=-.92){
 const {w,h,g}=im,n=384,d=11
 const plane=new Float32Array(n*n),tmp=new Float32Array(n*n),input=new Float32Array(n*n)
 // Exact area scaling. Do not lose thin lines when the original is a phone photo.
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const x=i*n/w,y=j*n/h,X=x+n/w,Y=y+n/h,shade=g[j*w+i]
  for(let v=Math.floor(y);v<Math.min(n,Y);v++)for(let u=Math.floor(x);u<Math.min(n,X);u++)
   plane[v*n+u]+=shade*(Math.min(u+1,X)-Math.max(u,x))*(Math.min(v+1,Y)-Math.max(v,y))
 }
 const reflect=x=>x<0?-x:x>=n?2*n-2-x:x
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  let s=0
  for(let l=1-d;l<d;l++)s+=plane[i*n+reflect(j+l)]
  tmp[i*n+j]=s/21
 }
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  let s=0
  for(let l=1-d;l<d;l++)s+=tmp[reflect(i+l)*n+j]
  input[i*n+j]=Math.max(0,Math.min(1,(s/21-plane[i*n+j]-3)/65))
 }
 let src=input,size=n,k=1
 for(const [i,[weights,bias]] of weights18.entries()){
  const out=bias.length,m=size*size,next=new Float32Array(out*m),fc=i===weights18.length-1
  for(let o=0;o<out;o++){
   const z=o*m
   next.fill(bias[o],z,z+m)
   for(let c=0;c<k;c++){
    const t=c*m
    if(fc){
     const a=weights[o*k+c]
     for(let j=0;j<m;j++)next[z+j]+=src[t+j]*a
    }else{
     let a=(o*k+c)*9
     for(let dy=-1;dy<=1;dy++){
      const l=weights[a++],mid=weights[a++],r=weights[a++]
      for(let y=Math.max(0,-dy);y<size-Math.max(0,dy);y++){
       const p=t+(y+dy)*size,q=z+y*size
       next[q]+=src[p]*mid+src[p+1]*r
       for(let x=1;x<size-1;x++)next[q+x]+=src[p+x-1]*l+src[p+x]*mid+src[p+x+1]*r
       next[q+size-1]+=src[p+size-2]*l+src[p+size-1]*mid
      }
     }
    }
   }
  }
  if(i<3){
   const half=size/2
   src=new Float32Array(out*half*half)
   let t=0
   for(let y=0;y<size*out;y+=2)for(let x=0;x<size;x+=2){
    const j=y*size+x
    src[t++]=Math.max(0,next[j],next[j+size],next[j+1],next[j+size+1])
   }
   size=half
  }else{
   if(!fc)for(let j=0;j<next.length;j++)next[j]=Math.max(0,next[j])
   src=next
  }
  k=out
 }
 const m=size*size,candidates=[],selected=[]
 for(let j=0;j<m;j++){
  if(src[j]<threshold18)continue
  const u=(j%size+.5+src[j+m])*w/size,v=(Math.floor(j/size)+.5+src[j+2*m])*h/size
  const a=1.5*Math.exp(src[j+3*m])*w/size,b=1.5*Math.exp(src[j+4*m])*h/size
  const x=Math.max(0,Math.round(u-a)),y=Math.max(0,Math.round(v-b))
  const width=Math.min(w,Math.round(u+a))-x,height=Math.min(h,Math.round(v+b))-y
  if(Math.min(width,height)<5||a>w/5||b>h/5)continue
  let category
  if(k===16){
   const names=['resistor','capacitor','diode','led','battery','ground','inductor','switch','bjt','amp','chip']
   let best=-Infinity
   for(let t=0;t<names.length;t++)if(src[j+(5+t)*m]>best){category=names[t];best=src[j+(5+t)*m]}
  }
  candidates.push({category,x,y,w:width,h:height,axis:width>height?'x':'y',score:src[j]})
 }
 for(const t of candidates.sort((a,b)=>b.score-a.score)){
  if(selected.some(e=>{
   const area=Math.max(0,Math.min(e.x+e.w,t.x+t.w)-Math.max(e.x,t.x))*Math.max(0,Math.min(e.y+e.h,t.y+t.h)-Math.max(e.y,t.y))
   return area>.36*Math.min(t.w*t.h,e.w*e.h)
  }))continue
  selected.push(t)
  if(selected.length===36)break
 }
 return selected.sort((a,b)=>a.y-b.y||a.x-b.x)
}
