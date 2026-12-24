const assert=require('node:assert/strict'),fs=require('fs'),path=require('path')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await b.newPage()
 await p.goto(require('url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 const r=await p.evaluate(async s=>{
  const q=validate(JSON.parse(s)),configs=[1,2,3,4].map(i=>({id:'U'+i,mode:i===1?'clock':'relay'}))
  const old=JSON.stringify(q)
  const read=r=>configs.map(c=>r.diff(c.id+':4',c.id+':3'))
  const v=await Parallel.run(q,configs,256,read)
  const reverse=await Parallel.run(q,[...configs].reverse(),256,read)
  const cut=structuredClone(q);cut.wires=cut.wires.filter(w=>w.id!=='link1')
  const broken=await Parallel.run(cut,configs,128,read)
  const edges=configs.map((_,i)=>v.samples.flatMap((a,t)=>a[i]>2&&!(v.samples[t-1]?.[i]>2)?[t]:[]))
  const mixed=structuredClone(q)
  mixed.breadboard=false
  for(let i=1;i<=4;i++){
   mixed.wires.push({id:'load'+i,a:'U'+i+':4',b:'R'+i+':0',bb:[],sch:[],pcb:[],layer:0})
  }
  const chip=mixed.parts.find(p=>p.id==='U1')
  Object.assign(chip,structuredClone(Controllers.library.find(p=>p.name==='ATmega328P')),{id:'U1'})
  for(const w of mixed.wires)for(const k of ['a','b'])w[k]=({'U1:4':'U1:13','U1:3':'U1:7','U1:7':'U1:6'})[w[k]]||w[k]
  const other=await Parallel.run(mixed,configs,128,r=>[r.diff('U4:4','U4:3')])
  if(!other.samples.some(a=>a[0]>2)||!other.samples.some(a=>a[0]<.3))throw Error('ATmega relay')
  project=q;Rack.open()
  return {edges,same:JSON.stringify(v.samples)===JSON.stringify(reverse.samples),intact:old===JSON.stringify(q),cut:broken.samples.some(a=>a[3]>2),issues:Benches.plan(q).issues,stats:Parallel.stats(v.samples.map(x=>x[0]),1e6)}
 },fs.readFileSync(path.join(__dirname,'../examples/relay.tgarden'),'utf8'))
 console.log(r)
 assert.ok(r.same&&r.intact&&!r.cut)
 assert.deepEqual(r.issues,[])
 assert.match(r.stats,/31250 Hz/)
 r.edges.forEach((e,i)=>assert.ok(e.length>=6&&(!i||e[0]>r.edges[i-1][0])))
 const sels=p.locator('#parallel23 input[type=file]')
 for(let i=0;i<4;i++)await sels.nth(i).setInputFiles(path.resolve(__dirname,'../examples/tiny85-'+(i?'relay':'clock')+'.hex'))
 await p.click('#link23')
 await p.click('#run23')
 await p.waitForFunction(()=>!document.querySelector('#run23').disabled)
 assert.match(await p.textContent('#meterMode31'),/CH1.*采样末值.*V/)
 const readings=await p.locator('#channels output').allTextContents()
 console.log(readings)
 assert.match(readings[0],/31250 Hz/)
 assert.ok(readings.length===4&&readings.every(x=>x.includes('峰峰 3.1946')))
 await sels.first().setInputFiles({name:'broken.hex',mimeType:'text/plain',buffer:Buffer.from(':02000000B89A00')})
 await p.click('#run23')
 await p.waitForFunction(()=>!document.querySelector('#run23').disabled)
 assert.match(await p.textContent('#summary23'),/校验/)
 }finally{await b.close()}
})()
