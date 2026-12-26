const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const search=require('./search.cjs')
const depth=Number(process.argv[2]||144)
assert(Number.isInteger(depth)&&depth>=1&&depth<=512)
const folder=path.resolve(process.argv[3]||'routing-output')
fs.mkdirSync(folder,{recursive:true})
if(fs.readdirSync(folder).length)throw Error('请为基准测试指定空目录。')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const rows=[],total=124
 let next=0
 async function run(){
  const p=await b.newPage()
  await p.goto(pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
  while(next<total){
   const idx=next++,{q,...r}=await p.evaluate(search,{idx,depth,corpus:true})
   if(q)fs.writeFileSync(path.join(folder,idx+'.tgarden'),JSON.stringify(q,null,2),{flag:'wx'})
   rows.push(r)
   if(r.chosen>=0||r.errors)console.log(idx,r.before.open,r.after.open,r.chosen,r.errors,r.err)
  }
 }
 await Promise.all(Array.from({length:5},run))
 rows.sort((a,b)=>a.idx-b.idx)
 const valid=rows.filter(r=>r.before)
 assert.equal(valid.length,122)
 assert.equal(valid.filter(r=>!r.before.checks&&!r.before.open).length,62)
 assert.equal(valid.reduce((n,r)=>n+r.before.open,0),284)
 assert.ok(valid.every(r=>r.after.checks<=r.before.checks&&r.after.open<=r.before.open))
 fs.writeFileSync(path.join(folder,'results.json'),JSON.stringify(rows,null,2),{flag:'wx'})
 for(const k of ['before','after'])console.log(k,valid.filter(r=>!r[k].open&&!r[k].checks).length,'/',valid.length,'open',valid.reduce((n,r)=>n+r[k].open,0))
 console.log('Better',rows.filter(r=>r.chosen>=0).length,'errors',rows.filter(r=>r.errors).length)
 assert.equal(rows.filter(r=>r.errors).length,0)
 if(depth>=300){
  assert.ok(valid.filter(r=>!r.after.open&&!r.after.checks).length>=99)
  assert.ok(valid.reduce((n,r)=>n+r.after.open,0)<=84)
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
