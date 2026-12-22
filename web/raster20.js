// Embedded simulation schematics. Work in the native bitmap coordinate system.
const Raster20=(()=>{
 function regions(mask,w,h){
  const ids=new Int32Array(mask.length),q=new Int32Array(mask.length),boxes=[]
  for(let i=0;i<mask.length;i++){
   if(!mask[i]||ids[i])continue
   let l=w,t=h,r=0,b=0,sum=0,j=0,n=1,id=boxes.length+1
   q[0]=i;ids[i]=id
   while(j<n){
    const k=q[j++],x=k%w,y=k/w|0
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);sum+=x
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
     const m=k+dy*w+dx
     if(x+dx>=0&&x+dx<w&&mask[m]&&!ids[m]){q[n++]=m;ids[m]=id}
    }
   }
   boxes.push({id,l,t,r,b,x:(l+r)/2,y:(t+b)/2,w:r-l+1,h:b-t+1,mass:sum/n,n})
  }
  return {ids,boxes}
 }
 function sample(a,w,b){
  let z=[]
  for(let y=0;y<20;y++)for(let x=0;x<16;x++)z.push(a[(b.t+Math.floor((y+.5)*b.h/20))*w+b.l+Math.floor((x+.5)*b.w/16)])
  return z
 }
 let font
 function templates(){
  if(font)return font
  font=[]
  const c=document.createElement('canvas');c.width=72;c.height=72
  const g=c.getContext('2d')
  for(let size of [24,28,36,48])for(const letter of '0123456789kVΩRAP'){
   g.clearRect(0,0,72,72);g.font='bold '+size+'px Arial';g.fillText(letter,2,56)
   const p=g.getImageData(0,0,72,72).data,a=Uint8Array.from({length:5184},(_,i)=>+(p[4*i+3]>100))
   const b=regions(a,72,72).boxes.sort((a,b)=>b.n-a.n)[0]
   if(b)font.push({letter,ratio:b.w/b.h,z:sample(a,72,b)})
  }
  return font
 }
 function identify(c){
  const w=c.width,h=c.height,a=c.getContext('2d').getImageData(0,0,w,h).data
  const mask=new Uint8Array(w*h),yellow=new Uint8Array(w*h)
  let count=0
  for(let i=0,k=0;i<w*h;i++,k+=4){
   mask[i]=Math.max(a[k],a[k+1],a[k+2])<160
   if(a[k]>190&&a[k+1]>170&&a[k+2]<110){yellow[i]=1;count++}
  }
  if(count<.003*w*h)return
  const amps=regions(yellow,w,h).boxes.filter(b=>b.h>h*.07&&b.w/b.h>.7&&b.w/b.h<1.1&&Math.abs(b.mass-b.x)>.09*b.w)
  if(!amps.length||amps.length>6)return
  const u=amps[0].h/200,ink=regions(mask,w,h).boxes
  function glyph(b){
   if(b.w>28*u&&b.h>16*u){
    const m=b.l+Math.round(b.w*(b.w/b.h>1.62?.42:.54))
    return glyph({...b,w:m-b.l})+glyph({...b,l:m,w:b.r-m+1})
   }
   if(b.h<8*u)return '.'
   const z=sample(mask,w,b)
   let best=105,result='?'
   for(const f of templates()){
    let err=80*Math.abs(b.w/b.h-f.ratio)
    for(let i=0;i<z.length;i++)err+=z[i]!==f.z[i]
    if(err<best){best=err;result=f.letter}
   }
   return result
  }
  const labels=[]
  for(const e of ink.filter(b=>b.w>=10*u&&b.w<=20*u&&b.h<6*u)){
   if(!ink.some(b=>Math.abs(b.x-e.x)<u*2&&Math.abs(b.w-e.w)<u*2&&b.y-e.y>4*u&&b.y-e.y<10*u))continue
   const near=ink.filter(b=>b.h<30*u&&b.t<e.y+13*u&&b.b>e.y+3*u&&b.w<35*u&&Math.abs(b.x-e.x)<148*u).sort((a,b)=>a.l-b.l)
   let txt='',x=e.r
   for(const b of near.filter(b=>b.l>e.r)){
    if(b.l-x>15*u)break
    txt+=glyph(b);x=b.r
   }
   let ref='',left=e.l
   for(const b of near.filter(b=>b.r<e.l).reverse()){
    if(left-b.r>14*u)break
    ref=glyph(b)+ref;left=b.l
   }
   labels.push({x:e.x,y:e.y,txt,ref})
  }
  const rs=[]
  for(const vertical of [false,true]){
   const step=vertical?w:1
   for(let y=0;y<(vertical?w:h);y++){
    let ends=[],run=0
    for(let x=0;x<(vertical?h:w);x++){
     if(mask[y*(vertical?1:w)+x*step]){run++;continue}
     if(!run)continue
     ends.push([x-run,x-1,run]);run=0
     if(ends.length<7)continue
     const b=ends.slice(-7),start=b[0][1],end=b[6][0],d=(end-start)/6
     if(d<10*u||d>15*u||b[0][2]<10*u||b[6][2]<10*u||b.slice(1,6).some(([l,r,n],i)=>n>7*u||Math.abs((l+r)/2-start-(i+1)*d)>3*u))continue
     const m=(start+end)/2,X=vertical?y:m,Y=vertical?m:y
     if(rs.some(r=>Math.hypot(r.x-X,r.y-Y)<10*u))continue
     const lab=labels.find(l=>vertical?Math.abs(l.y-Y)<12*u&&l.x>X&&l.x-X<145*u:Math.abs(l.x-X)<55*u&&l.y<Y&&Y-l.y<55*u)
     rs.push({x:X,y:Y,vertical,lab,w:(vertical?32:76)*u,h:(vertical?76:32)*u,ports:[start-6*u,end+6*u].map(t=>vertical?[y,t]:[t,y])})
    }
   }
  }
  const circles=regions(mask.map(v=>1-v),w,h).boxes.filter(b=>Math.abs(b.w-b.h)<4*u&&Math.abs(b.w-57*u)<6*u&&b.n>.58*b.w*b.h)
  for(const b of circles){
   const ch=ink.find(k=>Math.abs(k.x-b.x)<4*u&&Math.abs(k.y-b.y)<5*u&&k.h<32*u)
   b.kind=ch?glyph(ch):'?'
   b.lab=labels.find(l=>l.x>b.x&&l.x-b.x<130*u&&Math.abs(l.y-b.y)<14*u&&l.txt.endsWith('V'))
  }
  for(const a of amps){
   a.dir=a.mass<a.x?1:-1
   const inside=ink.filter(b=>b.l>a.l&&b.r<a.r&&b.t>a.t&&b.b<a.b)
   a.code=inside.filter(b=>Math.abs(b.y-a.y-10*u)<6*u).sort((a,b)=>a.x-b.x).map(glyph).join('').replace(/^[Ω0]/,'O')
   a.minus=inside.find(b=>Math.abs(Math.abs(b.y-a.y)-65*u)<15*u&&b.h<7*u&&b.w>12*u)
   a.plus=inside.find(b=>Math.abs(Math.abs(b.y-a.y)-65*u)<8*u&&b.h>12*u&&b.w>12*u)
  }
  return {w,h,u,mask,amps,rs,circles,labels}
 }
 function read(r,text){
  if(!r)return
  const {w,h,u,amps,rs,circles}=r,mask=r.mask.slice(),parts=[]
  const rails=text.match(/(?:^|[^.0-9])(\d+(?:\.\d+)?)V[−–-]\1V/i)
  if(!rails||!rs.length||!circles.length||!amps.every(a=>a.plus&&/^OPA\d+$/.test(a.code)&&text.includes(a.code)))return
  function clear(x,y,dx,dy){
   for(let j=Math.max(0,Math.floor(y-dy));j<=Math.min(h-1,y+dy);j++)mask.fill(0,j*w+Math.max(0,Math.floor(x-dx)),j*w+Math.min(w,Math.ceil(x+dx)))
  }
  for(const a of amps)clear(a.x,a.y,a.w/2+4*u,a.h/2+4*u)
  for(const b of rs)clear(b.x,b.y,20*u,20*u)
  for(const b of circles){
   if(b.kind==='A')continue
   if(b.kind!=='V'&&!b.lab)return
   clear(b.x,b.y,33*u,33*u)
  }
  const {ids,boxes}=regions(mask,w,h),groups=new Map()
  function at([x,y]){
   for(let d=0;d<6*u;d++)for(let i=-d;i<=d;i++)for(let j=-d;j<=d;j++){
    const id=ids[Math.round(y+j)*w+Math.round(x+i)]
    if(!id||boxes[id-1].n<20*u)continue
    if(!groups.has(id))groups.set(id,'N'+(groups.size+1))
    return groups.get(id)
   }
   return ''
  }
  const row=(b,ref,type,value,pins,ports,nets,model='')=>parts.push({x:b.x,y:b.y,w:b.w,h:b.h,ref,type,value:String(value),pins,ports,nets,model})
  for(const [i,a] of amps.entries()){
   const x=a.x-a.dir*(a.w/2+10*u)
   const ports=[[x,a.plus.y],[x,a.minus?.y??2*a.y-a.plus.y],[a.x,a.t],[a.x,a.b],[2*a.x-x,a.y]]
   row(a,'U'+(i+1),'amp',0,['IN+','IN−','VS−','VS+','OUT'],ports,[at(ports[0]),at(ports[1]),'VNEG','VPOS',at(ports[4])],a.code)
  }
  for(const b of rs){
   const m=b.lab?.txt.match(/^(\d+(?:\.\d+)?)(k?)Ω$/)
   if(!m||!b.lab.ref.startsWith('R'))return
   let ref=b.lab.ref
   if(ref.length>4)ref='Rload'
   else if(ref==='R5'&&b.vertical&&b.lab.x-b.x<80*u)ref='Rs'
   const nets=b.ports.map(at)
   const end=boxes.find(k=>groups.get(k.id)===nets[1])
   if(b.vertical&&end&&end.w<38*u&&end.b>b.y+70*u&&Math.abs(end.x-b.x)<5*u&&end.b>h*.90)nets[1]='GND'
   row(b,ref,'resistor',Math.round(Number(m[1])*(m[2]?1000:1)*1e6)/1e6,['1','2'],b.ports,nets)
  }
  for(const [i,b] of circles.filter(b=>b.lab).entries()){
   const port=[b.x,b.t-12*u],v=Number(b.lab.txt.slice(0,-1))
   if(!Number.isFinite(v))return
   row(b,'Vin'+(i+1),'battery',v,['+','−'],[port,[b.x,b.b]],[at(port),'GND'])
  }
  for(const s of [1,-1]){
   const net=s===1?'VPOS':'VNEG'
   row({x:w*.85,y:h*(s===1?.08:.92),w:36,h:36},net,'battery',s*Number(rails[1]),['+','−'],[],[net,'GND'])
  }
  const nets=parts.flatMap(p=>p.nets)
  if(parts.some(p=>p.nets.includes('')||p.type==='resistor'&&p.nets[0]===p.nets[1])||nets.some(n=>nets.indexOf(n)===nets.lastIndexOf(n)))return
  return {parts,warnings:['嵌图直流快照，电流表按短接、电压表按开路处理。请复核地符号、电源极性及测量点。']}
 }
 return {identify,read}
})()
