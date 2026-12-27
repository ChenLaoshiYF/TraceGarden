// Use real mouse and keyboard input, inspecting the document only for coordinates and postconditions.
const {chromium}=require('playwright'),path=require('node:path'),{pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 const url=pathToFileURL(path.resolve(process.argv[2]||path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html'))).href
 const errors=[],results=[]
 try{
 async function trial(title,act,mobile=false){
  const p=await b.newPage({viewport:mobile?{width:390,height:850}:{width:1376,height:830},hasTouch:mobile,isMobile:mobile})
  p.setDefaultNavigationTimeout(30000);p.setDefaultTimeout(4200)
  p.on('pageerror',e=>errors.push(e.message))
  try{
   await p.goto(url);await p.evaluate(async()=>{await Engine.ready})
   const original=await p.evaluate(()=>JSON.stringify(project))
   const point=(id,f=.5,dy=0)=>p.evaluate(([id,f,dy])=>{
    const path=canvas.querySelector('.wirehit[data-wire="'+id+'"]')
    const v=path.getPointAtLength(path.getTotalLength()*f).matrixTransform(path.getScreenCTM())
    return [v.x,v.y+dy]
   },[id,f,dy])
   const click=async(id,f,dy,opts)=>p.mouse.click(...await point(id,f,dy),opts)
   const id=await act({click,point,p})
   const pass=await p.evaluate(([orig,id])=>{
    const old=JSON.parse(orig)
    return !routeStart&&project.wires.length===old.wires.length-1&&!project.wires.some(t=>t.id===id)&&project.parts.length===old.parts.length
   },[original,id])
   assert.ok(pass,await p.evaluate(()=>JSON.stringify([selected,routeStart,project.parts.length,project.wires.length])))
   await p.keyboard.press('Control+z')
   assert.equal(await p.evaluate(orig=>JSON.stringify(project)===orig,original),true,'undo exact')
   results.push(true);console.log('OK',title)
  }catch(e){results.push(false);console.log('FAIL',title,e.message.slice(0,100))}
  finally{await p.close()}
 }
 await trial('select + Delete',async({p,click})=>{await click('w2');await p.keyboard.press('Delete');return 'w2'})
 await trial('wire mode + Delete',async({p,click})=>{await p.keyboard.press('w');await click('w2');await p.keyboard.press('Delete');return 'w2'})
 await trial('after search + Backspace',async({p,click})=>{await p.locator('#query').fill('1k');await click('w2');await p.keyboard.press('Backspace');return 'w2'})
 await trial('right click plug',async({p,click})=>{await click('w2',0,0,{button:'right'});await p.locator('#context16 [data-command=trash]').click();return 'w2'})
 await trial('quick Alt click',async({p,click})=>{await p.keyboard.down('Alt');await click('w2');await p.keyboard.up('Alt');return 'w2'})
 await trial('zoomed out near hit',async({p,point,click})=>{await p.mouse.move(...await point('w1',.48));for(let i=0;i<3;i++)await p.mouse.wheel(0,178);await p.waitForTimeout(200);await click('w1',.22,5);await p.keyboard.press('Delete');return 'w1'})
 await trial('visible wire action',async({p,click})=>{await click('w1',.25);await p.locator('#wireActions40 [data-do=trash]').click();return 'w1'})
 await trial('touch delete',async({p,point})=>{await p.touchscreen.tap(...await point('w2'));await p.locator('#wireActions40 [data-do=trash]').tap();return 'w2'},true)
 console.log('DELETE',results.filter(Boolean).length+'/'+results.length)
 assert.deepEqual(errors,[])
 if(!process.argv.includes('--baseline'))assert.ok(results.every(Boolean))
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})