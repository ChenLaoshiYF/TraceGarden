// Compare normalized ink with locally rendered value labels. Low scores stay blank.
const Ohm17=(()=>{
 let dict,refs
 function glyph(w,h,bit){
  let l=w,t=h,r=-1,b=-1
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(bit(x,y)){
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
  }
  if(b-t<5||r-l<6)return null
  const a=new Uint8Array(32*14)
  for(let j=0;j<14;j++)for(let i=0;i<32;i++)a[j*32+i]=bit(l+Math.floor((i+.5)*(r-l+1)/32),t+Math.floor((j+.5)*(b-t+1)/14))
  return {a,ratio:(r-l+1)/(b-t+1)}
 }
 function train(ref=false){
  const c=document.createElement('canvas');c.width=125;c.height=28
  const ctx=c.getContext('2d'),out=[]
  for(const size of [16,17,18,20]){
   ctx.font='bold '+size+'px Arial'
   for(const value of ref?Array.from({length:10},(_,i)=>'R'+i):['1','2','5','8','10','15','20','22','33','47','51','68','75','82','100','120','150','180','200','220','270','330','390','470','510','560','680','750','820','1k','1.2k','1.5k','2k','2.2k','3.3k','4.7k','5.1k','6.8k','10k','20k','22k','33k','47k','100k','1M']){
    ctx.clearRect(0,0,125,28);ctx.fillText(ref?value:value+'Ω',2,22)
    const p=ctx.getImageData(0,0,125,28).data
    out.push({value,...glyph(125,28,(x,y)=>+(p[(125*y+x)*4+3]>120))})
   }
  }
  return out
 }
 return (im,b,ref=false)=>{
  if(b.axis!=='y')return ''
  const x=ref?Math.round(b.x+b.w/2+b.h*.22):b.x+b.w+1,y=b.y+Math.floor(b.h*(ref?-.4:.23))
  const a=glyph(Math.min(im.w-x,Math.round(b.h*(ref?.65:1.8))),Math.round(b.h*(ref?.53:.55)),(u,v)=>+(im.g[x+u+(y+v)*im.w]<142))
  if(!a)return ''
  let best=.29,value=''
  for(const g of ref?(refs=refs||train(true)):(dict=dict||train())){
   let d=Math.abs(Math.log(g.ratio/a.ratio))*.54
   if(d>=best)continue
   for(let i=0;i<a.a.length;i++)d+=Math.abs(a.a[i]-g.a[i])/a.a.length
   if(d<best){best=d;value=g.value}
  }
  if(ref&&value==='R0'){
   // A six closes its lower bowl, a zero has an uninterrupted counter.
   let mid=0
   for(let y=5;y<=8;y++)for(let x=23;x<=26;x++)mid+=a.a[y*32+x]
   if(mid>=6)value='R6'
  }
  return value
 }
})()
