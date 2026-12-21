// Expand only local, declarative subcircuits. No evaluation, file access or
// behavioural programming. Unsupported instances are rejected as a whole.
const SpiceBlocks=(()=>{
 'use strict'
 const key=t=>t.toUpperCase()
 const lineWords=s=>s.split(/[;$]/)[0].trim().split(/\s+/)
 const fail=message=>{throw Error(message)}
 function unfold(lines){
  const definitions=new Map(),top=[],warnings=[],special=new Map()
  let active=null,expandCount=0,budget=8000
  for(let i=0;i<lines.length;i++){
   const words=lineWords(lines[i]),kind=key(words[0])
   if(!kind||kind.startsWith('*'))continue
   if(kind==='.END')break
   if(kind==='.SUBCKT'){
    if(active||words.length<3)fail('子电路声明缺少端口或存在嵌套声明。')
    const name=key(words[1])
    if(definitions.has(name))fail('重复的子电路定义 '+name)
    const ports=words.slice(2).map(key)
    active={name,ports,lines:[],i}
    definitions.set(name,active)
   }else if(kind==='.ENDS'){
    if(!active||words[1]&&key(words[1])!==active.name)fail('子电路 .ENDS 与声明不匹配。')
    active=null
   }else if(active)active.lines.push({words,i})
   else top.push({words,i})
  }
  if(active)fail('未闭合的子电路 '+active.name)
  // Namespace internal nodes independently of instance names and global nets.
  let ns='TGN'
  const upper=lines.join('\n').toUpperCase()
  while(upper.includes(ns+'_'))ns+='Z'
  function expand(words,stack,i){
   if(--budget<0||stack.length>12)fail('子电路层数或展开量超过上限。')
   const name=key(words.at(-1)),definition=definitions.get(name)
   if(!definition){
    if(words.length===10&&['NE555','LM555','TLC555'].includes(name)){
     special.set(words[0],name)
     return [{words,i}]
    }
    fail('未知或含参数的子电路 '+name.slice(0,60))
   }
   if(stack.includes(name))fail('检测到子电路循环引用 '+name)
   const {ports}=definition
   if(ports.length!==words.length-2||new Set(ports).size!==ports.length||
      ports.some(p=>p==='0'||p.includes('=')||p==='PARAMS:'))fail('子电路端口个数或参数不匹配 '+name)
   const scope=++expandCount
   const names=new Map(ports.map((p,j)=>[p,words[j+1]]))
   const net=k=>{
    const t=key(k)
    if(t==='0')return t
    if(!names.has(t))names.set(t,ns+'_'+scope+'_'+names.size)
    return names.get(t)
   }
   const out=[]
   if(!definition.lines.length)fail('空的子电路 '+name)
   for(const row of definition.lines){
    const [ref,...params]=row.words,kind=key(ref[0])
    const count=kind==='X'?params.length-1:({E:4,Q:3,R:2,C:2,L:2,I:2,V:2,D:2})[kind]
    if(!count||count<1||params.length<=count||params.some(s=>/[{}]/.test(s)))fail('子电路包含不支持的模型或指令 '+ref.slice(0,40))
    const data=[kind+'_'+words[0]+'_'+ref,...params.slice(0,count).map(net),...params.slice(count)]
    if(kind==='X')out.push(...expand(data,[...stack,name],row.i))
    else out.push({words:data,i:row.i})
    if(out.length>1000)fail('子电路展开超过 1000 个器件。')
   }
   return out
  }
  const result=[]
  for(const {words,i} of top){
   if(key(words[0][0])!=='X'){result.push({words,i});continue}
   try{result.push(...expand(words,[],i))}
   catch(e){warnings.push({line:i+1,reason:e.message})}
   if(result.length>24000||budget<0)fail('子电路展开量超过上限。')
  }
  return {lines:result.map(row=>row.words.join(' ')),numbers:result.map(row=>row.i+1),warnings,special,expandCount}
 }
 return {unfold}
})()
