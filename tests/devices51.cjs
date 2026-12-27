// Independent electrical and editor checks for task 20. No external corpus.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 const errors=[]
 try{
  const page=await b.newPage()
  page.on('pageerror',err=>errors.push(err.message.slice(0,100)))
  await page.goto(pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
  const result=await page.evaluate(async()=>{
   await Engine.ready
   const passed=[]
   const check=(name,test)=>{if(!test)throw Error(name);passed.push(name)}
   const near=(a,b,eps=1e-6)=>Number.isFinite(a)&&Math.abs(a-b)<eps
   const part=(id,type,value)=>({...template(type),id,...(value==null?{}:{value}),sch:pos(100,100),pcb:pos(100,100),bb:pos(100,100)})
   const device=(mid,id='U')=>{
    const {pins,connectorIds,buses,moduleId,name}=PARTS.find(p=>p.moduleId===mid)
    return structuredClone({...part(id,'custom'),pins,connectorIds,buses,moduleId,name})
   }
   function test(parts,pairs){
    const q={...demo(),name:'Package bench',breadboard:false,parts,wires:pairs.map(([a,b],i)=>({id:'W'+i,a,b,bb:[],sch:[],pcb:[],color:'#445667'}))}
    delete q.lab32;return q
   }
   const B=(v=5)=>part('B','battery',v),R=(v=1000)=>part('R','resistor',v)
   const volts=(m,a)=>m.nets.find(n=>n.pins.includes(a))?.voltage
   const run=Devices51.analyze
   const linked=(k)=>[['B:0','U:'+k],['B:1','R:1'],['R:0','U:2'],['B:1','U:1']]
   const sensor=device('LM35_THT')
   for(const c of [0,25,100]){
    const q=test([B(),sensor,R(10000)],linked(0).map(([a,b])=>[a,b==='U:1'?'U:2':b==='U:2'?'U:1':b]))
    const before=JSON.stringify(q),m=run(q,{U:{temperature:c}}),temp=m.channels.find(t=>t.kind===24)
    check('temp '+c,m.ok&&near(volts(m,'R:0'),c*.01/(1+100*(.0001+.0000001))))
    check('source kcl '+c,near(m.readings.B.current+5/83000-temp.current,0,1e-9))
    check('untouched '+c,JSON.stringify(q)===before)
   }
   const reg=device('1238DBDC00-voltage-reg_7805'),q=test([B(9),reg,R()],linked(0)),normal=run(q)
   check('regulator output',normal.ok&&near(volts(normal,'R:0'),5/(1+.2*.0010001)))
   const noPower=test([reg,R()],[['R:0','U:2'],['R:1','U:1']])
   check('no automatic supply',!run(noPower).ok&&run(noPower).issues.some(t=>t.code===9))
   const reversed=test([B(-5),reg,R()],linked(0)),off=run(reversed)
   check('negative input',off.ok&&near(volts(off,'R:0'),0))
   const jack=structuredClone(reg);jack.pins.reverse()
   const refused=run(test([B(),jack,R()],linked(0)))
   check('wrong labels',refused.unmodeled.includes('U')&&refused.rejected.length===1)
   const mock=structuredClone(reg);mock.connectorIds[1]=mock.connectorIds[0]
   check('duplicate pin',run(test([B(),mock,R()],linked(0))).unmodeled.includes('U'))
   const unrelated=structuredClone(reg);unrelated.moduleId='mystery'
   check('unknown package',run(test([B(),unrelated,R()],linked(0))).unmodeled.includes('U'))
   for(const bad of [{U:{standby:0}},{V:{standby:100}},{U:{oops:7}},{U:{standby:'2000'}}]){
    let rejected=false;try{run(q,bad)}catch{rejected=true}
    check('refuse '+JSON.stringify(bad),rejected)
   }
   const mapped=device('1001ABDC04')
   for(const gate of [0,2.001,5]){
    const f=test([mapped,B(),R(),part('G','battery',gate)],[['G:1','B:1'],['G:0','U:0'],['B:1','U:2'],['B:0','R:0'],['R:1','U:1']])
    const m=run(f),current=m.readings.R?.current
    check('MOSFET '+gate,m.ok&&near(current,gate===5?5/1000.1:Math.max(gate-2,0)*.2))
   }
   const opt=device('1001AAACOptocoupler_fix'),at=k=>'U:'+opt.connectorIds.indexOf('connector'+k)
   for(const rail of [0,3,5]){
    const z=test([B(rail),R(),part('V','battery',5),part('L','resistor',2000),opt],
     [['B:0','R:0'],['R:1',at(0)],['B:1',at(1)],['V:0','L:0'],['L:1',at(4)],['V:1',at(3)]])
    const m=run(z)
    check('isolator '+rail,m.ok&&m.pinNet['B:1']!==m.pinNet['V:1']&&m.issues.some(t=>t.code===10))
    check('photocurrent '+rail,near(m.readings.L.current,Math.min(Math.max(0,(rail-1.2)/1001),4.9/2002)))
   }
   const motor=device('7d0bc366bcac9395c747f3a92e2ff843leg'),motorRun=run(test([motor,B()],[['B:0','U:'+motor.pins.indexOf('A')],['B:1','U:'+motor.pins.indexOf('C')]]))
   check('two phase pin pairs',motorRun.ok&&near(-motorRun.readings.B.current,5/55)&&motorRun.channels.filter(c=>c.current===null).length===1)
   const matrix=device('60mm_8x8_dot_matrix_row_cathode_led_display')
   const d=test([B(),R(),matrix],[['B:0','R:0'],['R:1','U:12'],['B:1','U:8']])
   const all=run(d),reverse=run(d,{U:{rowAnode:1}})
   check('matrix 64',all.ok&&all.channels.length===64&&near(all.readings.R.current,3/1001))
   check('matrix polarity',reverse.ok&&near(reverse.readings.R.current,0))
   const push=device('20A9BBEE34_ST'),button=test([B(),R(),push],[['B:0','R:0'],['R:1','U:1'],['B:1','U:3']])
   check('switch open',near(run(button).readings.B.current,0))
   check('switch closed',near(run(button,{U:{pressed:1}}).readings.R.current,5/1000.001))
   const invalid=structuredClone(button);invalid.parts[2].buses.pop()
   check('open internal bus',run(invalid).unmodeled.includes('U'))
   const uno=()=>device('arduino_Uno_Rev3(fix)')
   const a=uno(),b=uno();b.id='B2'
   const shared=test([a,b],[['U:11','B2:11'],['U:7','B2:7']])
   const copy=Devices51.experiment(shared,{supply:true})
   check('shared rails once',copy.dc.ok&&copy.sources.length===3&&copy.dc.pinNet['U:11']===copy.dc.pinNet['B2:11'])
   for(const [name,pairs] of [['floating return',[['U:7','B2:7']]],['unequal rails',[['U:11','B2:11'],['U:38','B2:7']]],['cross short',[['U:11','B2:7']]],['short',[['U:11','U:7']]]]){
    let stopped=false;try{Devices51.fixture(test([a,b],pairs))}catch{stopped=true}
    check(name,stopped)
   }
   const fetchExample=async name=>{
    const [,data]=EXAMPLES.find(([path])=>path.endsWith('/'+name+'.fzz'))
    const o=(await Fritzing.read(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name+'.fzz'))).project
    o.breadboard=false
    return validate(o)
   }
   const pc=await fetchExample('Optocoupler')
   const source=(hi,lo,volts=5,ohms=33)=>({hi,lo,volts,ohms})
   const supplies=[source('Arduino2:7','Arduino2:11',5,.1),source('Arduino2:38','Arduino2:11',3.3,.1)]
   const isol=Devices51.experiment(pc,{ports:supplies}).dc
   check('isolated LED dark',isol.ok&&isol.channels.every(c=>c.current!==null)&&near(isol.readings.LED2.current,0))
   const isol2=Devices51.experiment(pc,{ports:[...supplies,source('Arduino2:21','Arduino2:11')]}).dc
   check('isolated LED lit',isol2.ok&&isol2.readings.LED2.current>.003&&isol2.readings.LED2.current<.005)
   check('isolated supply',isol2.pinNet['VCC1:1']!==isol2.pinNet['Arduino2:11']&&isol2.issues.some(t=>t.code===10))
   const relay=await fetchExample('Relay')
   const rt=[source('Powerplug2:1','Powerplug2:0',3,1)]
   const trial=side=>Devices51.experiment(relay,{supply:true,ports:rt,settings:{K3:{side}}}).dc
   const on=trial(0),released=trial(1)
   check('relay on',on.ok&&near(on.channels.find(t=>t.id==='M2').current,3/2.501))
   check('relay off',released.ok&&near(released.channels.find(t=>t.id==='M2').current,0))
   check('relay isolated',on.pinNet['Powerplug2:0']!==on.pinNet['Arduino1:11']&&on.issues.some(t=>t.code===10))
   const meters=await fetchExample('how_to_use_multimeter')
   const panel=Devices51.experiment(meters,{ports:[source('VM2:1','VM2:0',1,1000),source('AM2:2','AM2:0',1,1000)]}).dc
   check('meter V',panel.ok&&near(panel.channels.find(t=>t.id==='VM2').voltage,1e7/(1e7+1000),1e-8))
   check('meter A',near(panel.channels.find(t=>t.id==='AM2').current,1/1000.1,1e-9))
   check('isolated ohm',panel.issues.some(t=>t.code===10)&&!panel.issues.some(t=>t.code===3))
   const sw=await fetchExample('VoltageRegulator_with_switch'),swId=sw.parts.find(p=>p.moduleId==='1238DBDC00-toggle-switch').id
   const toggled=Devices51.experiment(sw,{supply:true,settings:{[swId]:{right:1}}}).dc
   check('switched regulator',toggled.ok&&near(toggled.channels.find(t=>t.kind===21).voltage,5,.01))
   for(const bad of [[source('B:0','U:0')],[source('R:0','B:1',3,0)],[source('missing:0','B:1')],[source('R:0','R:1'),source('R:1','R:0')]]){
    let reject=false
    try{Devices51.experiment(q,{ports:bad})}catch{reject=true}
    check('refuse unsafe ports '+JSON.stringify(bad),reject)
   }
   const first=EXAMPLES.find(([name])=>name==='core/color-fader.fzz')
   const board=(await Fritzing.read(new File([Uint8Array.from(atob(first[1]),c=>c.charCodeAt(0))],'color-fader.fzz'))).project
   board.breadboard=false
   project=validate(board);selected='Arduino1';analyze();refresh()
   const saved=JSON.stringify(project)
   const call=async args=>{
    await Live32.submit('z',btoa(JSON.stringify({name:'tg_dc',args})))
    return JSON.parse(Live32.take('z'))
   }
   const response=await call({devices:true,supply:true,copy:true})
   check('MCP multi board',response.dc?.ok&&response.project?.parts.length===board.parts.length+4&&response.sources.length===4)
   check('MCP override conflict',!!(await call({devices:true,usb:true})).error)
   check('MCP read only',JSON.stringify(project)===saved)
   return {passed,saved}
  })
  console.log('device model checks',result.passed.length)
  for(const [width,height] of [[1450,910],[360,760],[844,390],[720,960]]){
   await page.setViewportSize({width,height})
   await page.evaluate(()=>act('devices51'))
   await page.locator('#configure51').click({timeout:3000})
   await page.locator('#add51 button').click()
   assert.equal(await page.locator('#listAux51 li').count(),1)
   await page.locator('#listAux51 button').click()
   assert.equal(await page.locator('#listAux51 li').count(),0)
   await page.locator('#configure51').click()
   await page.locator('#try51').click({timeout:3000})
   assert.match(await page.locator('#status51').textContent(),/已求解/)
   const before=await page.locator('#body51 tbody tr').first().textContent()
   await page.locator('#field51_0').fill('2000')
   await page.locator('#params51 button[type=submit]').click()
   assert.notEqual(before,await page.locator('#body51 tbody tr').first().textContent())
   await page.locator('#reset51').click()
   assert.equal(before,await page.locator('#body51 tbody tr').first().textContent())
   assert.equal(await page.evaluate(()=>JSON.stringify(project)),result.saved)
   assert(await page.evaluate(()=>['#modal','#content','#device51','#body51'].every(k=>$(k).scrollWidth<=$(k).clientWidth+2)))
   if(process.argv[2]){
    await page.evaluate(()=>{$('#content').scrollTop=0})
    await page.screenshot({path:path.join(process.argv[2],'device'+width+'.png')})
   }
   await page.locator('#find51').fill('LED1')
   assert.match(await page.locator('.heading51').textContent(),/LED1/)
   await page.locator('#raw51').click()
   assert.match(await page.locator('#status51').textContent(),/缺少工作点/)
   await page.evaluate(()=>$('#modal').close())
   console.log('device editor',width,height)
  }
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,480));process.exitCode=1})
