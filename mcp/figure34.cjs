const pump=require('../web/pump34.js')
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
