const fs=require('fs'),path=require('path')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await b.newPage()
 await p.goto(require('url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 const [src,target]=process.argv.slice(2)
 if(!src||!target||!target.endsWith('.tgarden'))throw Error('Usage: node tools/power-symbols.cjs input.pdf new-draft.tgarden page [--test-nano]')
 const data=fs.readFileSync(src)
 const pageNumber=Number(process.argv[4])
 if(!Number.isSafeInteger(pageNumber)||pageNumber<1)throw Error('Specify a page number starting at 1')
 const out=await p.evaluate(async ({d,runControls,pageNumber})=>{
  const file=new File([Uint8Array.from(atob(d),c=>c.charCodeAt(0))],'sample.pdf',{type:'application/pdf'})
  const extracted=await PrintScan.extract(file,pageNumber)
  if(pageNumber>extracted.pages)throw Error('Page out of range')
  const v=extracted.vector
  const sheet=Sheets32.scan(v,pageNumber)
  function supplyGroups(v){
  // Identify supply symbols by shape and wire endpoints in EAGLE vector drawings.
  // No CAD network names or device-specific pin assignments are used for grouping.
  if(v.paths.some(a=>a.dashed&&['#008000','#000080','#0dab76'].includes(a.ink)))throw Error('Unsupported dashed circuit wires')
  const all=v.paths.filter(p=>p.lines.length<=12&&!p.dashed).flatMap(p=>p.lines.map(([[x,y],[X,Y]])=>({ink:p.ink,x,y,X,Y,l:Math.min(x,X),r:Math.max(x,X),t:Math.min(y,Y),b:Math.max(y,Y)})))
  const green=all.filter(a=>['#008000','#000080','#0dab76'].includes(a.ink)&&(a.r-a.l<=.14||a.b-a.t<=.14)&&Math.hypot(a.x-a.X,a.y-a.Y)>=1)
  if(green.length>3500||!green.length)throw Error('Unbounded or unsupported graph')
  const red=all.filter(a=>a.ink==='#800000')
  const near=(a,b,t=.16)=>Math.abs(a-b)<t
  const point=(x,y,z)=>Math.hypot(Math.max(z.l-x,0,x-z.r),Math.max(z.t-y,0,y-z.b))
  const parent=green.map((_,i)=>i)
  function find(i){while(parent[i]!==i)i=parent[i];return i}
  for(let i=0;i<green.length;i++)for(let j=0;j<i;j++){
   const a=green[i],z=green[j]
   if(a.l>z.r+.16||a.r<z.l-.16||a.t>z.b+.16||a.b<z.t-.16)continue
   if(Math.min(point(a.x,a.y,z),point(a.X,a.Y,z),point(z.x,z.y,a),point(z.X,z.Y,a))<.16)parent[find(i)]=find(j)
  }
  const symbols=[]
  for(const a of red){
   if(!near(a.y,a.Y)||a.r-a.l<4)continue
   const x=(a.l+a.r)/2,y=a.y,w=a.r-a.l
   const side=(xx,yy,u,v)=>red.some(r=>near(r.x,xx)&&near(r.y,yy)&&near(r.X,u)&&near(r.Y,v)||near(r.X,xx)&&near(r.Y,yy)&&near(r.x,u)&&near(r.y,v))
   let tag,port
   if(side(x,y,x,y-w*5/6)&&[1,2,3].every((n)=>side(x-w*[0,1/3,1/6,1/24][n],y+n*w/6,x+w*[0,1/3,1/6,1/24][n],y+n*w/6))){
    // A named ground domain must not be silently merged with a different symbol.
    if(v.words.some(t=>Math.abs(t.x-x)<w&&t.y>y&&t.y<y+2*w&&/GND|VSS|COM/i.test(t.s)))continue
    tag='GND-symbol';port=y-w*5/6
   }else if(side(a.l,y,x,y-w*.875)&&side(a.r,y,x,y-w*.875)&&side(x,y,x,y+w*1.25)){
    const labels=v.words.filter(t=>Math.abs(t.x-x)<w&&t.y<y-w*.88&&t.y>y-w*2.5&&/^\+?\d{1,2}(?:[.]\d+)?V$/.test(t.s))
    if(labels.length!==1)continue
    tag=labels[0].s;port=y+w*1.25
   }else continue
   const touch=green.map((s,i)=>point(x,port,s)<.16?find(i):-1).filter(n=>n>=0)
   if(new Set(touch).size!==1)continue
   symbols.push({tag,x,y,track:touch[0]})
  }
  const groups=new Map(),conflict=new Set()
  for(const s of symbols){
   if(groups.has(s.track)&&groups.get(s.track)!==s.tag)conflict.add(s.track)
   groups.set(s.track,s.tag)
  }
  if(conflict.size)throw Error('Multiple supply labels on one segment')
  return {symbols,groups}
 }
 const {symbols,groups}=supplyGroups(v)
 const report={pages:[sheet],count:extracted.pages,links:[],truncated:extracted.pages!==1}
  if(runControls){
   const base=symbols.find(s=>s.tag==='+5V'),g=symbols.find(s=>s.tag==='GND-symbol')
   const label=v.words.find(t=>t.s===base.tag&&Math.abs(t.x-base.x)<6&&Math.abs(t.y-base.y)<15)
   const renamed={...v,words:v.words.map(t=>t===label?{...t,s:'+3.3V'}:t)}
   const isolated={...v,words:v.words.concat([{s:'AGND',x:g.x,y:g.y+7}])}
   const cut={...v,paths:v.paths.filter(p=>p.ink!=='#800000'||!p.lines.some(l=>l.every(([x])=>Math.abs(x-g.x)<.1)&&l.some(([,y])=>Math.abs(y-g.y)<.1)))}
   const ambiguous={...v,words:v.words.concat([{...label,s:'+3.3V'}])}
   const renamedGroups=supplyGroups(renamed).groups
   const tests=[renamedGroups.get(base.track)==='+3.3V'&&[...renamedGroups.values()].includes('+5V'),
    !supplyGroups(isolated).groups.has(g.track),!supplyGroups(cut).groups.has(g.track),!supplyGroups(ambiguous).groups.has(base.track)]
   if(!tests.every(Boolean))throw Error('Supply isolation controls '+tests)
  }
  for(const device of sheet.devices)for(const pin of device.pins){
   if(!groups.has(pin.track))continue
   if(pin.signal)throw Error('Signal label collides with supply')
   pin.railEvidence=symbols.filter(s=>s.track===pin.track)
   pin.track='supply:'+groups.get(pin.track)
  }
  const draft=Sheets32.projectFrom(report)
  draft.name='PDF P'+pageNumber+' · 同页供电符号复核 · 未布线'
  return {symbols,draft}
 },{pageNumber,d:data.toString('base64'),runControls:process.argv.includes('--test-nano')})
 if(process.argv.includes('--test-nano'))console.log('P14 4/4 different supply, named ground, severed stem, conflicting labels')
 fs.writeFileSync(target,JSON.stringify(out.draft,null,2),{flag:'wx'})
 console.log('Candidate only:',out.symbols.length,'supply markers,',out.draft.wires.length,'unrouted links')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
