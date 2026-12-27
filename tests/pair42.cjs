// External inputs: inventory JSON from inventory41.cjs and manufacturer BRD / XML NET files.
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
;(async()=>{
 const root=process.argv[2],data=JSON.parse(fs.readFileSync(process.argv[3]))
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await b.newPage(),out={},errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(require('url').pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
 for(const [key,r]of Object.entries(data)){
  if(!key.startsWith('A'))continue
  const id=key.split('-')[0],name=fs.readdirSync(root).find(n=>n===id+'.brd'||n===id+'.net')
  const payload=fs.readFileSync(path.join(root,name),'utf8')
  const resp=await p.evaluate(async({name,payload,rows})=>{
   const file=new File([payload],name)
   const before=JSON.stringify(project)
   await Inventory41.pair(file,rows,async()=>{})
   const {project:q}=await Formats.read(file)
   const list=Inventory41.reconcile(rows,q)
   if(before!==JSON.stringify(project)||list.length!==document.querySelectorAll('#content tbody tr').length)throw Error('side effect or table mismatch')
   return list
  },{name,payload,rows:r.rows})
  assert.ok(resp.some(t=>t.kind==='位号同名'))
  const pending=p.waitForEvent('download',{timeout:6000})
  await p.click('#copy42')
  const file=await pending
  const copy=JSON.parse(fs.readFileSync(await file.path(),'utf8'))
  const again=await p.evaluate(({q,rows})=>Inventory41.reconcile(rows,validate(q)),{q:copy,rows:r.rows})
  assert.deepEqual(resp,again)
  out[key]=resp
  console.log(id,resp.filter(x=>x.pins.length).length,resp.filter(x=>x.kind==='位号同名').length)
  await p.evaluate(()=>document.querySelector('#modal').close())
 }
 assert.equal(Object.keys(out).length,13)
 assert.deepEqual(errors,[])
 fs.writeFileSync(process.argv[4],JSON.stringify(out,null,2))
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,300));process.exitCode=1})