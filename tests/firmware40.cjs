// Real UI events against a deterministic test bridge. No serial port access.
const {chromium}=require('playwright'),{spawnSync}=require('node:child_process')
const {pathToFileURL}=require('node:url')
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
function entries(data){
 const z=spawnSync(process.env.PYTHON||'python',['-c',[
  'import io,json,sys,zipfile','z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))',
  'assert z.testzip() is None','print(json.dumps({v:z.read(v).decode("utf8") for v in z.namelist()}))'
 ].join('\n')],{input:Buffer.from(data,'base64')})
 assert.equal(z.status,0,z.stderr.toString())
 return JSON.parse(z.stdout.toString())
}
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 const url=pathToFileURL(path.resolve(process.argv[2]||path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html'))).href
 try{
 const p=await b.newPage({viewport:{width:1390,height:810}})
 const err=[]
 p.setDefaultNavigationTimeout(45000);p.setDefaultTimeout(4800);p.on('pageerror',e=>err.push(e.message))
 await p.addInitScript(()=>{
  window.calls=[]
  window.traceFiles={save:async(name,blob)=>{
   const u=new Uint8Array(await blob.arrayBuffer())
   window.testZip={name,data:btoa(String.fromCharCode(...u))}
  }}
  window.traceBench={request:async(op,args,log)=>{
   window.calls.push({op,args})
   switch(op){
    case 'ports':return {ports:[{name:'COM7',identity:'USB-A',title:'USB Dev'},{name:'STLINK',identity:'ST-A',title:'ST-LINK'},{name:'COM8',identity:'',title:'No identity'}]}
    case 'compile':log('building');return {ok:true,proof:'a'.repeat(64),log:'test build'}
    case 'binary':return {files:[{name:'firmware.bin',bytes:btoa('firmware bytes')}]}
    case 'serial-open':case 'serial-close':return {}
    case 'serial-read':return {text:'<img src=x>uart\n'}
    default:throw Error('Unexpected operation '+op)
   }
  }}
 })
 const click=s=>p.locator(s).click(),choose=(s,value)=>p.locator(s).selectOption(value)
 const disabled=s=>p.locator(s).isDisabled()
 const fw=async()=>{await p.keyboard.press('Control+Shift+B');await p.locator('#fwBoard40:enabled').waitFor()}
 const back=()=>click('#fwEdit40')
 const downloads=async()=>{await p.waitForFunction(()=>!!window.testZip);const item=await p.evaluate(()=>{const d=testZip;delete window.testZip;return d});return entries(item.data)}
 await p.goto(url);await p.evaluate(()=>Engine.ready)
 await click('#kits40 [data-do=stm40]')
 await click('#catalog [data-add][title^="STM32F103C8T6"]')
 if(await p.locator('#deck40').isVisible())await click('#deck40')
 await click('#kits40 [data-do=esp40]')
 await click('#catalog [data-add][title^="ESP32-S3-DevKitC-1"]')
 await click('.partDev40 [data-do=code40]')
 const names=await p.evaluate(()=>project.parts.filter(p=>Controllers.kit(p)).map(p=>p.id))
 assert.equal(names.length,2)
 const [stm,esp]=names
 const editor=p.locator('#editor')
 assert.equal(await p.locator('#scope40').inputValue(),esp)
 await click('[data-do=heartbeat40]')
 const source=await editor.inputValue()
 assert.match(source,/Serial.begin\(115200\)/)
 const targets=await p.evaluate(()=>[...Code40.byId.values()].map(t=>[t.id,Code40.plan(t)]))
 assert.ok(targets.length>=40)
 const native=fs.readFileSync(path.resolve(__dirname,'../native/firmware/targets.tsv'),'utf8').trim().split(/\r?\n/).map(l=>l.split('\t'))
 assert.deepEqual(native.map(a=>a[0]),targets.map(a=>a[0]))
 for(const [id,platform,protocol] of native){
  const plan=targets.find(a=>a[0]===id)[1]
  assert.match(plan,/^framework = arduino$/m)
  for(const v of [id,platform,protocol])assert.ok(plan.includes(' = '+v+'\n'))
 }
 await fw()
 assert.equal(await p.inputValue('#fwBoard40'),'esp32-s3-devkitc-1')
 assert.equal(await p.locator('#fwBoard40 option').count(),2)
 assert.equal(await disabled('#fwUpload40'),true)
 await click('#fwZip40')
 const a=await downloads()
 assert.equal(a['src/main.ino'],source)
 assert.equal(a['platformio.ini'],targets.find(t=>t[0]==='esp32-s3-devkitc-1')[1])
 assert.doesNotMatch(JSON.stringify(a),/USB-A|COM7|ST-A/)
 await click('#fwBuild40')
 await choose('#fwPort40','COM8')
 assert.equal(await disabled('#fwUpload40'),true)
 await choose('#fwPort40','COM7')
 assert.equal(await disabled('#fwUpload40'),false)
 await click('#fwBinary40')
 assert.equal((await downloads())['firmware.bin'],'firmware bytes')
 await click('#fwScan40')
 assert.equal(await p.inputValue('#fwPort40'),'')
 assert.equal(await disabled('#fwUpload40'),true)
 await choose('#fwPort40','COM7')
 await click('[data-tab40=serial]');await click('#fwConnect40')
 await p.waitForFunction(()=>document.getElementById('log40').textContent.includes('uart'))
 assert.equal(await p.locator('#log40 img').count(),0)
 assert.equal(await disabled('#fwUpload40'),true)
 await back()
 await p.waitForFunction(()=>calls.some(c=>c.op==='serial-close'))
 await editor.fill(source+'// changed\n');await fw()
 await choose('#fwPort40','COM7')
 assert.ok(await disabled('#fwUpload40')&&await disabled('#fwBinary40'))
 await back()
 await choose('#scope40',stm)
 const other='#include <Arduino.h>\nvoid setup() {}\nvoid loop() {}\n'
 await editor.fill(other);await editor.press('End');await editor.press('Tab')
 assert.ok((await editor.inputValue()).endsWith('  '))
 await editor.fill(other)
 await fw()
 assert.equal(await p.inputValue('#fwBoard40'),'bluepill_f103c8')
 assert.equal(await p.locator('#fwPort40 option[value^=COM]').count(),0)
 await choose('#fwPort40','STLINK')
 assert.ok(await disabled('#fwUpload40'))
 await click('#fwBuild40')
 assert.equal(await disabled('#fwUpload40'),false)
 await back()
 await choose('#scope40','')
 await editor.fill('// main')
 const round=await p.evaluate(()=>{
  const data=JSON.stringify(project)
  replace(JSON.parse(data))
  return {data,code:project.code,sketch:project.parts.filter(p=>p.sketch40).map(p=>p.sketch40)}
 })
 assert.equal(round.code,'// main')
 assert.deepEqual(round.sketch,[other,source+'// changed\n'])
 assert.doesNotMatch(round.data,/USB-A|ST-A|COM7|a{64}/)
 assert.equal(await p.evaluate(()=>calls.filter(c=>c.op==='upload').length),0)
 await p.evaluate(()=>{delete window.traceBench})
 await fw();await choose('#fwBoard40','uno')
 assert.ok(await disabled('#fwBuild40')&&await disabled('#fwUpload40'))
 await click('#fwZip40')
 assert.equal((await downloads())['src/main.ino'],'// main')
 assert.deepEqual(err,[])
 console.log('OK',targets.length,'profiles · 3 scopes · 3 ZIPs · port/board/edit guards · serial close · 0 writes')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
