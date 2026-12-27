// External samples are optional arguments. No network is needed.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const scripts=path.resolve(__dirname,'../web');
async function run(){
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'msedge':undefined),headless:true});
 try{
  const page=await b.newPage();
  await require('./release-kernel.cjs')(page)
  await page.route('**/*',r=>r.abort());
  await page.evaluate(()=>window.PARTS=[]);
  for(const file of ['meter','art','model','leadfit','nucleo40','controllers','board-art40','benches','layout','spiceblocks','formats','fab'])await page.addScriptTag({path:path.join(scripts,file+'.js')});
  const result=await page.evaluate(async()=>{
   let assertions=0;
   const check=(b,t)=>{if(!b)throw Error(t);assertions++};
   const read=async(s,ext)=>Formats.read(new File([s],'fixture.'+ext));
   const bad=async(s,ext)=>{try{await read(s,ext);return false}catch{return true}};
   const counts=q=>[q.parts.length,q.wires.length,q.eda?.tracks.length||0];
   const raw='(kicad_pcb (version 20221018) (net 1 "GND") (gr_rect (start 0 0) (end 20 20) (layer "Edge.Cuts")) '+
    '(footprint "Demo:Part" (layer "F.Cu") (at 10 10 90) (property "Reference" "R1") (property "Value" "1k") '+
    '(pad "1" thru_hole circle (at 2 0 90) (size 1 1) (drill .5) (layers "*.Cu") (net 1 "GND")) '+
    '(pad "2" smd roundrect (at -2 0 90) (size .9 1.9) (layers "B.Cu"))) '+
    '(footprint "P" (at 12 8) (fp_text reference "J1") (pad "1" smd rect (at 0 0) (size 1 1) (layers "B.Cu") (net 1 "GND"))) '+
    '(segment (start 10 8) (end 12 8) (width .4) (layer "B.Cu") (net 1)) (via (at 10 8) (size 1) (drill .4) (net 1)))';
   const r=await read(raw,'kicad_pcb'),q=r.project;
   validate(q);Formats.validate(q);
   check(counts(q).join()==='2,1,1','KiCad counts');
   check(Formats.pristine(q,'pcb')&&!Formats.pristine(q,'sch'),'view aware overlay');
   check(Math.abs(Formats.pins(q.parts[0],'pcb')[0].y*.254+2)<1e-5,'KiCad rotation');
   check(Math.abs(q.board.w*.254-20)<1e-5&&q.eda.vias.length===1,'size & vias');
   check(q.parts[0].value===1000,'metric values');
   const p=q.parts[0];
   check(p.eda.pads[1].shape==='roundrect'&&p.eda.pads[1].layer===1,'shape and layer');
   check(Formats.underlay(q,'pcb').includes('#5288e7'),'back copper layer');
   check(Formats.partSVG(p,'pcb',false,false).includes('data-pin="R1:0"'),'pad bindings');
   const copy=structuredClone(q);copy.parts[0].pcb.x+=1;
   check(!Formats.pristine(copy,'pcb'),'movement hides raw copper');
   copy.parts[0].eda.pads[0].x='" onload="alert(1)';
   let refused=false;try{Formats.validate(copy)}catch{refused=true}
   check(refused,'bad geometry rejected');
   const second=await read(await Formats.write(q,'kicad_pcb'),'kicad_pcb');
   check(counts(second.project).join()==='2,1,1'&&second.project.eda.vias.length===1,'PCB roundtrip');
   const brd='<eagle><drawing><board><libraries><library name="L"><packages><package name="P"><pad name="1" x="1" y="2" drill="1"/></package></packages></library></libraries>'+
     '<elements><element name="U1" library="L" package="P" x="1" y="3" rot="R90"/><element name="U2" library="L" package="P" x="4" y="5"/></elements>'+
     '<signals><signal name="N"><contactref element="U1" pad="1"/><contactref element="U2" pad="1"/></signal></signals></board></drawing></eagle>';
   const eagle=(await read('<!DOCTYPE eagle SYSTEM "eagle.dtd">'+brd,'brd')).project;
   check(eagle.wires.length===1&&Math.abs(eagle.parts[0].eda.pads[0].x*.254+2)<1e-5,'EAGLE contacts and rotation');
   check(await bad('<!DOCTYPE foo SYSTEM "http://example.org/evil">'+brd,'brd'),'DTD rejected');
   check(await bad('(kicad_pcb (footprint "bad")','kicad_pcb'),'bad sexpr');
   const sp=(await read('* divider\nVcc VDD 0 DC 5\nR1 VDD N1 1K\nR2 N1 0 1MEG\nC1 N1 0 22u\n.end','cir')).project;
   check(sp.parts.length===5&&sp.parts[2].value===1000000&&sp.wires.length===6,'SPICE');
   check((await read('Version 4\nSHEET 1 800 680\nSYMBOL voltage 0 0 R0\nSYMATTR InstName V1\nSYMATTR Value 5\nSYMBOL res 96 0 R0\nSYMATTR InstName R1\nSYMATTR Value 1k\nWIRE 16 16 112 16\nWIRE 16 96 112 96\nFLAG 16 96 0','asc')).project.wires.length===2,'LTspice');
   const easy={head:{docType:'3'},shape:['LIB~10~10~~0#@$TEXT~P~10~10~1~0~~3~~8~R1#@$PAD~RECT~8~10~2~2~1~VCC~1~0~~0#@$PAD~OVAL~12~10~2~2~1~OUT~2~0~~0','TRACK~1~1~VCC~8 10 10 12 15 12','PAD~OVAL~15~12~1~1~2~VCC~1~0~~0']};
   check(counts((await read(JSON.stringify(easy),'json')).project).join()==='2,1,2','EasyEDA PCB');
   const easyS={head:{docType:'1'},shape:['LIB~10~10#@$P~show~0~1~1~1^^1~1','LIB~20~20#@$P~show~0~1~2~1^^2~1','W~1 1 2 1']};
   check(counts((await read(JSON.stringify(easyS),'json')).project).join()==='2,1,1','EasyEDA SCH');
   const sch='(kicad_sch (lib_symbols (symbol "L:T" (symbol "T_1_1" (pin passive line (at 0 0 0) (length 1) (name "~") (number "1"))))) '+
   '(symbol (lib_id "L:T") (at 0 0) (property "Reference" "U1"))(symbol (lib_id "L:T") (at 2 2) (property "Reference" "U2"))'+
   '(wire (pts (xy 0 0)(xy 4 0)))(wire (pts(xy 2 2)(xy 2 0))))';
   check((await read(sch,'kicad_sch')).project.wires.length===1,'T junction');
   const flg=sch.split('(wire')[0].replace('(symbol "L:T"','(symbol "L:T" (power)').replaceAll('(property "Reference"','(property "Value" "PWR_FLAG")(property "Reference"')+')';
   check((await read(flg,'kicad_sch')).project.wires.length===0,'PWR_FLAG isolation');
   const floating=raw.replaceAll('(net 1 "GND")','(net 0)');
   check((await read(floating,'kicad_pcb')).project.wires.length===0,'unconnected PCB pads stay open');
   const layer='%FSLAX46Y46*%\n%MOMM*%\n%ADD10C,1.6*%\nG01*D10*X0Y0D03*X1000000Y0D01*G75*G03X2000000Y1000000I0J1000000D01*M02*';
   const board=(await read(layer,'gbl')).project;
   check(board.eda.images.length===3&&board.eda.images[1].ink==='back','Gerber draw and flash');
   check(Formats.underlay(board,'pcb').includes('<polyline')&&board.eda.images[2].points.length>5,'Gerber arc');
   const drl=(await read('M48\nMETRIC\nT01C0.800\n%\nG90\nT01\nX3.000Y2.000\nX1.200\nM30','drl')).project;
   check(drl.eda.images.length===2&&Math.abs(drl.eda.images[1].w*.254-.8)<1e-6,'Excellon drill');
   check(await bad('%FSLAX24Y24*%%MOIN*%%AMX*1*%M02*','gbr'),'macros rejected');
   window.Fritzing={zip:files=>files};
   const files=await Fab.write(demo(),pinPositions(demo(),'pcb'));
   for(const ext of ['GTL','GBL','GKO','DRL']){
    const prev=(await read(files['preview.'+ext],ext)).project;
    check(prev.eda.images.length>0&&!prev.parts.length,'read back '+ext);
   }
   const exports={};
   for(const ext of ['kicad_pcb','kicad_sch','net']){
    const blob=await Formats.write(demo(),ext);exports[ext]=await blob.text();
    const back=await read(blob,ext);validate(back.project);
    check(back.project.parts.length===6&&back.project.wires.length===7,'roundtrip demo '+ext);
   }
   return {assertions,exports}
  });
  console.log(result.assertions+' format assertions passed');
  if(process.env.FORMAT_TEST_OUT)for(const [k,v] of Object.entries(result.exports))fs.writeFileSync(path.join(process.env.FORMAT_TEST_OUT,'generated.'+k),v);
  for(const src of process.argv.slice(2)){
   const result=await page.evaluate(async([name,data])=>{
    const {project:q,view,warnings}=await Formats.read(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name));
    validate(q);Formats.validate(q);
    const svg=Formats.underlay(q,view)+q.parts.map(p=>Formats.partSVG(p,view,true,false)).filter(Boolean).join('');
    if(/NaN|Infinity|undefined/.test(svg))throw Error('invalid SVG data');
    const ext=view==='pcb'?'kicad_pcb':'kicad_sch';
    const blob=await Formats.write(q,ext);
    const out=await Formats.read(new File([blob],'roundtrip.'+ext));validate(out.project);
    const topology=project=>{
     const groups=new Map();
     const root=key=>{while(groups.has(key))key=groups.get(key);return key};
     for(const w of project.wires)if(root(w.a)!==root(w.b))groups.set(root(w.b),root(w.a));
     const rows=new Map();
     for(const p of project.parts)p.pins.forEach((_,i)=>{
      const k=p.id+':'+i,r=root(k);if(!rows.has(r))rows.set(r,[]);rows.get(r).push(k);
     });
     return JSON.stringify(Array.from(rows.values(),r=>r.sort().join(',')).sort())
    };
    if(topology(q)!==topology(out.project))throw Error('net topology changed');
    return {view,parts:q.parts.length,pins:q.parts.reduce((n,p)=>n+p.pins.length,0),wires:q.wires.length,tracks:q.eda.tracks.length,vias:q.eda.vias.length,svg:svg.length,roundtrip:[out.project.parts.length,out.project.wires.length],warnings};
   },[path.basename(src),fs.readFileSync(src).toString('base64')]);
   console.log(path.basename(src),JSON.stringify(result));
  }
 }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
