// Usage: node tests/module36.cjs <original Nano PDF> <evidence directory>
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const raw=fs.readFileSync(process.argv[2]).toString('base64'),out=process.argv[3]
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await b.newPage({viewport:{width:1450,height:890}}),errs=[]
 p.on('pageerror',e=>errs.push(e.message))
 await p.goto(pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
 const result=await p.evaluate(async input=>{
  const aux={vector:{paths:[]},text:''}
  if(!Module36.auxiliary(aux)||Module36.auxiliary({...aux,hasBitmap:true})||
     Module36.auxiliary({...aux,text:'R1 = 10k'})||Module36.auxiliary({...aux,vector:{paths:[{lines:new Array(5),curves:[]}]}}))throw Error('auxiliary pages')
  const q=await Module36.auto(new File([Uint8Array.from(atob(input),c=>c.charCodeAt(0))],'document.pdf',{type:'application/pdf'}))
  const t=validate(JSON.parse(JSON.stringify(q)))
  const a=t.parts[0].assembly36
  const info=Module36.report(t,t.parts[0])
  const checks=[]
  for(const change of [
   x=>x.wires.pop(),
   x=>x.parts.find(p=>p.id==='C7').value*=10,
   x=>x.parts.find(p=>p.id==='IC3').evidence34.pins[32].net='VIN',
   x=>x.parts.find(p=>p.id==='IC3').evidence34.pins[32].annotation33='3',
   x=>x.parts.find(p=>p.id==='RP2').pins.reverse(),
   x=>x.parts[0].assembly36={parts:[]},
   x=>x.pdf34.netCount--,
   x=>x.parts.find(p=>p.id==='J1').evidence34.pins[0].net='VUSB',
   x=>x.wires.find(w=>w.net34==='GND').net34='VIN'
  ]){
   const u=structuredClone(q);change(u.parts[0].assembly36)
   try{validate(u);checks.push(false)}catch(e){checks.push(true)}
  }
  if(!checks.every(Boolean))throw Error('negative tests '+checks)
  const h=info.headers[0],move=structuredClone(t);move.parts[0].bb.r=180
  const alt=Module36.report(move,move.parts[0])
  if(alt.headers[0].hole===h.hole||alt.headers.some(k=>!k.free||k.free===k.hole))throw Error('stale header')
  replace(t,'U1')
  return {info,checks,rows:Module36.rows(info),q,internal:a}
 },raw)
 const {info,checks,rows,q,internal}=result
 assert.equal(info.nets.length,43);assert.equal(info.contacts,149)
 assert.equal(info.devices.length-info.markers,26)
 assert.deepEqual(info.inferred,['IC3.33'])
 assert.equal(new Set(info.headers.map(t=>t.hole)).size,30)
 assert.equal(new Set(info.headers.map(t=>t.free)).size,30)
 assert.equal(rows.length,150)
 assert.equal(rows.filter(a=>a[4]==='封装共脚').length,1)
 for(const [file,data] of [['module36.tgarden',q],['inside36.tgarden',internal],['ports36.json',info]])fs.writeFileSync(path.join(out,file),JSON.stringify(data,null,2))
 await p.click('[data-do=trace36]',{timeout:3500})
 assert.equal(await p.locator('#trace36 tbody tr').count(),43)
 await p.fill('#trace36 input','IC3.33')
 assert.equal(await p.locator('#trace36 tbody tr').count(),1)
 assert.ok((await p.locator('#trace36 tbody').innerText()).includes('GND'))
 await p.fill('#trace36 input','')
 await p.screenshot({path:path.join(out,'trace36.png')})
 await p.keyboard.press('Escape')
 await p.click('[data-do=sheet36]',{timeout:3500})
 assert.deepEqual(await p.evaluate(()=>project.wires),internal.wires)
 await p.evaluate(()=>undo())
 assert.deepEqual(await p.evaluate(()=>project),q)
 assert.deepEqual(errs,[])
 console.log('MOUNT 26+2 objects, 43 groups / 149 connected pads, 30 occupied + 30 free, '+checks.length+' guards, expand + undo')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
