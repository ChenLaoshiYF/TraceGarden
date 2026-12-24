// Scan a cropped vector charge pump. This draft retains alternative rail
// labels as annotations; never short the two mutually exclusive variants.
function pump(v,page){
 const w=v.words,fail=s=>{throw Error(s)},one=(a,s)=>a.length===1?a[0]:fail(s+' '+a.length)
 const model=one(w.filter(t=>/^CSD\d+[A-Z]\w+$/i.test(t.s)),'FET')
 const h=model.h,near=(p,x,y)=>Math.hypot(p.x-x,p.y-y)
 const m=w.filter(t=>Math.abs(t.x-model.x)<32*h&&Math.abs(t.y-model.y)<15*h&&t.h<h*1.5)
 const get=re=>one(m.filter(t=>re.test(t.s)),re)
 const fet=get(/^Q\d+$/),dual=get(/^BAS\d+-04\b/),res=get(/^R\d+$/)
 const dia=m.filter(t=>/^D\d+$/.test(t.s)).sort((a,b)=>a.x-b.x)
 if(dia.length!==2)fail('diode units')
 const pitch=(dia[1].x-dia[0].x)/2,tol=pitch*.09
 if(!(pitch>0&&pitch<4*h))fail('pitch')
 const caps=m.filter(t=>/^C\d+$/.test(t.s))
 if(caps.length!==2)fail('capacitors')
 const lines=v.paths.filter(g=>!g.fill).flatMap(g=>g.lines).map(([[x,y],[u,v]])=>({x,y,u,v,cx:(x+u)/2,cy:(y+v)/2,len:Math.hypot(u-x,v-y)}))
 .filter(l=>Math.abs(l.cx-model.x)<32*h&&Math.abs(l.cy-model.y)<15*h)
 if(lines.length>1800||m.length>800)fail('figure too complex')
 const H=l=>Math.abs(l.v-l.y)<tol*.3,V=l=>Math.abs(l.x-l.u)<tol*.3
 const wires=lines.filter(l=>H(l)||V(l))
 const labels=[],parts=[]
 const pin=(pad,x,y,label='')=>({pad:String(pad),x,y,label})
 const add=(t,model,pins,type,value)=>parts.push({ref:t.s,x:t.x,y:t.y,model,pins,type,value})
 const hits=(re,t)=>m.filter(z=>re.test(z.s)&&near(z,t.x,t.y)<pitch*1.65)
 const read=(t,re)=>one(hits(re,t),t.s+' value').s
 const val=s=>Number.parseFloat(s)*({p:1e-12,n:1e-9,u:1e-6,k:1e3,M:1e6}[s.replace(/[\d.]/g,'')[0]]||1)
 const plates=wires.filter(l=>Math.abs(l.len/pitch-.8)<.05)
 for(const t of caps){
  const pair=one(plates.flatMap(a=>plates.filter(b=>a!==b&&H(a)===H(b)&&a.cx+a.cy<b.cx+b.cy&&
   Math.hypot(a.cx-b.cx,a.cy-b.cy)<pitch*.25&&Math.hypot(a.cx-b.cx,a.cy-b.cy)>pitch*.16&&
   near(t,a.cx,a.cy)<pitch*1.15&&near(t,b.cx,b.cy)<pitch*1.15).map(b=>[a,b])),'plates')
  const s=read(t,/^[\d.]+[pnu]F$/)
  add(t,s,pair.map((a,i)=>pin(i+1,a.cx,a.cy)),'capacitor',val(s))
 }
 const zz=lines.filter(l=>!H(l)&&!V(l)&&l.len<pitch*.26&&near(res,l.cx,l.cy)<pitch*1.5)
 if(zz.length!==7||zz.slice(1).some((l,i)=>near(l,zz[i].u,zz[i].v)>tol))fail('zigzag')
 const r=read(res,/^[\d.]+[kM]?$/)
 add(res,r,[pin(1,zz[0].x,zz[0].y),pin(2,zz.at(-1).u,zz.at(-1).v)],'resistor',val(r))
 const triangles=dia.map(t=>{
  const a=lines.filter(l=>!V(l)&&!H(l)&&Math.abs(l.len/pitch-1.12)<.06&&near(t,l.cx,l.cy)<pitch*1.3)
  if(a.length!==2)fail('dual symbol')
  const pts=a.flatMap(l=>[[l.x,l.y],[l.u,l.v]]).sort((a,b)=>a[0]-b[0])
  if(Math.hypot(pts[2][0]-pts[3][0],pts[2][1]-pts[3][1])>tol)fail('diode direction')
  return {x:pts[0][0],u:pts[3][0],y:pts[3][1]}
 })
 const [a,b]=triangles
 const dp=[pin(1,a.x,a.y,'A1'),pin(2,b.u,b.y,'K2'),pin(3,(a.u+b.x)/2,a.y,'K1/A2')]
 for(const p of dp)if(!hits(new RegExp('^'+p.pad+'$'),p).length)fail('dual pad')
 add(dia[0],dual.s,dp)
 const gate=one(wires.filter(l=>H(l)&&Math.abs(l.len/pitch-.9)<.025&&near(model,l.cx,l.cy)<pitch*2),'gate')
 const bus=one(wires.filter(l=>V(l)&&Math.abs(l.cx-gate.cx)<tol&&Math.min(l.y,l.v)>gate.cy&&l.len>pitch*2),'gate bus')
 const left=one(wires.filter(l=>H(l)&&l.len>pitch*4&&Math.max(l.x,l.u)<bus.x&&Math.abs(l.y-gate.cy)<pitch),'left')
 const right=one(wires.filter(l=>H(l)&&l.len>pitch*4&&Math.min(l.x,l.u)>bus.x&&Math.abs(l.y-left.y)<tol),'right')
 const pads=m.filter(t=>/^[1-8]$/.test(t.s)&&near(t,bus.x,gate.cy)<pitch*2)
 if(pads.map(t=>t.s).sort().join('')!=='12345678')fail('FET pads')
 const fp=pads.sort((a,b)=>a.s-b.s).map(t=>t.s==='4'?pin(4,gate.cx,gate.cy,'G'):
  t.x<bus.x?pin(t.s,Math.max(left.x,left.u),left.y,'D'):pin(t.s,Math.min(right.x,right.u),right.y,'S'))
 if(fp.map(p=>p.label).join('')!=='SSSGDDDD')fail('FET orientation')
 add(fet,model.s,fp)
 for(const l of [left,right]){
  const x=l===left?Math.min(l.x,l.u):Math.max(l.x,l.u)
  const names=m.filter(t=>/^V[A-Z_]+$/.test(t.s)&&near(t,x,l.y)<pitch*2).sort((a,b)=>a.y-b.y)
  if(!names.length)fail('rail')
  labels.push([names.map(t=>t.s).join(' / '),x,l.y])
 }
 const driver=get(/^DRV\d+$/),inlet=one(wires.filter(l=>H(l)&&near(driver,l.cx,l.cy)<pitch&&l.len>pitch),'driver')
 labels.push([driver.s,Math.min(inlet.x,inlet.u),inlet.y])
 for(const [i,[name,x,y]] of labels.entries())add({s:'PORT'+(i+1),x,y},name,[pin(1,x,y)])
 // Only endpoints (including T junctions) may attach to a segment.
 const distance=(x,y,l)=>Math.hypot(x-Math.min(Math.max(x,Math.min(l.x,l.u)),Math.max(l.x,l.u)),y-Math.min(Math.max(y,Math.min(l.y,l.v)),Math.max(l.y,l.v)))
 const link=(l,k)=>Math.min(distance(l.x,l.y,k),distance(l.u,l.v,k))<tol
 // The FET body diode and channel are part of its symbol, not copper.
 const pool=new Set(wires.filter(l=>!(l.cx>Math.max(left.x,left.u)&&l.cx<Math.min(right.x,right.u)&&l.cy<gate.cy-tol*.5&&l.cy>left.y-pitch)))
 let n=0
 while(pool.size){
  const group=new Set([pool.values().next().value])
  for(const a of group){
   pool.delete(a)
   for(const b of pool)if(link(a,b)||link(b,a))group.add(b)
  }
  const terminals=parts.flatMap(t=>t.pins).filter(t=>[...group].some(l=>distance(t.x,t.y,l)<tol))
  if(!terminals.length)continue
  const id='N'+(++n)
  for(const t of terminals){
   if(t.net)fail('ambiguous terminal')
   t.net=id
  }
 }
 const all=parts.flatMap(t=>t.pins)
 if(n!==5||all.some(t=>!t.net||all.filter(p=>p.net===t.net).length<2)||parts.some(t=>t.type&&t.pins[0].net===t.pins[1].net))fail('incomplete or shorted')
 if(new Set(fp.map(t=>t.net)).size!==3||new Set(dp.map(t=>t.net)).size!==3)fail('shorted semiconductor')
 return {parts,page,warnings:['电荷泵局部图，输入、输出两种放置方式请择一。双二极管合并封装。未展开 MOS 和二极管模型。']}
}
const fs=require('node:fs'),path=require('node:path')
async function open(){
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await browser.newPage()
  await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  return {
   async extract(file,page){
    if(!Number.isSafeInteger(page)||page<1)throw Error('invalid page')
    if(!/\.pdf$/i.test(file)||fs.statSync(file).size>24*1024*1024)throw Error('expected a PDF under 24 MiB')
    const bytes=fs.readFileSync(file)
    return p.evaluate(async ({data,page})=>{
     const f=await PrintScan.extract(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]),page)
     return {v:f.vector,pages:f.pages}
    },{data:bytes.toString('base64'),page})
   },
   async project(v,page){
    const report=pump(v,page)
    return p.evaluate(r=>Eagle34.projectFrom(r),report)
   },
   close:()=>browser.close()
  }
 }catch(e){await browser.close();throw e}
}
module.exports={pump,open}
if(require.main===module)(async()=>{
 const [src,num,dst]=process.argv.slice(2)
 if(!src||!dst?.endsWith('.tgarden'))throw Error('node mcp/figure34.cjs input.pdf page draft.tgarden')
 const app=await open()
 try{
  const {v}=await app.extract(src,Number(num))
  const q=await app.project(v,Number(num))
  fs.writeFileSync(dst,JSON.stringify(q,null,2),{flag:'wx'})
  console.log('Draft only:',q.parts.length,'objects,',q.pdf34.netCount,'nets')
 }finally{await app.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})
