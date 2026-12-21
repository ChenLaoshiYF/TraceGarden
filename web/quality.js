// Workbench checks. Pure computations never change the open design.
const Quality=(()=>{
 'use strict'
 const requireValue=(ok,msg)=>{if(!ok)throw Error(msg)}
 const pinId=k=>k.split(':')[0]
 const number=(s,min=-Infinity,max=Infinity)=>{
  const n=Number(s)
  requireValue(typeof s==='number'||typeof s==='string'&&s.trim()!=='','数值不能为空')
  requireValue(Number.isFinite(n)&&n>=min&&n<=max,'数值超出范围，请核对单位')
  return n
 }
 function isolate(q){
  requireValue(!q.eda&&q.parts.length<=48&&q.wires.length<=120,'提取限 48 个内置器件和 120 条导线。')
  const solve=t=>Engine.analyze({...conductive(t),parts:t.parts.filter(p=>p.type!=='note')})
  const issue=solve(q).issues.find(i=>i.level==='error'&&[2,3,8,12,13].includes(i.code))
  requireValue(issue,'未发现可提取的参数、短路、奇异矩阵或不收敛错误。')
  const keep=t=>solve(t).issues.some(i=>i.code===issue.code&&i.id===issue.id)
  const {name,board,breadboard,parts,wires}=q
  let out={...blank(name+' · 故障复现'),board,breadboard,parts,wires}
  let changed=true,steps=0
  while(changed){
   changed=false
   for(const p of out.parts.slice()){
    const candidate={...out,parts:out.parts.filter(t=>p!==t),wires:out.wires.filter(w=>pinId(w.a)!==p.id&&pinId(w.b)!==p.id)}
    steps++
    if(keep(candidate)){changed=true;out=candidate}
   }
   for(const w of out.wires.slice()){
    const candidate={...out,wires:out.wires.filter(v=>v!==w)}
    steps++
    if(keep(candidate)){changed=true;out=candidate}
   }
   requireValue(steps<1500,'超过 1500 次求解，请先缩小工程。')
  }
  return {q:validate(JSON.parse(JSON.stringify(out))),issue,steps}
 }
 function confidence(text){
  const list=String(text).trim().split(/[\s,，;；]+/).map(s=>number(s,-1e15,1e15))
  const n=list.length
  requireValue(n>=2&&n<=31,'每组需 2 至 31 次独立重复测量。')
  const mean=list.reduce((s,y)=>s+y,0)/n
  const sd=Math.sqrt(list.reduce((s,y)=>s+(y-mean)**2,0)/(n-1))
  const t=[12.7062,4.30265,3.18245,2.77645,2.57058,2.44691,2.36462,2.306,2.26216,2.22814,2.20099,2.17881,2.16037,2.14479,2.13145,2.11991,2.10982,2.10092,2.09302,2.08596,2.07961,2.07387,2.06866,2.0639,2.05954,2.05553,2.05183,2.04841,2.04523,2.04227][n-2]
  const margin=t*sd/Math.sqrt(n)
  return {n,mean,sd,low:mean-margin,high:mean+margin}
 }
 function lots(q,entries){
  const groups=new Map(),seen=new Set(),parts=new Map(q.parts.map(p=>[p.id,p]))
  requireValue(entries.trim().length>0&&entries.length<=65536,'请输入位号、批次、状态。')
  for(const [j,line] of entries.trim().split(/\r?\n/).entries()){
   const fields=line.split(/[,，\t]/).map(s=>s.trim())
   const [id,lot,result]=fields,p=parts.get(id)
   requireValue(p&&lot&&fields.length===3&&['通过','故障'].includes(result)&&!seen.has(id),'第 '+(j+1)+' 行位号无效、重复或记录不完整。')
   seen.add(id)
   const key=JSON.stringify([p.moduleId||p.type,p.value,lot])
   if(!groups.has(key))groups.set(key,{lot,part:p.moduleId||p.type,value:caption(p),total:0,faults:[]})
   const g=groups.get(key);g.total++
   if(result==='故障')g.faults.push(id)
  }
  return [...groups.values()].sort((a,b)=>b.faults.length/b.total-a.faults.length/a.total)
 }
 function symptoms(q,a,what,limit){
  number(limit,0,1e6)
  const records=q.workshop?.inspection?.records||{}
  const rows=[]
  for(const net of a.nets){
   const rec=records[net.pins.slice().sort().join('|')]||{}
   const expected=net.voltage,observed=rec.volts==null||String(rec.volts).trim()===''?null:Number(rec.volts)
   const diff=Number.isFinite(observed)&&Number.isFinite(expected)?observed-expected:null
   const hit=what==='未测'?(!rec.result||rec.result==='未测'):what==='偏高'?diff!==null&&diff>limit:what==='偏低'?diff!==null&&diff< -limit:what===rec.result
   if(hit)rows.push([net.id,net.pins.join(' / '),unit(expected,'V'),unit(observed,'V'),unit(diff,'V'),rec.note||''])
  }
  return rows
 }
 function reuse(q,inventory,extra){
  const lengths=String(inventory).trim().split(/[,，\s]+/).map(s=>number(s,1,5000)).sort((a,b)=>a-b)
  const rows=Engineering.assembly(q,extra).rows.sort((a,b)=>b.cut-a.cut)
  return rows.map(r=>{
   const i=lengths.findIndex(n=>n>=r.cut)
   const used=i===-1?0:lengths.splice(i,1)[0]
   return [r.id,r.a,r.b,r.cut,used||'需新线',used?used-r.cut:0]
  })
 }
 function sockets(q,a){
  requireValue(q.breadboard,'仅支持开启孔组导通的内置面包板。')
  const pins=pinPositions(q,'bb'),occupied=new Set()
  const asHole=({x,y})=>{
   const j=(x-168)/16,k=(y-148)/16
   if(!Number.isInteger(j)||!Number.isInteger(k)||j<0||j>29||k<0||k>11||k===5||k===6)return
   const row=k>6?k-2:k
   return {side:row<5?0:1,col:j+1,no:'ABCDEFGHIJ'[row]+(j+1)}
  }
  const group=new Map()
  for(const [key,t] of Object.entries(pins)){
   const h=asHole(t)
   if(!h)continue
   occupied.add(h.no)
   const net=a.pinNet[key]
   if(!group.has(net))group.set(net,[])
   group.get(net).push(h)
  }
  const probes=[]
  for(const net of a.nets){
   let hole=''
   for(const h of group.get(net.id)||[]){
    const order=h.side?'JIHGF':'ABCDE'
    for(const row of order)if(!occupied.has(row+h.col)){hole=row+h.col;break}
    if(hole)break
   }
   probes.push([net.id,net.pins[0],hole||'无空孔'])
  }
  const trench=[]
  for(const p of q.parts)if(p.type==='custom'&&p.pins.length>=4&&p.pins.length%2===0){
   const h=p.pins.map((s,i)=>asHole(pins[p.id+':'+i])),mid=h.length/2
   const ok=h.every(Boolean)&&new Set(h.map(x=>x.no)).size===h.length&&h.slice(0,mid).every((t,i)=>t.side===h[0].side&&h.at(-1-i).side!==t.side&&h.at(-1-i).col===t.col)
   trench.push([p.id,p.pins.length,ok?'跨沟槽':'检查排布及朝向'])
  }
  return {trench,probes}
 }

 function stack({h,t,w,er,via,plate,count,amps,thickness}){
  number(h,.005,10);number(t,.001,.5);number(w,.01,20);number(er,1,30)
  number(via,.05,5);number(plate,.001,.2);number(amps,0,100);number(thickness,.1,10)
  requireValue(Number.isInteger(count)&&count>0&&count<=500,'过孔并联数为 1 至 500 的整数')
  // Quasi-static thin-strip approximation (no soldermask or copper roughness).
  const u=w/h,eff=(er+1)/2+(er-1)/2*(1/Math.sqrt(1+12/u)+(u<1?.04*(1-u)**2:0))
  const z=u<=1?60/Math.sqrt(eff)*Math.log(8/u+.25*u):120*Math.PI/Math.sqrt(eff)/(u+1.393+.667*Math.log(u+1.444))
  const area=Math.PI*plate*(via+plate)*count
  const barrel=.01724*thickness/area
  return {z,eff,area,barrel,drop:barrel*amps,per:amps/count,segment:.01724/(t*w)}
 }
 function wireReport(q,a,rules){
  requireValue(!q.eda,'外部封装和原始铜图形请在原软件检查。')
  const positions=pinPositions(q,'pcb'),stackup=stack(rules),segments=[],rows=[]
  for(const w of q.wires){
   if(w.unrouted||w.implicit)continue
   const path=[positions[w.a],...w.pcb,positions[w.b]]
   let length=0
   for(let i=1;i<path.length;i++){
    const u=path[i-1],v=path[i]
    length+=Math.hypot(v.x-u.x,v.y-u.y)*.254
    if(u.x!==v.x||u.y!==v.y)segments.push({u,v,net:a.pinNet[w.a],id:w.id,layer:w.layer})
   }
   const r=length*stackup.segment
   rows.push([w.id,a.pinNet[w.a],w.layer?'底':'顶',length,r,r*rules.amps])
  }
  requireValue(segments.length<=1500,'邻近长度分析限 1500 段铜线。')
  const runs=[]
  for(const [i,s] of segments.entries()){
   const dx=s.v.x-s.u.x,dy=s.v.y-s.u.y,length=Math.hypot(dx,dy),x=dx/length,y=dy/length
   const project=t=>(t.x-s.u.x)*x+(t.y-s.u.y)*y
   for(let j=0;j<i;j++){
    const b=segments[j]
    if(s.layer!==b.layer||s.net===b.net||Math.abs(x*(b.v.y-b.u.y)-y*(b.v.x-b.u.x))>1e-7)continue
    const spacing=Math.abs(x*(b.u.y-s.u.y)-y*(b.u.x-s.u.x))*.254-rules.w
    if(spacing>rules.near)continue
    const left=project(b.u),right=project(b.v)
    const overlap=Math.min(length,Math.max(left,right))-Math.max(0,Math.min(left,right))
    if(overlap>1e-7)runs.push([s.net,b.net,s.id,b.id,spacing,overlap*.254])
    requireValue(runs.length<=5000,'平行段过多，请缩小工程。')
   }
  }
  const ground=[]
  for(const n of a.nets){
   const types=new Set(),labels=[]
   for(const k of n.pins){
    const [id,i]=k.split(':'),p=q.parts.find(p=>p.id===id),role=p?.pins[i]?.trim().toUpperCase()
    if(['AGND','DGND','GNDA','GNDD'].includes(role)){
     types.add(role==='AGND'||role==='GNDA'?'A':'D')
     labels.push(id+'.'+role)
    }
   }
   if(labels.length)ground.push([n.id,labels.join(' / '),types.size===2?'模拟地与数字地同网，复核汇接点':'单类地'])
  }
  return {rows,runs,ground}
 }
 function worksheet(q,a,art,answers){
  const rows=a.nets.filter(n=>n.pins.length>=2)
  requireValue(rows.length&&rows.length<=40,'需要 1 到 40 个有连接的网络。')
  const y=558+rows.length*32
  const line=(t,x,k,size=15)=>label(x,k,t,size,'#18324d','style="text-anchor:start"')
  const schematic=art.replace(/<svg\b[^>]*viewBox=/,'<svg x="30" y="90" width="940" height="370" viewBox=')
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="'+(y+180)+'" viewBox="0 0 1000 '+(y+180)+'">'+
   rect(0,0,1000,y+180,0,'#fff')+line(q.name.slice(0,36)+' · '+(answers?'参考读数':'电路实验记录'),32,42,23)+
   line('班级 ____________　姓名 ____________　日期 ____________　仪表编号 ____________',32,76)+schematic+
   line('1　辨认电源极性和参考节点。根据图中连接预测各网络电位，仿真后填写偏差。',32,490)+
   line('网络　　　　　引脚　　　　　　　　　　　　　　预测 V　　　　　　仿真 V　　　　　　偏差 V',32,526)+
   rows.map((n,i)=>{const j=558+i*32
    return line(n.id,32,j)+line(n.pins.join(' / ').slice(0,33),145,j)+line('_________',510,j)+
     line(answers?unit(n.voltage,'V'):'_________',660,j)+line('_________',835,j)
   }).join('')+
   line('2　改变 '+(q.parts.find(p=>p.type==='resistor')?.id||'一个器件参数')+'，重新仿真。哪两个节点的电位变化最大？请解释原因。',32,y+28)+
   line('______________________________________________________________________________________',32,y+70)+
   line('模型范围　'+(a.unmodeled.length?'部分器件按开路处理，请查阅设计检查。':a.ok?'直流近似，独立供电区域分别选取参考点。':'尚未求解，先检查电源与连接。'),32,y+124)+'</svg>'
 }

 function fabrication(q,profiles,mode){
  requireValue(!q.eda,'仅统计内置圆形通孔焊盘。')
  const count=q.parts.filter(p=>p.type!=='note').reduce((n,p)=>n+p.pins.length,0)
  requireValue(count>0,'项目没有可用焊盘。')
  const dia=mode==='tht'?1:.8,pad=6.8*.254,trace=1.4*.254
  return profiles.map(row=>{
   const [name,minTrace,minDrill,ring,tol,maxWidth,maxHeight]=row
   ;[minTrace,minDrill,ring,tol,maxWidth,maxHeight].forEach(n=>number(n,0,5000))
   requireValue(name&&maxWidth&&maxHeight&&tol<dia,'板厂参数无效，复核板尺寸和孔径公差。')
   const least=(pad-dia-tol)/2,flags=[]
   if(trace<minTrace)flags.push('线宽')
   if(dia-tol<minDrill)flags.push('下限孔径')
   if(least<ring)flags.push('最小环宽')
   if(q.board.w*.254>maxWidth||q.board.h*.254>maxHeight)flags.push('板尺寸')
   return [name,count,dia,+((dia-tol).toFixed(5)),+((dia+tol).toFixed(5)),+least.toFixed(5),flags.join('、')||'所选参数内']
  })
 }
 function materials(designs){
  requireValue(designs.length>1,'至少添加两份可转换工程。')
  const groups=new Map()
  for(const [i,q] of designs.entries()){
   for(const p of q.parts){
    if(['note','ground'].includes(p.type))continue
    const spec=[p.type,p.name,p.value,p.moduleId||'',p.pins,p.type==='led'?p.color:'']
    const k=JSON.stringify(spec)
    if(!groups.has(k))groups.set(k,{name:partTitle(p),value:caption(p),module:p.moduleId||p.type,qty:designs.map(()=>0)})
    groups.get(k).qty[i]++
   }
  }
  return [...groups.values()].map(g=>[g.name,g.value,g.module,g.qty.reduce((a,b)=>a+b,0),...g.qty])
 }
 function changes(before,after){
  const profile=q=>{
   const links=new Map(),a=Engine.analyze(conductive(q))
   for(const n of a.nets)for(const k of n.pins)links.set(k,n.pins)
   return new Map(q.parts.filter(p=>p.type!=='note').map(p=>{
    const pins=p.pins.map((_,i)=>links.get(p.id+':'+i)?.slice().sort().join('|'))
    return [p.id,{p,pins,signature:JSON.stringify([p.type,p.name,p.value,p.tap,p.pulse,p.generator,p.scope,p.opamp,p.moduleId,p.pins])}]
   }))
  }
  requireValue([before,after].every(q=>q.parts.reduce((sum,p)=>sum+p.pins.length,0)<=1200),'版本摘要限每份工程 1200 脚。')
  const a=profile(before),b=profile(after),rows=[]
  const classify=p=>({battery:'供电',ground:'供电',current:'激励',vcvs:'受控源',npn:'晶体管',pnp:'晶体管',capacitor:'储能与滤波',inductor:'储能与滤波',switch:'开关',led:'指示',resistor:'电阻网络',pot:'电阻网络',ammeter:'仪表',voltmeter:'仪表',ohmmeter:'仪表'})[p.type]||'其他'
  for(const id of new Set([...a.keys(),...b.keys()])){
   const u=a.get(id),v=b.get(id),kinds=[]
   if(!u)kinds.push('新增')
   else if(!v)kinds.push('移除')
   else{
    if(u.signature!==v.signature)kinds.push('参数或型号')
    if(JSON.stringify(u.pins)!==JSON.stringify(v.pins))kinds.push('连接变化')
    if(['x','y','r'].some(k=>u.p.pcb[k]!==v.p.pcb[k]))kinds.push('PCB 位置')
   }
   if(kinds.length)rows.push([classify((v||u).p),id,kinds.join(' / '),u?caption(u.p):'—',v?caption(v.p):'—'])
  }
  return rows.sort((x,y)=>x[0].localeCompare(y[0])||x[1].localeCompare(y[1]))
 }

 function decoupling(q,a){
  const positions=pinPositions(q,'pcb'),ground=new Set(),b=q.board,rows=[],zones=Array(16).fill(null)
  const caps=new Map()
  for(const p of q.parts)for(const [i,name] of p.pins.entries()){
   if(p.type==='ground'||p.type==='battery'&&i===1||/^(?:AGND|DGND|GND|VSS)$/i.test(name.trim()))ground.add(a.pinNet[p.id+':'+i])
  }
  for(const c of q.parts)if(c.type==='capacitor'&&c.pins.length===2){
   for(const i of [0,1]){
    const key=c.id+':'+i,net=a.pinNet[key]
    if(ground.has(net)||!ground.has(a.pinNet[c.id+':'+(1-i)]))continue
    if(!caps.has(net))caps.set(net,[])
    caps.get(net).push(key)
   }
  }
  for(const p of q.parts)for(const [i,name] of p.pins.entries()){
   if(!/^(?:VCC|VDD|AVDD|AVCC|DVDD|DVCC|VS\+|V\+)(?:\b|$|\d)/i.test(name.trim()))continue
   const pin=p.id+':'+i,pos=positions[pin]
   let cap='',mm=Infinity
   for(const k of caps.get(a.pinNet[pin])||[]){
    const v=positions[k],d=Math.hypot(pos.x-v.x,pos.y-v.y)*.254
    if(d<mm){cap=k;mm=d}
   }
   const x=Math.floor((pos.x-b.x)*4/b.w),y=Math.floor((pos.y-b.y)*4/b.h),j=y*4+x
   if(x>=0&&y>=0&&x<4&&y<4)zones[j]=Math.max(zones[j]||0,mm)
   rows.push({pin,cap,mm})
  }
  return {zones,rows}
 }
 return {decoupling,fabrication,materials,changes,isolate,confidence,lots,symptoms,reuse,sockets,stack,wireReport,worksheet,number}
})()
