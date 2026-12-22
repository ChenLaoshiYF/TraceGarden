// Run against local PDFs. Pass a JSON map from filenames to one-based page numbers
// as the third argument to repeat an explicitly selected set of pages.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {chromium}=require('playwright')
const [src,dest,manifest]=process.argv.slice(2)
if(!src||!dest)throw Error('node tests/batch-pdf18.cjs pdf-folder new-output-folder [pages.json]')
const pages=manifest?JSON.parse(fs.readFileSync(manifest,'utf8')):Object.fromEntries(fs.readdirSync(src).filter(s=>/\.pdf$/i.test(s)).map(s=>[s,1]))
fs.mkdirSync(dest)
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await browser.newPage(),results=[]
  await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  for(const [file,num] of Object.entries(pages)){
   if(path.basename(file)!==file||!/\.pdf$/i.test(file)||!Number.isInteger(num)||num<1)throw Error('Invalid manifest')
   const rec={file,num,certified:false}
   try{
    const bytes=fs.readFileSync(path.join(src,file))
    rec.sha256=crypto.createHash('sha256').update(bytes).digest('hex')
    const {q,...status}=await p.evaluate(async ([d,num,auto])=>{
     const file=new Blob([Uint8Array.from(atob(d),c=>c.charCodeAt(0))])
     const {a,raster,selected}=auto?await PrintScan.locate(file):await PrintScan.analyze(file,num)
     const {parts,warnings}=a
     const r={parts,warnings,raster,num:selected||num}
     if(!parts.length)return {...r,error:'no candidates'}
     try{
      const {q,jumpers}=Assembly18.build(parts)
      const copy=validate(JSON.parse(JSON.stringify(q)))
      const issues=Benches.plan(copy).issues
      if(issues.length)return {...r,issues,error:'physical conflict'}
      return {...r,q:copy,jumpers}
     }catch(e){return {...r,error:e.message}}
    },[bytes.toString('base64'),num,process.argv.includes('--auto')])
    Object.assign(rec,status)
    if(q)fs.writeFileSync(path.join(dest,file+'.p'+rec.num+'.tgarden'),JSON.stringify(q))
   }catch(e){rec.error=e.message}
   results.push(rec)
   fs.writeFileSync(path.join(dest,'results.json'),JSON.stringify(results,null,2))
   console.log(file,rec.num,rec.error||('candidate, jumpers '+rec.jumpers))
  }
 }finally{await browser.close()}
})()
