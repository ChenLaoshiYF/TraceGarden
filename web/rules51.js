// Import the design values carried by the BRD. Units here are always mm
// except for dimensionless annular-ring ratios. A missing value is unknown.
const Rules51=(()=>{
 'use strict'
 const lengths=['msWidth','msDrill','mdWireWire','mdWireVia','mdWirePad','mdPadPad','mdPadVia','mdViaVia','mdSmdSmd','mdSmdPad','mdSmdVia','mdViaViaSameLayer','mdDrill','mdCopperDimension','rlMinViaOuter','rlMaxViaOuter','rlMinPadTop','rlMaxPadTop','rlMinPadBottom','rlMaxPadBottom','mlMinStopFrame','mlMaxStopFrame','mlViaStopLimit']
 const ratios=['rvViaOuter','rvPadTop','rvPadBottom']
 const all=[...lengths,...ratios],len=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1000
 const rounded=v=>Math.round(v*1e7)/1e7
 function parse(k,text){
  const m=/^\s*(\d+(?:\.\d+)?|\.\d+)\s*(mil|mm|um|µm|inch|in)?\s*$/i.exec(text||'')
  if(!m)return undefined
  if(ratios.includes(k)){
   if(!m[2]&&Number(m[1])<=2)return Number(m[1])
   return undefined
  }
  if(!m[2])return undefined
  const mm=Number(m[1])*({mil:.0254,mm:1,um:.001,'µm':.001,inch:25.4,in:25.4})[m[2].toLowerCase()]
  return len(mm)?rounded(mm):undefined
 }
 function from(board,warnings){
  const x=board.querySelector('designrules')
  if(!x)return
  const values={},seen=new Set()
  for(const t of x.querySelectorAll('param')){
   const k=t.getAttribute('name')
   if(!all.includes(k))continue
   const value=parse(k,t.getAttribute('value'))
   if(value===undefined||seen.has(k)){delete values[k];warnings.add('规则 '+k+' 缺单位、重复或无效，需手动核对。')}
   else values[k]=value
   seen.add(k)
  }
  for(const which of ['ViaOuter','PadTop','PadBottom']){
   const lo='rlMin'+which,hi='rlMax'+which
   if(values[lo]>values[hi]){delete values[lo];delete values[hi];warnings.add('孔环上下限颠倒，需手动核对。')}
  }
  if(!Object.keys(values).length)return
  const result={name:(x.getAttribute('name')||'EAGLE').trim().slice(0,96),values}
  validate(result)
  for(const s of notes(result))warnings.add(s)
  return result
 }
 function validate(t){
  const v=t?.values
  if(!v||Array.isArray(v)||typeof v!=='object'||typeof t.name!=='string'||t.name.length>96||
     Object.keys(v).some(k=>!all.includes(k)||!len(v[k])||(ratios.includes(k)&&v[k]>2))||
     ['ViaOuter','PadTop','PadBottom'].some(k=>v['rlMin'+k]>v['rlMax'+k]))throw Error('原板工艺规则无效。')
 }
 function notes(rule){
  const v=rule.values,m=[]
  if(v.msWidth!=null&&v.msWidth<.0254)m.push('原始线宽下限小于 1 mil，可能存在单位错误，不自动写入 KiCad。')
  if(v.msDrill!=null&&v.msDrill<.1)m.push('原始机械钻孔下限小于 0.1 mm，不自动写入 KiCad。')
  if([v.mdSmdSmd,v.mdSmdVia,v.mdSmdPad,v.mdViaViaSameLayer].some(Number.isFinite))
   m.push('同网间距参数单独保留，未转换为 KiCad 异网铜间距。网络类、封装内例外请另行复核。')
  if(Object.values(v).some(t=>t===0))m.push('含零值参数，不会用零间距取消检查。')
  if(v.rlMinViaOuter+Math.min(v.mdPadVia,v.mdViaVia,v.mdWireVia)<.25)m.push('规则组合包按原过孔外环加异网铜间距推算过孔到异网铜下限。其他孔类保留 0.25 mm 参考值，需板厂复核。')
  if(new Set([v.mdWireWire,v.mdWirePad,v.mdWireVia,v.mdPadPad,v.mdViaVia,v.mdPadVia].filter(Number.isFinite)).size>1)
   m.push('原图对不同对象使用不同间距。请使用组合包，单独导出的项目规则只换算线间距。')
  return m
 }
 function autoSize(rule,hole,part='ViaOuter'){
  const v=rule?.values
  if(!v||!(hole>0)||!['ViaOuter','PadTop','PadBottom'].includes(part))return null
  const min=v['rlMin'+part],max=v['rlMax'+part],ratio=v['rv'+part]
  if(![min,max,ratio].every(len))return null
  return rounded(hole+2*Math.min(max,Math.max(min,hole*ratio)))
 }
 function kicad(rule){
  validate(rule)
  const v=rule.values,rules={},entries=[
   ['min_track_width',v.msWidth,.0254],['min_through_hole_diameter',v.msDrill,.1],['min_via_annular_width',v.rlMinViaOuter,.001],
   ['min_hole_to_hole',v.mdDrill,.001],['min_copper_edge_clearance',v.mdCopperDimension,.001],['min_clearance',v.mdWireWire,.001]
  ]
  if(v.msDrill>=.1&&v.rlMinViaOuter>=.001)entries.push(['min_via_diameter',rounded(v.msDrill+2*v.rlMinViaOuter),.1])
  for(const [k,value,min] of entries)if(value>=min)rules[k]=value
  const pro={board:{design_settings:{rules}}}
  if(rules.min_clearance)pro.net_settings={classes:[{name:'Default',clearance:rules.min_clearance}]}
  return pro
 }
 // KiCad applies some absolute minima to several kinds of objects. Put
 // the floor in .kicad_pro and preserve stronger pair-specific constraints
 // in a matching .kicad_dru. The standalone .pro is intentionally distinct.
 function paired(rule){
  const pro=kicad(rule),v=rule.values,r=pro.board.design_settings.rules
  const lines=['(version 1)']
  const add=(name,type,mm,condition)=>{
   if(!(mm>=.001))return
   lines.push('(rule "EAGLE '+name+'" (constraint '+type+' (min '+mm+'mm)) (condition "'+condition+'"))')
  }
  const pairs=[['Wire','Wire'],['Wire','Pad'],['Wire','Via'],['Pad','Pad'],['Pad','Via'],['Via','Via']]
  const type=(side,kind)=>kind==='Wire'?"("+side+".Type == 'Track' || "+side+".Type == 'Arc')":side+".Type == '"+kind+"'"
  const all=[]
  for(const [x,y] of pairs){
   const key='md'+x+y,min=v[key]
   if(!(min>=.001))continue
   all.push(min)
   const cond=(a,b)=>'('+type('A',a)+' && '+type('B',b)+')'
   add(key,'clearance',min,cond(x,y)+(x===y?'':' || '+cond(y,x)))
  }
  if(r.min_clearance&&all.length===pairs.length)r.min_clearance=Math.min(...all)
  // mdSmdSmd, mdSmdVia and mdSmdPad are EAGLE same-signal
  // checks. Never override different-net minima with these values.
  // Never transfer mdDrill (drill to drill) to drill to copper.
  // A plated via has an annulus. For a different net, the hole edge
  // is at least that annulus plus the source via-to-copper separation
  // from its neighbour. Keep other hole classes on the separate floor.
  const viaGap=[v.mdWireVia,v.mdPadVia,v.mdViaVia]
  if(v.rlMinViaOuter>=.001&&viaGap.every(n=>n>=.001)){
   const floor=rounded(v.rlMinViaOuter+Math.min(...viaGap))
   if(floor<.25){
    r.min_hole_clearance=floor
    add('other holes','hole_clearance',.25,"A.Type != 'Via' && B.Type != 'Via'")
    add('pad holes','hole_clearance',.25,"A.Pad_Type == 'Through-hole' || B.Pad_Type == 'Through-hole' || A.Pad_Type == 'NPTH, mechanical' || B.Pad_Type == 'NPTH, mechanical'")
    add('via bore','hole_clearance',floor,"(A.Type == 'Via' || B.Type == 'Via') && (A.Type != 'Pad' || A.Pad_Type == 'SMD') && (B.Type != 'Pad' || B.Pad_Type == 'SMD')")
   }
  }
  if(v.mdCopperDimension>=.001)add('mechanical hole edge','hole_clearance',Math.max(.25,v.mdCopperDimension),"A.Pad_Type == 'NPTH, mechanical' || B.Pad_Type == 'NPTH, mechanical'")
  if([v.rlMinViaOuter,v.rlMinPadTop,v.rlMinPadBottom].every(n=>n>=.001)){
   r.min_via_annular_width=Math.min(v.rlMinViaOuter,v.rlMinPadTop,v.rlMinPadBottom)
   add('rlMinViaOuter','annular_width',v.rlMinViaOuter,"A.Type == 'Via'")
   add('rlMinPad','annular_width',Math.max(v.rlMinPadTop,v.rlMinPadBottom),"A.Type == 'Pad'")
  }
  return {pro,dru:lines.join('\n')+'\n'}
 }
 function restrict(q){
  const e=q.eda,regions=e.restrict51||[],primitives=[],names=[]
  const report={regions:regions.length,checked:e.restrict51!==undefined,conflicts:[],total:0,ownPads:0,packages:[]}
  const push=(kind,mask,a,b,r,label,owner='')=>{
   primitives.push([kind,mask,a.x*.254,a.y*.254,b.x*.254,b.y*.254,kind?r:r*.254])
   names.push({label,owner})
  }
  for(const t of regions)push(t.kind,t.layer,t.a,t.b,t.size,t.ref||'板级')
  for(const [i,t] of e.tracks.entries())push(0,t.layer?2:1,t.a,t.b,t.w/2,'线段 '+(i+1)+' '+t.net)
  for(const [i,t] of e.vias.entries())push(0,7,t,t,t.w/2,'过孔 '+(i+1)+' '+t.net)
  for(const p of q.parts){
   const f=p.eda
   if(!f?.pads)continue
   for(const [i,t]of f.pads.entries()){
    if(t.npth)continue
    const c={x:p.pcb.x+t.x,y:p.pcb.y+t.y},id=p.id+'.'+f.numbers[i]
    const mask=t.drill?3:t.layer?2:1
    if(t.shape==='oval'||t.shape==='circle'){
     const r=(t.r+(t.h>t.w?90:0))*Math.PI/180,d=Math.abs(t.w-t.h)/2
     const at=k=>({x:c.x+k*Math.cos(r),y:c.y+k*Math.sin(r)})
     push(0,mask,at(d),at(-d),Math.min(t.w,t.h)/2,id,f.ref)
    }else push(1,mask,c,{x:t.w,y:t.h},t.r,id,f.ref)
   }
  }
  const n=regions.length
  if(n){
   const block=Math.min(40000,Math.floor(12000000/n))
   for(let j=n;j<primitives.length;j+=block){
    const count=Math.min(block,primitives.length-j)
    const raw=[n,count]
    for(let i=0;i<n;i++)raw.push(...primitives[i])
    for(let i=j;i<j+count;i++)raw.push(...primitives[i])
    const hits=Engine.restrict(raw)
    report.total+=hits[0]
    for(let i=1;i<hits.length&&report.conflicts.length<10000;i+=2){
     const region=hits[i],other=names[j+hits[i+1]],ref=regions[region].ref
     const ownPad=!!ref&&ref===other.owner
     if(ownPad)report.ownPads++
     report.conflicts.push({region,owner:ref||'板级',object:other.label,ownPad})
    }
   }
  }
  for(const p of q.parts){
   const f=p.eda
   if(!f?.pads||![p.name,f.footprint].some(t=>/^MPM3610(?:GQV(?:-Z)?)?$/i.test(t||'')))continue
   // Distinguish the physical NC area from legacy CAD land numbering.
   // Verify shape and local frame independently of board rotation / mirror.
   const pad=n=>f.pads[f.numbers.indexOf(String(n))], net=n=>f.nets[f.numbers.indexOf(String(n))]
   const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)*.254
   const delta=(a,b)=>({x:a.x-b.x,y:a.y-b.y})
   const area=regions.findIndex(k=>k.ref===f.ref&&k.kind===1&&Math.abs(k.b.x*.254-1.15)<.002&&Math.abs(k.b.y*.254-1.6)<.002)
   const rec={id:p.id,ref:f.ref,kind:'MPM3610',region:area,role:'verify',sideNets:[net(19),net(20)]}
   if(area!==-1&&f.pads.length===20&&Array.from({length:20},(_,i)=>pad(i+1)).every(Boolean)){
    const a=pad(4),u=delta(pad(9),a),v=delta(pad(6),a)
    const xy=(x,y)=>({x:a.x+u.x*(x+1.45)/2.9+v.x*(y-.40)/1.70,y:a.y+u.y*(x+1.45)/2.9+v.y*(y-.40)/1.70})
    const close=(n,x,y)=>dist(pad(n),xy(x,y))<.002
    const ang=t=>t.r*Math.PI/180
    const cos=(r,axis)=>Math.abs((Math.cos(r)*axis.x+Math.sin(r)*axis.y)/Math.hypot(axis.x,axis.y))
    const ok=(n,x,y,w,h,axis)=>close(n,x,y)&&Math.abs(pad(n).w*.254-w)<.002&&Math.abs(pad(n).h*.254-h)<.002&&cos(ang(pad(n)),axis)>.99999
    const zone=regions[area]
    const exact=Math.abs(dist(a,pad(9))-2.9)<.002&&Math.abs(dist(a,pad(6))-1.7)<.002&&Math.abs(u.x*v.x+u.y*v.y)<.01&&
      [4,5,6].every((n,i)=>ok(n,-1.45,.4+i*.85,.25,.7,v)&&ok(13-n,1.45,.4+i*.85,.25,.7,v))&&
      ok(19,-1,1.25,1.95,.60,v)&&ok(20,1,1.25,1.95,.60,v)&&
      dist(delta(zone.a,p.pcb),xy(0,-.70))<.002&&cos(zone.size*Math.PI/180,u)>.99999&&
      zone.layer===(f.layer?2:1)&&[4,5,6,7,8,9,19,20].every(n=>pad(n).layer===f.layer)
    const coherent=a=>new Set(a.map(net)).size===1
    if(exact&&coherent([4,5,6,19])&&coherent([7,8,9,20])&&(!net(19)||net(19)!==net(20))){
     rec.role='side-lands'
     rec.aliases={'19':'SW 4 / 5 / 6','20':'OUT 7 / 8 / 9'}
    }
    if(report.conflicts.some(c=>c.region===area))rec.role='central-copper'
    if(report.total!==report.conflicts.length)rec.role='verify'
   }
   report.packages.push(rec)
  }
  return report
 }
 function audit(q){
  const e=q.eda,spec=e?.rules51
  if(!spec)throw Error('请打开带规则参数的 EAGLE XML 电路板。')
  validate(spec)
  const v=spec.values,pro=kicad(spec),warnings=notes(spec)
  const base={...spec,pro,paired:paired(spec),warnings,pristine:Formats.pristine(q,'pcb')}
  if(!base.pristine){
   warnings.push('几何已经编辑或没有源走线，本页只保留导入规则，不显示旧图检查。')
   return {...base,total:null,findings:[]}
  }
  const limits=restrict(q)
  if(!limits.checked)warnings.push('旧版工程缺少禁布区，需重新打开原始 BRD。')
  if(limits.regions)warnings.push('禁布区 '+limits.regions+' 处，铜面接触候选 '+limits.total+' 对，包含同封装自身焊盘 '+limits.ownPads+' 对。圆角以外接矩形保守检查，未验证铺铜。')
  for(const rec of limits.packages)warnings.push(rec.id+' · MPM3610  '+(rec.role==='side-lands'?'库 19、20 位于两侧 SW 与 OUT 延伸铜面。物理 19、20 在中央禁铜区，切勿按库号接线。':rec.role==='central-copper'?'中央禁铜区发现铜面接触，请对照实物和手册复核。':'库 19、20 与延伸铜面的对应关系未确认，物理 19、20 应悬空。')+' 见 MPS Rev 1.01 第 11、23 页。')
  const holes=e.vias.map((t,i)=>({name:'VIA '+(i+1),pad:false,x:t.x,y:t.y,drill:t.drill,w:t.w,net:t.net}))
  for(const p of q.parts){
   for(const [i,t] of (p.eda?.pads||[]).entries())if(t.drill>0){
    holes.push({name:p.id+'.'+(p.eda.numbers?.[i]||p.pins[i]),pad:true,x:t.x+p.pcb.x,y:t.y+p.pcb.y,drill:t.drill,w:Math.min(t.w,t.h)})
   }
  }
  const data=[v.msWidth||0,v.msDrill||0,v.rlMinViaOuter||0,v.mdDrill||0,e.tracks.length,holes.length]
  for(const t of e.tracks)data.push(t.w*.254)
  for(const t of holes)data.push(t.x*.254,t.y*.254,t.drill*.254,t.w*.254,t.pad?0:1)
  const result=Engine.importRules(data),findings=[]
  for(let i=1;i<result.length;i+=5){
   const [code,x,y,actual,min]=result.subarray(i,i+5)
   const item=code===1?e.tracks[x].a:holes[x]
   findings.push({code,name:['','线宽','钻孔','孔环','孔间距'][code],object:code===1?'线段 '+(x+1)+' '+e.tracks[x].net:holes[x].name+(code===4?' / '+holes[y].name:''),
    x:rounded(item.x*.254),y:rounded(-item.y*.254),actual:rounded(actual),min})
  }
  if(result[0]>findings.length)warnings.push('仅显示前 10000 条异常。')
  return {...base,restrictions:limits,holes:holes.length,tracks:e.tracks.length,findings,total:result[0]}
 }
 function panel(){
  const r=audit(project)
  const label={mdSmdSmd:'同网 · 贴片间',mdSmdVia:'同网 · 贴片与过孔',mdSmdPad:'同网 · 贴片与通孔',mdViaViaSameLayer:'同层过孔',msWidth:'最小线宽',msDrill:'最小孔径',mdDrill:'孔间距',mdCopperDimension:'铜到板边',rlMinViaOuter:'外层过孔最小环宽',mdWireWire:'线间距',mlViaStopLimit:'过孔盖油阈值'}
  const values=Object.entries(r.values).map(([k,v])=>row((label[k]?label[k]+' · ':'')+k,'<b>'+v+(ratios.includes(k)?'':' mm')+'</b>')).join('')
  const issues=r.findings.slice(0,100).map(i=>row(i.name+' · '+i.object,'<b>'+i.actual+' / '+i.min+' mm</b>')).join('')
  modal('原板设计规则 · '+r.name,'<div class="instrument" id="rules51"><p>原始外层线宽、过孔环宽、孔径与孔间距。未涵盖内层、覆铜、异形孔或各网络类。'+
   (r.pristine?r.tracks+' 条外层线段，'+r.holes+' 个圆孔，'+r.total+' 条提示。':'')+'</p>'+
   '<div><button class="primary" id="pair51">KiCad 规则组合包</button> <button id="pro51">仅项目规则</button> <button id="log51">明细 CSV</button></div>'+
   r.warnings.map(t=>'<p>'+esc(t)+'</p>').join('')+
   (r.restrictions?.conflicts||[]).filter(x=>!x.ownPad).slice(0,100).map(x=>row('禁布 · '+x.owner,'<b>'+esc(x.object)+'</b>')).join('')+
   '<p>组合包的 .kicad_pro 与 .kicad_dru 必须一起使用，与板文件同名。采用原图可换算的下限，请用同名副本复核并向板厂确认。其他项目设置不会自动合并。</p><div>'+values+'</div><div>'+issues+'</div></div>')
  $('#pair51').onclick=()=>saveFile('TraceGarden-rules.zip',Fritzing.zip({'TraceGarden-rules.kicad_pro':JSON.stringify(r.paired.pro,null,2),'TraceGarden-rules.kicad_dru':r.paired.dru})).catch(failure)
  $('#pro51').onclick=()=>saveFile('TraceGarden-rules.kicad_pro',new Blob([JSON.stringify(r.pro,null,2)],{type:'application/json'})).catch(failure)
  $('#log51').onclick=()=>saveFile('TraceGarden-原板检查.csv',new Blob([csvText([['检查项','对象','X mm','Y mm','实测 mm','下限 mm'],...r.findings.map(t=>[t.name,t.object,t.x,t.y,t.actual,t.min]),...(r.restrictions?.conflicts||[]).map(e=>[e.ownPad?'禁布与自身焊盘':'禁布候选',e.owner+' / '+e.object,'','','',''])])],{type:'text/csv'})).catch(failure)
 }
 const countNames=['迁回装配图的中心标记','按实体估算的新装配边界','缺少实体尺寸，保留原标记','扩大过孔铜盘','收窄贴片阻焊扩展','拆开的整排阻焊窗','按引脚生成的开窗','归回安装孔封装的同心圆孔','配对的板边半孔','重估的矩形装配边界']
 function convert(input,options){
  const {centres=true,vias=false,mask=false,rows=false,holes=false,castellated=false,dense=false,annulus=0,expansion=.025}=options
  if([centres,vias,mask,rows,holes,castellated,dense].some(t=>typeof t!=='boolean'))throw Error('选项需要布尔值。')
  if(dense&&!centres)throw Error('高密度边界需同时启用中心标记核对。')
  const flags=+centres+2*vias+4*mask+8*rows+16*holes+32*castellated+64*dense
  const {bytes,counts}=Engine.boardCopy(input,flags,annulus,expansion)
  return {bytes,report:Object.fromEntries(counts.map((n,i)=>[countNames[i],n]))}
 }
 function copyPanel(){
  const min=project.eda?.rules51?.values?.rlMinViaOuter
  modal('KiCad 板图迁移 · 生成副本',
   '<section id="boardCopy51">'+
   '<div class="pick51"><button id="readPcb51">选择板文件…</button><span id="pcbName51">.kicad_pcb · ≤16 MiB</span><input type="file" accept=".kicad_pcb" hidden></div>'+
   '<fieldset><legend>图层与外形</legend><label><input type="checkbox" id="centres51" checked>装配边界层的中心十字移至同面装配图</label>'+
   '<small>仅匹配完整的圆形十字标记。若无其他边界，按封装图形和焊盘加 0.05 mm 估算，需核查干涉。</small><label><input type="checkbox" id="dense51">高密度装配 · 按图形与铜盘重估矩形边界</label><small>原矩形转入注释层。会改变装配裕量，需核实器件公差、连接器插拔和贴装设备间隙。</small><label><input type="checkbox" id="join51">将独立圆孔归回唯一同心的安装孔封装</label><small>仅处理导入时自动生成的无网机械孔。保留孔径、坐标和孔标识。</small></fieldset>'+
   '<fieldset><legend>铜盘与阻焊 · 可选</legend>'+
   '<label><input type="checkbox" id="viaRepair51">扩大不够宽的通孔过孔铜环</label>'+
   '<label class="param51">最小环宽 (mm)<input id="ringLimit51" type="number" min="0.001" max="1" step="any" value="'+(min||'')+'" placeholder="按板厂要求" disabled></label>'+
   '<label><input type="checkbox" id="cast51">按 CASTELL 封装配对直线板边半孔</label><small>会改变孔的镀铜属性，并给半孔接入对应排针网络。须核对板件数据表与板厂工艺。</small><label><input type="checkbox" id="maskRepair51">限制贴片焊盘现有的阻焊扩展</label>'+
   '<label><input type="checkbox" id="rows51">将等距引脚整排共用的开窗按脚拆分</label>'+
   '<label class="param51">扩展上限 (mm)<input id="maskLimit51" type="number" min="0" max="0.25" step="any" value="0.025" disabled></label>'+
   '<small>此处为试算参数，不能替代板厂工艺。另存后需在 KiCad 重新灌铜、检查 DRC，并核对钢网与最小阻焊桥。</small></fieldset>'+
   '<div class="pick51"><button id="pcbRun51" disabled>预检副本</button><button class="primary" id="pcbSave51" disabled>另存副本…</button></div>'+
   '<output id="copyStatus51" aria-live="polite"></output></section>')
  const section=$('#boardCopy51'),input=section.querySelector('input[type=file]'),result=$('#copyStatus51')
  const pick=$('#readPcb51'),run=$('#pcbRun51'),save=$('#pcbSave51')
  let file=null,copy=null,busy=false
  const reset=()=>{
   copy=null;result.textContent='';save.disabled=true;run.disabled=!file||busy
   $('#ringLimit51').disabled=!$('#viaRepair51').checked
   $('#maskLimit51').disabled=!$('#maskRepair51').checked&&!$('#rows51').checked
  }
  section.querySelectorAll('fieldset input').forEach(i=>i.oninput=reset)
  function select(f){
   file=null;reset()
   if(!f)return
   if(!/\.kicad_pcb$/i.test(f.name)||!f.size||f.size>16777216){
    $('#pcbName51').textContent='请选择不超过 16 MiB 的 KiCad 板文件。';return
   }
   file=f;$('#pcbName51').textContent=f.name;reset()
  }
  pick.onclick=async()=>{
   try{if(window.traceFiles)select(await window.traceFiles.open());else input.click()}
   catch(e){if(e.name!=='AbortError')result.textContent=e.message}
  }
  input.onchange=()=>{select(input.files[0]);input.value=''}
  run.onclick=async()=>{
   if(busy||!file)return
   busy=true;pick.disabled=true;reset()
   try{
    const bytes=new Uint8Array(await file.arrayBuffer())
    await Engine.ready
    if(!section.isConnected)return
    copy=convert(bytes,{centres:$('#centres51').checked,dense:$('#dense51').checked,holes:$('#join51').checked,castellated:$('#cast51').checked,vias:$('#viaRepair51').checked,
     mask:$('#maskRepair51').checked,rows:$('#rows51').checked,
     annulus:$('#ringLimit51').disabled?0:$('#ringLimit51').valueAsNumber,
     expansion:$('#maskLimit51').disabled?0:$('#maskLimit51').valueAsNumber})
    result.innerHTML=Object.entries(copy.report).map(([label,n])=>row(label,'<b>'+n+'</b>')).join('')
    save.disabled=false
   }catch(e){result.textContent=e.message}
   finally{busy=false;pick.disabled=false;run.disabled=false}
  }
  save.onclick=async()=>{
   if(!copy)return
   const stem=file.name.replace(/\.kicad_pcb$/i,'').replace(/[^\p{L}\p{N} _-]/gu,'_').slice(0,55)||'TraceGarden'
   try{await saveFile(stem+'-review.kicad_pcb',new Blob([copy.bytes],{type:'application/octet-stream'}))}
   catch(e){if(e.name!=='AbortError')result.textContent=e.message}
  }
 }
 return {restrict,convert,copyPanel,from,validate,parse,autoSize,kicad,paired,audit,panel}
})()
