const assert=require('node:assert/strict'),{open,pump}=require('../mcp/figure34.cjs'),fs=require('node:fs'),path=require('node:path')
const targets=[
 ['C2:0','PORT3:0'],['C2:1','D1:2'],
 ['C1:0','R1:0','D1:0','Q1:0','Q1:1','Q1:2','PORT2:0'],
 ['C1:1','R1:1','D1:1','Q1:3'],['Q1:4','Q1:5','Q1:6','Q1:7','PORT1:0']
].map(t=>t.sort().join('|')).sort()
function check(q){
 const adj=new Map()
 for(const t of q.parts)t.pins.forEach((_,i)=>adj.set(t.id+':'+i,[]))
 for(const w of q.wires){adj.get(w.a).push(w.b);adj.get(w.b).push(w.a)}
 const nets=[]
 for(const k of adj.keys()){
  const set=new Set([k])
  for(const s of set)for(const peer of adj.get(s))set.add(peer)
  nets.push([...set].sort().join('|'))
  for(const t of set)adj.delete(t)
 }
 assert.deepEqual(nets.sort(),targets)
 assert.equal(q.wires.length,15)
 const t=Object.fromEntries(q.parts.map(t=>[t.id,t]))
 for(const k of ['C1','C2'])assert.ok(Math.abs(t[k].value-100e-9)<1e-16)
 assert.equal(t.R1.value,5100)
 assert.equal(t.D1.name,'BAS70-04-E3-18')
 assert.equal(t.Q1.name,'CSD18540Q5B')
 assert.equal(t.PORT3.name,'DRV1')
 assert.equal(t.PORT1.name,'VIN / VOUT_PS')
 assert.equal(t.PORT2.name,'VIN_PS / VOUT')
}
module.exports={check}
if(require.main===module)(async()=>{
 const app=await open(),dir=process.argv[2]
 try{
  const results=[]
  for(const id of ['sbaa708','sbaa694','sbaa697','sbaa702','sboa153','sboa161','sboa163']){
   let pages=1
   for(let page=1;page<=pages;page++){
    const raw=await app.extract(path.join(dir,id+'.pdf'),page),v=raw.v
    pages=raw.pages
    if(id!=='sbaa708'||page!==2){
     assert.throws(()=>pump(v,page))
     results.push([id,page,'no matching charge pump'])
     continue
    }
    const q=await app.project(v,page)
    check(q)
    if(process.argv[3])fs.writeFileSync(process.argv[3]+'.tgarden',JSON.stringify(q,null,2))
    results.push([id,page,'5 nets'])
    const gate=v.paths.find(t=>t.lines.some(([[x,y],[u,z]])=>Math.abs(x-329.7)<.2&&Math.abs(x-u)<.1&&Math.abs(z-y)>40))
    assert.ok(gate)
    const cut={...v,paths:v.paths.filter(t=>t!==gate)}
    const nopad={...v,words:v.words.filter(t=>t.s!=='4')}
    const short={...v,paths:[...v.paths,{lines:[[[329.7,180.3],[329.7,199.5]]]}]}
    for(const alt of [cut,nopad,short])assert.throws(()=>pump(alt,page))
    for(const scale of [.6,1.2,1.5]){
     const shifted={words:v.words.map(t=>({...t,h:t.h*scale,w:t.w*scale,x:t.x*scale+3.4,y:t.y*scale-12})),paths:v.paths.map(t=>({...t,lines:t.lines.map(l=>l.map(([x,y])=>[x*scale+3.4,y*scale-12]))}))}
     check(await app.project(shifted,page))
    }
    console.log('P34 5/5 nets, P35 6/6 mutations and scale tests')
   }
  }
  if(process.argv[3])fs.writeFileSync(process.argv[3]+'.json',JSON.stringify(results,null,2))
  assert.equal(results.length,33)
  console.log('P36',results.length-1,'/32 negative pages')
 }finally{await app.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
