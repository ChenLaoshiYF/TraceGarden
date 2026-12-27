const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
;(async()=>{
 const dir=process.argv[2],out=path.join(dir,'Uno45')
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
  const orig=JSON.stringify(q)
  const result=Power33.equivalent(q)
  if(orig!==JSON.stringify(q))throw Error('input modified')
  return result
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
 console.log('D46',results.filter(r=>r.missing).length,'/105; no missing',results.filter(r=>!r.missing?.length&&!r.skip).length,results.reduce((a,r)=>(a[r.skip||'ok']=(a[r.skip||'ok']||0)+1,a),{}))
 }finally{await b.close()}
})()
