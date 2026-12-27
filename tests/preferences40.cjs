// Keyboard focus, real range / checkbox / select interaction, persistence and reset.
const {chromium}=require('playwright')
const path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 const url=pathToFileURL(path.resolve(process.argv[2]||path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html'))).href
 try{
  for(const [width,height] of [[1440,900],[1060,690],[800,500],[390,844],[320,670]]){
   const p=await b.newPage({viewport:{width,height},hasTouch:width<=800,isMobile:width<=800})
   const errors=[]
   p.setDefaultNavigationTimeout(45000);p.setDefaultTimeout(3600)
   p.on('pageerror',e=>errors.push(e.message))
   await p.addInitScript(()=>{
    window.requests=[]
    window.traceBench={request:async op=>{window.requests.push(op);return {ok:true,log:'test-cli'}}}
   })
   await p.goto(url)
   await p.evaluate(()=>Engine.ready)
   const s=k=>p.locator('[data-setting40="'+k+'"]')
   const pane=k=>p.locator('[data-section40="'+k+'"]')
   const geom=async()=>p.evaluate(()=>{
    const r=$('#modal').getBoundingClientRect(),over=$('#settings40')
    return [Math.round(r.x),Math.round(innerWidth-r.right),over.scrollWidth-over.clientWidth,$('#content').scrollWidth-$('#content').clientWidth]
   })
   const read=()=>p.evaluate(()=>({
    theme:document.body.classList.contains('light10'),grid:showGrid,
    ruler:stored('ruler15',true),list:document.body.classList.contains('list15'),
    kit:!!$('#kits40'),zoom:Settings40.get('wheel'),inv:Settings40.get('invert'),
    bar:Settings40.get('wireBar'),hit:Settings40.get('hit'),board:Code40.board(),
    bb:Wiring.getMode('bb'),sch:Wiring.getMode('sch'),pcb:Wiring.getMode('pcb'),
    font:Settings40.get('font'),tab:Settings40.get('tab')
   }))
   const org=await read()
   const snapshot=await p.evaluate(()=>JSON.stringify(project))
   assert.ok(await p.locator('#gear40').isVisible(),'no gear at '+width)
   await p.locator('#gear40').click()
   await pane('style').waitFor()
   for(const k of ['style','wire','code','about']){
    await pane(k).click()
    const [x,right,inner,body]=await geom()
    assert.ok(x>=0&&right>=0&&inner<3&&body<3,JSON.stringify([width,k,x,right,inner,body]))
   }
   const about=p.locator('[data-page40="about"]')
   assert.match(await about.textContent(),/小陈同学 · 小余同学/)
   for(const k of ['site','update','repo'])await about.locator('[data-link40="'+k+'"]').click()
   assert.deepEqual(await p.evaluate(()=>requests),['site','update','repo'])
   await pane('style').click()
   for(const k of ['light10','grid40','ruler15','list15','showKits','invert'])await s(k).click()
   await s('wheel').press('ArrowLeft')
   await pane('wire').click()
   await s('wireBar').click()
   await s('hit').press('ArrowRight')
   await p.locator('[data-mode40="bb"]').selectOption('free')
   await p.locator('[data-mode40="sch"]').selectOption('diag')
   await pane('code').click()
   await s('font').press('ArrowRight')
   await s('tab').selectOption('4')
   await s('board').selectOption('nucleo_g431kb')
   await p.locator('#probePio40').click()
   assert.equal(await p.locator('#pioStatus40').textContent(),'test-cli')
   await p.locator('#settings40 [data-do="close"]').click()
   const changed={...org,theme:!org.theme,grid:!org.grid,ruler:!org.ruler,list:!org.list,kit:false,zoom:90,inv:true,bar:false,hit:18,board:'nucleo_g431kb',bb:'free',sch:'diag',font:15,tab:4}
   assert.deepEqual(await read(),changed)
   assert.equal(await p.evaluate(()=>JSON.stringify(project)),snapshot)
   await p.reload()
   await p.evaluate(()=>Engine.ready)
   assert.deepEqual(await read(),changed)
   await p.keyboard.press('Control+,')
   await pane('style').focus()
   await p.keyboard.press('ArrowLeft')
   assert.equal(await pane('about').getAttribute('aria-pressed'),'true')
   await p.locator('#resetSettings40').click()
   await p.keyboard.press('Escape')
   await p.locator('#settings40').waitFor({state:'hidden'})
   assert.deepEqual(await read(),org)
   assert.deepEqual(errors,[])
   await p.close()
   console.log('OK settings',width,height)
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
