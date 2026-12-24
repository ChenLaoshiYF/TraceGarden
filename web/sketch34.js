// Bounded interpreter for a small teaching subset. No dynamic code execution.
// One setup + one loop. A delay samples static GPIO states, not timer edges.
const Sketch34=(()=>{
 function trace(source){
  if(typeof source!=='string'||source.length>16384)throw Error('仅支持 16 KiB 以内的教学程序')
  const s=source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,' ')
  const t=s.match(/[A-Za-z_]\w*|\d+|\+\+|--|\+=|-=|<=|>=|\S/g)||[]
  if(t.length>1200)throw Error('程序过长')
  let i=0,budget=12000,depth=0
  const vars=new Map(),drive=new Map(),frames=[]
  const check=(ok)=>{if(!ok)throw Error('未支持的语句或参数，位置 '+i)}
  const eat=w=>{check(t[i]===w);i++}
  const ident=()=>{const v=t[i++];check(/^[a-zA-Z_]\w*$/.test(v||''));return v}
  function value(){
   const k=t[i++]
   const v=/^\d+$/.test(k)?Number(k):vars.get(k)
   if(Array.isArray(v)){
    eat('[');const n=t[i++];const j=/^\d+$/.test(n)?+n:vars.get(n);eat(']')
    check(Number.isInteger(j)&&j>=0&&j<v.length)
    return v[j]
   }
   check(Number.isInteger(v)&&v>=0&&v<=65535)
   return v
  }
  function expr(){
   let n=value()
   if(t[i]==='+'||t[i]==='-'){const sign=t[i++]==='+'?1:-1;n+=sign*value()}
   check(n>=-32768&&n<65536)
   return n
  }
  function declaration(){
   eat('int');const key=ident();check(!vars.has(key))
   if(t[i]==='['){
    eat('[');eat(']');eat('=');eat('{');const list=[value()]
    while(t[i]===','){i++;list.push(value())}
    eat('}');vars.set(key,list)
   }else{eat('=');vars.set(key,expr())}
   eat(';');return key
  }
  function repeat(){
   eat('for');eat('(')
   const key=declaration()
   eat(key);const op=t[i++];check(['<','<=','>','>='].includes(op))
   const stop=expr();eat(';');eat(key)
   const update=t[i++]
   let step
   if(update==='++'||update==='--')step=update==='++'?1:-1
   else if(update==='+='||update==='-=')step=(update==='+='?1:-1)*value()
   else{check(update==='=');eat(key);const sign=t[i++];check(sign==='+'||sign==='-');step=(sign==='+'?1:-1)*value()}
   eat(')')
   check(op.startsWith('<')?step>0:step<0)
   const start=i
   const inside=n=>op==='<'?n<stop:op==='<='?n<=stop:op==='>'?n>stop:n>=stop
   check(inside(vars.get(key)))
   while(inside(vars.get(key))){
    check(--budget>0)
    i=start;block()
    vars.set(key,vars.get(key)+step)
   }
   vars.delete(key)
  }
  function block(){
   check(++depth<=4);eat('{')
   while(t[i]!=='}'){
    check(--budget>0)
    if(t[i]==='for'){repeat();continue}
    const fn=ident();eat('(');const pin=value()
    if(fn==='delay'){
     check(pin>0&&frames.length<1024)
     frames.push({ms:pin,ports:Object.fromEntries(drive)})
    }else{
     check(pin<=13);eat(',')
     if(fn==='pinMode'){eat('OUTPUT');drive.set(pin,0)}
     else if(fn==='digitalWrite'){
      check(drive.has(pin)&&['LOW','HIGH'].includes(t[i]))
      drive.set(pin,t[i++]==='HIGH'?255:0)
     }else{
      check(fn==='analogWrite'&&[3,5,6,9,10,11].includes(pin))
      const duty=value();check(duty<=255);drive.set(pin,duty)
     }
    }
    eat(')');eat(';')
   }
   i++;depth--
  }
  while(t[i]==='int')declaration()
  for(const name of ['setup','loop']){
   eat('void');eat(name);eat('(');eat(')');block()
  }
  check(i===t.length&&frames.length>0)
  return frames
 }
 function simulate(q,source){
  const boards=q.parts.filter(Lab32.uno)
  if(boards.length!==1)throw Error('仅支持单块 Uno 教学程序')
  const board=boards[0],frames=trace(source),cache=new Map()
  function solve(outputs){
   const key=JSON.stringify(outputs)
   if(!cache.has(key)){
    if(cache.size>=64)throw Error('独立输出状态超过 64')
    const result=Lab32.dc(q,true,outputs)
    if(!result.ok)throw Error('直流解不可用')
    const currents={}
    for(const p of q.parts.filter(p=>p.type==='led'||p.type==='resistor')){
     const r=result.readings[p.id]
     if(r)currents[p.id]=Math.abs(r.current)
    }
    cache.set(key,currents)
   }
   return cache.get(key)
  }
  let ms=0
  for(const f of frames){
   const states={},pwm=[]
   for(const [k,v] of Object.entries(f.ports)){
    const key=board.id+':D'+k
    states[key]=v===255?1:0
    if(v>0&&v<255)pwm.push([key,v])
   }
   if(pwm.length>1)throw Error('不支持多路 PWM 相位')
   const lo=solve(states)
   let hi=lo,fraction=0
   if(pwm.length){
    const [key,duty]=pwm[0]
    hi=solve({...states,[key]:1});fraction=duty/255
   }
   f.amps=Object.fromEntries(Object.keys(lo).map(k=>[k,lo[k]*(1-fraction)+hi[k]*fraction]))
   f.start=ms;ms+=f.ms
  }
  return {frames,ms,states:cache.size}
 }
 function panel(q){
  const target=$('#usb32 pre')
  try{
   const r=simulate(q,q.code)
   const lines=r.frames.map(f=>f.start+' ms  '+Object.entries(f.ports).map(([p,v])=>'D'+p+'='+v).join(' ')+'  '+Object.entries(f.amps).filter(([,a])=>a>1e-9).map(([k,v])=>k+' '+(v*1000).toFixed(3)+' mA').join('  '))
   target.textContent=['教学程序 · setup + 1 次 loop · '+r.ms+' ms，'+r.frames.length+' 个延时段','仅静态试算。引脚值 0–255，5 V 串 33 Ω，PWM 显示高低两态加权平均，未模拟定时器。',...lines].join('\n')
  }catch(e){target.textContent='程序未试算 · '+e.message+'。可读入 Blink、Fading 或 Chaserlights 的 .ino。'}
 }
 return {trace,simulate,panel}
})()
