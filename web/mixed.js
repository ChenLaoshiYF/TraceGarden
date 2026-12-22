// Classic 12-clock 8051 GPIO subset. Reject unknown operations explicitly.
const Mixed=(()=>{
 function mcs51(p,mode,decode){
  const bytes=mode==='clock'?[0xb2,0x90,0x80,0xfc]:mode==='relay'?[0xa2,0x91,0x92,0x90,0x80,0xfa]:
   Array.from(new Uint8Array(decode(mode,/52$/.test(p.moduleId)?8192:4096).buffer))
  const mem=new Uint8Array(256),input=new Uint8Array(4)
  const ports={}
  for(let k=0;k<4;k++){
   const addr=128+16*k
   mem[addr]=255
   ports[k]={
    pinState:i=>!(mem[addr]&(1<<i))?0:k===0?2:3,
    setPin(i,v){input[k]=(input[k]&~(1<<i))|(+v<<i)}
   }
  }
  let pc=0
  const next=()=>{if(pc>=bytes.length)throw Error(p.id+' 程序地址越界');return bytes[pc++]}
  function read(a){
   if(a>=128&&a<=176&&a%16===0)return mem[a]&input[(a-128)/16]
   if(a>=128&&![208,224,240].includes(a))throw Error(p.id+' 未模拟 SFR '+a.toString(16))
   return mem[a]
  }
  function write(a,v){read(a);mem[a]=v}
  const address=b=>b<128?32+(b>>3):b&248
  function set(b,val){const a=address(b),m=1<<(b%8);write(a,val?mem[a]|m:mem[a]&~m)}
  function branch(take){const d=next();if(take)pc=(pc+(d<128?d:d-256))&65535}
  const cpu={cycles:0,step(){
   const op=next();let cost=1
   if(op===0){}
   else if(op===128){branch(true);cost=2}
   else if(op===2){pc=next()*256+next();cost=2}
   else if(op===0x75){write(next(),next());cost=2}
   else if(op===0x74)mem[224]=next()
   else if(op===0xe5)mem[224]=read(next())
   else if(op===0xf5)write(next(),mem[224])
   else if(op===0xa2){const b=next();set(215,read(address(b))&(1<<(b%8)))}
   else if(op===0x92){set(next(),mem[208]&128);cost=2}
   else if([0xc2,0xd2,0xb2].includes(op)){
    const b=next();set(b,op===0xb2?!(mem[address(b)]&(1<<(b%8))):op===0xd2)
   }else if(op===0x20||op===0x30){
    const b=next();branch(!!(read(address(b))&(1<<(b%8)))===(op===0x20));cost=2
   }else if(op>=0x78&&op<=0x7f)mem[(mem[208]&24)+(op&7)]=next()
   else if(op>=0xd8&&op<=0xdf){const a=(mem[208]&24)+(op&7);mem[a]--;branch(mem[a]!==0);cost=2}
   else throw Error(p.id+' 8051 暂不支持指令 0x'+op.toString(16)+'，地址 '+(pc-1))
   cpu.cycles+=12*cost
  }}
  return {cpu,ports}
 }
 // Backward Euler Norton companions, advanced once per clock after convergence.
 function transient(q,hz){
  const graph=conductive(q),states=[]
  graph.parts=graph.parts.map(p=>{
   if(!['capacitor','inductor'].includes(p.type))return p
   const c=p.type==='capacitor',r=c?1/(hz*p.value):hz*p.value
   if(!(Number.isFinite(r)&&r>0))throw Error(p.id+' 参数无效')
   const src={...template('current'),id:'__history'+states.length,value:0}
   if(q.parts.some(x=>x.id===src.id))throw Error('历史源位号冲突')
   states.push({id:p.id,c,r,src})
   return {...p,type:'resistor',value:r}
  })
  for(const {id,src} of states){
   graph.parts.push(src)
   for(let i=0;i<2;i++)graph.wires.push({a:id+':'+i,b:src.id+':'+i,id:src.id+'w'+i})
  }
  return {active:!!states.length,graph,advance(sim){
   for(const {id,c,r,src} of states){
    const v=sim.diff(id+':0',id+':1')
    if(!Number.isFinite(v))throw Error(id+' 储能元件未接入有效回路')
    const current=v/r+src.value
    src.value=c?-v/r:current
    sim.result.readings[id]={current,voltage:v,power:v*current}
   }
  }}
 }
 return {mcs51,transient}
})()
