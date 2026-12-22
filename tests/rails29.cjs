const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const cases=[
 {file:'translator29-unipolar.tgarden',output:'U1:4',levels:[0,2.5,5],nets:{
 Rf:['minus','out'],Rg:['bias','minus'],R1:['ref','bias'],R2:['bias','g'],C1:['minus','out'],
 Vin1:['input','g'],U1:['input','minus','neg','pos','out'],VRAIL:['pos','g'],VRAIL_2:['g','neg'],VRAIL_3:['ref','g']},
 values:{Rf:1e5,Rg:26400,R1:418,R2:715,C1:33e-12,VRAIL:15,VRAIL_2:15,VRAIL_3:5}},
 {file:'translator29-bipolar.tgarden',output:'U4:4',levels:[-10,0,10],nets:{
 Rc:['sum','ref'],Ra:['buffer','sum'],Rb:['g','sum'],Cfilt:['sum','g'],Vin:['input','g'],
 U1:['input','buffer','neg','pos','buffer'],U4:['sum','out','g','five','out'],
 VRAIL:['pos','g'],VRAIL_2:['g','neg'],VRAIL_3:['five','g'],VRAIL_4:['ref','g']},
 values:{Rc:3920,Ra:10000,Rb:16000,Cfilt:33e-12,VRAIL:15,VRAIL_2:15,VRAIL_3:5,VRAIL_4:4.096}}
]
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await b.newPage()
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  for(const c of cases){
   let q=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../examples',c.file)))
   if(process.argv[2]){
    const id=c.file.includes('unipolar')?603:604
    const source=fs.readFileSync(path.join(process.argv[2],'sbaa'+id+'.pdf'),'base64')
    q=await p.evaluate(async data=>{
     const {a}=await PrintScan.analyze(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]))
     return Assembly18.build(a.parts).q
    },source)
   }
   const report=await p.evaluate(({q,c})=>{
    q=validate(q)
    const graph=conductive(q),result=Engine.analyze(graph),m=new Map(),reverse=new Map()
    for(const [ref,nets] of Object.entries(c.nets))for(const [i,n] of nets.entries()){
     const actual=result.pinNet[ref+':'+i]
     if(!actual||m.has(n)&&m.get(n)!==actual||reverse.has(actual)&&reverse.get(actual)!==n)throw Error(ref+' physical net mismatch')
     m.set(n,actual);reverse.set(actual,n)
    }
    for(const [ref,v] of Object.entries(c.values)){
     if(Math.abs(q.parts.find(p=>p.id===ref).value-v)>1e-12*Math.max(1,v))throw Error(ref+' incorrect value')
    }
    const pins=pinPositions(q,'sch')
    for(const w of q.wires){
     const path=[pins[w.a],...w.sch,pins[w.b]]
     if(path.some((p,i)=>i&&Math.abs(p.x-path[i-1].x)>1e-8&&Math.abs(p.y-path[i-1].y)>1e-8))throw Error(w.id+' diagonal schematic segment')
    }
    const ground=q.parts.find(p=>p.reference21)
    if(ground&&Math.hypot(pins[ground.id+':0'].x-pins[ground.reference21].x,pins[ground.id+':0'].y-pins[ground.reference21].y)>150)throw Error('Ground anchor distance')
    const run=Signals.network(graph,result.pinNet[c.output])
    return {results:c.levels.map(level=>{
     let v
     for(let i=0;i<500;i++)v=run(0,1e-5,level)[0]
     return v
    }),nets:m.size,issues:Benches.plan(q).issues}
   },{q,c})
   assert.equal(report.issues.length,0)
   for(let i=0;i<c.levels.length;i++){
    const v=c.levels[i]
    const predicted=c.file.includes('unipolar')?v+(v-(5/418+v/26400)/(1/418+1/715+1/26400))*1e5/26400:
     (v/10000+4.096/3920)/(1/10000+1/16000+1/3920)
    assert.ok(Math.abs(report.results[i]-predicted)<.002,JSON.stringify([report,predicted]))
   }
   console.log(c.file,report)
  }
 }finally{await b.close()}
})()
