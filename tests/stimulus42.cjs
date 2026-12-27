const fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const page=await b.newPage()
 await page.goto(require('url').pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
 const rows=await page.evaluate(async()=>{
 const rows=[]
 for(const [name,data]of EXAMPLES){
  const {project:q}=await Fritzing.read(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name.split('/').at(-1)))
  q.breadboard=false;validate(q)
  if(Lab32.dc(q).ok)continue
  const initial=JSON.stringify(q),raw=Lab32.dc(q,false)
  const t=structuredClone(q),count=t.parts.length
  let num=0
  function add(type,value,a,b,desc){
   const id='TEST42_'+(++num)
   t.parts.push({...template(type,desc,null,value),id})
   for(const [i,p]of [a,b].entries())if(p)t.wires.push({id:id+'W'+i,a:id+':'+i,b:p,bb:[],sch:[],pcb:[],color:i?'#475569':'#b63d32'})
   return id
  }
  function solve(desc){
   for(const [j,r] of t.parts.slice(count).entries())for(const v of ['bb','sch','pcb']){
    const right=Math.max(0,...t.parts.slice(0,count).map(p=>p[v]?.x||0))
    r[v]=pos(right+240+240*Math.floor(j/6),120+140*(j%6))
   }
   t.nominal33=false;t.name=('仿真副本 · '+desc+' · '+name.split('/').at(-1)).slice(0,96)
   const copy=validate(JSON.parse(JSON.stringify(t))),z=Lab32.dc(copy,false)
   if(!z.ok)throw Error('no convergence')
   const map=new Map(),reverse=new Map()
   for(const [k,n]of Object.entries(raw.pinNet)){
    const net=z.pinNet[k]
    if(!net||(map.has(n)&&map.get(n)!==net)||(reverse.has(net)&&reverse.get(net)!==n))throw Error('topology mismatch')
    map.set(n,net);reverse.set(net,n)
   }
   return {copy,z}
  }
  try{
   if(!q.wires.length){
    const leds=q.parts.filter(p=>p.type==='led'&&p.pins.length===2&&p.pins.join('/')==='anode/cathode')
    if(leds.length!==1)throw Error('无接线模板，端子不明确')
    const id=leds[0].id,source=add('battery',5,null,id+':1','夹具测试源')
    const load=add('resistor',1000,source+':0',id+':0','夹具限流 1 kΩ')
    const {copy,z}=solve('空板夹具 · 仅 LED，排针未接')
    const current=z.readings[id].current
    if(!(current>.001&&current<.005&&Math.abs(current-z.readings[load].current)<1e-8&&Math.abs(z.readings[id].voltage+current*1000-5)<1e-6))throw Error('LED KVL')
    rows.push({name,copy,kind:'空板单灯夹具',current})
   }else if(q.parts.some(Reg35.known)){
    const report=Reg35.run(q),sample=report.cases.find(s=>s.closed&&s.source===9&&s.ohms===1000)
    const u=report.regulator,j=report.plug,g=u+':1'
    const input=add('battery',9,j+':1',g,'外加 9 V')
    if(q.parts.some(p=>p.id===report.path&&p.moduleId==='1238DBDC00-toggle-switch'))add('resistor',.05,j+':1',u+':0','闭合开关等效')
    add('current',sample.amp,u+':0',g,'稳压器输入等效')
    add('battery',sample.vout,u+':2',g,'固定工作点输出等效')
    const load=add('resistor',1000,u+':2',g,'试验负载')
    const {copy,z}=solve('9V 7805 固定工作点 1kΩ')
    if(!(Math.abs(z.readings[input].current+sample.amp)<1e-7&&Math.abs(z.readings[load].current-sample.load)<1e-7))throw Error('regulator mismatch')
    rows.push({name,copy,kind:'7805 固定工作点',amps:sample.amp})
   }else{
    const sweep=Probe35.sweep(q)
    const port=sweep.ports.find(p=>p.changes.length)
    if(!port){
     const u=q.parts.find(Lab32.uno),[[g],[v]]=Power33.terminals(u)
     if(sweep.clips.length){
      const c=sweep.clips[0]
      add('battery',5,c.open,g,'单支路测试夹 5 V')
      const {copy,z}=solve('仅测试开路电阻与 LED')
      if(!(Math.abs(z.readings[c.led].current-c.amps)<1e-8))throw Error('clip current')
      rows.push({name,copy,kind:'单支路测试夹',clip:c})
     }else if(sweep.displays.length){
      const panel=sweep.displays.find(t=>t.active>0),cell=panel.cells.find(c=>c.on>1e-5&&c.off<1e-7)
      const part=q.parts.find(t=>t.id===panel.id)
      const find=label=>{
       const i=part.pins.indexOf(label)
       if(i<0)throw Error('pin')
       const pin=part.id+':'+i,net=raw.pinNet[pin]
       const lookup=n=>u.pins.map((s,j)=>({s,k:u.id+':'+j})).find(t=>/^[AD]\d+/.test(t.s)&&raw.pinNet[t.k]===n)?.k
       const direct=lookup(net)
       if(direct)return [pin,direct]
       for(const r of q.parts.filter(t=>t.type==='resistor'))for(const j of [0,1]){
        if(raw.pinNet[r.id+':'+j]!==net)continue
        const drive=lookup(raw.pinNet[r.id+':'+(1-j)])
        if(drive)return [pin,drive]
       }
       throw Error('unknown driver')
      }
      const [[a,hi],[k,lo]]=cell.pair.map(find)
      add('battery',5,v,g,'标称 5 V')
      const led=add('led',2,a,k,'单像素等效')
      add('resistor',33,hi,v,'列驱动内阻')
      add('resistor',33,lo,g,'行驱动内阻')
      const {copy,z}=solve('仅单像素 · '+cell.pair.join(' / '))
      if(!(Math.abs(Math.abs(z.readings[led].current)-cell.on)<1e-8))throw Error('display current')
      rows.push({name,copy,kind:'单像素等效',cell,warnings:sweep.warnings})
     }else if(sweep.pulses.length){
      const pulse=sweep.pulses[0],p=t.parts.find(x=>x.id===pulse.id)
      const hi=p.pins.findIndex((_,i)=>raw.pinNet[p.id+':'+i]!==raw.pinNet[g])
      if(hi<0||raw.pinNet[p.id+':'+(1-hi)]!==raw.pinNet[g])throw Error('piezo common')
      const node=p.id+':'+hi
      p.type='capacitor';p.value=pulse.capacitance
      if(pulse.input)add('current',1e-6,g,node,'输入测试 1 µA')
      else{
       const src=add('battery',5,null,g,'阶跃高电平 5 V')
       add('resistor',33,src+':0',node,'输出内阻')
      }
      const {copy,z}=solve('压电片 10 nF · 长时稳态')
      if(!(Math.abs(Math.abs(z.readings[p.id].voltage)-(pulse.input?1:5))<.001))throw Error('piezo voltage')
      rows.push({name,copy,kind:'压电稳态',volt:z.readings[p.id].voltage})
     }else throw Error('no confirmed stimulus')
     continue
    }
    const level=Math.abs(port.changes[0].high)>Math.abs(port.changes[0].low)?1:0
    const model=Lab32.dc(q,true,{[port.key]:level})
    Probe35.channels(t)
    for(const s of model.sources){
     const board=q.parts.find(p=>s.pin.startsWith(p.id+':'))
     const g=Power33.terminals(board)[0][0]
     const id=add('battery',s.volts,s.ohms?null:s.pin,g,s.ohms?'GPIO '+port.key:'USB 标称轨')
     if(s.ohms)add('resistor',s.ohms,id+':0',s.pin,'驱动内阻')
    }
    const {copy,z}=solve(port.key+' = '+level+' · 33Ω 输出')
    for(const c of port.changes)if(!(Math.abs(z.readings[c.id]?.current-(level?c.high:c.low))<1e-8))throw Error('current mismatch')
    rows.push({name,copy,kind:port.key,level,changes:port.changes})
   }
  }catch(e){rows.push({name,error:e.message})}
  if(initial!==JSON.stringify(q))throw Error('edited original')
 }
 return rows})
 const good=rows.filter(t=>t.copy)
 console.log('supplemental DC',good.length,'of',rows.length,rows.filter(t=>!t.copy).map(t=>[path.basename(t.name),t.reason||t.error]))
 if(process.argv[2]){
  fs.mkdirSync(process.argv[2],{recursive:true})
  for(const [i,r]of good.entries())fs.writeFileSync(path.join(process.argv[2],String(i+1).padStart(3,'0')+'-'+path.basename(r.name,'.fzz')+'.tgarden'),JSON.stringify(r.copy))
  fs.writeFileSync(path.join(process.argv[2],'index.json'),JSON.stringify(rows.map(({copy,...r})=>({...r,added:!!copy})),null,2))
 }
 assert.equal(rows.length,24);assert.equal(good.length,24)
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,300));process.exitCode=1})