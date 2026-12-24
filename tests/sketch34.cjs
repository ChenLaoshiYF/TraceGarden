const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await b.newPage()
 await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 const rows=await p.evaluate(async()=>{
  const cases=[]
  for(const [name,data] of EXAMPLES){
   const m=name.match(/^(.*creator-kit-(?:de|en))\/Fritzing\/(Blink|Fading|Lauflicht|ChaserLights)\.fzz$/i)
   if(!m)continue
   const file=m[1]+'/Fritzing Creator Kit/'+m[2]+'/'+m[2]+'.ino'
   const [src,base64]=PROGRAMS.find(([key])=>key.toLowerCase()===file.toLowerCase())
   const text=new TextDecoder().decode(Uint8Array.from(atob(base64),c=>c.charCodeAt(0)))
   const {project:q}=await Fritzing.read(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name.split('/').at(-1)))
   q.breadboard=false;validate(q)
   const raw=JSON.stringify(q),r=Sketch34.simulate(q,text)
   if(JSON.stringify(q)!==raw)throw Error('source mutation')
   const leds=q.parts.filter(p=>p.type==='led').map(t=>t.id)
   const max=Math.max(...r.frames.flatMap(f=>leds.map(k=>f.amps[k])))
   const on=r.frames.map(f=>leds.filter(k=>f.amps[k]>1e-9))
   const currents=r.frames.map(f=>leds.reduce((s,k)=>s+f.amps[k],0))
   cases.push({name,src,project:{...q,code:text},ms:r.ms,states:r.states,n:r.frames.length,on,max,currents,leds,ports:r.frames.map(t=>t.ports)})
   if(cases.length===1){
    q.code=text;replace(q);Lab32.power()
    document.querySelector('#sketch34').click()
    if(!document.querySelector('#usb32 pre').textContent.includes(r.ms+' ms'))throw Error('UI mismatch')
    document.querySelector('#modal').close()
   }
  }
  for(const stmt of ['while(1){}','unknown(1);','for(int i=0;i<3;i--){}','digitalWrite(3,HIGH);','analogWrite(8,5);','for(int i=0;i<1200;i++){delay(1);}']){
   let rejected=false
   try{Sketch34.trace('void setup(){} void loop(){'+stmt+' delay(1);}') }catch{rejected=true}
   if(!rejected)throw Error('invalid sketch accepted: '+stmt)
  }
  return cases
 })
 if(process.argv[2]){
  fs.writeFileSync(process.argv[2],JSON.stringify(rows,null,2))
 }
 assert.equal(rows.length,6)
 for(const t of rows){
  assert.ok(t.max>0&&Number.isFinite(t.max),t.name)
  if(t.name.endsWith('Blink.fzz')){
   assert.deepEqual(t.ports,[{'13':255},{'13':0}])
   assert.equal(t.ms,2000)
   assert.deepEqual(t.on.map(a=>a.length),[1,0])
  }else if(t.name.endsWith('Fading.fzz')){
   const step=t.name.includes('kit-en')?5:1
   const rise=Array.from({length:255/step+1},(_,i)=>step*i)
   const drive=[...rise,...rise.reverse()]
   assert.deepEqual(t.ports.map(a=>a[9]),drive)
   assert.equal(t.ms,drive.length*2)
   for(const [i,c] of t.currents.entries())assert.ok(Math.abs(c-t.max*drive[i]/255)<1e-8)
  }else{
   const ports=t.ports.map(a=>Object.keys(a).filter(p=>a[p]===255).map(Number))
   assert.deepEqual(ports.map(a=>a[0]),t.name.includes('kit-de')?[2,3,4,5,6,7,8,9,8,7,6,5,4,3]:[2,3,4,5,6,7,8,9,9,8,7,6,5,4,3])
   assert.ok(t.on.every(a=>a.length===1))
   assert.equal(new Set(t.on.flat()).size,8)
   assert.equal(t.ms,t.n*100)
  }
 }
 console.log('D09',rows.length,'/6; D10',rows.reduce((n,t)=>n+t.n,0),'delay frames. Guarded invalid syntax, overrun and unsafe pin modes.')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
