// Engineering reports. Inputs use the same coordinates and net identifiers as the editor.
function importPinTable(text){
 const lines=text.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 if(!lines.length)throw Error('请粘贴引脚表')
 if(/^(pin|编号|脚号|序号)[,\t，]/i.test(lines[0]))lines.shift()
 const list=lines.map(s=>{
  const fields=s.split(/[,，\t]/).map(x=>x.trim())
  if(!/^[1-9]\d*$/.test(fields[0])||!fields[1]||fields[1].length>120)throw Error('每行需要正整数脚号、引脚名称，用逗号或制表符分隔')
  return [Number(fields[0]),fields[1]]
 }).sort((a,b)=>a[0]-b[0])
 if(!list.length||list.length>256)throw Error('支持 1–256 个引脚')
 list.forEach(([n],i)=>{if(n!==i+1)throw Error('编号重复或不连续，预期 '+(i+1)+'，实际 '+n)})
 return list.map(a=>a[1])
}
function libraryMatch(text){
 const range=/^(?:pins|引脚)\s*[:：]\s*(\d+)\s*[-~至]\s*(\d+)$/.exec(text)
 if(range)return p=>p.pins.length>=+range[1]&&p.pins.length<=+range[2]
 const names=/^(?:pin|脚名)\s*[:：]\s*(.+)$/.exec(text)
 if(names){
  const groups=[['地','接地','gnd','vss'],['电源','电源正','vcc','vdd'],['输入','in','input'],['输出','out','output'],['复位','reset','rst'],['时钟','clk','clock'],['接收','rx','rxd'],['发送','tx','txd']]
  const aliases=groups.find(g=>g.includes(names[1]))||[names[1]]
  return p=>p.pins.some(k=>String(k).toLowerCase().split(/[^a-z\u4e00-\u9fa5]+/).some(w=>aliases.includes(w)))
 }
 return p=>[p.name,p.type,p.moduleId,p.family,p.file,...(p.tags||[])].join(' ').toLowerCase().includes(text)
}
function bandCandidates(keys){
 const values=keys.map(Number),tolerance=[null,1,2,null,null,.5,.25,.1,.05,null,5,10]
 if(![4,5].includes(values.length)||values.some(n=>!Number.isInteger(n)||n<0||n>11))throw Error('需选择 4 或 5 个色环')
 const result=[]
 for(const [direction,a] of [['正读',values],['反读',values.slice().reverse()]]){
  const digits=a.slice(0,-2),tol=tolerance[a.at(-1)]
  if(!digits[0]||digits.some(v=>v>9)||!tol)continue
  const pow=a.at(-2)
  result.push({direction,ohms:Number(digits.join(''))*10**(pow===10?-1:pow===11?-2:pow),tol})
 }
 return result
}

const Engineering=(()=>{
 'use strict'
 const mm=.254
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
 const length=pts=>pts.slice(1).reduce((s,p,i)=>s+dist(p,pts[i]),0)
 const cam=(p,b)=>[(p.x-b.x)*mm,(b.y+b.h-p.y)*mm]
 const connected=q=>Engine.analyze({...q,parts:q.parts.filter(p=>p.type!=='note')})
 function assembly(q,extra){
  const positions=pinPositions(q,'bb'),segments=[],layout=typeof Benches==='undefined'||q.wires.some(w=>!w.id)?null:Benches.plan(q,positions)
  if(!Number.isFinite(extra)||extra<0||extra>500)throw Error('余量须在 0 到 500 mm 之间')
  const rows=q.wires.map((w,i)=>{
   const pts=layout?Benches.points(w,layout,positions):[positions[w.a],...w.bb,positions[w.b]]
   if(!pts.length)throw Error(w.id+' 缺少可用插孔')
   for(let j=1;j<pts.length;j++)segments.push([i,pts[j-1],pts[j]])
   const flat=length(pts)*2.54/16
   return {id:w.id,a:w.a,b:w.b,color:w.color,flat,cut:Math.ceil((flat+extra)/5)*5,cross:0}
  })
  if(segments.length>3000)throw Error('跳线分析限 3000 段')
  const side=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
  let intersections=0
  for(const [i,a,b] of segments)for(const [j,c,d] of segments){
   if(i<=j)continue
   if(side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0){
    rows[i].cross++;rows[j].cross++;intersections++
   }
  }
  return {rows,intersections,score:Math.round(100*rows.filter(r=>r.cross).length/Math.max(1,rows.length))}
 }
 function socket(q,analysis,hole){
  if(typeof Benches!=='undefined'&&q.breadboard){
   const s=hole.trim().toUpperCase(),plan=Benches.plan(q),h=plan.a.names.get(s.includes('.')?s:'B1.'+s)
   if(!h)throw Error('请填写有效孔号，例如 B1.A1 或 B2.T+4')
   return (plan.bus.get(h.group)||[]).map(id=>[id,analysis.pinNet[id]||'—'])
  }
  const match=/^([a-j])([1-9]|[12]\d|30)$/i.exec(hole.trim())
  if(!match||!q.breadboard)throw Error('仅支持内置面包板 A1 至 J30')
  const top=match[1].toUpperCase()<'F', x=168+16*(Number(match[2])-1)
  return Object.entries(pinPositions(q,'bb')).filter(([,p])=>p.x===x&&
   (top?[148,164,180,196,212]:[260,276,292,308,324]).includes(p.y))
   .map(([id])=>[id,analysis.pinNet[id]||'—'])
 }
 function board(q,width=q.board.w*mm,height=q.board.h*mm){
  if(q.eda)throw Error('外部封装需要在源软件复核几何信息')
  if(![width,height].every(v=>Number.isFinite(v)&&v>=5&&v<=2000))throw Error('板框范围 5 到 2000 mm')
  const b=q.board.profile36?Profile36.scale(q.board,width,height):{...q.board,w:width/mm,h:height/mm},positions=pinPositions(q,'pcb')
  const profile=b.profile36?Profile36.test(b):null
  const local=p=>[(p.x-b.x)*mm,(p.y-b.y)*mm]
  const zones=Array(16).fill(0),traffic=zones.slice(),outside=[]
  const zone=p=>Math.min(3,Math.max(0,Math.floor((p.x-b.x)*4/b.w)))+4*Math.min(3,Math.max(0,Math.floor((p.y-b.y)*4/b.h)))
  const check=(p,r,id)=>{
   const edge=profile?profile.margin(local(p))-r:mm*Math.min(p.x-b.x,p.y-b.y,b.w-p.x+b.x,b.h-p.y+b.y)-r
   if(edge<.25)outside.push([id,edge])
   return edge
  }
  const pads=Object.entries(positions).map(([id,p])=>{
   zones[zone(p)]++
   return {id,xy:cam(p,b),edge:check(p,3.4*mm,id)}
  })
  let samples=0
  for(const w of q.wires){
   if(w.implicit||w.unrouted)continue
   const points=[positions[w.a],...w.pcb,positions[w.b]]
   w.pcb.forEach(p=>check(p,.7*mm,w.id))
   for(let i=1;i<points.length;i++){
    const a=points[i-1],p=points[i],d=dist(a,p)*mm
    if(profile){
     const edge=profile.margin(local(a),local(p))-.7*mm
     if(edge<.25)outside.push([w.id,edge])
    }
    const n=Math.max(1,Math.ceil(d*20/Math.min(width,height)))
    samples+=n
    if(samples>300000)throw Error('板图超出采样规模')
    for(let j=0;j<n;j++){
     const t=(j+.5)/n
     traffic[zone({x:a.x+(p.x-a.x)*t,y:a.y+(p.y-a.y)*t})]+=d/n
    }
   }
  }
  return {pads,zones,traffic,outside}
 }
 function rotation(q,id){
  const p=q.parts.find(p=>p.id===id)
  if(!p||q.eda)throw Error('请选择内置元件')
  const alt={...p,pcb:{...p.pcb,r:(p.pcb.r+90)%360}}
  const before=pinPositions(q,'pcb'),after={...before,...pinPositions({parts:[alt]},'pcb')}
  const wires=q.wires.filter(w=>w.a.startsWith(id+':')||w.b.startsWith(id+':'))
  const sum=pins=>wires.reduce((s,w)=>s+dist(pins[w.a],pins[w.b])*mm,0)
  return [sum(before),sum(after)]
 }
 function procure(items,count){
  const integer=(x,minimum)=>Number.isSafeInteger(x)&&x>=minimum&&x<=1000000
  if(!integer(count,1))throw Error('套数应为 1 至 1000000 的整数')
  return items.map(item=>{
   const {pack,stock,tiers,ids,skip}=item
   if(!integer(pack,1)||!integer(stock,0))throw Error('库存须为非负整数，包装量须为正整数')
   const needed=ids.filter(id=>!skip.includes(id)).length*count
   const shortage=Math.max(0,needed-stock)
   const packages=n=>Math.ceil(n/pack)*pack
   const prices=tiers.trim()?tiers.trim().split(/[,，]/).map(t=>{
    const m=/^\s*(\d+)\s*[:：]\s*(\d+(?:\.\d{1,6})?)\s*$/.exec(t)
    if(!m||!integer(+m[1],1)||+m[2]>1e7)throw Error('阶梯价格式如 1:0.25,100:0.16')
    return [+m[1],+m[2]]
   }).sort((a,b)=>a[0]-b[0]):[]
   if(prices.some(([n],i)=>i&&n===prices[i-1][0]))throw Error('重复的阶梯起订量')
   const offers=prices.map(([n])=>{
    const qty=packages(Math.max(n,shortage))
    const price=prices.filter(([v])=>v<=qty).at(-1)[1]
    return {qty,price,total:qty*price}
   }).sort((a,b)=>a.total-b.total||a.qty-b.qty)
   const order=shortage?(offers[0]||{qty:packages(shortage),total:null}):{qty:0,total:0}
   return {...item,needed,shortage,order,offers,remaining:stock+order.qty-needed}
  })
 }
 function plan(q,a){
  const pins=pinPositions(q,'pcb')
  return a.nets.map(n=>({
   net:n.id,key:n.pins.slice().sort().join('|'),pins:n.pins.slice(),
   points:n.pins.filter(k=>pins[k]).map(k=>({id:k,xy:cam(pins[k],q.board)})),
   pairs:n.pins.slice(1).map(k=>[n.pins[0],k])
  }))
 }
 function experiment(q,x,y,target,tolerance,seed){
  if(x===y||!Number.isInteger(seed)||seed<0||seed>4294967295||!(tolerance>0&&tolerance<=50))throw Error('请选择不同变量、公差 0–50% 和非负 32 位整数种子')
  if(q.parts.length>100||q.wires.length>400)throw Error('批量仿真限 100 个对象和 400 条连接')
  const parts=q.parts.map(p=>({...p})),px=parts.find(p=>p.id===x),py=parts.find(p=>p.id===y)
  if(![px,py].every(p=>p&&['battery','resistor'].includes(p.type)&&p.value>0))throw Error('需要两个正值直流电源或电阻')
  const ax=px.value,ay=py.value,delta=tolerance/100
  const read=(vx,vy)=>{
   px.value=vx;py.value=vy
   const a=connected({...q,parts}),v=a.readings[target]?.current
   if(!a.ok||!Number.isFinite(v))throw Error('工作点求解失败或目标无电流模型')
   return v*1000
  }
  const factors=Array.from({length:7},(_,i)=>1+delta*(i-3)/3)
  const grid=factors.map(fy=>factors.map(fx=>read(ax*fx,ay*fy)))
  let state=seed>>>0
  const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return 1+delta*(state/2147483648-1)}
  const samples=Array.from({length:128},()=>{const a=ax*random(),b=ay*random();return [a,b,read(a,b)]})
  const sorted=samples.map(r=>r[2]).sort((a,b)=>a-b)
  return {grid,x:factors.map(f=>ax*f),y:factors.map(f=>ay*f),samples,quantiles:[6,63,121].map(i=>sorted[i])}
 }
 function compare(a,b){
  if(!a.nets.length||!b.nets.length)throw Error('缺少可比对的网表')
  const sets=v=>new Set(v.nets.map(n=>n.pins.slice().sort().join('|')))
  const left=sets(a),right=sets(b)
  const removed=[...left].filter(k=>!right.has(k)),added=[...right].filter(k=>!left.has(k))
  return {equivalent:!removed.length&&!added.length,removed,added,matched:left.size-removed.length}
 }
 function review(q){
  const c=conductive(q),a=Power33.solve({...c,parts:c.parts.filter(p=>p.type!=='note')}),positions=pinPositions(c,'pcb')
  const findings=[...a.issues,...Engine.check(c,positions,a)]
  for(const w of c.wires)if(w.implicit||w.unrouted)findings.push({id:w.id,level:'warning',message:'未布线'})
  return {solved:a.ok,scenario:a.scenario,rails:a.rails,loads:a.loads,unmodeled:a.unmodeled,nets:a.nets.length,parts:q.parts.length,findings}
 }
function repair(q){
  if(q.eda||!q.parts.length||!q.wires.length)throw Error('需要带连接的内置封装工程')
  const initial=conductive(q),a=connected(initial)
  function stats(c){
   const findings=Engine.check(c,pinPositions(c,'pcb'),a)
   const unconnected=c.wires.filter(w=>w.implicit||w.unrouted).length
   return {checks:findings.length,unconnected,width:c.board.w*mm,height:c.board.h*mm}
  }
  const before=stats(initial)
  const arranged=JSON.parse(JSON.stringify(q))
  Layout.arrange(arranged,'pcb')
  function candidate(angle,order,source=arranged){
   const copy=JSON.parse(JSON.stringify(source))
   const locked=Layout.frozen(copy)
   for(const p of copy.parts)if(p.pins.length===3&&!locked.has(p.id))p.pcb.r=(p.pcb.r+angle)%360
   copy.busRoutes={}
   const c=conductive(copy)
   const positions=pinPositions(c,'pcb')
   const length=w=>dist(positions[w.a],positions[w.b])
   const wires=c.wires.slice()
   if(order===1)wires.reverse()
   if(order===2)wires.sort((a,b)=>length(a)-length(b))
   if(order===3)wires.sort((a,b)=>length(b)-length(a))
   const routed=Engine.route({...c,wires},positions)
   if(routed.error)throw Error(routed.error)
   for(const w of c.wires){
    if(w.routeLock)continue
    if(w.routeLock)continue
    const path=routed.routes[w.id]
    if(w.derived){
     if(path)copy.busRoutes[[w.a,w.b].sort().join('|')]=path
    }else if(path)Object.assign(w,path,{unrouted:false})
    else w.unrouted=true
   }
   const next=conductive(copy)
   if(!compare(a,connected(next)).equivalent)throw Error('候选网络发生变化，已拦截')
   const after=stats(next)
   const moved=copy.parts.filter((p,i)=>dist(p.pcb,q.parts[i].pcb)>.0001).map(p=>p.id)
   const improved=after.checks<=before.checks&&after.unconnected<=before.unconnected&&after.checks+after.unconnected<before.checks+before.unconnected
   return {before,after,moved,improved,copy}
  }
  let best=candidate(0,0)
  if(q.wires.length<=64&&q.parts.length<=64&&q.parts.some(p=>p.pins.length===3)){
   for(const [angle,order] of [[0,1],[0,2],[0,3],[90,0],[270,0],[180,0],[180,1],[90,2],[270,3]]){
    if(!best.after.unconnected&&!best.after.checks)break
    const trial=candidate(angle,order)
    if(trial.after.checks<=best.after.checks&&trial.after.unconnected<=best.after.unconnected&&
       trial.after.checks+trial.after.unconnected<best.after.checks+best.after.unconnected)best=trial
   }
   if(best.after.unconnected||best.after.checks){
    const alt=JSON.parse(JSON.stringify(q))
    // Preserve a compact packing option for legacy three-terminal footprints.
    Layout.arrange(alt,'pcb',true)
    for(const order of [0,2,1,3]){
     const trial=candidate(0,order,alt)
     if(trial.after.checks<=best.after.checks&&trial.after.unconnected<=best.after.unconnected&&
        trial.after.checks+trial.after.unconnected<best.after.checks+best.after.unconnected)best=trial
     if(!best.after.unconnected&&!best.after.checks)break
    }
   }
  }
  return best
 }

 return {repair,assembly,socket,board,rotation,procure,plan,experiment,compare,review}
})()
