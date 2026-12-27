'use strict'
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const url=pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href
const {chromium}=require('playwright')
const names='A000053 A000057 A000067 A000073 ABX00004 ABX00012 ABX00017 ABX00018 ABX00019 ABX00023 ABX00029 ABX00031'.split(' ')
const [src,out]=process.argv.slice(2)
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await browser.newPage({offline:true,viewport:{width:900,height:540}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message.slice(0,220)))
  page.setDefaultTimeout(12000)
  await page.goto(url)
  const passed=await page.evaluate(async()=>{
   await Engine.ready
   let n=0
   function ok(cond,msg){if(!cond)throw Error(msg);n++}
   function bad(f,msg){let threw=false;try{f()}catch{threw=true}ok(threw,msg)}
   const xml='<eagle><drawing><board><designrules name="source">'+
    Object.entries({msWidth:'6mil',msDrill:'200um',mdWireWire:'5mil',mdCopperDimension:'.01inch',mdDrill:'0.15mm',rlMinViaOuter:'4mil',rlMaxViaOuter:'12mil',rvViaOuter:'.25',mdWirePad:'6mil'}).map(([name,value])=>'<param name="'+name+'" value="'+value+'"/>').join('')+
    '</designrules><signals><signal name="TEST"><wire x1="0" y1="0" x2="3" y2="0" layer="1" width="0.15"/>'+
    '<via x="0" y="0" drill=".19" diameter=".35"/><via x=".3" y="0" drill=".2"/>'+
    '</signal></signals></board></drawing></eagle>'
   const read=async str=>(await Formats.read(new File([str],'sample.brd'))).project
   const q=await read(xml),r=Rules51.audit(q),limits=r.pro.board.design_settings.rules
   ok(r.paired.dru.includes('mdWirePad')&&r.paired.dru.includes('0.1524mm'),'dru rules')
   const equalNet=Rules51.paired({name:'smd',values:{mdWireWire:.2,mdWirePad:.2,mdWireVia:.2,mdPadPad:.25,mdViaVia:.25,mdPadVia:.22,mdSmdSmd:.1,mdSmdVia:.11,mdSmdPad:.12}})
   ok(!equalNet.dru.includes('mdSmd')&&equalNet.pro.board.design_settings.rules.min_clearance===.2,'same-signal fields must not lower different-net clearances')
   ok(r.pristine&&r.total===4,'violations')
   ok(r.findings.map(x=>x.code).join()==='1,2,3,4','types')
   ok(limits.min_via_diameter===.4032&&Math.abs(q.eda.vias[1].w*.254-.4032)<1e-8,'annulus')
   ok(limits.min_copper_edge_clearance===.254&&limits.min_track_width===.1524&&limits.min_through_hole_diameter===.2,'units')
   ok(r.pro.net_settings.classes[0].clearance===.127&&r.warnings.length===1,'class warning')
   ok(Rules51.autoSize(r,2)===2.6096&&Rules51.autoSize(r,.6)===.9,'ring range')
   ok(Rules51.parse('msWidth','6')===undefined&&Rules51.parse('msWidth','-1mil')===undefined&&Rules51.parse('rvViaOuter','1mil')===undefined,'invalid units')
   const dup=await read(xml.replace('</designrules>','<param name="msWidth" value="0.12mm"/></designrules>'))
   ok(!('msWidth' in dup.eda.rules51.values),'duplicate')
   const t=structuredClone(q)
   t.eda.rules51.values.msWidth=-1
   bad(()=>Formats.validate(t),'negative width')
   t.eda.rules51=structuredClone(q.eda.rules51)
   t.eda.format='EAGLE SCH'
   bad(()=>Formats.validate(t),'wrong type')
   const unsafe=Rules51.kicad({name:'mismatch',values:{msWidth:.00387,msDrill:.05}})
   ok(Object.keys(unsafe.board.design_settings.rules).length===0,'suspect minimum')
   t.eda.format='EAGLE BRD'
   t.board.x+=2
   ok(Rules51.audit(t).total===null,'stale reference')
   const withKeepout=await read(xml.replace('<board>', '<board><plain>'+
     '<rectangle layer="1" x1="-5" y1="-2" x2="5" y2="2"/>'+
     '<rectangle layer="41" x1="1" y1="-1" x2="2" y2="1" rot="R35"/>'+
     '<wire layer="42" x1="1" y1="-1" x2="2" y2="1" width=".2"/>'+
     '<circle layer="43" x="0" y="0" radius=".04" width=".02"/></plain>'))
   const rest=Rules51.audit(withKeepout).restrictions
   ok(rest.checked&&rest.regions===3&&rest.total===2,'restrict masks '+JSON.stringify(rest))
   ok(rest.conflicts[0].object.includes('线段')&&rest.conflicts[1].object.includes('过孔'),'copper types')
   withKeepout.eda.restrict51[0].layer=5
   bad(()=>Formats.validate(withKeepout),'invalid mask')
   project=q
   Rules51.panel()
   ok(document.querySelector('#rules51').innerText.includes('4 条提示'),'render checks')
   return n
  })
  console.log('Rules51 synthetic',passed)
  const p=page.waitForEvent('download')
  await page.locator('#pro51').click()
  const download=await p
  const data=JSON.parse(fs.readFileSync(await download.path(),'utf8'))
  assert.equal(data.board.design_settings.rules.min_track_width,.1524)
  const srcPcb=Buffer.from('(kicad_pcb (version 20260206) (via (at 0 0) (size 0.4) (drill 0.3) (net "A")))')
  for(const [width,height] of [[360,780],[844,390],[1380,840]]){
   await page.setViewportSize({width,height})
   await page.evaluate(()=>Rules51.copyPanel())
   const choose=page.locator('#boardCopy51 input[type=file]')
   await choose.setInputFiles({name:'original.kicad_pcb',mimeType:'application/octet-stream',buffer:srcPcb})
   assert.ok(await page.locator('#pcbSave51').isDisabled())
   await page.locator('#viaRepair51').check()
   await page.locator('#ringLimit51').fill('0.15')
   await page.locator('#pcbRun51').click()
   await page.locator('#pcbSave51:enabled').waitFor({state:'attached'})
   assert.match(await page.locator('#copyStatus51').innerText(),/扩大过孔铜盘\s+1/)
   assert.ok(await page.locator('#boardCopy51').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'horizontal overflow')
   const d=page.waitForEvent('download')
   await page.locator('#pcbSave51').click()
   const f=await d
   assert.equal(f.suggestedFilename(),'original-review.kicad_pcb')
   assert.equal(fs.readFileSync(await f.path(),'utf8'),srcPcb.toString().replace('(size 0.4)','(size 0.600000)'))
   await page.locator('#maskRepair51').check()
   assert.ok(await page.locator('#pcbSave51').isDisabled(),'stale preview')
  }
  console.log('KiCad review UI 3/3')
  if(src&&out){
   fs.mkdirSync(out,{recursive:true})
   for(const name of names){
    const xml=fs.readFileSync(path.join(src,name+'.brd'),'utf8')
    const r=await page.evaluate(async({xml,name})=>{
     const {project:q,warnings}=await Formats.read(new File([xml],name+'.brd'))
     const saved=JSON.parse(JSON.stringify(q))
     Formats.validate(saved)
     const scan=Rules51.audit(saved)
     if(name==='ABX00031'){
      const verify=(b,t)=>{if(!b)throw Error(t)}
      verify(scan.restrictions.packages[0]?.role==='side-lands','mpm side lands')
      verify(scan.restrictions.conflicts.some(c=>c.owner==='FD1'&&!c.ownPad&&c.object.includes('N$10')),'fiducial via')
      const ref=scan.restrictions.packages[0]
      const role=src=>Rules51.restrict(src).packages[0].role
      for(const kind of ['track','via','relabel','net','rotate','absent']){
       const alt=structuredClone(saved),x=alt.parts.find(p=>p.id===ref.id)
       const f=x.eda,h=alt.eda.restrict51[ref.region]
       if(kind==='track')alt.eda.tracks.push({a:{x:h.a.x-9,y:h.a.y},b:{x:h.a.x+9,y:h.a.y},w:1,layer:0,net:'test'})
       if(kind==='via')alt.eda.vias.push({...h.a,w:.5,drill:.2,net:'test'})
       if(kind==='relabel')f.numbers[19]='21'
       if(kind==='net')f.nets[19]='new'
       if(kind==='rotate')f.pads[18].r+=90
       if(kind==='absent')alt.eda.restrict51=[]
       verify(role(alt)===(['track','via'].includes(kind)?'central-copper':'verify'),'unsafe classification '+kind)
      }
     }
     return {...scan,importWarnings:warnings,parts:q.parts.length}
    },{xml,name})
    assert.ok(r.pristine&&r.tracks>0&&r.holes>0&&r.total===r.findings.length,name)
    assert.ok(r.values.mdWireWire>0,name)
    fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(r,null,2))
    console.log(name,r.parts,r.tracks,r.holes,r.total)
   }
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
