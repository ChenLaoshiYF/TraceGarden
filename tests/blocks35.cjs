const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
function check(q){
 assert.equal(q.pdf34?.detail,'tabs')
 assert.equal(q.pdf34.page,3)
 assert.equal(q.breadboard,false)
 assert.equal(q.parts.length,3)
 const chip=q.parts.find(t=>t.pins.length===5),afe=q.parts.find(t=>t.name==='AFE81XX'),cap=q.parts.find(t=>t.type==='capacitor')
 assert.deepEqual(chip.pins,['1 D','2 S','3 GND','4 SEL','5 VDD'])
 assert.deepEqual(afe.pins.map(s=>s.split(' ').pop()),['GPIO3','V17','GND'])
 assert.ok(Math.abs(cap.value-1e-6)<1e-14)
 const label=new Map(q.parts.flatMap(p=>p.pins.map((s,i)=>[p.id+':'+i,(p===chip?'A':p===afe?'B':'C')+(i+1)])))
 const groups=[]
 for(const w of q.wires){
  const k=[label.get(w.a),label.get(w.b)]
  assert.ok(k.every(Boolean))
  const joins=groups.filter(g=>g.some(t=>k.includes(t)))
  assert.ok(joins.length<2)
  if(joins.length)joins[0].push(...k)
  else groups.push(k)
 }
 assert.equal(q.wires.length,6)
 assert.deepEqual(groups.map(g=>[...new Set(g)].sort().join('/')).sort(),['A1/A5','A2/B2/C1','A3/B3/C2','A4/B1'])
}
module.exports={check}
if(require.main===module)(async()=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await browser.newPage()
  await p.goto(require('url').pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
  const dir=process.argv[2]
  let negative=0
  for(const file of ['sbaa702','sbaa694','sbaa697','sbaa708','sboa153','sboa161','sboa163']){
   const r=await p.evaluate(async({data,primary})=>{
    const f=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'drawing.pdf',{type:'application/pdf'})
    let n=1,out=[],bad=[]
    for(let i=1;i<=n;i++){
     const raw=await PrintScan.extract(f,i);n=raw.pages
     const v=raw.vector
     if(!Blocks35.capture(v,i))continue
     if(!primary||i!==3)throw Error('unexpected candidate on '+i)
     for(const factor of [.75,1,1.75]){
      const move=([x,y])=>[x*factor+91.23,y*factor-6.07]
      const trans=x=>x.map(l=>l.map(move))
      const alt={...v,words:v.words.map(w=>({...w,x:move([w.x,w.y])[0],y:move([w.x,w.y])[1],w:w.w*factor,h:w.h*factor})),paths:v.paths.map(t=>({...t,lines:trans(t.lines),curves:trans(t.curves)}))}
      out.push(Eagle34.fromPage(alt,i))
     }
     for(const change of [x=>x.words.splice(x.words.findIndex(w=>w.s==='SEL'),1),x=>x.words.find(w=>w.s==='4').s='5',
      x=>x.paths.splice(66,1),x=>x.words.find(w=>w.s==='VPP1V8').s='VDD']){
      const x=structuredClone(v);change(x);bad.push(!Blocks35.capture(x,i))
     }
    }
    if(primary){
     await PrintScan.open(f)
     out.push(structuredClone(project))
     try{Seat35.prepare(project);bad.push(false)}catch{bad.push(true)}
    }
    return {n,out,bad}
   },{data:fs.readFileSync(path.join(dir,file+'.pdf')).toString('base64'),primary:file==='sbaa702'})
   if(file==='sbaa702'){
    assert.equal(r.out.length,4)
    for(const q of r.out)check(q)
    assert.deepEqual(r.bad,[true,true,true,true,true])
    negative+=r.n-1
   }else{assert.equal(r.out.length,0);negative+=r.n}
  }
  console.log('P40 4/4 nets, 10/10 contacts P41 5/5 guards P42',negative,'/',negative,'non-target pages')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
