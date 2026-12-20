// Runs only against the local packaged app, with a clean browser profile.
const {chromium}=require('playwright');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const fs=require('node:fs');
async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'msedge':undefined),headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 const errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 page.setDefaultTimeout(6000);
 const click=sel=>page.locator(sel).first().click(), press=k=>page.keyboard.press(k);
 try{
  await page.goto(pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../../TraceGarden.html'))).href);
  const read=expr=>page.evaluate(expr);
  assert.equal(await read(()=>Engine.available),true);
  assert.deepEqual(await read(()=>[project.parts.length,project.wires.length,analysis.nets.length,analysis.ok,EXAMPLES.length]),[6,7,5,true,124]);
  console.log('offline startup OK');
  await click('#run');assert.match(await page.locator('#details').innerText(),/4.977 mA/);
  await click('[data-part=R1]');
  await page.fill('[data-field=value]','1 kΩ');await press('Enter');
  assert.equal(await read(()=>project.parts.find(p=>p.id==='R1').value),1000);
  assert.ok(await read(()=>analysis.readings.D1.current<.0011));
  await click('[data-do=undo]');assert.ok(await read(()=>analysis.readings.D1.current>.0049));
  await click('[data-do=redo]');assert.ok(await read(()=>analysis.readings.D1.current<.0011));
  await click('#run');await click('[data-view=sch]');await click('[data-view=pcb]');await click('[data-do=route]');
  assert.deepEqual(await read(()=>problems),[]);
  await click('[data-view=code]');await click('[data-do=programs]');
  assert.equal(await page.locator('#programs option').count(),50);
  await click('[data-do=useProgram]');assert.ok((await page.inputValue('#editor')).includes('setup'));
  await page.fill('#editor','void setup() {}\nvoid loop() {}');
  await click('[data-view=bb]');
  const download=async (kind)=>{
   if(kind!=='save')await click('[data-do=export]');
   const done=page.waitForEvent('download');
   await click((kind==='save'?'header ':'dialog ')+'[data-do='+kind+']');
   const event=await done;
   const data=fs.readFileSync(await event.path());
   assert.ok(data.length>5);
   console.log('export',event.suggestedFilename(),data.length);
   return data
  };
  const saved=await download('save');
  for(const k of ['svg','png','net','cir','csv','ino','fab','fzz'])await download(k);
  await click('[data-part=D1]');await download('fzpz');
  await click('#file');await click('[data-do=blank]');
  assert.equal(await read(()=>project.parts.length),0);
  await click('[data-add="0"]');await click('[data-add="1"]');
  assert.equal(await read(()=>project.parts.length),2);
  await click('[data-pin="R1:1"]');await click('[data-pin="D1:0"]');
  assert.equal(await read(()=>project.wires.length),1);
  await click('[data-view=sch]');assert.equal(await page.locator('.wirehit').count(),1);
  const r=await page.locator('[data-part=R1]').first().boundingBox();
  const x=r.x+r.width/2,y=r.y+r.height/2;
  const before=await read(()=>project.parts[0].sch.x);
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-42,y+48,{steps:5});await page.mouse.up();
  assert.notEqual(await read(()=>project.parts[0].sch.x),before);
  await click('[data-do=rotate]');assert.equal(await read(()=>project.parts[0].sch.r),90);
  await click('[data-do=trash]');assert.equal(await read(()=>project.wires.length),0);
  await page.setInputFiles('#pick',{name:'test.tgarden',mimeType:'application/json',buffer:saved});
  await page.waitForFunction(()=>project.parts.length===6);
  assert.deepEqual(await read(()=>project),JSON.parse(saved));
  await page.reload();assert.deepEqual(await read(()=>project),JSON.parse(saved));
  console.log('drag, connect, rotation, deletion, undo, redo, save, import and autosave OK');
  await click('#file');await click('#popup [data-do=examples]');await page.fill('#findDemo','Button.fzz');await click('[data-demo]');
  await page.waitForFunction(()=>project.original);
  await click('dialog [data-do=close]');
  assert.ok((await download('original')).equals(fs.readFileSync(path.join(__dirname,'../data/sketches/core/Button.fzz'))));
  console.log('original Button.fzz roundtrip identical');
  await page.setViewportSize({width:390,height:844});await click('#inspectToggle');await click('[data-do=inspectClose]');await click('#partsToggle');
  await page.fill('#query','arduino uno');assert.ok(await page.locator('.tile').count()>0);
  await click('[data-do=bins]');assert.equal(await page.locator('[data-bin]').count(),28);
  await click('[data-bin="0"]');await page.waitForFunction(()=>currentBin?.parts.length===152);
  assert.equal(await page.locator('#categories .active').textContent(),'分组');
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log('mobile inspector, library search and offline checks OK');
 }catch(e){console.error('errors:',errors,await page.locator('dialog').innerText().catch(()=>''));throw e}
 finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
