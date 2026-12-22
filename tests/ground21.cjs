const assert=require('node:assert/strict'),path=require('node:path')
;(async()=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await browser.newPage()
  await page.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  const result=await page.evaluate(()=>{
   const rows=[['R1','resistor',1000,'V','GND'],['V1','battery',5,'V','GND'],['V2','battery',-5,'NEG','GND'],['R2','resistor',500,'NEG','GND']].map(([ref,type,value,a,b],i)=>({ref,type,value:String(value),x:i*30,y:50,nets:[a,b],pins:['1','2']}))
   const {q,jumpers}=Assembly18.build(rows)
   const copy=validate(JSON.parse(JSON.stringify(q)))
   const map=Engine.analyze(conductive(copy)).pinNet
   return {ground:['GND18:0','V1:1','V2:1','R1:1','R2:1'].map(k=>map[k]),rails:[map['V1:0'],map['V2:0']],extra:q.wires.filter(w=>[w.a,w.b].includes('GND18:0')).length,issues:Benches.plan(copy).issues,jumpers,
    quad:[...'ABCD'].map(s=>Assembly18.adapter({type:'amp',model:'OPA4354',ref:'U1'+s}).pads)}
  })
  assert.equal(result.extra,0)
  assert.ok(result.ground[0])
  assert.equal(new Set(result.ground).size,1)
  assert.equal(new Set([...result.ground,...result.rails]).size,3)
  assert.deepEqual(result.issues,[])
  assert.deepEqual(result.quad,[[3,2,11,4,1],[5,6,11,4,7],[10,9,11,4,8],[12,13,11,4,14]])
  console.log(result)
 }finally{await browser.close()}
})()
