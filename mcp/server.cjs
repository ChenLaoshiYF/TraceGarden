'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
const c=vm.createContext({PARTS:[],atob,console,structuredClone});
c.window=c;
for(const k of ['art','model','review','copper','layout','weights','lab'])vm.runInContext(fs.readFileSync(path.join(root,'web',k+'.js'),'utf8'),c);
const page=fs.readFileSync(path.join(root,'harmony/entry/src/main/resources/rawfile/index.html'),'utf8');
c.CORE_WASM=page.match(/const CORE_WASM='([a-zA-Z0-9+/=]+)'/)[1];
vm.runInContext(fs.readFileSync(path.join(root,'web/engine.js'),'utf8'),c);
if(!c.Engine.available)throw Error('WASM unavailable');
vm.runInContext(fs.readFileSync(path.join(root,'web/engineering.js'),'utf8')+';globalThis.reports=Engineering',c)
for(const name of ['recognition','quality','signals'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8')+';globalThis.'+name+'='+name[0].toUpperCase()+name.slice(1),c)
const defs=[
 ['inspect_circuit','计算直流工作点、网表和布局问题'],
 ['optimize_diagram','比较原理图排布，返回建议与坐标，不写文件'],
 ['route_board','生成两层板候选布线，不写文件'],
 ['classify_symbol','识别横向单符号。输入 16x16 按行排列的灰度，墨迹为 1，背景为 0']
].map(([name,description],i)=>({name,description,inputSchema:{type:'object',additionalProperties:false,properties:i===3?{pixels:{type:'array',minItems:256,maxItems:256,items:{type:'number',minimum:0,maximum:1}}}:{project:{type:'object',description:'TraceGarden project JSON'}},required:[i===3?'pixels':'project']},annotations:{readOnlyHint:true,openWorldHint:false}}));
defs.push({name:'review_batch',description:'只读批量运行直流、PCB 和飞线检查，逐工程返回问题',annotations:{readOnlyHint:true,openWorldHint:false},inputSchema:{type:'object',additionalProperties:false,required:['projects'],properties:{projects:{type:'array',minItems:1,maxItems:16,items:{type:'object'}}}}})
const readOnly={readOnlyHint:true,openWorldHint:false}
defs.push({...defs[3],name:'rank_directions',description:'比较单个符号四个正交方向的候选和排序差，不访问本机训练数据。'})
defs.push({name:'preview_changes',description:'预演脚本提交的改值和移动列表，返回物料与网络变化和前后检查结果。不会运行外部代码。',annotations:readOnly,inputSchema:{type:'object',additionalProperties:false,required:['project','edits'],properties:{project:{type:'object'},edits:{type:'array',minItems:1,maxItems:64,items:{type:'object',additionalProperties:false,properties:{id:{type:'string'},value:{type:'number'},x:{type:'number'},y:{type:'number'}},required:['id']}}}}})
defs.push({name:'measure_scope',description:'读取双通道示波器最后一周期的峰峰值和有效值。使用工程中已接线的三端示波器与函数源。',annotations:readOnly,inputSchema:{type:'object',additionalProperties:false,required:['project'],properties:{project:{type:'object'}}}})
function preview(q,edits){
 if(!Array.isArray(edits)||!edits.length||edits.length>64)throw Error('Provide 1 to 64 edits')
 const next=structuredClone(q),locked=c.Layout.frozen(q)
 for(const op of edits){
  const p=next.parts.find(p=>p.id===op?.id)
  if(!p||Object.keys(op).length<2||Object.keys(op).some(k=>!['id','value','x','y'].includes(k)))throw Error('Invalid edit')
  if(Object.hasOwn(op,'value')){
   if(!['resistor','capacitor','inductor','diode','led','battery'].includes(p.type)||p.generator||p.pulse||
    !Number.isFinite(op.value)||op.value<=0||op.value>1e12)throw Error('Unsupported value')
   p.value=op.value
  }
  if(Object.hasOwn(op,'x')||Object.hasOwn(op,'y')){
   if(locked.has(p.id)||![op.x,op.y].every(Number.isFinite))throw Error('Locked part or missing coordinate')
   Object.assign(p.pcb,{x:op.x,y:op.y})
   for(const wire of next.wires)if([wire.a,wire.b].some(k=>k.startsWith(p.id+':')))wire.unrouted=true
   delete next.busRoutes
  }
 }
 c.validate(next)
 return {changes:c.quality.changes(q,next),before:c.reports.review(q),after:c.reports.review(next)}
}
function call({name,arguments:a}){
 if(name==='rank_directions')return c.recognition.predict(a.pixels)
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
 if(name==='preview_changes')return preview(q,a.edits)
 if(name==='measure_scope'){
  const circuit=c.conductive(q),scope=q.parts.find(p=>p.scope),src=q.parts.find(p=>p.generator)
  if(!scope||!src)throw Error('Missing function generator or oscilloscope')
  const net=c.Engine.analyze(circuit).pinNet
  const data=c.signals.trace(circuit,...[1,2,0].map(i=>net[scope.id+':'+i]),src.generator,4)
  return {frequencyHz:src.generator.hz,volts:c.signals.summary(data)}
 }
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
  if(msg.method==='initialize')result={protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'tracegarden',version:'0.10.1'}};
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
else module.exports={answer,demo:c.demo,bench:c.signals.bench};
