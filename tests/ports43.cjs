const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
;(async()=>{
 const dir=process.argv[2],out=path.join(dir,'Uno43')
 fs.mkdirSync(out,{recursive:true})
 const rows=JSON.parse(fs.readFileSync(path.join(dir,'复开42.json')))
 const b=await require('playwright').chromium.launch()
 try{
 const p=await b.newPage()
 await p.goto(require('url').pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
 const results=[]
 for(const row of rows){
 const input=JSON.parse(fs.readFileSync(path.join(dir,row.file)))
 const r=await p.evaluate(q=>{
  const boards=q.parts.filter(Power33.known)
  if(boards.length!==1)return {skip:'非单 Uno'}
  const u=boards[0],groups=Power33.terminals(u)
  const before=Lab32.dc(validate(q),false)
  const pins=new Map(),links=[],branches=[]
  const g=groups[0][0]
  // Explicit port equivalent. No output drivers, USB, regulator or CPU execution.
  const add=(id,value,label)=>{
   const r={...template('resistor',label,null,value),id}
   for(const key of ['sch','bb','pcb'])r[key]=pos((u[key]?.x||0)+220*(branches.length%6),(u[key]?.y||0)+120*Math.floor(branches.length/6))
   branches.push(r)
   return id
  }
  const main=add('UNO43_MAIN',1000,'5 V 测试负载 1 kΩ')
  pins.set(g,main+':1');pins.set(groups[1][0],main+':0')
  function tie(a,b){links.push({id:'UNO43W'+links.length,bb:[],sch:[],pcb:[],a,b,color:'#303640'})}
  for(const [i,name]of u.pins.entries()){
   const k=u.id+':'+i
   if(pins.has(k))continue
   if(!q.wires.some(w=>w.a===k||w.b===k))continue
   const same=[...pins].find(([key])=>before.pinNet[key]===before.pinNet[k])
   if(same){pins.set(k,same[1]);continue}
   const j=groups.findIndex(a=>a.includes(k))
   const id=add('UNO43P'+i,j===2?3300:10000000,name+' · 等效测试端口')
   pins.set(k,id+':0')
   tie(id+':1',main+':1')
  }
  q.parts=q.parts.filter(t=>t!==u).concat(branches)
  for(const w of q.wires)for(const side of ['a','b'])w[side]=pins.get(w[side])||w[side]
  q.wires.push(...links)
  q.name='Uno 端口假设 · '+q.name.slice(0,50)
  const after=Lab32.dc(validate(q),false)
  if(!after.ok)return {skip:'求解失败'}
  const map=new Map()
  for(const [k,v] of Object.entries(before.pinNet)){
   if(k.startsWith(u.id+':')&&!pins.has(k))continue
   const n=after.pinNet[pins.get(k)||k]
   if(!n||map.has(v)&&map.get(v)!==n)return {skip:'断网'}
   map.set(v,n)
  }
  if(new Set(map.values()).size!==map.size)return {skip:'并网'}
  for(const r of branches){
   const t=after.readings[r.id]
   if(!t||!Number.isFinite(t.current)||Math.abs(t.current-t.voltage/r.value)>1e-8)return {skip:'支路电流异常'}
  }
  return {q,missing:after.unmodeled,ports:[...pins],current:after.readings[main].current}
 },input)
 if(r.q){
 const file=path.join(out,String(results.length+1)+'.tgarden')
 fs.writeFileSync(file,JSON.stringify(r.q))
 assert.equal(await p.evaluate(x=>Lab32.dc(validate(x),false).ok,JSON.parse(fs.readFileSync(file))),true)
 delete r.q
 }
 results.push({file:row.file,...r})
 }
 assert.equal(results.length,105)
 fs.writeFileSync(path.join(out,'index.json'),JSON.stringify(results,null,2))
 console.log('D44',results.filter(r=>r.missing).length,'/105; no missing',results.filter(r=>!r.missing?.length&&!r.skip).length,results.reduce((a,r)=>(a[r.skip||'ok']=(a[r.skip||'ok']||0)+1,a),{}))
 }finally{await b.close()}
})()
