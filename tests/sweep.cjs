// Run against a packaged, local editor. No network access or user profile is needed.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

async function test() {
  const browser = await chromium.launch({
    channel:process.env.BROWSER_CHANNEL || (process.platform==='win32'?'msedge':undefined),headless:true
  });
  try {
    const errors=[];
    const page = await browser.newPage({viewport:{width:1400,height:950},acceptDownloads:true});
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(6000);
    await page.goto(pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../../TraceGarden.html'))).href);
    const open = async () => {
      await page.evaluate(()=>Sweep.open(project,'D1'));
      await page.waitForSelector('#sw-export:enabled');
    };
    const text = id=>page.locator('#sw-'+id).innerText();
    const snapshot = ()=>page.evaluate(()=>JSON.stringify(project));
    const before = await snapshot();
    await open();
    assert.match(await text('x'),/R1.*Ω/);
    assert.match(await text('y'),/D1.*mA/);
    assert.match(await text('xvalue'),/220 Ω/);
    assert.match(await text('yvalue'),/4\.977/);
    if (process.env.SWEEP_SHOTS) await page.locator('#modal').screenshot({path:process.env.SWEEP_SHOTS+'desktop.png'});
    await page.locator('#sw-index').press('End');
    assert.match(await text('xvalue'),/550 Ω/);
    await page.locator('#sw-index').press('Home');
    assert.match(await text('xvalue'),/55 Ω/);
    const download = page.waitForEvent('download');
    await page.click('#sw-export');
    const file = await download;
    const rows = readFileSync(await file.path(),'utf8').trim().split(/\r?\n/);
    assert.equal(rows.length,32);
    assert.match(rows[0],/R1.*Ω.*D1.*mA/);
    assert.ok(Math.abs(Number(rows[11].split(',')[1])-4.97734074)<1e-7);
    await page.selectOption('#sw-unit','1000');
    assert.equal(await page.inputValue('#sw-min'),'0.055');
    await page.fill('#sw-max','0.001');
    await page.click('#sw-run');
    assert.match(await text('status'),/终点/);
    assert.equal(await page.isDisabled('#sw-export'),true);
    await page.selectOption('#sw-source','0');
    await page.selectOption('#sw-kind','voltage');
    await page.selectOption('#sw-count','101');
    await page.waitForSelector('#sw-export:enabled');
    assert.match(await text('x'),/BT1.*V/);
    assert.match(await text('y'),/D1.*电压/);
    await page.setViewportSize({width:360,height:750});
    await page.keyboard.press('Escape');
    await open();
    assert.ok(await page.evaluate(()=>document.querySelector('#content').scrollWidth <=
      document.querySelector('#content').clientWidth+1));
    if (process.env.SWEEP_SHOTS) await page.locator('#modal').screenshot({path:process.env.SWEEP_SHOTS+'mobile.png'});
    const box=await page.locator('#sw-plot').boundingBox();
    await page.mouse.click(box.x+box.width-2,box.y+box.height/2);
    assert.match(await text('xvalue'),/550 Ω/);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>Sweep.open(blank(),''));
    assert.match(await page.locator('#content').innerText(),/电源/);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{
      const circuit=demo();
      circuit.parts.find(p=>p.id==='D1').name='<img src=x onerror="alert(1)">';
      circuit.wires.push({id:'w999',a:'BT1:0',b:'BT1:1'});
      Sweep.open(circuit,'D1');
    });
    assert.match(await text('status'),/短接/);
    assert.equal(await page.locator('#tg-sweep img').count(),0);
    assert.equal(await snapshot(),before);
    assert.deepEqual(errors,[]);
    console.log('PASS DC sweep, nominal values, slider, CSV, unit conversion, errors, mobile layout and intact project');
  } finally { await browser.close(); }
}
test().catch(error=>{console.error(error);process.exitCode=1;});
