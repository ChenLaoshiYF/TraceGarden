const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 try{
  const p=await b.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(pathToFileURL(path.join(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href);
  const report=await p.evaluate(async()=>{
   const checks=[];
   const original=JSON.stringify(project);
   await act('lab');await act('optimize');
   if(!proposal||JSON.stringify(project)!==original)throw Error('proposal mutated project');
   checks.push('optimizer');$('#modal').close();
   const c=document.createElement('canvas');c.width=c.height=64;
   const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,64,64);g.fillStyle='#000';
   for(const x of [23,38])g.fillRect(x,6,4,52);g.fillRect(0,30,23,4);g.fillRect(42,30,22,4);
   const image=await new Promise(r=>c.toBlob(r));
   await importFile(new File([image],'symbol.png',{type:'image/png'}));
   if(!$('#tracePaper14'))throw Error('missing paper workflow');
   const kind=$('#candidate8 button').dataset.do;if(kind!=='glyph-capacitor')throw Error(kind);
   checks.push(kind);$('#modal').close();
   for(const fmt of ['kicad_pcb','kicad_sch','net']){
    const f=await Formats.write(demo(),fmt);
    await importFile(new File([f],'circuit.'+fmt));
    if(project.parts.length<6||!project.original)throw Error(fmt);
    $('#modal').close();draw();validate(JSON.parse(JSON.stringify(project)));checks.push(fmt)
   }
   return checks
  });
  assert.deepEqual(errors,[]);console.log(report)
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
