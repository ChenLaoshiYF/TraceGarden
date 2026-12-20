const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await b.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  await page.evaluate(()=>{
   const q=blank()
   for(const [i,x] of [392,408].entries())for(const y of rails9)
    q.parts.push({...template('junction'),id:'J'+y+'_'+i,bb:pos(x,y),sch:pos(x,y),pcb:pos(x,y)})
   replace(q)
  })
  for(const [i,y] of [92,108,364,380].entries()){
   assert.equal(await page.evaluate(()=>analysis.nets.length),4+i)
   await page.locator('[data-field="rail'+y+'"]').check({timeout:2500})
   assert.deepEqual(await page.evaluate(y=>[railInfo9(project,y,analysis).open,problems.filter(p=>p.message.includes('15 / 16')).length],y),[true,i+1])
  }
  await page.evaluate(()=>commit(()=>project.wires.push({id:'JMP1',a:'J92_0:0',b:'J92_1:0',bb:[],sch:[],pcb:[],unrouted:true,layer:0})))
  assert.equal(await page.evaluate(()=>railInfo9(project,92,analysis).open),false)
  await page.keyboard.press('Control+z')
  assert.equal(await page.evaluate(()=>analysis.nets.length),8)
  await page.reload()
  assert.equal(await page.evaluate(()=>analysis.nets.length),8)
  await page.evaluate(async()=>{
   await openDemo(EXAMPLES.findIndex(x=>x[0].endsWith('/simple_led.fzz')))
   $('#modal').close()
   selected='R1';changeField('value',{value:'470'})
   changeView('pcb');await act('arrange');route()
  })
  const exportBoard=async()=>{
   const ready=page.waitForEvent('download',{timeout:5000})
   await page.evaluate(()=>act('tht'))
   return require('node:fs').readFileSync(await(await ready).path())
  }
  const before=await exportBoard()
  await page.evaluate(()=>act('inkSettings'))
  await page.selectOption('#inkColor','#2873d4')
  await page.click('#inkWrite')
  const cdp=await page.context().newCDPSession(page)
  const pen=(type,x,y,buttons)=>cdp.send('Input.dispatchMouseEvent',{type,x,y,pointerType:'pen',button:'left',buttons,force:.75,clickCount:1})
  await pen('mousePressed',610,340,1)
  for(let x=615;x<=875;x+=10)await pen('mouseMoved',x,340+45*Math.sin((x-610)/80),1)
  await pen('mouseReleased',880,345,0)
  const countInk=()=>page.locator('[data-ink] path').count()
  assert.equal(await countInk(),1)
  const result=await page.evaluate(()=>{
   const bad=prop=>{try{validate({...project,...prop});return false}catch{return true}}
   return [project.ink[0].color,project.ink[0].points.length>20,renderScene('pcb',true).includes('data-ink'),bad({railCuts:[93]}),bad({ink:[{...project.ink[0],points:[[1,2],['bad',2]]}]})]
  })
  assert.deepEqual(result,['#2873d4',true,false,true,true])
  assert.ok((await exportBoard()).equals(before))
  await page.evaluate(()=>changeView('sch'))
  assert.equal(await countInk(),0)
  await page.reload()
  await page.evaluate(()=>changeView('pcb'))
  assert.equal(await countInk(),1)
  for(const n of [0,1]){
   await page.evaluate(()=>act('inkSettings'))
   await page.click('#inkShow')
   assert.equal(await countInk(),n)
  }
  await page.evaluate(()=>act('inkSettings'))
  await page.click('#inkClear')
  assert.equal(await countInk(),0)
  await page.keyboard.press('Control+z')
  assert.equal(await countInk(),1)
  for(const w of [320,390,650]){
   await page.setViewportSize({width:w,height:810})
   const clipped=await page.evaluate(()=>{
    const strip=$('#tools').getBoundingClientRect()
    return ['[data-do=select]','[data-do=wire]','[data-do=undo]','#wireMode','[data-do=flipRoute]'].filter(sel=>{
      const b=$('#tools '+sel).getBoundingClientRect()
      return b.width<32||b.x<strip.x||b.right>strip.right
    })
   })
   assert.deepEqual(clipped,[])
  }
  console.log('PASS 4 rails, 15/16 split, net checks, jumper, undo, stylus, visibility, reload, validation and byte-identical THT CAM')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
