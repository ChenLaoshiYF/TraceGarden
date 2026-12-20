// Run on a locally installed copy of the NI sample library. No designs uploaded.
const {chromium}=require('playwright')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
function list(folder){
 return fs.readdirSync(folder,{withFileTypes:true}).flatMap(f=>{
  const name=path.join(folder,f.name)
  return f.isDirectory()?list(name):f.isFile()&&/\.ms14$/i.test(name)?[name]:[]
 })
}
;(async()=>{
 if(!process.argv[2])throw Error('Pass a local Multisim sample directory')
 const files=list(process.argv[2])
 assert.ok(files.length)
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await b.newPage()
  await page.goto(pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  const log={total:files.length,imported:0,connected:0,dcSolved:0,dcWithoutUnknowns:0,failures:[]}
  for(const file of files){
   const name=path.basename(file)
   const result=await page.evaluate(async ([source,name])=>{
    try{
     const bytes=Uint8Array.from(atob(source),c=>c.charCodeAt(0))
     const {project:q}=await Formats.read(new File([bytes],name))
     validate(q)
     const c=conductive(q),a=Engine.analyze(c)
     const entry={wired:q.wires.length>0,ok:a.ok,all:a.ok&&!a.unmodeled.length}
     if(name==='LowPassFilter.ms14'){
      const freq=1/(.0002*Math.PI)
      const [f,db,phase]=Signals.response(c,a.pinNet['U4:4'],'ac',freq/10,freq*10,1)[120]
      const src=q.parts.find(p=>p.generator)
      const wave=Signals.trace(c,a.pinNet['V1:0'],a.pinNet['U4:4'],a.pinNet['V1:1'],src.generator,4)
      entry.response={f,db,phase,drive:src.generator.hz,vpp:Signals.summary(wave)[1].pp}
     }
     return entry
    }catch(e){return {error:e.message}}
   },[fs.readFileSync(file).toString('base64'),name])
   if(result.error){log.failures.push({name,reason:result.error});continue}
   log.imported++
   log.connected+=Number(result.wired)
   log.dcSolved+=Number(result.ok)
   log.dcWithoutUnknowns+=Number(result.all)
   if(result.response)log.lowPass=result.response
  }
  console.log(JSON.stringify(log,null,2))
  if(files.some(f=>path.basename(f)==='LowPassFilter.ms14')){
   const m=log.lowPass
   assert.ok(m&&m.drive===5000&&Math.abs(m.db+3.01)<.03&&Math.abs(m.phase-135)<.2&&Math.abs(m.vpp-.605)<.005)
  }
  assert.ok(log.imported>0)
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
