// Optional file arguments are upstream .fzz samples. Runtime code has no npm dependencies.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname,'..');

async function run() {
  const channel = process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined);
  const browser = await chromium.launch({headless:true, channel});
  try {
    const page = await browser.newPage();
    await require('./release-kernel.cjs')(page)
  await page.route('**/*', route => route.abort());
    await page.evaluate(parts => { window.PARTS = parts; }, require('../data/parts.json'));
    for (const script of ['meter','art','model','leadfit','nucleo40','controllers','board-art40','benches','compat']) {
      await page.addScriptTag({path:path.join(root,'web',script+'.js')});
    }
    const checked = await page.evaluate(async () => {
      const results = [];
      function check(test, label) {
        if (!test) throw new Error(label);
        results.push(label);
      }
      async function rejected(blob) {
        try { await Fritzing.read(blob); return false; }
        catch { return true; }
      }
      const {read,write,part,zip} = Fritzing;
      const xml = '<module moduleId="TG_test"><title>V &amp; N</title><connectors>' +
        '<connector id="K" name="K"/><connector id="A" name="A"/></connectors></module>';
      const partFile = new File([xml], 'test.fzp');
      const compressed = new File([zip({'part.test.fzp':xml,'svg.icon.test.svg':'<svg/>'})], 'test.fzpz');
      check((await part(partFile)).pins.join() === 'K,A', 'plain .fzp');
      check((await part(compressed)).name === 'V & N', '.fzpz with SVG ignored');
      const symbol = {...template('custom','Ex <A>', ['A','B','C'],2.2,'#123abc'), id:'U2',
        connectorIds:['A','B','C'], buses:[['A','B']]};
      const p = await part(new File([Fritzing.writePart(symbol)],'part.fzpz'));
      check(p.name===symbol.name && p.value===2.2 && p.color===symbol.color && p.pins.join()==='A,B,C',
        'single part export / import');
      check(p.buses.length === 1 && p.buses[0].join()==='connector0,connector1','internal bus round trip');
      const led = await part(new File([Fritzing.writePart({...template('led'),id:'D5'})],'led.fzpz'));
      check(led.type==='led' && led.value===2 && led.pins[0]==='A 正极','LED polarity');
      const node = (idx, id, peer, pin) => '<instance modelIndex="'+idx+'" moduleIdRef="ResistorModuleID">' +
        '<property name="resistance" value="4.7kΩ"/><title>'+id+'</title><views><breadboardView>' +
        '<geometry x="5" y="5"/><connectors><connector connectorId="connector0"><connects><connect modelIndex="' +
        peer+'" connectorId="'+pin+'"/></connects></connector></connectors></breadboardView></views></instance>';
      const sketch = '<module><instances>' + node(1,'R1',3,'pin1A') + node(2,'R2',3,'pin1D') +
        '<instance moduleIdRef="0152b316-ca6e-11ee-a6fa-8be78db221f8BreadboardModuleID" modelIndex="3"><views/></instance>' +
        '<instance moduleIdRef="Mystery" modelIndex="4"><views><pcbView><connectors>' +
        '<connector connectorId="K9"><connects><connect modelIndex="2" connectorId="connector1"/></connects></connector>' +
        '</connectors></pcbView></views></instance></instances></module>';
      const {project:bread} = await read(new File([sketch], 'net.fz'));
      validate(bread);
      check(bread.parts[0].value === 4700, 'SI prefixes');
      check(bread.wires.some(w => w.a==='R1:0' && w.b==='R2:0'), 'shared breadboard bus');
      check(bread.parts.length===3 && bread.parts[2].pins[0]==='K9' && bread.wires.length===2, 'unknown connector');
      const strip = cuts => '<module><instances>'+node(1,'R1',3,'connector0')+node(2,'R2',3,'connector1')+
        '<instance modelIndex="3" moduleIdRef="2.1Stripboard2ModuleID"><property name="buses" value="'+cuts+
        '"/><views/></instance></instances></module>';
      const intact = await read(new File([strip('0.0v')],'intact.fz'));
      const cut = await read(new File([strip('0.0h')],'cut.fz'));
      check(intact.project.wires.length===1 && cut.project.wires.length===0, 'stripboard horizontal cuts');
      const old = '<module><instances><instance modelIndex="0" moduleIdRef="old1"><views/></instance>'+
        '<instance modelIndex="0" moduleIdRef="old2"><views/></instance>'+node(1,'R1',2,'connector0')+
        node(2,'R2',1,'connector0')+'</instances></module>';
      const legacy = await read(new File([zip({'part.fz':old,'code.ino':new Uint8Array([102,252,114])})],'old.fzz'));
      check(legacy.project.parts.length===2 && legacy.project.code==='für', 'legacy encoding and placeholders');
      const dtd = new File(['<!DOCTYPE module><module><instances/></module>'], 'invalid.fz');
      check(await rejected(dtd), 'blocked DTD');
      const original = new Uint8Array(await zip({'net.fz':sketch}).arrayBuffer());
      original[40] ^= 1;
      check(await rejected(new File([original],'crc.fzz')), 'CRC mismatch');
      check(await rejected(new File([original.slice(0,50)],'short.fzz')), 'truncated ZIP');
      for (let scenario=1; scenario<=3; scenario++) {
        const q = demo(scenario);
        q.name = '甲 & 乙 <"'+scenario+'">';
        q.wires[0].layer = 1;
        if (scenario===1) {
          q.parts.push({...template('note','abc <tag> & data'), id:'T1',bb:pos(2,3),sch:pos(5,6),pcb:pos(8,9)});
        }
        const out = await write(q);
        const {project:p} = await read(new File([out],'demo.fzz'));
        validate(p);
        check(p.name===q.name && q.code===p.code, 'title and code '+scenario);
        check(p.parts.length===q.parts.length && p.wires.length===q.wires.length,'counts '+scenario);
        check(p.parts.every(item => {
          const src = q.parts.find(k=>k.id===item.id);
          return item.type===src.type && item.name===src.name && item.value===src.value &&
            item.pins.join()===src.pins.join() && ['bb','pcb','sch'].every(v=>
              ['x','y','r'].every(k=>item[v][k]===src[v][k]));
        }),'component fields and rotations '+scenario);
        check(q.wires.every(w=>{
          const edge = p.wires.find(e=>(e.a===w.a && e.b===w.b)||(e.a===w.b && e.b===w.a));
          return edge && edge.layer===w.layer && edge.color===w.color && ['bb','sch','pcb'].every(v=>{
            const points = edge.a===w.a ? edge[v] : [...edge[v]].reverse();
            return JSON.stringify(points)===JSON.stringify(w[v]);
          });
        }),'logical nets, copper sides and bend points '+scenario);
        check(Object.keys(q.board).every(k=>p.board[k]===q.board[k]),'board '+scenario);
      }
      return results;
    });
    console.log(checked.length+' compatibility checks passed');
    let files = 0, failures = 0;
    for (const arg of process.argv.slice(2)) {
      for (const file of fs.statSync(arg).isDirectory()
        ? fs.readdirSync(arg,{recursive:true}).filter(f=>/\.fzz$/i.test(f)).map(f=>path.join(arg,f)) : [arg]) {
        try {
          const result = await page.evaluate(async ([name, data]) => {
            const file = new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name);
            const {project:p,warnings} = await Fritzing.read(file);
            validate(p);
            if (name==='Button.fzz' && (!p.parts.some(d=>d.value===10000) || !p.code.includes('setup'))) {
              throw new Error('Unexpected Button example contents');
            }
            return {parts:p.parts.length,wires:p.wires.length,code:p.code.length,warnings};
          }, [path.basename(file),fs.readFileSync(file).toString('base64')]);
          console.log(file,JSON.stringify(result));
          files++;
        } catch (error) {
          failures++;
          console.log('FAILED',file,String(error).split('\n')[0]);
        }
      }
    }
    if (files) console.log(files+' sample files parsed and validated');
    if (failures) throw new Error(failures+' sample file(s) failed to import');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode=1; });
