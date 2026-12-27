'use strict'
// Standalone stdio service shipped with the MSI. No TCP server or shell commands.
const fs=require('node:fs'),path=require('node:path'),net=require('node:net')
const pipe='\\\\.\\pipe\\',str={type:'string'},num={type:'number'},pid={type:'integer',minimum:1},rev={...str,description:'Revision returned by tg_state. Required for edits.'}
const point={...str,description:'part ID:zero-based pin index, e.g. R1:0'}
const fields={op:{enum:['set','move','moveLead','wire','remove','add','rename','mcu','sketch']},moduleId:{type:'string'},source:{type:'string',maxLength:524288},id:str,pin:{type:'integer',minimum:0,maximum:1},hole:str,a:point,b:point,kind:str,value:num,x:num,y:num,view:{enum:['bb','sch','pcb']},name:str}
const list=(items,maxItems=64)=>({type:'array',items,maxItems,minItems:1})
const defs=[]
function tool(name,description,props={},required=[],write=false){
 defs.push({name:'tg_'+name,description,inputSchema:{type:'object',additionalProperties:false,properties:{pid,...props},required},
 annotations:{readOnlyHint:!write,destructiveHint:write,openWorldHint:false}})
}
tool('windows','列出本机可连接的 TraceGarden 窗口进程号')
tool('start','启动已安装的 Windows 编辑器，若已运行则返回窗口列表',{},[],true)
tool('state','读取当前工程、视图、修订号和电路摘要。多窗口请传 pid')
tool('mcu','按 query 查询控制器 moduleId、配置和封装，detail=true 含端子。指定 id 查看实装引脚、网络、插孔与 GPIO 限制。',{query:{type:'string',maxLength:80},id:str,detail:{type:'boolean'}})
tool('project','读取当前可编辑工程 JSON，包括所有引脚、坐标、布线')
tool('open','打开本地绝对路径 .tgarden 工程，保留撤销历史',{rev,file:str},['rev','file'],true)
tool('import','预检 KiCad、EAGLE、EasyEDA、Fritzing、SPICE、Gerber、Multisim 工程或 DXF、SVG 板框。默认不修改。写入工程再传 apply=true、预检的 sha256 与当前 rev。板框请用 tg_board 应用 rings。FZ/FZZ 可传 physical=true 打开实体装配副本，不继承 PCB 走线。若有调整，核对清单后再传 acceptChanges=true。',{file:str,rev,sha256:str,apply:{type:'boolean'},physical:{type:'boolean'},acceptChanges:{type:'boolean'}},['file'],true)
tool('example','打开内置六板六型号 MCU 实验，保留撤销历史',{rev},['rev'],true)
tool('edit','一次提交 1–64 项编辑。set 改值、move 移动元件、moveLead 仅移动电阻或二极管一脚（pin 0/1，hole 如 B1.C10），add 添加、wire 接线、remove 删除、rename 改名。mcu 指定 id/moduleId/x/y 放置标准板，sketch 用 source 写入 id 对应 MCU 的草图，省略 id 写入主程序。未编译，不接设备。失败整体回滚。',{rev,edits:list({type:'object',properties:fields,required:['op'],additionalProperties:false})},['rev','edits'],true)
tool('preview','只读预演 tg_edit。返回元件引脚落孔、插头是否移动、接触分离、网络变化、直流状态和 PCB 问题。不会写入当前工程。',{rev,edits:list({type:'object',properties:fields,required:['op'],additionalProperties:false})},['rev','edits'])
tool('history','撤销或重做一次操作',{rev,action:{enum:['undo','redo']}},['rev','action'],true)
tool('view','切换视图并适应画布，或打开仪表、关闭仪表、显示多板实时采样面板',{view:{enum:['bb','sch','pcb','code','rack','close','scope']}},['view'],true)
tool('inspect','检查实际插孔占用、未建模设备、引脚网络及电气问题')
tool('dc','计算当前工程直流工作点。默认按工程设置使用外接 Uno 标称电源轨，usb=false 仅原图显式电源，true 单独 USB 试算，outputs 可指定数字口状态，如 {"Arduino1:D13":1}。sketch=true 从代码页试算一轮教学程序，不能与 usb 或 outputs 同用。',{devices:{type:'boolean',description:'原接点器件模型与逐支路读数，静态试算，不执行固件'},ports:{type:'array',maxItems:64,description:'独立串联电阻激励，仅试算副本。端子如 R1:0，volts 单位 V，ohms 单位 Ω',items:{type:'object',additionalProperties:false,required:['hi','lo','volts','ohms'],properties:{hi:{type:'string'},lo:{type:'string'},volts:{type:'number',minimum:-100,maximum:100},ohms:{type:'number',minimum:.001,maximum:1e9}}}},supply:{type:'boolean',description:'仅限 devices。为无激励的已核对电路临时外接独立试验源，不写原图'},copy:{type:'boolean',description:'随器件读数返回试算工程副本'},settings:{type:'object',description:'以位号为键，参数及范围见 dc.models[].params',additionalProperties:{type:'object',additionalProperties:{type:'number'}}},regulator:{type:'boolean',description:'5 V 稳压器，使用外接电源和测试电阻，仅限单独试算'},sweep:{type:'boolean',description:'扫描独立 GPIO、压电器件及显示器端点，不与 sketch、usb、outputs 同用'},sketch:{type:'boolean'},usb:{type:'boolean'},outputs:{type:'object',additionalProperties:{enum:[0,1]}}})
tool('run','同步运行 MCU 和模拟电路，返回各通道采样及统计。省略设置使用工程内的实验配置',{devices:list({type:'object',properties:{id:str,mode:{enum:['clock','relay']}},required:['id','mode']},16),probes:list(point,12),reference:point,ticks:{type:'integer',minimum:8,maximum:32768},summaryOnly:{type:'boolean',description:'仅统计与频谱，长记录建议启用'},spectrum:{type:'boolean',description:'Rust FFT 与通道关联测量'},channel:{type:'integer',minimum:0,maximum:19},radius:{type:'integer',minimum:1,maximum:256},backend:{enum:['auto','cpu','gpu','npu']},hz:num,substeps:{type:'integer',minimum:1,maximum:64,description:'每个 MCU 周期的模拟子步数。兼容的储能电路默认 16，时钟保持不变。'}})
const outlineFields={
 kind:{enum:['rect','round','ellipse','ring','hex','l','u','slot']},width:num,height:num,radius:num,
 rings:{type:'array',minItems:1,maxItems:33,description:'一圈外框，其余为内铣槽，顶点 [x,y] 按毫米，左上为原点，向下为正。最多 2048 个点。',items:{type:'array',minItems:3,maxItems:2048,items:{type:'array',items:num,minItems:2,maxItems:2}}}
}
tool('outline','读取板框，或预演新轮廓，计算面积、周长、槽数和铜线冲突。不会修改工程。',outlineFields)
tool('board','应用预演过的预设或毫米坐标板框。原走线不移动，允许撤销，应用后请用 tg_drc 复查。',{rev,...outlineFields},['rev'],true)
const pattern={nx:{type:'integer',minimum:1,maximum:8},ny:{type:'integer',minimum:1,maximum:8},dx:num,dy:num,bore:num,boss:num,gap:num}
tool('fixture','预演安装孔阵列和螺柱净距。mount 用毫米，孔列数 nx、行数 ny、边距 dx dy、钻径 bore、螺柱外径 boss、额外净距 gap。省略时使用工程参数。shove 推挤横竖铜线，保留端点。写入需要 apply 和 rev，可撤销。',{rev,mount:{type:'object',properties:pattern,required:Object.keys(pattern),additionalProperties:false},shove:{type:'boolean'},apply:{type:'boolean'}},[],true)
const routingFields={
 passes:{type:'integer',minimum:1,maximum:24,description:'最多尝试次数，默认 24'},
 drill:{type:'boolean',description:'允许新增镀通孔换层，默认允许'},
 keep:{type:'boolean',description:'保留有铜路径，仅补飞线'},
 arrange:{type:'boolean',description:'先重排器件，仅用于无锁定的矩形板，默认关闭'},
 grow:{type:'boolean',description:'重排时允许扩大板框，默认关闭'}
}
tool('board_copy','迁移 KiCad 板图副本。预检返回原文件及候选文件 SHA-256。另存需提交两份摘要与不含后缀的新文件名 name，禁止覆盖。centres 迁移十字标记。dense 按图重估矩形装配边界并将原矩形转入注释。holes 合并同心安装孔。castellated 用对应排针网络生成镀铜半孔。vias 扩大过孔铜环。mask 限制阻焊扩展。rows 拆分整排开窗。尺寸用毫米。副本必须重新灌铜并复查。',{file:str,name:str,dense:{type:'boolean'},castellated:{type:'boolean'},holes:{type:'boolean'},centres:{type:'boolean'},vias:{type:'boolean'},mask:{type:'boolean'},rows:{type:'boolean'},annulus:{type:'number',minimum:0,maximum:1},expansion:{type:'number',minimum:0,maximum:.25},sha256:str,candidateSha256:str},['file'],true)
tool('drc','读取 PCB 检查。originalRules=true 检查 EAGLE 原图线宽、圆孔及过孔环宽，并返回 KiCad 规则。previewRoute=true 预演自动换层，返回线长、过孔、未布清单与候选路径。路径的 via38 标记表示在该点切换铜层。',{originalRules:{type:'boolean'},previewRoute:{type:'boolean'},...routingFields})
tool('lesson','分压实验。用工程求解器对比空载和带载的电压、电流与功率。单位 V 和 Ω。可选返回可编辑工程，当前工作区不变。',{vin:num,upper:num,lower:num,load:num,target:num,project:{type:'boolean'}})
tool('pdf','本地 PDF 芯片和网络检查。指定 vectorPage 返回该页可编辑候选工程，不改变当前工程',{file:str,reviewPages:{type:'boolean',description:'独立逐页复核。板图返回部分草图 draft，应用资料分图统计，禁止直接装配。'},vectorPage:{type:'integer',minimum:1},placement:{enum:['few','short','balanced'],description:'省略 vectorPage 时自动识别 Nano 原图并逐孔校验双板接线。选择通用转接试排，分别偏向少跳线、短走线或均衡。与 asModule 互斥。'},asModule:{type:'boolean',description:'单页自动识别 Nano 整板、排针和内部原理图，多页另指定 vectorPage。tg_bom 返回 modules 内部网络及可用孔位。'}},['file'])
tool('replug','把导线一端移到另一个空孔，跨铜条时重接电气网络。孔号用 tg_bom 核对。',{rev,id:str,end:{enum:['a','b']},hole:str},['rev','id','end','hole'],true)
tool('new','新建空白工程，旧工程可撤销恢复',{rev,name:str,breadboard:{type:'boolean'}},['rev','name'],true)
tool('route','Rust 双层布线。只在检查通过且有改善时写入，返回 applied、before、after 和剩余飞线，保留撤销历史。',{rev,...routingFields},['rev'],true)
tool('bom','读取物料清单和逐线落孔表，带内部原理图的模块另返回 modules 端口、可用孔和内部接点')
tool('export','输出工程文件到指定的本机导出目录，不覆盖文件。fab 仅为预览，执行与界面一致的制板检查。pio 指定 board 导出 PlatformIO 源码 ZIP，提供 id 选择器件，不连接硬件。',{rev,name:str,board:str,id:str,format:{enum:['pio','csv','cir','net','fzz','fab','kicad_sch','kicad_pcb','outline_svg','outline_dxf']}},['rev','name','format'],true)
tool('save','另存工程到配置的本机导出目录，禁止覆盖已有文件',{name:str,rev},['name','rev'],true)
const windows=()=>fs.readdirSync(pipe).filter(x=>/^TraceGarden32-\d+$/.test(x)).map(x=>Number(x.split('-')[1]))
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function request(id,payload){
 const bytes=Buffer.from(JSON.stringify(payload))
 if(bytes.length>16*1024*1024)throw Error('请求超过 16 MiB')
 for(let i=0;i<30;i++){
  try{return await new Promise((resolve,reject)=>{
   let data='',sent=false
   const s=net.createConnection(pipe+'TraceGarden32-'+id)
   s.setTimeout(126000,()=>s.destroy(Error('等待超时，请先查询当前状态')))
   s.setEncoding('utf8')
   s.on('connect',()=>{sent=true;const size=Buffer.alloc(4);size.writeUInt32LE(bytes.length);s.write(Buffer.concat([size,bytes]))})
   s.on('data',x=>{data+=x;if(data.length>24000000)s.destroy(Error('结果过大'))
    else if(data.endsWith('\n')){s.destroy();try{const r=JSON.parse(data);if(r.error)throw Error(r.error);resolve(r)}catch(e){reject(e)}}})
   s.on('error',e=>{if(!sent&&['ENOENT','EBUSY','EPIPE'].includes(e.code))e.retry=true;reject(e)})
   s.on('close',()=>{if(!data.endsWith('\n'))reject(Error('连接关闭，请核对窗口及工程状态'))})
  })}catch(e){if(!e.retry)throw e;await wait(80)}
 }
 throw Error('无法连接编辑器')
}
async function call(name,a={}){
 const d=defs.find(t=>t.name===name)
 if(!d||!a||typeof a!=='object'||Object.keys(a).some(k=>!Object.hasOwn(d.inputSchema.properties,k))||d.inputSchema.required.some(k=>!Object.hasOwn(a,k)))throw Error('工具或参数无效')
 let ids=windows()
 if(!ids.length||a.pid&&!ids.includes(a.pid)){
  for(let j=0;j<8;j++){await wait(35);ids=windows();if(a.pid?ids.includes(a.pid):ids.length)break}
 }
 if(name==='tg_windows')return {windows:ids}
 if(name==='tg_start'){
  if(ids.length)return {windows:ids}
  const exe=path.join(process.env.LOCALAPPDATA,'Programs','TraceGarden','TraceGarden.exe')
  if(!fs.existsSync(exe))throw Error('请先安装 TraceGarden')
  const child=require('node:child_process').spawn(exe,[],{detached:true,stdio:'ignore'})
  child.on('error',()=>{});child.unref()
  for(let i=0;i<120;i++){await wait(125);if(windows().includes(child.pid))return {windows:[child.pid]}}
  throw Error('启动未完成')
 }
 const id=a.pid??(ids.length===1?ids[0]:null)
 if(!ids.includes(id))throw Error('请启动或指定窗口 pid。当前 '+ids.join(','))
 const args={...a}
 if(name==='tg_board_copy'&&!/\.kicad_pcb$/i.test(a.file))throw Error('需要 KiCad 板图')
 if(name==='tg_import'||name==='tg_board_copy'){
  if(typeof a.file!=='string'||!(/^[a-z]:[\\/]/i.test(a.file))||a.file.slice(2).includes(':')||!/\.(?:kicad_pcb|kicad_sch|brd|sch|json|fz|fzz|cir|sp|spice|net|asc|gbr|gtl|gbl|gko|gm1|gts|gbs|gto|gbo|drl|ms1[0-9]|dxf|svg)$/i.test(a.file))throw Error('需要支持的本地工程或板框绝对路径')
  const stat=fs.lstatSync(a.file)
  if(!stat.isFile()||!stat.size||stat.size>8388608)throw Error('需要 8 MiB 以内的普通工程文件')
  const bytes=fs.readFileSync(a.file)
  args.digest=require('node:crypto').createHash('sha256').update(bytes).digest('hex')
  if(a.apply===true&&(!a.rev||a.sha256!==args.digest))throw Error('请先预检并核对文件摘要和工程版本')
  args.data=bytes.toString('base64');args.file=path.basename(a.file)
 }
 if(name==='tg_open'||name==='tg_pdf'){
  const pdf=name==='tg_pdf'
  if(typeof a.file!=='string'||!(/^[a-z]:[\\/]/i.test(a.file))||a.file.slice(2).includes(':')||path.extname(a.file).toLowerCase()!==(pdf?'.pdf':'.tgarden'))throw Error('需要本机指定格式的绝对路径')
  const stat=fs.lstatSync(a.file)
  if(!stat.isFile()||stat.size>(pdf?11700000:4000000))throw Error('文件过大或不是普通文件')
  args.data=fs.readFileSync(a.file,pdf?'base64':'utf8');delete args.file
 }
 const result=await request(id,{name,args})
 if(name==='tg_board_copy'){
  const buffer=Buffer.from(result.data,'base64')
  const candidateSha256=require('node:crypto').createHash('sha256').update(buffer).digest('hex')
  const review={pid:id,sha256:args.digest,candidateSha256,report:result.report,bytes:buffer.length,requiresDrc:true}
  if(a.name===undefined)return review
  if(typeof a.name!=='string'||!/^[\p{L}\p{N}_-][\p{L}\p{N}_ -]{0,71}$/u.test(a.name))throw Error('请用不带扩展名的新文件名')
  if(a.sha256!==args.digest||a.candidateSha256!==candidateSha256)throw Error('原件、参数或候选文件有变，请先复查两份摘要')
  const dir=process.env.TRACEGARDEN_EXPORT_DIR||path.join(require('node:os').homedir(),'Documents','TraceGarden')
  fs.mkdirSync(dir,{recursive:true})
  const file=path.join(dir,a.name+'-review.kicad_pcb')
  fs.writeFileSync(file,buffer,{flag:'wx'})
  return {...review,file}
 }
 if(name==='tg_save'||name==='tg_export'){
  if(!/^[\p{L}\p{N}_-][\p{L}\p{N}_ -]{0,79}$/u.test(a.name)||/^(con|prn|aux|nul|com\d|lpt\d)\s*$/i.test(a.name))throw Error('请使用普通文件名，不带扩展名')
  const dir=process.env.TRACEGARDEN_EXPORT_DIR||path.join(require('node:os').homedir(),'Documents','TraceGarden')
  fs.mkdirSync(dir,{recursive:true})
  const ext=name==='tg_save'?'.tgarden':({pio:'-source.zip',csv:'.csv',cir:'.cir',net:'.json',fzz:'.fzz',fab:'-PREVIEW.zip',outline_svg:'-outline.svg',outline_dxf:'-outline.dxf',kicad_sch:'.kicad_sch',kicad_pcb:'.kicad_pcb'})[a.format]
  if(!ext)throw Error('格式无效')
  const file=path.join(dir,a.name+ext)
  fs.writeFileSync(file,name==='tg_save'?JSON.stringify(result.project,null,2):Buffer.from(result.data,'base64'),{flag:'wx'})
  return {pid:id,file,rev:result.rev}
 }
 return {pid:id,...result}
}
async function answer(line){
 let msg
 try{msg=JSON.parse(line)}catch{return {jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid JSON'}}}
 if(!msg||!Object.hasOwn(msg,'id'))return
 const reply={jsonrpc:'2.0',id:msg.id}
 if(msg.method==='initialize')reply.result={protocolVersion:['2025-11-25','2025-06-18','2025-03-26','2024-11-05'].includes(msg.params?.protocolVersion)?msg.params.protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'tracegarden-live',version:'0.40.4'}}
 else if(msg.method==='ping')reply.result={}
 else if(msg.method==='tools/list')reply.result={tools:defs}
 else if(msg.method==='tools/call'){
  try{
   const result=await call(msg.params.name,msg.params.arguments)
   reply.result={content:[{type:'text',text:JSON.stringify(result)}]}
   if(result&&!Array.isArray(result)&&typeof result==='object'&&reply.result.content[0].text.length<=500000)reply.result.structuredContent=result
  }
  catch(e){reply.result={isError:true,content:[{type:'text',text:e.message}]}}
 }else reply.error={code:-32601,message:'Unknown method'}
 return reply
}
if(require.main===module)(async()=>{for await(const line of require('node:readline').createInterface({input:process.stdin})){const r=await answer(line);if(r)console.log(JSON.stringify(r))}})()
else module.exports={call,answer,defs}
