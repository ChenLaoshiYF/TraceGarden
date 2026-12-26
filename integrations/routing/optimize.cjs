// Read-only input from disk or the Windows editor MCP. Never open a candidate automatically.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const {parseArgs}=require('node:util')
const root=path.resolve(__dirname,'../..')
const search=require('./search.cjs')

async function optimize(argv){
 const text={type:'string'}
 const {values:v}=parseArgs({args:argv,options:{input:text,pid:text,output:text,depth:text,grow:{type:'boolean'}}})
 const depth=Number(v.depth||144)
 if(!Number.isInteger(depth)||depth<1||depth>512)throw Error('--depth 取整，范围 1–512')
 if(!!v.input===!!v.pid||!v.output||!v.output.toLowerCase().endsWith('.tgarden'))
  throw Error('请提供 --input 文件 或 --pid 窗口进程号，并指定 --output 新文件.tgarden')
 const output=path.resolve(v.output)
 if(fs.existsSync(output))throw Error('请指定新文件，原文件不会被覆盖')
 const args={depth,grow:!!v.grow}
 let revision,read
 if(v.pid){
  const pid=Number(v.pid)
  if(!Number.isSafeInteger(pid)||pid<=0||process.platform!=='win32')throw Error('需要 Windows 编辑器进程号')
  const {call}=require('../../mcp/live.cjs')
  read=name=>call('tg_'+name,{pid})
  const snapshot=await read('project')
  args.project=snapshot.project
  args.filename=snapshot.name
  revision=snapshot.rev
 }else{
  const file=path.resolve(v.input),stat=fs.lstatSync(file)
  if(!stat.isFile()||stat.size>4000000||!/\.(?:tgarden|fzz)$/i.test(file))throw Error('只接受不超过 4 MB 的本地 .tgarden 或 .fzz 普通文件')
  args.filename=path.basename(file)
  if(/\.tgarden$/i.test(file))args.project=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
  else args.data=fs.readFileSync(file,'base64')
 }
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await browser.newPage({offline:true,acceptDownloads:false})
  await page.goto(pathToFileURL(path.join(root,'harmony/entry/src/main/resources/rawfile/index.html')).href)
  const {q,...result}=await page.evaluate(search,args)
  if(read&&(await read('state')).rev!==revision)throw Error('窗口工程已更改，请重新读取')
  if(q)fs.writeFileSync(output,JSON.stringify(q,null,2)+'\n',{flag:'wx'})
  return {...result,revision,output:q?output:null}
 }finally{await browser.close()}
}

module.exports=optimize
if(require.main===module)optimize(process.argv.slice(2)).then(result=>console.log(JSON.stringify(result)))
 .catch(e=>{console.error(JSON.stringify({error:e.message}));process.exitCode=1})
