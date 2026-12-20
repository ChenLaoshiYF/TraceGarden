// Run with e.g. node tests/compat-bin.cjs path/to/fritzing-parts/bins
const {chromium}=require('playwright');
const path=require('node:path'), fs=require('node:fs');
const root=path.join(__dirname,'..');
async function run() {
  const browser=await chromium.launch({headless:true,
    channel:process.env.BROWSER_CHANNEL || (process.platform==='win32'?'msedge':undefined)});
  try {
    const page=await browser.newPage();
    await page.route('**/*',route=>route.abort());
    await page.evaluate(data=>{
      const records=new Map();
      for(const p of data) if(!records.has(p.moduleId)) records.set(p.moduleId,p);
      window.lookupPart=id=>records.get(id);
    },require('../data/parts.json'));
    await page.addScriptTag({path:path.join(root,'web/compat.js')});
    await page.evaluate(async()=>{
      const bin='<module><title>Lab &amp; Test</title><instances>'+
        ['__spacer__','ResistorModuleID','TG','Empty','Missing'].map(id=>
          '<instance modelIndex="3" moduleIdRef="'+id+'"><views/></instance>').join('')+'</instances></module>';
      const pack=Fritzing.zip({'lab.fzb':bin,'part.test.fzp':
        '<module moduleId="TG"><title>Custom</title><connectors><connector id="c" name="SIG"/></connectors></module>',
        'part.empty.fzp':'<module moduleId="Empty"><connectors/></module>'});
      const result=await Fritzing.bin(new File([pack],'lab.fzbz'));
      if(result.name!=='Lab & Test' || result.missing!==2 || result.parts.length!==2 ||
        result.parts[0].type!=='resistor' || result.parts[1].pins[0]!=='SIG') throw Error('mixed bin failed');
      const bad=Fritzing.zip({'a.fzb':bin,'b.fzb':bin});
      if(await Fritzing.bin(new File([bad],'bad.fzbz')).then(()=>true,()=>false)) throw Error('ambiguous bin accepted');
    });
    console.log('2 bin checks passed');
    for(const arg of process.argv.slice(2)) {
      const paths=fs.statSync(arg).isDirectory()
        ? fs.readdirSync(arg,{recursive:true}).filter(f=>/\.fzbz?$/i.test(f)).map(f=>path.join(arg,f)) : [arg];
      for(const f of paths) {
        const result=await page.evaluate(async ([name,data])=>{
          const {name:title,parts,missing}=await Fritzing.bin(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name));
          if(parts.some(p=>!p.pins.length || p.pins.length!==p.connectorIds.length)) throw Error('empty part');
          if(name==='core.fzb' && (title!=='Core Parts'||parts[0]?.moduleId!=='ResistorModuleID'||parts.length+missing!==179))
            throw Error('unexpected core contents');
          return [title,parts.length,missing];
        },[path.basename(f),fs.readFileSync(f).toString('base64')]);
        console.log(f,JSON.stringify(result));
      }
    }
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1});
