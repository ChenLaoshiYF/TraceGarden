// Launch the bundled exercises and verify the active DC solution, including user edits.
const {chromium}=require('playwright'),path=require('node:path')
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await b.newPage({viewport:{width:1500,height:930},hasTouch:true})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(pathToFileURL(path.resolve(process.argv[2]||path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html'))).href)
 p.setDefaultTimeout(3800)
 const total=await p.evaluate(async()=>{
  await Engine.ready
  let cases=0
  for(const d of Controllers.library){
   const q=BUTTON40[d.moduleId]
   if(!q)throw Error('missing '+d.name)
   Controllers.practice(d);$('#startPractice40').click()
   const output=$('#inputState40')
   const check=expected=>{
    if($('#buttonBench40').hidden||!output.textContent.endsWith(expected.toFixed(3)+' V'))throw Error(d.name+' '+output.textContent+' expected '+expected)
    cases++
   }
   check(d.logic14)
   $('#toggleLoad40').click();check(d.logic14/11)
   if(project.wires.length!==4||plugs14.issues.length||q.parts.find(p=>p.id==='SW1').value)throw Error('edited template '+d.name)
  }
  return cases
 })
 assert.equal(total,112)
 await p.locator('#kits40 [data-do=mcu14]').click()
 await p.locator('#filterM14').fill('NUCLEO-F411RE')
 await p.locator('#practice40').click()
 await p.locator('#startPractice40').click()
 const output=()=>p.locator('#inputState40').textContent()
 assert.equal(await output(),'PB6  3.300 V')
 await p.locator('#toggleLoad40').click()
 assert.equal(await output(),'PB6  0.300 V')
 await p.locator('#reveal40').click()
 assert.equal(await p.evaluate(()=>focusNet===analysis.pinNet['R2:0']),true)
 await p.evaluate(()=>commit(()=>project.parts.find(t=>t.id==='R2').value=10000))
 assert.equal(await output(),'PB6  1.650 V')
 for(const [width,height] of [[389,810],[320,658],[840,414],[568,320],[768,1024],[1440,900]]){
  await p.setViewportSize({width,height})
  await p.evaluate(()=>{ButtonBench40.reset();refresh()})
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const metrics=await p.evaluate(()=>{
   const bar=$('#buttonBench40'), rect=bar.getBoundingClientRect()
   const bottom=Math.max(...['#tools','#partsToggle','#inspectToggle'].map(k=>$(k).getBoundingClientRect().bottom))
   const hits=['#inputState40','#toggleLoad40','#reveal40','#hideLoad40'].filter(k=>{
    const el=$(k),r=el.getBoundingClientRect()
    return r.width===0 || !el.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2)) || r.left<rect.left || r.right>rect.right || el.scrollWidth>el.clientWidth+1
   })
   const {t,h}=bounds(activeView()),stageBox=stage.getBoundingClientRect()
   const top=stageBox.top+stage.clientHeight/2+(t-cy)*scale
   const visible=top>=rect.bottom&&top+h*scale<=$('#lower').getBoundingClientRect().top
   return {gap:rect.top-bottom,visible,inside:rect.left>=0&&rect.right<=innerWidth&&rect.bottom<=innerHeight&&bar.scrollWidth<=bar.clientWidth,hits}
  })
  assert.ok(metrics.inside&&metrics.visible&&metrics.gap>=0&&!metrics.hits.length,JSON.stringify({width,height,...metrics}))
  console.log('Unload/measure',width,height,'toolbar gap',metrics.gap)
  const before=await output()
  await p.locator('#toggleLoad40').tap()
  assert.notEqual(await output(),before)
  await p.locator('#hideLoad40').tap()
  assert.equal(await p.locator('#buttonBench40').isVisible(),false)
 }
 assert.deepEqual(errors,[])
 console.log('PASS',total,'button states · R2 1k → 10k · 0.300 → 1.650 V · mobile tap')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
