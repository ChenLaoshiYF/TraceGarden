const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url')
const {circuit}=require('./physical37.cjs')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL || 'msedge'})
 try{
  const p=await b.newPage({viewport:{width:1380,height:880}})
  p.setDefaultTimeout(90000)
  const errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.goto(pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  await p.evaluate(()=>Engine.ready)
  await p.evaluate(circuit)
  const out=await p.evaluate(async()=>{
   let count=0,serial=0
   const check=(v,k)=>{if(!v)throw Error(k);count++}
   const clone=x=>JSON.parse(JSON.stringify(x))
   const contact=(q,u,v)=>{
    const net=Engine.analyze(conductive(q)).pinNet
    return !!net[u]&&net[u]===net[v]
   }
   const pair=q=>Benches.ledger(q).slice(1).map(r=>[r[2],r[4]])
   const placed=(q,id,x,y)=>{
    const next=clone(q)
    Object.assign(next.parts.find(t=>t.id===id).bb,{x,y})
    Physical37.reconcile(q,next)
    return validate(next)
   }
   const source=clone(project)
   const baseline=pair(source)
   for(const k of ['legacy','mini','half','full','plain']){
    const q=clone(source);q.benches14=[{kind:k,x:0,y:0,cuts:[]},{kind:k,x:0,y:380,cuts:[]}]
    const copy=placed(q,'R1',296,560)
    check(!contact(copy,'V1:0','R1:0')&&!contact(copy,'V1:1','R1:1'),k+' cross-board short')
    check(JSON.stringify(pair(copy))===JSON.stringify(pair(q)),k+' shifted plug')
    const back=placed(copy,'R1',296,180)
    check(contact(back,'V1:0','R1:0')&&contact(back,'V1:1','R1:1'),k+' lost contact')
    const same=placed(q,'R1',296,148)
    check(contact(same,'V1:0','R1:0')&&same.parts.length===q.parts.length,k+' same strip')
   }
   const q=clone(source),map=Benches.atlas(q)
   const h=map.names.get('B1.T+1')
   q.parts[0]={...template('junction'),id:'J1',bb:pos(h.x,h.y),sch:pos(230,160),pcb:pos(160,160)}
   q.wires=q.wires.slice(0,1)
   Object.assign(q.wires[0],{a:'J1:0',seat14:{a:'B1.T+28'}})
   const cut=clone(q)
   cut.railCuts=[h.y]
   Physical37.reconcile(q,cut)
   check(!contact(cut,'J1:0','V1:0')&&pair(cut)[0][0]==='B1.T+28','split rail must disconnect')
   const bridge=clone(cut);bridge.railCuts=[]
   Physical37.reconcile(cut,bridge)
   check(contact(bridge,'J1:0','V1:0'),'unbroken rail')
   const multi=clone(source)
   multi.wires.push({...clone(source.wires[0]),id:'W2',b:'V1:1'})
   const before=pair(multi),changed=placed(multi,'R1',456,180)
   check(JSON.stringify(pair(changed))===JSON.stringify(before),'all attached plugs must remain')
   check(changed.parts.filter(x=>x.anchor14).length===2,'one contact per strip')
   const bad=clone(source);bad.wires[0].routeLock=true
   let rejected=false;try{placed(bad,'R1',456,180)}catch(e){rejected=/锁定/.test(e.message)}
   check(rejected,'route lock changed')
   const live=async(name,args={})=>{
    const id='run'+(++serial)
    await Live32.submit(id,btoa(unescape(encodeURIComponent(JSON.stringify({name:'tg_'+name,args})))))
    return JSON.parse(Live32.take(id))
   }
   const edit=async e=>live('edit',{rev:(await live('state')).rev,edits:[e]})
   const move=(x,y)=>edit({op:'move',id:'R1',x,y,view:'bb'})
   const original=JSON.stringify(project)
   const taken=plugs14.ends.get('W0').a
   const failed=await move(taken.x+48,taken.y)
   check(!!failed.error&&JSON.stringify(project)===original,'reject occupied MCP move')
   const shifted=await move(456,180)
   check(!shifted.error&&!contact(project,'R1:0','V1:0'),shifted.error||'MCP move')
   check(JSON.stringify(pair(project))===JSON.stringify(baseline),'MCP plug positions')
   const old=JSON.stringify(project)
   await live('history',{action:'undo',rev:shifted.rev})
   check(JSON.stringify(project)===original,'MCP undo')
   await live('history',{action:'redo',rev:(await live('state')).rev})
   check(JSON.stringify(project)===old,'MCP redo')
   const hist=project.parts.length
   const other=plugs14.ends.get('W0').a
   const free=plugs14.a.groups.get(other.group).find(h=>!plugs14.used.has(h.name)&&!plugs14.blocked.has(h.name))
   const reply=await live('replug',{rev:(await live('state')).rev,id:'W0',end:'a',hole:free.name})
   check(!reply.error&&project.parts.length===hist&&pair(project)[0][0]===free.name,'same strip replug added a ghost terminal')
   const restore=await move(296,180)
   check(!restore.error&&Math.abs(analysis.readings.R1.current-.005)<1e-10,'restore 5 mA after replug')
   const del=await edit({op:'remove',id:'R1'})
   check(!del.error&&project.wires.length===2&&project.parts.every(p=>p.id!=='R1'),'MCP deletion preserves jumpers')
   const persisted=validate(clone(project))
   check(!Benches.plan(persisted).issues.length,'persisted occupancy')
   return count
  })
  assert.deepEqual(errors,[])
  console.log('BB06',out,'/34 contact tests')
  assert.equal(out,34)
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,580));process.exitCode=1})
