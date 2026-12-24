// Multi-pin breakout and strip-aware routing. Unknown packages are functional adapters.
const Assembly18=(()=>{
 const dualModels=['TLV9062','TLV9002','OPA2991','TLV9102']
 const normalized=r=>String(r.model||'').toUpperCase().replace(/\s/g,'')
 function pack(rows){
  const used=new Set(),result=[]
  for(const a of rows){
   if(used.has(a))continue
   const model=normalized(a)
   if(a.type!=='amp'||!dualModels.includes(model)){result.push(a);continue}
   const b=rows.find(t=>t!==a&&t.type==='amp'&&!used.has(t)&&normalized(t)===model&&
    t.nets[2]===a.nets[2]&&t.nets[3]===a.nets[3]&&t.nets[4]!==a.nets[4])
   if(!b){result.push(a);continue}
   if(a.nets.length!==5||b.nets.length!==5||a.ref===b.ref||!a.ref||!b.ref)throw Error('请检查双运放位号和端点')
   used.add(a);used.add(b)
   const [u,v]=/B$/i.test(a.ref)||/A$/i.test(b.ref)?[b,a]:[a,b]
   result.push({...u,type:'ic',model,ref:u.ref+'_'+v.ref,dual19:[u.ref,v.ref],
    pins:['OUT A','IN− A','IN+ A','VS−','IN+ B','IN− B','OUT B','VS+'],
    nets:[u.nets[4],u.nets[1],u.nets[0],u.nets[2],v.nets[0],v.nets[1],v.nets[4],u.nets[3]]})
  }
  return result
 }
 function adapter(r){
  const model=r.model.toUpperCase().replace(/\s/g,'')
  if(r.dual19&&dualModels.includes(model))return {count:8,pads:[1,2,3,4,5,6,7,8],name:'SOIC-8 → DIP · A+B',units:r.dual19}
  if(r.type==='amp'){
   if(['TLV9062','TLV9002','TSV912','MCP6292','OPA2991','TLV9102'].includes(model))return {count:8,pads:[3,2,4,8,1],name:dualModels.includes(model)?'SOIC-8 → DIP · A':'双运放 A · 待核脚序'}
   if(model==='OPA4354'){
    const ch=/[0-9]([ABCD])$/i.exec(r.ref)?.[1].toUpperCase()||'A'
    const pads={A:[3,2,11,4,1],B:[5,6,11,4,7],C:[10,9,11,4,8],D:[12,13,11,4,14]}
    return {count:14,pads:pads[ch],name:'OPA4354 · 独立 14 脚转接 '+ch+' · 核对空闲通道'}
   }
   if(model==='OPA328')return {count:8,pads:[3,4,2,5,1],name:'OPA328 · SOT-23 直序转接 1–5'}
   if(model==='OPA206')return {count:8,pads:[3,2,4,7,6],name:'OPA206 · SOIC-8 直序转接'}
   if(model==='TLV9001')return {count:8,pads:[3,4,2,5,1],name:'SOT-23 直序转接 1–5'}
   if(['OPA192','TLV170'].includes(model))return {count:8,pads:[3,2,4,7,6],name:'SOIC-8 → DIP'}
   return {count:8,pads:[3,2,4,7,6],name:'功能转接 · 待核脚序'}
  }
  const ic=model==='THS4551'?{count:8,name:'THS4551 · DGK',lookup:{'IN-':1,VOCM:2,'VS+':3,'OUT+':4,'OUT-':5,'VS-':6,PD:7,'IN+':8}}:
   model==='INA826'?{count:8,name:'INA826 · SOIC-8',lookup:{'IN-':1,RG1:2,RG2:3,'IN+':4,'VS-':5,REF:6,OUT:7,'VS+':8}}:
   model==='ADS7057'?{count:8,name:'ADS7057 · 8 脚转接',lookup:{CS:1,SDO:2,SCLK:3,DVDD:4,GND:5,AVDD:6,AINP:7,AINM:8}}:
   model==='ADS8319'?{count:10,name:'ADS8319 · DGS 直序转接',lookup:{REFIN:1,VA:2,'+IN':3,INP:3,'-IN':4,INM:4,GND:5,CONVST:6,SDO:7,SCLK:8,SDI:9,VBD:10}}:
   model==='AMC23C14'?{count:8,name:'AMC23C14 · DWV 直序转接',lookup:{VDD1:1,IN:2,REF:3,GND1:4,GND2:5,OUT1:6,OUT2:7,VDD2:8}}:
   model==='DAC121S101QML-SP'?{count:10,name:'DAC121S101QML-SP · 10 脚直序转接',lookup:{VA:1,VOUT:4,SYNC:7,SCLK:8,DIN:9,GND:10}}:
   model==='SN6505B'?{count:8,name:'SN6505B · 6 脚直序转接',lookup:{D1:1,VCC:2,D2:3,GND:4,EN:5,CLK:6}}:
   model==='TPS7A3901'?{count:12,name:'TPS7A3901 · 11 为散热焊盘',lookup:{INP:1,EN:2,'NR/SS':3,GND:4,INN:5,OUTN:6,FBN:7,BUF:8,FBP:9,OUTP:10,PAD:11}}:
   /^DAC80501Z?DQF[TR]?$/.test(model)?{count:8,name:'DAC80501 · WSON-8 DQF',lookup:{VDD:1,VOUT:2,AGND:3,SPI2C:4,'SCLK/SCL':5,'SYNC/A0':6,'SDIN/SDA':7,VREFIO:8}}:
   /^XTR200DQC[RT]?$/.test(model)?{count:12,name:'XTR200 DQC · 定制转接 11 为散热焊盘',lookup:{INPUT:1,MODE:2,EF:3,OD:4,VSP:5,OUT:6,IS:7,VG:8,GND:9,SET:10,PAD:11}}:
   ['TLC555-Q1','TLC555'].includes(model)?{count:8,name:'TLC555 · SOIC-8',lookup:{GND:1,TRIG:2,OUT:3,RESET:4,CONT:5,THRES:6,DISCH:7,VDD:8}}:
   model==='TLV1704-SEP'?{count:14,name:'TLV1704-SEP · TSSOP-14 通道 1',lookup:{'IN+':5,'IN-':4,'V-':12,'V+':3,OUT:2}}:
   /^TLV431[AB]?$/.test(model)?{count:8,name:'TLV431 · DBZ 直序转接 1–3',lookup:{REF:1,K:2,A:3}}:
   /^TLV40[2345]1(?:R1|R2|R5|R7)?$/.test(model)?{count:8,name:'DSBGA → 定制排针 1=A1 2=A2 3=B1 4=B2',lookup:{OUT:1,IN:2,'V+':3,'V-':4}}:
   /^INA185A[1-4]$/.test(model)?{count:8,name:'INA185 · DRL 直序转接 1–6',lookup:{OUT:1,GND:2,'IN+':3,'IN-':4,REF:5,VS:6}}:
   /^INA190A[1-5]$/.test(model)?{count:8,name:'INA190 · DDF 直序转接',lookup:{VS:1,ENABLE:2,REF:3,GND:4,OUT:5,'IN+':7,'IN-':8}}:
   /^INA381A\d$/.test(model)?{count:10,name:'INA381 · 10 引脚直序转接',lookup:{INP:1,VS:2,ALERT:3,RESET:4,GND:5,CMPREF:7,CMPIN:8,OUT:9,INN:10}}:
   /^INA214[ABC]?$/.test(model)?{count:8,name:'INA214 · DCK 直序转接 1–6',lookup:{REF:1,GND:2,'V+':3,'IN+':4,'IN-':5,OUT:6}}:null
  if(ic){
   const pads=r.pins.map(t=>{
    const name=t.toUpperCase().replace(/[−–]/g,'-').replace(/\s/g,'').replace(/^\//,'')
    const alias=model.startsWith('INA381')?{'IN+':'INP','IN-':'INN','V+':'VS'}:{INP:'IN+',INN:'IN-',VS:'V+'}
    return ic.lookup[name]||ic.lookup[name==='VCC'?'VS':alias[name]||name]
   })
   if(pads.every(Number.isInteger)&&new Set(pads).size===pads.length)return {count:ic.count,pads,name:ic.name+(pads.length<Object.keys(ic.lookup).length?' · 缺脚待核':'')}
  }
  return {count:Math.max(8,Math.ceil(r.pins.length/2)*2),pads:r.pins.map((_,i)=>i+1),name:'功能转接 · 待核脚序'}
 }
 function valid(p){
  const {count,pads}=p.adapter18||{}
  if(p.adapter18?.units&&(!Array.isArray(p.adapter18.units)||p.adapter18.units.length!==2||p.type!=='custom'||p.pins.length!==8||count!==8||pads?.join?.(',')!=='1,2,3,4,5,6,7,8'))return false
  return ['custom','npn','pnp'].includes(p.type)&&Number.isInteger(count)&&count>=8&&count<=32&&count%2===0&&
   Array.isArray(pads)&&pads.length===p.pins.length&&new Set(pads).size===pads.length&&pads.every(x=>Number.isInteger(x)&&x>0&&x<=count)
 }
 function pins(p,v){
  const {count,pads}=p.adapter18,d=v==='bb'?16:10
  return pads.map(i=>({x:((i<=count/2?i-1:count-i)-(count/2-1)/2)*d,y:(i<=count/2?1:-1)*d*1.5}))
 }
 function art(p){
  const w=p.adapter18.count*4
  let s=rect(-w,-19,w*2,38,4,'#202932','stroke="#889193"')
  for(let i=0;i<p.adapter18.count/2;i++)for(const sign of [-1,1])s+=rect(-w+5+i*16,sign===1?17:-24,6,7,1,'url(#steel)')
  return s+dot(-w+7,11,2.5,'#cfb387')+label(0,2,p.name.slice(0,11),8,'#e0e1d7')
 }
 function build(rows,combine=false,compactCaps=false){
  if(rows.some(r=>r.unverified23))throw Error('请先逐项核对推断位号、缺失器件及引脚')
  if(new Set(rows.map(r=>r.ref)).size!==rows.length)throw Error('位号重复，请修改')
  for(const p of rows)if(p.type==='ic'&&/^TLC555(?:-Q1)?$/i.test(p.model)&&(p.pins.length!==8||!adapter(p).name.startsWith('TLC555')))throw Error('555 需核对完整八脚连接')
  if(combine){
   if(rows.some(r=>r.type==='amp'&&r.nets[2]===r.nets[3]))throw Error('双运放供电短接')
   rows=pack(rows)
  }
  let best,error
  const trials=[0,130,430,1200,2400,-1]
  if(rows.length<=24)trials.push(-2,-3,-4)
  if(rows.length<=16&&rows.filter(p=>p.type==='amp'||p.type==='ic').length>=2)trials.push(-5,-6,-7,-8,-9,-10)
  for(const penalty of trials){
   try{
    const x=place(rows,penalty,compactCaps)
    if(!best||x.jumpers<best.jumpers)best=x
    if(x.jumpers===0)break
   }catch(e){error=e}
  }
  if(!best)throw error
  const q=best.q
  // Keep original diagram geometry but avoid an arbitrary page origin and route
  // editable explicit connections orthogonally.
  if(typeof Layout!=='undefined'){
   const x=Math.min(...q.parts.map(p=>p.sch.x)),y=Math.min(...q.parts.map(p=>p.sch.y))
   for(const p of q.parts){p.sch.x-=x-100;p.sch.y-=y-100}
   Layout.routeSchematic(q)
  }
  validate(q)
  return best
 }
 function place(rows,penalty,compactCaps){
  if(!rows.length||rows.length>60)throw Error('单板排布需要 1–60 个器件')
  const q=blank('识图 · 多引脚复核'),nets=new Map(),inside=new Map(),taken=new Set(),blocked=new Set()
  q.breadboard=true;q.benches14=[{kind:'plain',x:0,y:0,cuts:[]}]
  const board=Benches.atlas(q),hole=(col,y)=>board.names.get('B1.'+'ABCDEFGHIJ'[y]+col)
  const units=[],passive=[],external=[]
  const ids=new Set(['GND18'])
  const cleanId=s=>s.replace(/[^a-zA-Z0-9_-]/g,'_')
  for(const [i,r] of rows.entries()){
   if(!r.nets.length||r.nets.some(n=>!n.trim()))throw Error(r.ref+' 有未识别端点')
   let t=r.type,val=Number(r.value),spec,op=false
   if(t==='amp'&&r.nets[2]===r.nets[3])throw Error(r.ref+' 正负电源同网')
   if(t==='battery'&&r.nets[0]===r.nets[1])throw Error(r.ref+' 电源短接')
   if(t==='amp'||t==='ic'){
    op=t==='amp';spec=adapter(r);t='custom';val=0
   }else if(t==='npn'||t==='pnp'){spec=adapter(r)}else if(t==='input'){t=/^I/i.test(r.ref)?'current':'battery';val=0}
   else if(t==='switch'){val=0}
   else if(t!=='ground'&&(r.value===''||!Number.isFinite(val)||(t!=='battery'&&val<=0)))throw Error(r.ref+' 请核对数值')
   const sch=pos(Math.round(r.x*5),Math.round(r.y*5),r.h>r.w&&!spec?90:0)
   const p={...template(t,r.model||r.ref,spec?r.pins:undefined,val),id:cleanId(r.ref),bb:pos(0,0),sch,pcb:pos(130+i%7*120,100+Math.floor(i/7)*125)}
   if(!/^[a-zA-Z][\w-]{0,30}$/.test(p.id)||p.pins.length!==r.nets.length)throw Error('请核对位号及端点 '+r.ref)
   if(ids.has(p.id))throw Error('位号重复或保留 '+p.id)
   ids.add(p.id)
   if(t==='battery'&&r.adjustableSignal)p.generator={...generatorDefault}
   if(spec){
    p.adapter18=spec
    if(op)p.opamp={gain:1e5,gbw:r.model==='OPA206'?3.6e6:r.model==='OPA328'?40e6:1e6}
    units.push([p,r])
   }else if(['resistor','diode','capacitor','inductor','switch','led'].includes(t))passive.push([p,r])
   else if(['current','battery','ground'].includes(t))external.push([p,r])
   else throw Error('暂未支持此封装 '+t)
   q.parts.push(p)
   r.nets.forEach((n,j)=>{
    if(!nets.has(n))nets.set(n,[])
    nets.get(n).push(p.id+':'+j)
   })
  }
  function occupy(n,h,id){
   if(!inside.has(n))inside.set(n,new Map())
   if(!inside.get(n).has(h.group))inside.get(n).set(h.group,{h,id})
   taken.add(h.group)
   blocked.add(h.name)
  }
  if(penalty===-1)passive.reverse()
  if(penalty===-2)passive.sort((a,b)=>Number(b[0].type==='capacitor')-Number(a[0].type==='capacitor'))
  if(penalty===-3||penalty<=-8)units.reverse()
  const gap=penalty<=-5?[2,4,7][(-penalty-5)%3]:5
  if(penalty===-4)passive.sort((a,b)=>nets.get(b[1].nets[0]).length-nets.get(a[1].nets[0]).length)
  const width=units.reduce((m,[p])=>m+p.adapter18.count/2+gap,0)
  if(width>64)throw Error('转接板超出可用列数')
  let col=32-Math.floor(width/2)
  for(const [p,r] of units){
   const half=p.adapter18.count/2
   p.bb=pos(hole(col,4).x+(half-1)*8,236)
   p.adapter18.pads.forEach((k,j)=>{
    const h=hole(col+(k<=half?k-1:half*2-k),k<=half?5:4)
    occupy(r.nets[j],h,p.id+':'+j)
   })
   for(let x=col;x<col+half;x++)for(const y of [4,5]){
    const h=hole(x,y);blocked.add(h.name);taken.add(h.group)
   }
   col+=half+gap
  }
  const has=(n,h)=>inside.get(n)?.has(h.group)
  const cost=(n,h)=>{
   if(taken.has(h.group)&&!has(n,h))return Infinity
   const free=board.groups.get(h.group).filter(p=>!blocked.has(p.name)).length
   if(free<2||penalty>1000&&free<3)return Infinity
   return (has(n,h)?0:inside.has(n)?300:0)+(penalty<=-5?0:free===2?penalty:free===3?penalty/6:0)
  }
  // Prefer both leads already on their target strips, then a single new strip.
  while(passive.length){
   const priority=r=>r.nets.reduce((s,n)=>s+(inside.has(n)?3:0)+nets.get(n).length*.05,0)
   if(penalty>=0||penalty<=-5)passive.sort((a,b)=>priority(b[1])-priority(a[1]))
   const [p,r]=passive.shift(),[a,b]=r.nets
   if(a===b)throw Error(p.id+' 两端意外同网')
   let best,score=Infinity
   const smallCap=compactCaps&&p.type==='capacitor'&&p.value<=1e-7
   const spans=smallCap?[1]:['capacitor','led'].includes(p.type)?[2]:p.type==='switch'?[4]:p.type==='inductor'?[6]:[6,5,4,7,8,9,10,11,12,1,2,3,13,14]
   for(const d of spans){
    if(LeadFit.packages[p.type]&&!LeadFit.valid({...p,span17:d}))continue
    for(let i=1;i<=63-d;i++)for(const y of [1,8,3,6,2,7]){
     const l=hole(i,y),u=hole(i+d,y)
     if(penalty>2000&&(y===6||y===2&&p.type!=='capacitor'||y===7&&p.type!=='capacitor'))continue
     if(penalty>1000&&p.type==='capacitor'&&(y===1||y===8))continue
     if(blocked.has(l.name)||blocked.has(u.name))continue
     if(p.type==='capacitor'&&[y-1,y+1].some(v=>(d===1?[i,i+1]:[i,i+1,i+2]).some(x=>blocked.has(hole(x,v).name))))continue
     for(const flip of [false,true]){
      const h=flip?u:l,k=flip?l:u
      if(penalty>1000&&y===3)continue
      const s=cost(a,h)+cost(b,k)+Math.abs(i+d/2-32)+Math.abs(d-6)*1.2+(d<3?6:0)
      if(s>=score)continue
      let clear=true
      for(let j=i;j<=i+d;j++)if(blocked.has(hole(j,y).name))clear=false
      if(!clear)continue
      score=s;best={i,y,d,h,k,flip}
     }
    }
   }
   if(!best)throw Error(p.id+' 没有足够插孔')
   const {i,y,d,h,k,flip}=best
   p.bb=pos((h.x+k.x)/2,h.y,flip?180:0)
   if(smallCap)p.smallCap19=true
   if(LeadFit.packages[p.type])p.span17=d
   occupy(a,h,p.id+':0');occupy(b,k,p.id+':1')
   for(let j=i;j<=i+d;j++){
    blocked.add(hole(j,y).name)
    if(p.type==='capacitor')for(const v of [y-1,y+1])if(v>=0&&v<10)blocked.add(hole(j,v).name)
   }
  }
  external.forEach(([p],i)=>p.bb=pos(190+i%5*213,30-Math.floor(i/5)*130))
  if(nets.has('GND')&&!q.parts.some(p=>p.type==='ground')){
   q.parts.push({...template('ground'),id:'GND18',reference21:nets.get('GND')[0],bb:pos(80,310),sch:pos(70,530),pcb:pos(70,430)})
   const g=q.parts.at(-1),anchor=pinPositions(q,'bb')[g.reference21]
   g.bb=pos(anchor.x,anchor.y)
   const schematic=pinPositions(q,'sch')[g.reference21]
   g.sch=pos(schematic.x,schematic.y+100)
  }
  const ps=pinPositions(q,'bb')
  const bare=Benches.plan(q)
  const space=h=>board.groups.get(h.group).filter(t=>!bare.used.has(t.name)&&!bare.blocked.has(t.name)&&!blocked.has(t.name))
  let jumpers=0
  function wire(a,b,n,internal){
   const w={a,b,id:'w'+(q.wires.length+1),color:n==='GND'?'#334155':colors[1+q.wires.length%5],layer:0,bb:[],sch:[],pcb:[],unrouted:true}
   if(internal)jumpers++
   q.wires.push(w)
  }
  for(const [n,ids] of nets){
   const bins=[...(inside.get(n)?.values()||[])],outer=ids.filter(id=>!Benches.contact(board,ps[id]))
   if(bins.length){
    const capacity=new Map(bins.map(b=>[b,space(b.h).length]))
    bins.sort((a,b)=>capacity.get(b)-capacity.get(a))
    const tree=[bins.shift()]
    while(bins.length){
     let best=Infinity,start,end
     for(const a of tree)for(const b of bins){
      if(!capacity.get(a)||!capacity.get(b))continue
      const d=Math.hypot(a.h.x-b.h.x,a.h.y-b.h.y)+Math.max(0,2-capacity.get(b))*30
      if(d<best){best=d;start=a;end=b}
     }
     if(!start)throw Error(n+' 铜条预留孔不足')
     capacity.set(start,capacity.get(start)-1);capacity.set(end,capacity.get(end)-1)
     wire(start.id,end.id,n,true)
     tree.push(end);bins.splice(bins.indexOf(end),1)
    }
    if(outer.length){
     const pick=tree.find(k=>capacity.get(k)>0)
     if(!pick)throw Error(n+' 没有可用外接孔')
     if(n==='GND'){
      // Seat returns independently where the shared strip has capacity.
      while(outer.length){
       const target=tree.find(k=>capacity.get(k)>0)
       if(!target)break
       wire(target.id,outer.shift(),n,false)
       capacity.set(target,capacity.get(target)-1)
      }
      if(outer.length)wire(ids.find(id=>!Benches.contact(board,ps[id])),outer[0],n,false)
     }else wire(pick.id,outer[0],n,false)
    }
   }
   for(let i=1;i<outer.length;i++)wire(outer[i-1],outer[i],n,false)
  }
  const freeByGroup=new Map()
  for(const [index,w] of q.wires.entries()){
   const holes=['a','b'].map(k=>bare.socketFor(w[k]))
   for(const [j,h] of holes.entries()){
    if(!h)continue
    if(!freeByGroup.has(h.group))freeByGroup.set(h.group,space(h))
    const free=freeByGroup.get(h.group)
    if(!free.length)throw Error('缺插孔 '+w.id)
    const k=j?'b':'a'
    if(!w.seat14)w.seat14={}
    const target=holes[1-j]||ps[w[j?'a':'b']]
    const diff=t=>Math.hypot(t.x-target.x,t.y-target.y)
    free.sort((a,b)=>diff(a)-diff(b))
    w.seat14[k]=free.shift().name
   }
   const a=board.names.get(w.seat14?.a)||ps[w.a],b=board.names.get(w.seat14?.b)||ps[w.b]
   if(!a.name||!b.name){
    const y=Math.min(a.y,b.y)-23-8*(index%7)
    w.bb=[{x:a.x,y},{x:b.x,y}]
   }
  }
  validate(q)
  const plan=Benches.plan(q)
  if(plan.issues.length)throw Error(plan.issues[0].message)
  for(const p of q.parts.filter(p=>!Benches.accessory(p)))for(let i=0;i<p.pins.length;i++)if(!plan.socketFor(p.id+':'+i))throw Error(p.id+' 引脚未落孔')
  const map=Engine.analyze(conductive(q)).pinNet,seen=new Set()
  for(const [n,ids] of nets){
   const key=map[ids[0]]
   if(!key||seen.has(key)||ids.some(k=>map[k]!==key))throw Error(n+' 存在非预期断路或短路')
   seen.add(key)
  }
  return {q,jumpers}
 }
 return {build,adapter,valid,pins,art,pack}
})()
