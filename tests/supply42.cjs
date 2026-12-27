const assert=require('node:assert/strict'),fs=require('fs'),path=require('path')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await b.newPage()
 await p.goto(require('url').pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
 const rows=await p.evaluate(async()=>{
 const rows=[]
 for(const [name,data] of EXAMPLES){
  const {project:q}=await Fritzing.read(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name.split('/').at(-1)))
  q.breadboard=false;validate(q)
  const before=JSON.stringify(q),raw=Lab32.dc(q,false),a=Lab32.dc(q)
  let copy,error
  try{copy=Power33.poweredCopy(q)}catch(e){error=e.message}
  if(JSON.stringify(q)!==before)throw Error('source changed '+name)
  if(copy){
   const t=validate(JSON.parse(JSON.stringify(copy))),z=Lab32.dc(t,false)
   if(!z.ok||raw.ok||!a.rails||t.parts.length!==q.parts.length+a.rails.length)throw Error('invalid excitation '+name)
   const mapped=new Map()
   for(const [pin,n] of Object.entries(raw.pinNet)){
    if(mapped.has(n)&&mapped.get(n)!==z.pinNet[pin])throw Error('net split')
    mapped.set(n,z.pinNet[pin])
   }
   if(new Set(mapped.values()).size!==mapped.size)throw Error('net merge')
   let refused=false;try{Power33.poweredCopy(t)}catch{refused=true}
   if(!refused)throw Error('duplicate')
  }
  rows.push({name,raw:raw.ok,expected:!!a.rails,copy,error})
 }
 return rows})
 const good=rows.filter(t=>t.copy)
 console.log('explicit',rows.filter(t=>t.raw).length,'copies',good.length,'rejected',rows.length-good.length)
 console.log(rows.filter(t=>t.expected&&!t.copy).map(t=>t.error).slice(0,2))
 if(process.argv[2]){
  fs.mkdirSync(process.argv[2],{recursive:true})
  for(const [i,r]of good.entries())fs.writeFileSync(path.join(process.argv[2],String(i+1).padStart(3,'0')+'-'+path.basename(r.name,'.fzz')+'.tgarden'),JSON.stringify(r.copy))
  fs.writeFileSync(path.join(process.argv[2],'index.json'),JSON.stringify(rows.map(({copy,...r})=>({...r,added:!!copy})),null,2))
 }
 assert.equal(good.length,81);assert.ok(rows.every(t=>!!t.copy===t.expected))
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,350));process.exitCode=1})