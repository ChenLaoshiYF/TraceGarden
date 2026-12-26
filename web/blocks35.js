// Application notes often show only the controller's connected terminals.
// Require an outlined tab, label, matching chip boundary and wire evidence.
const Blocks35=(()=>{
 'use strict'
 function read(v,page){
  if(!v?.paths||!v.words||v.paths.length>1500||v.words.length>1500)return []
  const boxes=[],triangles=[],lines=[]
  for(const p of v.paths){
   if(p.ink!=='#000000'||p.fill||p.dashed||![1,3,4].includes(p.lines?.length))continue
   const pts=p.lines.flat(),xs=pts.map(a=>a[0]),ys=pts.map(a=>a[1])
   const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys)
   const m={l,r,t,b,x:(l+r)/2,y:(t+b)/2,w:r-l,h:b-t}
   const orth=p.lines.every(([[x,y],[X,Y]])=>Math.min(Math.abs(X-x),Math.abs(Y-y))<.01)
   if(p.lines.length===4&&orth&&m.h>0&&m.w>0)boxes.push(m)
   if(p.lines.length===1&&orth&&Math.max(m.h,m.w)>0)lines.push(m)
   if(p.lines.length===3&&Math.abs(m.w-2*m.h)<m.h*.07&&pts.every(([x,y])=>y===t||y===b&&Math.abs(x-m.x)<m.w*.01))triangles.push(m)
  }
  if(boxes.length<7||boxes.length>160||lines.length>500)return []
  const chips=[]
  const terms=s=>/^[A-Z][A-Z0-9_+#-]{0,11}$/.test(s)
  for(const b of boxes){
   if(b.w<b.h*.3)continue
   const tabs=[]
   for(const a of boxes){
    if(a.h>b.h*.22||a.h<b.h*.035||a.w/a.h<.8||a.w/a.h>2.5||a.b>b.b||a.t<b.t)continue
    const left=Math.abs(a.r-b.l)<a.h*.04
    if(!left&&Math.abs(a.l-b.r)>a.h*.04)continue
    const label=v.words.filter(w=>terms(w.s)&&(Math.abs(w.x-a.x)<a.w*.25||Math.abs((left?a.l-w.x:w.x-a.r)-w.w/2)<a.w*.32)&&w.y>a.t-.56*a.h&&w.y<a.t)
    const number=v.words.filter(w=>/^\d{1,3}$/.test(w.s)&&Math.abs(w.y-a.y)<a.h*.25&&w.x>b.l&&w.x<b.r&&Math.abs(w.x-(left?b.l:b.r))<a.h*.62)
    if(label.length!==1||number.length>1)continue
    tabs.push({x:left?a.l:a.r,y:a.y,h:a.h,side:left?'L':'R',label:label[0].s,pad:number[0]?.s})
   }
   if(tabs.length<3||tabs.length>60)continue
   const numbered=tabs.every(a=>a.pad)
   if(!numbered&&tabs.some(a=>a.pad))continue
   if(numbered&&!tabs.every((_,i)=>tabs.some(a=>Number(a.pad)===i+1)))continue
   const size=tabs[0].h
   if(tabs.some(a=>Math.abs(a.h-size)>size*.05))continue
   const names=v.words.filter(w=>w.x>b.l&&w.x<b.r&&w.y>b.b&&w.y<b.b+size*.7&&/^[A-Z]{2,}\d[A-Z0-9-]*$/i.test(w.s))
   if(!numbered&&names.length!==1)continue
   if(numbered)tabs.sort((a,b)=>Number(a.pad)-Number(b.pad))
   else for(const a of tabs)a.pad='端口-'+a.label
   if(new Set(tabs.map(t=>t.pad)).size!==tabs.length)continue
   chips.push({model:names[0]?.s||'型号未标 · '+tabs.length+' 脚',source:numbered?'图示编号 · 型号待核':'仅有端口名 · 未知脚序',page,ref:'',x:b.x,y:b.y,expected:0,missing:[],conflicts:[],pins:tabs,partial35:true})
  }
  if(!chips.some(c=>c.pins.some(t=>/^\d+$/.test(t.pad))))return []
  const H=chips[0].pins[0].h,eps=.036*H
  const gap=(a,b)=>Math.max(0,a.l-b.r,b.l-a.r,a.t-b.b,b.t-a.b)
  const at=(x,y)=>({l:x,r:x,t:y,b:y})
  const ends=l=>[at(l.l,l.t),at(l.r,l.b)]
  const parent=lines.map((_,i)=>i)
  const find=i=>{while(parent[i]!==i)i=parent[i];return i}
  const join=(a,b)=>{parent[find(a)]=find(b)}
  for(const [i,a] of lines.entries())for(let j=0;j<i;j++){
   const b=lines[j]
   if(gap(a,b)>eps)continue
   if(ends(a).some(e=>gap(b,e)<=eps)||ends(b).some(e=>gap(a,e)<=eps))join(i,j)
  }
  const named=new Map()
  function mark(s,i){
   if(named.has(s))join(i,named.get(s))
   else named.set(s,i)
  }
  for(const [i,a] of lines.entries()){
   if(a.h>eps){
    if(triangles.some(t=>Math.abs(t.x-a.x)<eps&&Math.abs(t.t-a.b)<eps&&t.w>H*.5&&t.w<H))mark('GND',i)
   }else if(a.w>.7*H&&a.w<H*1.3){
    const top=v.words.filter(w=>/^(?:V[A-Z]*\d+[VP]\d+|VCC|VDD|VBAT|\+\d+V)$/.test(w.s)&&Math.abs(w.x-a.x)<H*.15&&a.t>w.y&&a.t-w.y<.6*H)
    if(top.length===1)mark(top[0].s,i)
   }
  }
  const track=i=>'box'+find(i)
  const labels=i=>[...named].filter(([,k])=>find(k)===find(i)).map(([s])=>s)
  if([...named.values()].some(i=>labels(i).length>1))return []
  for(const c of chips)for(const p of c.pins){
   const ids=lines.flatMap((l,i)=>l.h<eps&&Math.abs(l.y-p.y)<p.h*.16&&Math.abs((p.side==='L'?l.r:l.l)-p.x)<eps?[i]:[])
   if(ids.length!==1)continue
   p.track=track(ids[0]);p.signal=labels(ids[0])[0]
   if(p.label==='GND'&&p.signal&&p.signal!=='GND')return []
  }
  const keep=chips.filter(c=>c.pins.every(p=>p.track))
  if(keep.length<2||!keep.some(a=>keep.some(b=>b!==a&&b.pins.some(t=>!t.signal&&a.pins.some(u=>u.track===t.track)))))return []
  // Two horizontal plates, a wire entering each side at its midpoint,
  // and a value with units. Reject grounded shorts and disconnected plates.
  const horizontal=lines.filter(l=>l.h<eps&&l.w>.45*H&&l.w<H)
  for(const top of horizontal)for(const bottom of horizontal){
   if(Math.abs(bottom.x-top.x)>eps||Math.abs(bottom.w-top.w)>eps||bottom.y-top.y<.15*H||bottom.y-top.y>.38*H)continue
   const a=lines.indexOf(top),b=lines.indexOf(bottom)
   if(find(a)===find(b)||![a,b].every(i=>keep.some(c=>c.pins.some(p=>p.track===track(i)))))continue
   if(!lines.some(l=>l.h>.4*H&&Math.abs(l.x-top.x)<eps&&Math.abs(l.b-top.y)<eps)||!lines.some(l=>l.h>.4*H&&Math.abs(l.x-bottom.x)<eps&&Math.abs(l.t-bottom.y)<eps))continue
   const name=v.words.filter(w=>w.x>top.x&&w.x<top.x+H*1.8&&w.y<top.t&&w.y>top.t-H*.6).sort((a,b)=>a.x-b.x).map(w=>w.s).join('')
   const m=name.match(/^(\d+(?:\.\d+)?)([nμµup])F$/)
   if(!m||!(+m[1]>0))continue
   const value=+m[1]*({p:1e-12,n:1e-9,u:1e-6,'μ':1e-6,'µ':1e-6})[m[2]]
   keep.push({model:name,source:'电容极板与容量标注',passive35:'capacitor',value,page,ref:'',x:top.x,y:top.y,expected:2,missing:[],conflicts:[],partial35:true,pins:[a,b].map((i,k)=>({x:lines[i].x,y:lines[i].y,pad:String(k+1),label:'',track:track(i),signal:labels(i)[0]}))})
  }
  return keep
 }
 function capture(v,page){
  const devices=read(v,page)
  if(!devices.length)return null
  const nets=new Map(),refs={U:0,C:0}
  for(const d of devices)for(const p of d.pins){
   if(!nets.has(p.track))nets.set(p.track,{names:new Set(),ports:new Set(),count:0})
   const n=nets.get(p.track)
   if(p.signal)n.names.add(p.signal)
   if(p.pad.startsWith('端口-'))n.ports.add(p.label)
   n.count++
  }
  let index=1
  for(const n of nets.values()){
   if(n.names.size>1||n.count<2)return null
   n.label=[...n.names][0]||(n.ports.size===1?[...n.ports][0]:'NET'+index++)
  }
  if(new Set([...nets.values()].map(n=>n.label)).size!==nets.size)return null
  const warnings=['仅复核有独立焊盘框的局部端口，芯片型号、封装和其余信号未确定，不能据此装配。']
  const parts=devices.map(d=>{
   const k=d.passive35?'C':'U'
   const ref=k+(++refs[k])
   return {...d,ref,type:d.passive35||'custom',pins:d.pins.map(p=>({...p,net:nets.get(p.track).label}))}
  })
  return {page,parts,warnings}
 }
 return {read,capture}
})()
