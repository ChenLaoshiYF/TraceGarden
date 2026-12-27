'use strict';
const meta={
 resistor:['电阻','R',330,['1','2'],'Ω','阻值','resistance'],
 led:['发光二极管','D',2,['A 正极','K 负极'],'V','正向压降','LED'],
 capacitor:['电容','C',1e-5,['+','−'],'F','电容量','capacitor'],
 switch:['滑动开关','SW',1,['1','2'],'','开关','switch'],
 battery:['直流电源','BT',3,['+ 正极','− 负极'],'V','电压','battery'],
 diode:['整流二极管','D',0.7,['A','K'],'V','正向压降','diode'],
 inductor:['电感','L',0.001,['1','2'],'H','电感量','inductor'],
 junction:['连接点','JX',0,['J'],'','','Junction'],
 ground:['接地','G',0,['GND'],'','','ground'],
 npn:['NPN 三极管','Q',100,['E','B','C'],'β','电流增益','BJT · NPN'],
 pnp:['PNP 三极管','Q',100,['E','B','C'],'β','电流增益','BJT · PNP'],
 pot:['线性电位器','RV',10000,['leg1','wiper','leg2'],'Ω','总阻值','Potentiometer'],
 ohmmeter:['直流欧姆表','OM',1,['COM','V','A'],'','','Ω'],
 voltmeter:['直流电压表','VM',1e7,['COM','V','A'],'Ω','输入电阻','DC V'],
 ammeter:['直流电流表','AM',.01,['COM','V','A'],'Ω','分流电阻','DC A'],
 current:['恒流源','I',.001,['+','−'],'A','电流','DC I'],
 vcvs:['压控电压源','E',10,['OUT+','OUT−','IN+','IN−'],'×','增益','VCVS'],
 custom:['自定义元件','U',0,[],'','','custom'],
 note:['注释','T',0,[],'','','note']
};
function template(type,name,pins,value,color){
 const m=meta[type];return {type,name:name||m[0],pins:pins||m[3].slice(),value:value??m[2],color:color||colors[0]}
}
const standard=['resistor','led','capacitor','switch','battery','diode','inductor','ground'].map(t=>template(t));
standard.push(template('custom','NE555',['GND','TRIG','OUT','RST','CTRL','THR','DIS','VCC']),
 template('custom','LM358',['OUT1','IN1−','IN1+','GND','IN2+','IN2−','OUT2','VCC']),
 ...['npn','pot','pnp','ohmmeter','voltmeter','ammeter','current','vcvs'].map(t=>template(t)));
const generatorDefault={shape:'sine',amplitude:1,hz:1000,offset:0,duty:50,phase:0}
function checkGenerator(g){
 if(!g||!['sine','triangle','square','ramp'].includes(g.shape)||
    !['amplitude','hz','offset','duty','phase'].every(k=>Number.isFinite(g[k]))||
    !(g.amplitude>0&&g.amplitude<=1e6&&g.hz>=1e-6&&g.hz<=1e9&&Math.abs(g.offset)<=1e6&&g.duty>=1&&g.duty<=99&&Math.abs(g.phase)<=360))
  throw Error('请检查峰值 (0 至 1 MV)、频率 (1 µHz 至 1 GHz)、偏置 (±1 MV)、占空比 (1–99%) 或相位 (±360°)。')
}
standard.push({...template('battery','函数信号发生器',null,0),generator:generatorDefault},
 {...template('custom','双通道示波器',['COM','CH1','CH2']),scope:true})
standard.push({...template('custom','单极点运放',['IN+','IN-','VS-','VS+','OUT']),opamp:{gain:100000,gbw:1000000}})
const byModule=new Map();
for(const d of PARTS)if(!byModule.has(d.moduleId))byModule.set(d.moduleId,d);
window.lookupPart=id=>byModule.get(id);
function fromRecord(d){
 const name=d.family.toLowerCase();
 let type='custom',v;
 if(d.pins.length===2){
  type=/^resistor$/.test(name)?'resistor':/^led$/.test(name)?'led':/^capacitor$/.test(name)?'capacitor':/^inductor$/.test(name)?'inductor':/switch|pushbutton/.test(name)?'switch':/^diode$/.test(name)?'diode':/battery/.test(name)?'battery':'custom';
  const measure=d.props[({resistor:'resistance',battery:'voltage',capacitor:'capacitance',inductor:'inductance'})[type]];
  if(measure)try{v=parseUnit(measure)}catch{}
 }
 if(d.pins.length===3&&typeof window.Fritzing?.classify==='function'){
  const candidate=window.Fritzing.classify(d)
  if(['npn','pnp','pot','voltmeter','ammeter','ohmmeter'].includes(candidate)){
   type=candidate
   if(type==='pot'&&d.props?.['maximum resistance'])try{v=parseUnit(d.props['maximum resistance'])}catch{}
  }
 }
 const p=template(type,d.name,d.pins.slice(),v);
 Object.assign(p,{moduleId:d.moduleId,connectorIds:d.connectorIds.slice(),buses:d.buses});
 if(['led','battery','diode','capacitor'].includes(type)&&/cathode|negative|gnd|^k$|^-$/i.test(p.pins[0])){p.pins.reverse();p.connectorIds.reverse()}
 return p
}
function parseUnit(x){
 const a=String(x).trim().match(/^(\d*\.?\d+(?:e[+-]?\d+)?)\s*([pnuµμmkKMG]?)(?:Ω|ohms?|V|F|H|A)?$/i);
 if(!a)throw Error('请输入数字，可用 k、M、m、µ、n 等前缀。');
 const v=Number(a[1])*({'':1,p:1e-12,n:1e-9,u:1e-6,µ:1e-6,μ:1e-6,m:.001,k:1000,K:1000,M:1e6,G:1e9}[a[2]]);
 if(!(v>0&&v<=1e12))throw Error('数值应为正且不超过 10¹²。');return v
}
function unit(x,u=''){
 if(!Number.isFinite(x))return '—';
 const e=x?Math.max(-4,Math.min(3,Math.floor(Math.log10(Math.abs(x))/3))):0;
 return Number((x/1000**e).toPrecision(4))+' '+['p','n','µ','m','','k','M','G'][e+4]+u
}
// Library titles often include a nominal value that differs from the placed part.
function partTitle(p){
 const passive={resistor:/^\s*[\d.]+\s*[kKmM]?\s*(?:Ω|Ω|ohms?)\s*(?:resistor|电阻)$/i,
  capacitor:/^\s*[\d.]+\s*[μµpnum]?[fF]\s*(?:capacitor|电容)$/i,inductor:/^\s*[\d.]+\s*[μµpnum]?[hH]\s*(?:inductor|电感)$/i}
 return passive[p.type]?.test(p.name)?meta[p.type][0]:p.name
}
function caption(p){return p.type==='switch'?(p.value?'闭合':'断开'):meta[p.type][4]?unit(p.value,meta[p.type][4]):p.name}
const pos=(x,y,r=0)=>({x,y,r});
function blank(name='未命名工程'){return {version:1,name,parts:[],wires:[],board:{x:90,y:60,w:620,h:380},breadboard:true,code:'void setup() {\n  // 初始化\n}\n\nvoid loop() {\n  // 循环\n}\n'}}
function demo(n=1){
 const q=blank(n===1?'双色指示灯':n===2?'电阻分压器':'发光二极管回路');
 const put=(id,type,value,bb,sch,pcb,color)=>q.parts.push({...template(type,null,null,value,color),id,bb,sch,pcb});
 const link=(a,b,c,bb=[],sch=[],pcb=[])=>{
  const pts=p=>p.map(([x,y])=>({x,y}));
  q.wires.push({id:'w'+(q.wires.length+1),a,b,color:c,layer:0,bb:pts(bb),sch:pts(sch),pcb:pts(pcb)})
 };
 const red=colors[0],blue='#397fc5',green='#15997d',black='#344453',yellow='#f9a024';
 q.board={x:160,y:100,w:440,h:260};
 put('BT1','battery',n===2?5:3,pos(384,498),pos(120,260,90),pos(210,235,90));
 if(n===2){
  put('R1','resistor',1000,pos(296,180),pos(350,140),pos(380,160));
  put('R2','resistor',2000,pos(488,292),pos(550,260,90),pos(525,235,90));
  link('BT1:0','R1:0',red,[[312,427],[198,427],[198,180]],[[120,140]],[[210,160]]);
  link('R1:1','R2:0',yellow,[[392,180],[392,292]],[[550,140]],[[525,160]]);
  link('R2:1','BT1:1',black,[[584,292],[584,429],[456,429]],[[550,380],[120,380]],[[525,310],[210,310]]);
  return q
 }
 put('SW1','switch',1,pos(216,180),pos(237,140),pos(280,160));
 put('R1','resistor',220,pos(376,180),pos(408,140),pos(390,160));
 put('D1','led',1.9,pos(536,180),pos(569,140),pos(510,160));
 link('BT1:0','SW1:0',red,[[312,429],[97,429],[97,180]],[[120,140]],[[210,160]]);
 link('SW1:1','R1:0',red);
 link('R1:1','D1:0',green);
 link('D1:1','BT1:1',black,[[703,180],[703,429],[456,429]],[[675,140],[675,380],[120,380]],[[565,160],[565,326],[210,326]]);
 if(n===1){
  put('R2','resistor',330,pos(376,292),pos(408,260),pos(390,245));
  put('D2','led',2.1,pos(536,292),pos(569,260),pos(510,245),yellow);
  link('SW1:1','R2:0',blue,[[281,180],[281,292]],[[318,140],[318,260]],[[325,160],[325,245]]);
  link('R2:1','D2:0',green);
  link('D2:1','D1:1',black,[[612,292],[612,180]],[[675,260],[675,140]],[[565,245],[565,160]]);
 }
 return q
}
const rails9=[92,108,364,380],railLabels9=['上排正轨','上排负轨','下排正轨','下排负轨']
function railInfo9(q,y,a){
 const sides=[null,null]
 for(const [id,pt] of Object.entries(pinPositions(q,'bb'))){
  if(pt.y===y&&pt.x>=168&&pt.x<=632&&(pt.x-168)%16===0&&a.pinNet[id])sides[Number(pt.x>400)]=a.pinNet[id]
 }
 const open=!!(sides[0]&&sides[1]&&sides[0]!==sides[1])
 return {open,text:!sides[0]||!sides[1]?'15 / 16 断开，至少一侧空置。':open?'15 / 16 断开，两段分属 '+sides.join(' 和 ')+'。如需共电源请跨接。':'15 / 16 断开，已有其他路径跨接 '+sides[0]+'。'}
}
function conductive(q){
 const wires=q.wires.slice(),groups=new Map(),positions=pinPositions(q,'bb');
 const edges=new Set(wires.map(w=>[w.a,w.b].sort().join('|')));
 const join=(k,e)=>{
  const a=groups.get(k);
  if(!a)groups.set(k,e);
  else if(a!==e){
   const key=[a,e].sort().join('|');
   if(edges.has(key))return;
   edges.add(key);
   const route=q.busRoutes?.[key];
   wires.push({id:'_link'+wires.length,a,b:e,layer:route?.layer===1?1:0,bb:[],sch:[],pcb:route?.pcb||[],implicit:!route,derived:true,color:'#16a784'})
  }
 };
 for(const p of q.parts){
  if(p.type==='ground'&&p.reference21&&Object.hasOwn(positions,p.reference21)){
   join('ref:'+p.id,p.reference21)
   join('ref:'+p.id,p.id+':0')
  }
  if(p.buses&&p.connectorIds)for(const [i,b] of p.buses.entries())for(const t of b){
   const j=p.connectorIds.indexOf(t);if(j>=0)join(p.id+':bus'+i,p.id+':'+j)
  }
 }
 if(q.breadboard){
  if(q.parts.some(p=>p.docks39))for(const [pin,target] of FzSeat39.docked(q,positions)){
   join('dock:'+pin,pin);join('dock:'+pin,target)
  }
  const {bus}=Benches.hits(q,positions)
  for(const [group,ids] of bus)for(const id of ids)join('seat:'+group,id)
 }
 return {...q,wires}
}
function validate(q){
 const fail=t=>{throw Error('工程数据无效 · '+t)};
 if(!q||!Array.isArray(q.parts)||!Array.isArray(q.wires)||q.parts.length>1000||q.wires.length>5000)fail('最多 1000 个元件和 5000 条导线');
 window.Formats?.validate(q);
 if(q.benches14!==undefined)Benches.verify(q.benches14)
 if(q.railCuts!==undefined&&(!Array.isArray(q.railCuts)||q.railCuts.length>4||!q.railCuts.every(y=>rails9.includes(y))||new Set(q.railCuts).size!==q.railCuts.length))fail('电源轨断点')
 if(q.ink!==undefined&&(typeof Review==='undefined'||!Review.valid(q)))fail('手写批注')
 const ids=new Set(),pins=new Set(),views=['bb','sch','pcb'];
 if(q.original&&(!['ms10', 'ms11', 'ms12', 'ms13', 'ms14', 'ms15', 'ms16', 'ms17', 'ms18', 'ms19', 'fz', 'fzz', 'kicad_pcb', 'kicad_sch', 'brd', 'sch', 'cir', 'sp', 'spice', 'net', 'asc', 'json', 'gbr', 'gtl', 'gbl', 'gko', 'gm1', 'gts', 'gbs', 'gto', 'gbo', 'drl'].includes(q.original.ext)||typeof q.original.data!=='string'||!/^[a-z0-9+/]*={0,2}$/i.test(q.original.data)))fail('源文件副本');
 const testId=id=>{if(typeof id!=='string'||!/^[\w-]{1,100}$/.test(id)||id.startsWith('_link')||ids.has(id)||id in Object.prototype)fail('重复或无效编号 '+id);ids.add(id)};
 const point=v=>{if(!v||![v.x,v.y].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e6))fail('坐标超限')};
 const checkColor=p=>{if(typeof p.color!=='string'||!/^#[\da-fA-F]{6}$/.test(p.color))p.color=colors[0]};
 for(const p of q.parts){
  testId(p.id);checkColor(p);
  if(!Object.hasOwn(meta,p.type)||typeof p.type!=='string'||typeof p.name!=='string'||p.name.length>512||!Number.isFinite(p.value))fail('元件类型或参数');
  if(!Array.isArray(p.pins)||p.pins.length>1200||!p.pins.every(t=>typeof t==='string'&&t.length<1024))fail('引脚列表');
  Controllers.validatePart(p)
  if(p.sketch40!==undefined&&(!Controllers.test(p)||typeof p.sketch40!=='string'||p.sketch40.length>524288||p.sketch40.includes('\0')))fail('器件代码')
  if(p.assembly36!==undefined)Module36.inspect(p)
  if(p.docks39!==undefined&&(!Array.isArray(p.docks39)||p.docks39.length>p.pins.length||p.docks39.some(d=>!Array.isArray(d)||d.length!==2||!Number.isInteger(d[0])||d[0]<0||d[0]>=p.pins.length||typeof d[1]!=='string'||!/^\w[\w-]{0,99}:\d{1,4}$/.test(d[1]))))fail('排母对接')
  if(p.aux39!==undefined&&!FzSeat39.validAux(p))fail('板外端子位置无效')
  if(p.freeEnd39!==undefined&&(p.freeEnd39!==true||p.anchor14!==true||p.temporary37||p.foot39||p.via10))fail('未插线头')
  if(p.external39!==undefined&&(p.external39!==true||p.foot39&&!FzSeat39.heads.has(p.moduleId)||p.anchor14||p.mcu14||!p.moduleId))fail('板外器件标志')
  if(p.foot39!==undefined){
   if(!Array.isArray(p.foot39)||p.foot39.length!==p.pins.length||!p.foot39.length||p.anchor14||p.adapter18||p.span17!==undefined||p.flex37||p.mcu14||p.smallCap19||p.dip14)fail('原图封装冲突')
   if(!p.foot39.every(a=>Array.isArray(a)&&a.length===2&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<=2048))||new Set(p.foot39.map(a=>a.join(','))).size!==p.foot39.length-Number(!!FzSeat39.alias(p,2)))fail('原图针脚坐标无效')
  }
  if(p.anchor14!==undefined&&(p.type!=='junction'||p.anchor14!==true))fail('插孔端点')
  if(p.via10!==undefined&&(p.type!=='junction'||p.via10!==true))fail('过孔类型')
  if(p.generator){if(p.type!=='battery'||p.pins.length!==2||p.pulse)fail('信号源引脚');checkGenerator(p.generator)}
  if(p.sheet13!==undefined&&(typeof p.sheet13!=='string'||!p.sheet13.trim()||p.sheet13.length>40))fail('图纸名称')
  if(p.names13!==undefined&&(!Array.isArray(p.names13)||p.names13.length!==p.pins.length||!p.names13.every(s=>typeof s==='string'&&s.length<=40)))fail('跨页网名')
  if(['sourceFont13','font13'].some(k=>p[k]!==undefined&&(p.type!=='note'||!Lettering.valid(p[k]))))fail('注释字体')
  if(p.adapter18!==undefined&&!Assembly18.valid(p))fail('转接脚序')
  if(p.smallCap19!==undefined&&(p.smallCap19!==true||p.type!=='capacitor'||p.pins.length!==2||p.span17!==undefined))fail('电容脚距设置无效')
  if((p.span17!==undefined||p.flex37!==undefined)&&!LeadFit.valid(p))fail('引线跨距超出封装限制')
  if(p.datum12!==undefined)Datum.validate(p)
  if(p.room11!==undefined)Room.verifyPart(p)
  if(p.dimension8&&(![p.dimension8.width,p.dimension8.height,p.dimension8.pitch].every(x=>Number.isFinite(x)&&x>0&&x<=10000)||typeof p.dimension8.ref!=='string'||p.dimension8.ref.length>96||p.dimension8.module!==(p.moduleId||p.type)))fail('实物尺寸')
  if(p.opamp&&(p.type!=='custom'||p.pins.length!==5||![p.opamp.gain,p.opamp.gbw].every(v=>Number.isFinite(v)&&v>=1&&v<=1e10)))fail('运放模型')
  if(p.msScope&&(p.msScope!==true||p.type!=='custom'||p.pins.length!==6))fail('仪器引脚')
  if(p.scope&&(p.scope!==true||p.type!=='custom'||p.pins.length!==3))fail('示波器引脚')
  if(p.pulse&&(p.type!=='battery'||!['low','high','period','width','delay','rise','fall','cycles'].every(k=>Number.isFinite(p.pulse[k]))))fail('脉冲数据')
  if(p.type==='pot'&&p.tap!==undefined&&(!Number.isFinite(p.tap)||p.tap<0||p.tap>1))fail('电位器位置');
  const size=({npn:3,pnp:3,pot:3,voltmeter:3,ammeter:3,ohmmeter:3,vcvs:4,current:2,junction:1})[p.type]
  if(size&&p.pins.length!==size)fail('模型引脚数')
  p.pins.forEach((_,i)=>pins.add(p.id+':'+i));
  if(p.buses&&(!Array.isArray(p.buses)||!p.buses.every(b=>Array.isArray(b)&&b.length<=1200)||!Array.isArray(p.connectorIds)))fail('总线');
  for(const v of views){point(p[v]);if(!Number.isFinite(p[v].r))p[v].r=0}
 }
 if(pins.size>16000)fail('引脚总数超出 16000');
 function viaMarkers(pcb){
  let count=0
  for(const [i,p] of pcb.entries())if(p.via38!==undefined){
   if(p.via38!==true||++count>48)fail('换层标记')
   for(const near of [pcb[i-1],pcb[i+1]])if(near&&near.x===p.x&&near.y===p.y)fail('换层点和折点重合')
  }
  return count
 }
 for(const w of q.wires){
  if(w.seat14!==undefined&&(!w.seat14||typeof w.seat14!=='object'||Object.entries(w.seat14).some(([k,v])=>!['a','b'].includes(k)||typeof v!=='string'||!/^B\d{1,2}\.[A-JTB][+-]?\d{1,2}$/.test(v))))fail('跳线插孔')
  if(w.physical37!==undefined&&typeof w.physical37!=='boolean')fail('跳线几何')
  testId(w.id);checkColor(w);w.layer=w.layer===1?1:0;
  if(!pins.has(w.a)||!pins.has(w.b))fail('导线端点');
  for(const v of views){if(!Array.isArray(w[v])||w[v].length>2048)fail('折点');w[v].forEach(point)}
  if(viaMarkers(w.pcb)&&w.pair10)fail('差分对不能在单线上自动换层')
 }
 if(q.wires.some(w=>w.pair10!==undefined))Copper.verifyPairs(q)
 if(q.busRoutes)for(const r of Object.values(q.busRoutes)){if(!Array.isArray(r.pcb)||r.pcb.length>2048)fail('孔组布线');r.pcb.forEach(point);viaMarkers(r.pcb)}
 point(q.board);if(![q.board.w,q.board.h].every(n=>Number.isFinite(n)&&n>0&&n<=1e6))fail('板框');
 if(q.board.profile36!==undefined)Profile36.validateBoard(q.board)
 if(q.board.split12!==undefined)Integrity.band(q.board,q.board.split12)
 if(q.board.loop12!==undefined){
  const ref=q.board.loop12
  if(!ref||!Number.isFinite(ref.area)||ref.area<=0||![ref.lead,ref.ret].every(x=>typeof x==='string'&&/^[\w-]{1,100}$/.test(x)))fail('环路基线')
 }
 if(q.strip12!==undefined)Strip.config(q.strip12)
 if(q.board.cap11!==undefined)Room.verifyCap(q.board)
 if(q.board.mount11!==undefined)Fixture.holes(q.board)
 if(q.board.sheet11!==undefined)Fixture.sheet(q.board,q.board.sheet11)
 q.name=String(q.name||'未命名工程').slice(0,100);q.code=String(q.code||'');
 return q
}
