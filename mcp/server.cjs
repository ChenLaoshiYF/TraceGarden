'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
const c=vm.createContext({PARTS:[],atob,console,structuredClone});
c.window=c;
for(const k of ['art','model','layout','weights','lab'])vm.runInContext(fs.readFileSync(path.join(root,'web',k+'.js'),'utf8'),c);
const page=fs.readFileSync(path.join(root,'harmony/entry/src/main/resources/rawfile/index.html'),'utf8');
c.CORE_WASM=page.match(/const CORE_WASM='([a-zA-Z0-9+/=]+)'/)[1];
vm.runInContext(fs.readFileSync(path.join(root,'web/engine.js'),'utf8'),c);
if(!c.Engine.available)throw Error('WASM unavailable');
vm.runInContext(fs.readFileSync(path.join(root,'web/engineering.js'),'utf8')+';globalThis.reports=Engineering',c)
const defs=[
 ['inspect_circuit','计算直流工作点、网表和布局问题'],
 ['optimize_diagram','比较原理图排布，返回建议与坐标，不写文件'],
 ['route_board','生成两层板候选布线，不写文件'],
 ['classify_symbol','识别横向单符号。输入 16x16 按行排列的灰度，墨迹为 1，背景为 0']
].map(([name,description],i)=>({name,description,inputSchema:{type:'object',additionalProperties:false,properties:i===3?{pixels:{type:'array',minItems:256,maxItems:256,items:{type:'number',minimum:0,maximum:1}}}:{project:{type:'object',description:'TraceGarden project JSON'}},required:[i===3?'pixels':'project']},annotations:{readOnlyHint:true,openWorldHint:false}}));
defs.push({name:'review_batch',description:'只读批量运行直流、PCB 和飞线检查，逐工程返回问题',annotations:{readOnlyHint:true,openWorldHint:false},inputSchema:{type:'object',additionalProperties:false,required:['projects'],properties:{projects:{type:'array',minItems:1,maxItems:16,items:{type:'object'}}}}})
function call({name,arguments:a}){
 if(name==='review_batch'){
  if(!Array.isArray(a.projects)||!a.projects.length||a.projects.length>16)throw Error('Provide 1 to 16 projects')
  return a.projects.map((p,index)=>{
   try{
    const q=c.validate(p)
    if(q.parts.length>150||q.wires.length>500)throw Error('Limit 150 parts and 500 wires')
    return {index,...c.reports.review(q)}
   }catch(e){return {index,error:e.message}}
  })
 }
 if(name==='classify_symbol')return c.classifyGlyph(a.pixels);
 const q=c.validate(a.project);delete q.original;delete q.code;
 if(q.parts.length>150||q.wires.length>500)throw Error('Limit 150 parts and 500 wires');
 if(name==='optimize_diagram'){
  const {best,initial,result,ranking}=c.bestLayout(q,'sch');return {initial,result,ranking,positions:best.parts.map(p=>[p.id,p.sch]),paths:best.wires.map(w=>[w.id,w.sch])}
 }
 const pr=c.conductive(q),pins=c.pinPositions(pr,'pcb');
 if(name==='inspect_circuit')return {analysis:c.Engine.analyze({...pr,parts:pr.parts.filter(p=>p.type!=='note')}),drc:c.Engine.check(pr,pins)};
 if(name==='route_board')return c.Engine.route(pr,pins);
 throw Error('Unknown tool')
}
function answer(line){
 let id=null;
 try{
  if(line.length>4000000)throw Error('Request too large');
  const msg=JSON.parse(line);if(!Object.hasOwn(msg,'id'))return;
  id=msg.id;let result;
  if(msg.method==='initialize')result={protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'tracegarden',version:'0.7.1'}};
  else if(msg.method==='tools/list')result={tools:defs};
  else if(msg.method==='ping')result={};
  else if(msg.method==='tools/call'){
   try{result={content:[{type:'text',text:JSON.stringify(call(msg.params))}]}}
   catch(e){result={isError:true,content:[{type:'text',text:e.message}]}}
  }else return {jsonrpc:'2.0',id,error:{code:-32601,message:'Unknown method'}};
  return {jsonrpc:'2.0',id,result}
 }catch(e){return {jsonrpc:'2.0',id,error:{code:-32700,message:'Malformed request'}}}
}
if(require.main===module)require('node:readline').createInterface({input:process.stdin}).on('line',line=>{const x=answer(line);if(x)console.log(JSON.stringify(x))});
else module.exports={answer,demo:c.demo};
