const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await b.newPage()
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html'))).href)
  assert.deepEqual(errors,[])
  const stats=await p.evaluate(async()=>{
   await Engine.ready
   const kinds={Half_breadboard56a:'f400',breadboard2:'f830',breadboard:'f840',miniBreadboard:'mini',halfBreadboard:'f420',halfMinusBreadboard:'f270',tinyBreadboard:'f200'}
   const seen=new Set(),stats=[]
   for(const d of PARTS.filter(p=>p.family?.toLowerCase()==='breadboard')){
    const kind=kinds[d.svg.split('/').at(-1).split('.')[0]]
    const desc={kind,cuts:Benches.defaultCuts(kind),x:0,y:0}
    const q={...blank(),benches14:[desc]}
    const a=Benches.atlas(q)
    const compare=v=>v.map(group=>[...group].sort().join(',')).sort().join(';')
    const canonical=compare(d.buses)
    const ours=compare(Array.from(a.groups.values(),g=>g.map(h=>h.source39)))
    const holes=new Set(Array.from(a.cells.values(),h=>h.source39))
    const ids=new Set(d.connectorIds)
    if(d.connectorIds.some(n=>!holes.has(n))||holes.size!==ids.size||holes.size!==a.names.size||ours!==canonical)throw Error(d.file+' mismatched strips or sockets')
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.innerHTML=a.art
    const dots=svg.querySelectorAll('use[data-hole]')
    if(dots.length!==holes.size)throw Error(d.file+' socket count')
    for(const e of dots){
     const h=a.names.get(e.dataset.hole)
     if(!h||h.x!==Number(e.getAttribute('x'))||h.y!==Number(e.getAttribute('y')))throw Error(d.file+' drawn hole moved')
    }
    if(kind==='f400'&&a.names.get('B1.J1').y>=a.names.get('B1.A1').y)throw Error('mirrored')
    if(kind==='f840'){
     const left=a.names.get('B1.T+25'),right=a.names.get('B1.T+26')
     if(left.group===right.group||left.source39!=='W29'||right.source39!=='W32')throw Error('miswired split')
    }
    seen.add(kind)
    stats.push([d.file,holes.size,a.groups.size])
   }
   const q={...blank(),benches14:Array.from({length:12},(_,i)=>({kind:'f840',x:i%4*1200,y:Math.floor(i/4)*480,cuts:Benches.defaultCuts('f840')}))}
   const plan=Benches.plan(q)
   return {holes:stats.reduce((n,s)=>n+s[1],0),kinds:seen.size,boards:stats.length,large:plan.a.cells.size,last:plan.a.slots.at(-1).source39,groups:plan.a.groups.size}
  })
  assert.deepEqual(stats,{holes:3530,kinds:7,boards:8,large:10080,last:'Z60',groups:1632})
  assert.deepEqual(errors,[])
  console.log('FZP conductor match and drawn holes',stats)
 }finally{await b.close()}
})().catch(e=>{console.error(e); process.exit(1)})
