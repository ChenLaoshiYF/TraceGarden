const {chromium}=require('playwright'),path=require('path'),assert=require('node:assert/strict')
// Selected signal paths manually transcribed from the first diagram of TI SBOAxxx.
// Tokens are component type followed by net IDs. A uses +, -, output (rails omitted).
const samples={
 261:'Rix Rrx Rxo Apxo',262:'Rrx Rxo Rip Rpg Apxo',263:'Rgx Rxo Rip Rpr Apxo',264:'Rix Rxo Arxo',
 268:'Rxo Cxo Agxo',269:'Aioo',270:'Rix Rxo Agxo',271:'Rgx Rxo Aixo',272:'Rix Rjx Rxo Agxo',
 274:'Rix Rxo Rjp Rpr Apxo',275:'Rix Rxo Cxo Agxo',276:'Cia Rax Rxo Apxo Rvp Rpg',
 281:'Rxa Rxy Ryb Aixa Ajyb',282:'Rxa Rxy Ryb Aixa Ajyb Raz Rzo Apzo',
 283:'Rix Rxo Cxo Agxo',284:'Rxy Ryo Ryg Cxo Agxo',285:'Rip Rpx Ryo Aypo',
 286:'Rgx Cga Rax Rxo Cxo Aixo',287:'Rxo Cxo Agxo',290:'Cip Rvp Rpg Apxo Rxo Cxo',
 291:'Cix Rxo Cxo Apxo Rvp Rpg',292:'Rix Rxy Ryo Ryg Cxo Agxo',
 293:'Rix Rxo Cxo Agxo',294:'Rgx Rxo Cxo Rip Cpg Apxo',295:'Rix Cxy Ryg',
 296:'Rix Rxo Ria Agxo',299:'Rix Rio',300:'Rix Rip Rxy Cpy',
 306:'Rix Rxa Ryo Ray Aypo',310:'Rix Rip Rxy Ryo Aypo',313:'Rvx Rxg Rip Rpo Apxo'
}
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',args:['--disable-gpu','--disable-background-timer-throttling']})
 const p=await b.newPage({viewport:{width:1500,height:940}}),errors=[]
 try{
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(3200)
 await p.goto(require('url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 const pt=async s=>p.locator(s).first().evaluate(e=>{const a=e.getBoundingClientRect();return [a.x+a.width/2,a.y+a.height/2]})
 const right=async s=>p.mouse.click(...await pt(s),{button:'right'})
 const cmd=k=>p.click('#context16 [data-command='+k+']')
 for(const view of ['bb','sch','pcb']){
  await p.evaluate(v=>{replace(demo(1),'D1');changeView(v)},view)
  await right('[data-part="R1"]')
  assert.equal(await p.evaluate(()=>selected),'R1')
  if(process.env.MENU16&&view==='bb')await p.screenshot({path:process.env.MENU16})
  const seats=()=>project.wires.map(w=>[w.id,...['a','b'].map(k=>Benches.plan(project).ends.get(w.id)?.[k]?.name||null)])
  const before=view==='bb'?await p.evaluate(seats):null
  await cmd('trash')
  assert.equal(await p.evaluate(()=>project.parts.some(p=>p.id==='R1')||project.wires.some(w=>w.a.startsWith('R1:')||w.b.startsWith('R1:'))),false)
  if(view==='bb'){
   assert.deepEqual(await p.evaluate(()=>[project.parts.filter(p=>!p.anchor14).length,project.parts.filter(p=>p.temporary37&&p.anchor14).length,project.wires.length]),[5,2,7])
   assert.deepEqual(await p.evaluate(seats),before)
  }else assert.deepEqual(await p.evaluate(()=>[project.parts.length,project.wires.length]),[5,5])
  await p.keyboard.press('Control+z')
  assert.deepEqual(await p.evaluate(()=>[project.parts.length,project.wires.length]),[6,7])
  await right('[data-pin="R1:0"]');await cmd('copy')
  assert.equal(await p.evaluate(()=>project.parts.length),7)
  await p.keyboard.press('Control+z')
  await right('[data-part="R1"]');await p.keyboard.press('Escape')
  assert.ok(await p.isHidden('#context16'))
  await p.keyboard.press('Shift+F10');await cmd('properties')
  await p.evaluate(()=>document.body.classList.remove('inspect'))
 }
 await p.evaluate(()=>changeView('sch'))
 await right('[data-wire="w3"]');await cmd('trash')
 assert.equal(await p.evaluate(()=>project.wires.length),6)
 await p.keyboard.press('Control+z')
 await p.mouse.click(...await pt('[data-pin="R1:0"]'))
 await right('[data-part="D1"]')
 assert.equal(await p.evaluate(()=>routeStart),'')
 assert.ok(await p.isHidden('#context16'))
 let count=0
 for(const [id,desc] of Object.entries(samples)){
  console.log('Mouse case',id,count)
  const pairs=await p.evaluate(([id,desc])=>{
   const q=blank('SBOA'+id);q.breadboard=false
   const nets={},pairs=[]
   desc.split(' ').forEach(([kind,...labels],i)=>{
    const part=kind==='A'?structuredClone(standard.find(t=>t.opamp)):template(kind==='R'?'resistor':'capacitor')
    const name=kind+(i+1),xy=pos(110+i%3*220,120+Math.floor(i/3)*165)
    q.parts.push({...part,id:name,bb:{...xy},sch:{...xy},pcb:{...xy}})
    labels.forEach((key,j)=>{
     const end=name+':'+(kind==='A'&&j===2?4:j)
     if(nets[key])pairs.push([nets[key],end])
     nets[key]=end
    })
   })
   replace(q);changeView('sch');return pairs
  },[id,desc])
  for(const [a,d] of pairs){
   const src=await pt('[data-pin="'+a+'"]'),dst=await pt('[data-pin="'+d+'"]')
   if(count%2){
    await p.mouse.click(...src);await p.mouse.move(...dst,{steps:3});await p.mouse.click(...dst)
   }else{
    await p.mouse.move(...src);await p.mouse.down();await p.mouse.move(dst[0]+3,dst[1]-2,{steps:4});await p.mouse.up()
   }
   assert.ok(await p.evaluate(([a,d])=>project.wires.some(w=>w.a===a&&w.b===d)&&analysis.pinNet[a]===analysis.pinNet[d],[a,d]),id+' '+a+' '+d)
   count++
  }
  assert.equal(await p.evaluate(()=>project.wires.length),pairs.length)
 }
 assert.deepEqual(errors,[])
 console.log('PASS context commands, undo,',Object.keys(samples).length,'partial diagram exercises,',count,'mouse connections')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
