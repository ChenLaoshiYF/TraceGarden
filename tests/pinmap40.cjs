// Independent connector references based on the pin tables cited in docs/boards40.md.
const {chromium}=require('playwright')
const path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await b.newPage({viewport:{width:1500,height:970}})
  p.setDefaultNavigationTimeout(45000);p.setDefaultTimeout(4200)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(pathToFileURL(path.resolve(process.argv[2]||path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html'))).href)
  const check=await p.evaluate(async()=>{
   await Engine.ready
   let n=0,guard=0,clear=0
   const part=key=>Controllers.library.find(t=>Controllers.kit(t)?.board===key)
   function at(t,ref){
    const i=t.pins.findIndex((s,i)=>Controllers.port(t,i)===ref)
    if(i<0)throw Error('port missing '+t.name+' '+ref)
    return i
   }
   for(const t of Controllers.library.filter(t=>Controllers.kit(t)?.kind==='mb1136')){
    const nets={},pin=ref=>t.pins[at(t,ref)].split('/')[0]
    const [x,y,alt]=t.name.endsWith('F103RB')?['PD0','PD1','PB11']:t.name.endsWith('F303RE')?['PF0','PF1','PB11']:['PH0','PH1',t.name.endsWith('L476RG')?'PB11':'NC']
    const expected=[
     ['CN7','PC10 PC11 PC12 PD2 VDD E5V BOOT0 GND NC NC NC IOREF PA13 NRST PA14 3V3 PA15 5V GND GND PB7 GND PC13 VIN PC14 NC PC15 PA0 '+x+' PA1 '+y+' PA4 VBAT PB0 PC2 PC1 PC3 PC0'],
     ['CN10','PC9 PC8 PB8 PC6 PB9 PC5 AVDD U5V GND NC PA5 PA12 PA6 PA11 PA7 PB12 PB6 '+alt+' PC7 GND PA9 PB2 PA8 PB1 PB10 PB15 PB4 PB14 PB5 PB13 PB3 AGND PA10 PC4 PA2 NC PA3 NC'],
     ['CN6','NC IOREF NRST 3V3 5V GND GND VIN'],['CN8','PA0 PA1 PA4 PB0 PC1 PC0'],
     ['CN5','PA9 PC7 PB6 PA7 PA6 PA5 GND AVDD PB9 PB8'],['CN9','PA3 PA2 PA10 PB3 PB5 PB4 PB10 PA8']
    ]
    const q=blank(),u={...structuredClone(t),id:'U1',bb:pos(720,340),sch:pos(500,500),pcb:pos(400,410)}
    q.breadboard=false;q.parts=[u]
    const a=Engine.analyze(conductive(q)),map=new Map()
    for(const [prefix,row] of expected){
     row.split(' ').forEach((value,i)=>{
      const ref=prefix+'.'+(i+1),net=a.pinNet['U1:'+at(t,ref)]
      const key=value==='NC'?ref:['AVDD','VDD','IOREF'].includes(value)?'3V3':value==='AGND'?'GND':value
      if(pin(ref)!==value||!net||nets[key]&&nets[key]!==net||map.has(net)&&map.get(net)!==key)throw Error(t.name+' '+ref+' '+value+' '+net)
      nets[key]=net;map.set(net,key);n++
     })
    }
    const xy=Controllers.pins(t,'pcb'),mm=(a,b,axis)=>Math.abs(xy[at(t,a)][axis]-xy[at(t,b)][axis])*.254
    for(const [a,b,v,m] of [['CN6.1','CN5.1','x',48.26],['CN7.1','CN10.2','x',63.5],['CN5.1','CN9.8','y',4.06],['CN8.1','CN6.8','y',5.08]]){
     if(Math.abs(mm(a,b,v)-m)>.001)throw Error('pitch '+t.name+' '+a)
    }
    for(const ref of ['CN9.1','CN9.2','CN7.13','CN7.15'])if(!Controllers.restriction(t,at(t,ref)))throw Error('reserved '+ref)
   }
   for(const [id,ref,expected] of [
    ['esp32dev','J2.3','VP/IO36'],['esp32dev','J3.19','CLK/IO6'],['esp32-c6-devkitc-1','J1.16','NC'],
    ['esp32-pico-devkitm-2','J2.14','IO38'],['esp32-pico-devkitm-2','J3.18','5V'],
    ['esp32doit-devkit-v1','L.15','VIN'],['esp32-s2-saola-1','J3.3','IO46']
   ]){
    const u=part(id),i=at(u,ref)
    if(u.pins[i]!==expected||!Controllers.restriction(u,i))throw Error(id+' '+ref+' '+u.pins[i])
    guard++
   }
   replace(blank())
   for(const id of ['esp32-c6-devkitc-1','nucleo_f103rb','esp32dev','nucleo_f411re','esp32-pico-devkitm-2','nucleo_f401re']){
    addPart(part(id))
    const boxes=project.parts.map(KitShelf40.extent),last=boxes.pop()
    for(const r of boxes){
     if(last.left<r.right&&r.left<last.right&&last.top<r.bottom&&r.top<last.bottom)throw Error('board overlap '+id)
     clear++
    }
   }
   const selectedName=component().name
   return {n,guard,clear,selectedName}
  })
  assert.deepEqual(check,{n:648,guard:7,clear:15,selectedName:'STM32 NUCLEO-F401RE'})
  const query=p.locator('#pinQuery40')
  for(const key of ['PA5','CN10.11','D13']){
   await query.fill(key);await query.press('Enter')
   const a=await p.evaluate(()=>{
    const u=component(),i=u.pins.findIndex((v,i)=>Controllers.port(u,i)==='CN10.11')
    return [focusNet,analysis.pinNet[u.id+':'+i],cx,cy]
   })
   assert.ok(a[0]&&a[0]===a[1],key)
  }
  await query.fill('CN10.11')
  assert.equal(await p.locator('#headerList40 button:visible').count(),1)
  await query.press('Escape')
  assert.equal(await p.locator('#headerList40 button:visible').count(),108)
  await p.locator('[data-do="drive14"]').click()
  assert.equal(await p.locator('#out14 option:checked').isDisabled(),false)
  assert.ok((await p.locator('#out14 option:disabled').count())>=30)
  assert.deepEqual(errors,[])
  console.log('PASS',JSON.stringify(check),'pin search 3/3')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
