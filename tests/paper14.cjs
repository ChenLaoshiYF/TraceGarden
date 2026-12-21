const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)

  const before=await page.evaluate(()=>JSON.stringify(project))
  const results=await page.evaluate(async()=>{
   const c=document.createElement('canvas')
   c.width=600;c.height=360
   const g=c.getContext('2d')
   g.fillStyle='#fff';g.fillRect(0,0,600,360);g.strokeStyle='#232528';g.lineWidth=3
   g.stroke(new Path2D('M291 265H90V90H245L257 72L273 108L289 72L305 108L321 72L337 108L350 90H510V265H309M291 227V303M309 247V283'))
   const boxes=[{x:235,y:60,w:129,h:60,axis:'x'},{x:280,y:222,w:40,h:87,axis:'x'}]
   const im=Paper.grayscale(c),tags=Paper.traces(im,boxes),hits=Paper.suggest(im)
   if(!hits.every(b=>b.w>=1&&b.h>=1&&b.x>=0&&b.y>=0&&b.x+b.w<=im.w&&b.y+b.h<=im.h))throw Error('bad box')
   const guesses=boxes.map(b=>Paper.predict(Paper.sample(im,b)))
   if(guesses.some(x=>!Number.isFinite(x.margin)))throw Error('model')
   const row={type:'resistor',value:'1k',axis:'x',nets:['A','B']}
   const many=Paper.build(Array.from({length:36},()=>row),'36')
   const bad=[]
   for(const rows of [[row],[row,{...row,nets:['A','A']}],[row,{...row,value:''}],[row,{...row,type:'chip'}]]){
    try{Paper.build(rows,'bad')}catch{bad.push(true)}
   }
   await recognizeImage(new File([await new Promise(r=>c.toBlob(r))],'test.png',{type:'image/png'}))
   $('#tracePaper14').click()
   return [tags,many.benches14.length,many.wires.length,Benches.plan(many).issues.length,bad.length]
  })
  assert.deepEqual(results,[[['N1','N2'],['N1','N2']],6,70,0,4])
  await page.click('#guess14')
  await page.click('#clearPaper14')
  const rect=await page.locator('#paper14').boundingBox()
  for(const [x,y,w,h] of [[235,60,129,60],[280,222,40,87]]){
   const move=(a,b)=>page.mouse.move(rect.x+rect.width*a/600,rect.y+rect.height*b/360)
   await move(x,y);await page.mouse.down();await move(x+w,y+h);await page.mouse.up()
  }
  const rows=page.locator('.paperRow14')
  assert.equal(await rows.count(),2)
  await rows.nth(1).locator('select').last().selectOption('x')
  await page.click('#graph14')
  await page.click('#make14')
  assert.match(await page.textContent('#notice11'),/逐行确认/)
  for(const i of [0,1]){
   const row=rows.nth(i)
   await row.locator('select').first().selectOption(i?'battery':'resistor')
   await row.locator('input').first().fill(i?'5':'1k')
   assert.equal(await row.locator('input').nth(1).inputValue(),'N1')
   assert.equal(await row.locator('input').nth(2).inputValue(),'N2')
   await row.locator('[type=checkbox]').check()
  }
  await page.click('#make14')
  assert.deepEqual(await page.evaluate(()=>[project.parts.length,analysis.nets.length,analysis.readings.R1?.current,plugs14.issues.length]),[2,2,.005,0])
  await page.evaluate(()=>undo())
  assert.equal(await page.evaluate(()=>JSON.stringify(project)),before)
  console.log('PASS image → local inference → trace → review → 5 mA, 36-item layout, invalid nets, undo')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
