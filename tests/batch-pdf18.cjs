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
     // Audit raw labels separately from geometry. A title block or an
     // alternative BOM may also contain a part number, so these are review
     // hints, never an instruction to wire an inferred device.
     const [main,worker]=window.auditPdfUrls??=PDF_MODULES.map(s=>URL.createObjectURL(new Blob([Uint8Array.from(atob(s),x=>x.charCodeAt(0))],{type:'text/javascript'})))
     let task
     try{
      const pdf=await import(main)
      pdf.GlobalWorkerOptions.workerSrc=worker
      task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useWasm:false})
      const doc=await task.promise
      const page=await doc.getPage(r.num)
      const words=(await page.getTextContent()).items.flatMap(x=>x.str?.trim().toUpperCase().split(/\s+/)||[]).filter(Boolean)
      const refs=new Set(parts.map(p=>String(p.ref).toUpperCase()))
      const models=new Set(parts.map(p=>String(p.model).toUpperCase()))
      const labels=[...new Set(words.filter(x=>/^(?:IC|[URCLDQ])\d{1,4}$/.test(x)))]
      const devices=[...new Set(words.filter(x=>/^(?:ATMEGA|ATTINY|AT90|ATSAM|RP20|STM32|NINA-|R7FA|ESP32|NRF52|LMV?35|FT23|CH34)[A-Z0-9().#_/-]{1,30}$/.test(x)&&/\d/.test(x)&&!x.endsWith('.SCHDOC')))]
      r.audit={page:r.num,pages:doc.numPages,noText:!words.length,
       missingRefs:labels.filter(x=>!refs.has(x)),unconfirmedModels:devices.filter(x=>!models.has(x))}
     }catch(e){r.audit={error:String(e)}}
     finally{
      if(task)await task.destroy().catch(()=>{})
     }
     if(!parts.length)return {...r,error:'no candidates'}
     // Power symbols alone can be placed with zero jumpers even when every
     // load is missing. Keep the evidence but do not emit a misleading board.
     if(parts.every(p=>['battery','ground','current'].includes(p.type)))
      return {...r,error:'only supply symbols, no circuit recovered'}
     r.unmatched=[...new Set(warnings.filter(w=>/未配对/.test(w)))]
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
   const kind=(rec.unmatched?.length||rec.audit?.missingRefs?.length||rec.audit?.unconfirmedModels?.length)?'incomplete, unmatched labels':'candidate, unverified'
   console.log(file,rec.num,rec.error||(kind+', jumpers '+rec.jumpers))
  }
 }finally{await browser.close()}
})()
