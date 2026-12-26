// Run in the packaged editor with page.evaluate(). No calls mutate the active project.
async function search({idx=0,depth,data,filename,project,corpus=false,grow=false}){
 await Engine.ready
 const [name,d]=corpus?EXAMPLES[idx]:[filename,data]
 let q=project
 if(!q){
  const f=new File([Uint8Array.from(atob(d),c=>c.charCodeAt(0))],name.split('/').at(-1))
  q=(await Fritzing.read(f)).project
 }
 if(corpus)q.breadboard=false // Same FZZ PCB-only scope as tests/corpus.cjs.
 validate(q)
 if(!corpus){
  if(q.eda||q.board.profile36||q.wires.some(w=>w.pair10||w.routeLock)||Layout.frozen(q).size)
    throw Error('保留异形边界、特殊封装、差分和锁定约束。请使用应用内的手工布线。')
  if(q.breadboard){
   const withBoard=Engine.analyze(conductive(q))
   q.breadboard=false
   if(!Engineering.compare(withBoard,Engine.analyze(conductive(q))).equivalent)
     throw Error('面包板铜条参与导通，请先把缺少的连接显式写入工程。')
  }
  if(!q.wires.length||q.wires.length>128||q.parts.length>128)throw Error('仅支持有连线且不超过 128 个器件及 128 条连线的工程。')
 }
 const dist=(u,v)=>Math.hypot(u.x-v.x,u.y-v.y)
 const partId=x=>x.slice(0,x.lastIndexOf(':'))
 const clean=x=>JSON.parse(JSON.stringify(x))
 if(!q.wires.length)return {name,idx,skipped:true}
 const base=Engineering.repair(clean(q))
 const origin=Engine.analyze(conductive(q)),locked=Layout.frozen(q)
 const stats=c=>{
  const x=conductive(c),a=Engine.analyze(x),pins=pinPositions(x,'pcb')
  if(!Engineering.compare(origin,a).equivalent)throw Error('net change')
  const checks=Engine.check(x,pins,a)
  const left=x.wires.filter(w=>w.implicit||w.unrouted)
  return {checks:checks.length,missing:left.map(w=>w.id),open:left.length}
 }
 const original=stats(q)
 let best=base.copy,b=stats(best),before=b,chosen=-1,errors=0,err=''
 if(b.open!==base.after.unconnected||b.checks!==base.after.checks)throw Error('stats mismatch')
 let seed=(idx+2026)>>>0
 function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
 function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}}
 for(let pass=0;pass<depth&&(b.open||b.checks);pass++){
  try{
   const c=clean(pass%2?base.copy:best)
   if(pass>=4&&pass%4>=2){
    const original=c.parts.slice()
    if(pass>=64&&pass%3===1)for(const p of c.parts)if(!locked.has(p.id)&&rand()<.28)p.pcb.r=(p.pcb.r+90)%360
    shuffle(c.parts)
    Layout.arrange(c,'pcb',pass%5===0)
    c.parts=original
    if(c.board.w>base.copy.board.w||c.board.h>base.copy.board.h)continue
   }
   if(pass>=3){
    const incident=new Set(conductive(c).wires.filter(w=>b.missing.includes(w.id)).flatMap(w=>[partId(w.a),partId(w.b)]))
    for(const p of c.parts)if(incident.has(p.id)&&!locked.has(p.id)&&rand()<.65)p.pcb.r=(p.pcb.r+180)%360
   }
   c.busRoutes={}
   const x=conductive(c),pins=pinPositions(x,'pcb')
   const a=x.wires.slice()
   const cost=w=>dist(pins[w.a],pins[w.b])
   if(pass===1)a.sort((u,v)=>cost(v)-cost(u))
   else if(pass===2)a.sort((u,v)=>cost(u)-cost(v))
   else if(pass!==0)shuffle(a)
   if(pass%3===0)a.sort((u,v)=>Number(b.missing.includes(v.id))-Number(b.missing.includes(u.id)))
   const reversed=new Set()
   const wireSet=pass<64?a:a.map(w=>{
    if(w.routeLock)return w
    const layer=rand()<.5?0:1
    if(rand()>.57)return {...w,layer}
    reversed.add(w.id)
    return {...w,layer,a:w.b,b:w.a}
   })
   if(pass>=144&&pass%4!==3){
    // Reserve difficult nets first, then route all nets with the successful paths held.
    const targets=new Set(wireSet.filter(w=>b.missing.includes(w.id)).map(w=>origin.pinNet[w.a]))
    const pre=wireSet.filter(w=>w.routeLock||targets.has(origin.pinNet[w.a]))
    const preliminary=Engine.route({...x,wires:pre},pins)
    if(preliminary.error)throw Error(preliminary.error)
    for(const w of pre){
     if(w.routeLock||!preliminary.routes[w.id]||rand()>.88)continue
     Object.assign(w,preliminary.routes[w.id],{routeLock:true,unrouted:false})
    }
   }
   const routed=Engine.route({...x,wires:wireSet},pins)
   if(routed.error)throw Error(routed.error)
   for(const w of x.wires){
    if(w.routeLock)continue
    const r=routed.routes[w.id]
    if(r&&reversed.has(w.id))r.pcb.reverse()
    if(w.derived){if(r)c.busRoutes[[w.a,w.b].sort().join('|')]=r}
    else if(r)Object.assign(w,r,{unrouted:false})
    else w.unrouted=true
   }
   const t=stats(c)
   if(t.checks<=b.checks&&t.open<=b.open&&t.open+t.checks<b.open+b.checks){
    const persisted=validate(clean(c)),again=stats(persisted)
    if(again.open!==t.open||again.checks!==t.checks)throw Error('did not survive reopen')
    for(const id of locked)if(JSON.stringify(q.parts.find(p=>p.id===id).pcb)!==JSON.stringify(persisted.parts.find(p=>p.id===id).pcb))throw Error('locked')
    b=again;best=persisted;chosen=pass
   }
  }catch(e){err=String(e).slice(0,138);errors++}
 }
 const expanded=best.board.w>q.board.w||best.board.h>q.board.h
 if(!corpus){
  if(errors)throw Error('存在计算错误，未输出。'+err)
  const improved=b.open<=original.open&&b.checks<=original.checks&&b.open+b.checks<original.open+original.checks
  const permitted=improved&&(!expanded||grow)
  const reason=!improved?'原件无须调整或候选没有改善':!permitted?'候选需扩大板框。确认允许扩大后加 --grow':'候选已另存，请核对实际封装、净距和未布通清单'
  const reopened=validate(clean(best))
  const v=stats(reopened)
  if(v.checks!==b.checks||v.open!==b.open)throw Error('回读不一致')
  return {name,original,before,after:b,chosen,expanded,reason,q:permitted?reopened:null}
 }
 return {name,idx,before,after:b,chosen,errors,err,q:chosen>=0?best:null}
}
module.exports=search
