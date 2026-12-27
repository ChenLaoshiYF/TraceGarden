// Local CAD exchange. No source SVG, executable content or external paths are loaded.
(() => {
  'use strict';
  const MM=1/.254, SC=8, cap=16*1024*1024;
  const check=(ok,msg)=>{if(!ok)throw new Error(msg)};
  const txt=(s,n=256)=>String(s??'').replace(/[\x00-\x1f]/g,' ').trim().slice(0,n);
  const xmlEsc=s=>txt(s,512).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const dec=(x,n=6)=>Number((+x).toFixed(n));
  function number(x){
    const v=Number(x);check(Number.isFinite(v)&&Math.abs(v)<=1e7,'存在无效或超大数值。');return v
  }
  const pt=(x,y,k=1)=>({x:dec(number(x)*k),y:dec(number(y)*k)});
  const shift=(a,b,s=1)=>pt(a.x+s*b.x,a.y+s*b.y);
  function rot(p,r=0){
    const a=number(r)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    return pt(p.x*c-p.y*s,p.x*s+p.y*c)
  }
  function feature(a,b,w=.5,layer=0,net='') {return {a,b,w:Math.max(.02,w),layer,net:txt(net)}}
  function bounds(points,margin=0){
    let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;
    for(const p of points){x=Math.min(x,p.x);r=Math.max(r,p.x);y=Math.min(y,p.y);b=Math.max(b,p.y)}
    if(!Number.isFinite(x))return null;
    return {x:x-margin,y:y-margin,w:r-x+margin*2,h:b-y+margin*2}
  }
  function circular(a,b,c){
    const d=2*(a.x*(b.y-c.y)+b.x*(c.y-a.y)+c.x*(a.y-b.y));
    if(Math.abs(d)<1e-7)return [a,c];
    const sa=a.x*a.x+a.y*a.y,sb=b.x*b.x+b.y*b.y,sc=c.x*c.x+c.y*c.y;
    const x=(sa*(b.y-c.y)+sb*(c.y-a.y)+sc*(a.y-b.y))/d;
    const y=(sa*(c.x-b.x)+sb*(a.x-c.x)+sc*(b.x-a.x))/d;
    const r=Math.hypot(a.x-x,a.y-y),angle=p=>Math.atan2(p.y-y,p.x-x);
    const start=angle(a),turn=Math.PI*2;
    let sweep=(angle(c)-start+turn)%turn;
    if((angle(b)-start+turn)%turn>sweep)sweep-=turn;
    const n=Math.min(90,Math.max(4,Math.ceil(Math.abs(sweep)/.13)));
    return Array.from({length:n+1},(_,i)=>i===0?a:i===n?c:pt(x+r*Math.cos(start+sweep*i/n),y+r*Math.sin(start+sweep*i/n)))
  }
  function box(x,y,X,Y){return [pt(x,y),pt(X,y),pt(X,Y),pt(x,Y),pt(x,y)]}
  function circle(a,r){return Array.from({length:41},(_,i)=>pt(a.x+r*Math.cos(i*Math.PI/20),a.y+r*Math.sin(i*Math.PI/20)))}
  function stroke(target,points,w=.5,layer=0,net=''){
    check(target.length+points.length<=60001,'线段数量超出 60,000 上限。');
    for(let i=1;i<points.length;i++)target.push(feature(points[i-1],points[i],w,layer,net))
  }
  function xml(source,expected){
    // Remove the fixed EAGLE prolog only. No arbitrary DTD declarations.
    source=source.replace(/<!DOCTYPE\s+eagle\s+SYSTEM\s+["']eagle\.dtd["']\s*>/i,'');
    check(!/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(source),'禁止 DTD 与实体声明。');
    const doc=new DOMParser().parseFromString(source,'application/xml');
    check(doc.documentElement?.localName===expected&&!doc.querySelector('parsererror'),'XML 格式错误，或非 '+expected+' 文件。');
    return doc.documentElement
  }
  const all=(e,s)=>Array.from(e?.querySelectorAll(s)||[]),attr=(e,n,d='')=>e?.getAttribute(n)??d;
  function sexpr(text){
    const stack=[],top=[];let cur=top,count=0;
    const lex=/\s+|;[^\r\n]*|\(|\)|"(?:\\[\s\S]|[^"\\])*"|[^\s()";]+/gy;
    while(lex.lastIndex<text.length){
      const token=lex.exec(text)?.[0];
      check(token,'S 表达式不完整。');
      if(token[0]===';'||/^\s/.test(token))continue;
      check(++count<=1800000&&stack.length<=100,'S 表达式层数或体积超限。');
      if(token==='('){const next=[];cur.push(next);stack.push(cur);cur=next}
      else if(token===')'){check(stack.length,'括号不配对。');cur=stack.pop()}
      else cur.push(token[0]==='"'?token.slice(1,-1).replace(/\\(.)/g,(_,c)=>c==='n'?'\n':c==='t'?'\t':c==='r'?'\r':c):token)
    }
    check(!stack.length&&top.length===1&&Array.isArray(top[0]),'S 表达式必须有且只有一个根。');
    return top[0]
  }
  const many=(e,tag)=>Array.isArray(e)?e.filter(z=>Array.isArray(z)&&z[0]===tag):[];
  const one=(e,tag)=>Array.isArray(e)?e.find(z=>Array.isArray(z)&&z[0]===tag):undefined;
  const val=(e,tag,d='')=>one(e,tag)?.[1]??d;
  const prop=(e,key)=>many(e,'property').find(z=>z[1]===key)?.[2]||'';
  const xy=(e,k=MM)=>pt(e?.[1]??0,e?.[2]??0,k);
  const at=(e,k=MM)=>xy(one(e,'at'),k);
  const direction=e=>-number(one(e,'at')?.[3]??0);
  function metric(value,spice=false){
    const s=txt(value).replace(/,/g,'.').replace(/^(\d+)([RrKkMmGguµnp])(\d+)$/,'$1.$3$2');
    const m=s.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*(meg|[TGMkKmunpµμfR])?(?:ohms?|[ΩΩFVH])?$/i);
    if(!m)return null;
    const suffix=m[2]||'',units={t:1e12,g:1e9,meg:1e6,k:1e3,m:.001,u:1e-6,µ:1e-6,μ:1e-6,n:1e-9,p:1e-12,f:1e-15,r:1,'':1};
    const v=Number(m[1])*(!spice&&suffix==='M'?1e6:!spice&&suffix==='F'?1:units[suffix.toLowerCase()]);
    return Number.isFinite(v)?v:null
  }
  function newDoc(name,format,view='sch'){
    const eda={format,view,tracks:[],vias:[],outline:[],silk:[],labels:[]};
    return {q:{name,version:1,board:{x:90,y:60,w:620,h:380},parts:[],wires:[],code:'',breadboard:false,eda},
      eda,warnings:new Set(),ids:new Set(),groups:new Map(),total:0}
  }
  function unique(d,s){
    const proposed=txt(s,75).replace(/[^\w-]/g,'_');
    let key=proposed||'U';
    if(key in Object.prototype||key.startsWith('_link')||/^\d/.test(key))key='U_'+key;
    let out=key,i=1;while(d.ids.has(out))out=key+'_'+(++i);
    d.ids.add(out);return out
  }
  function add(d,ref,name,contacts,location,extra={}){
    check(d.q.parts.length<1000&&contacts.length<=1200&&(d.total+=contacts.length)<=16000,'最多 1,000 个器件、单件 1,200 脚、合计 16,000 脚。');
    const id=unique(d,ref),i=d.q.parts.length;
    const pins=contacts.map((c,i)=>txt(c.label||c.number||i+1,80));
    const fallback={x:120+(i%7)*160,y:80+Math.floor(i/7)*125,r:0};
    const pcb={x:140+(i%7)*80,y:120+Math.floor(i/7)*62,r:0};
    const p={id,name:txt(name||ref||'元件'),pins,type:'custom',value:0,color:'#ae7353',bb:{...fallback},sch:{...fallback},pcb,
      eda:{numbers:contacts.map((c,i)=>txt(c.number??i+1,64)),nets:contacts.map(c=>txt(c.net)),ref:txt(ref),...extra}};
    if(location)p[d.eda.view]={x:location.x,y:location.y,r:0};
    const m=/^([RCL])\d/i.exec(id),n=metric(name);
    if(m&&contacts.length===2&&n>0){
      p.type={R:'resistor',C:'capacitor',L:'inductor'}[m[1].toUpperCase()];p.value=n
    }
    contacts.forEach((c,i)=>{
      c.addr=id+':'+i;
      if(c.net)addGroup(d,c.net,c.addr)
    });
    d.q.parts.push(p);return p
  }
  function addGroup(d,net,pin){
    if(!net)return;
    const key=txt(net);if(!d.groups.has(key))d.groups.set(key,new Set());
    d.groups.get(key).add(pin)
  }
  function finish(d){
    const {q,eda,warnings}=d;
    check(q.parts.length||eda.tracks.length||eda.outline.length,'未找到受支持的器件或连线。');
    const seen=new Set();
    for(const [name,g] of d.groups){
      const [first,...rest]=g;
      for(const other of rest){
        const key=[first,other].sort().join('\x1f');
        if(seen.has(key))continue;
        seen.add(key);check(q.wires.length<5000,'逻辑连线超过 5,000。');
        q.wires.push({id:unique(d,'W'+(q.wires.length+1)),a:first,b:other,color:'#3184bf',layer:0,bb:[],sch:[],pcb:[],unrouted:true,netName:name,sourceTrack:true})
      }
    }
    if(eda.view==='pcb'){
      let b=bounds(eda.outline.flatMap(s=>[s.a,s.b]));
      if(!b||b.w<=0||b.h<=0){
        b=bounds([...eda.tracks.flatMap(s=>[s.a,s.b]),...q.parts.flatMap(p=>p.eda.pads.map(t=>shift(p.pcb,t)))],20);
        warnings.add('没有完整板框，已采用内容外接矩形。')
      }
      if(b)q.board=b;
      if(eda.outline.length){
        try{
          const rings=Contours36.fromEdges(eda.outline)
          q.board=Profile36.make(q.board,rings)
        }catch(err){
          warnings.add('板框只能作为参考线，未导入为实体边界。'+err.message)
        }
      }
      eda.box={...q.board};
      warnings.add('图中原始走线为参考底图，网络按焊盘标注连接，不代表物理导通。移动、增删或重布后隐藏原铜层。')
    }
    if(eda.view==='sch')q.board.h=Math.max(380,Math.ceil(q.parts.length/7)*65+60);
    if(eda.tracks.length||eda.vias.length)eda.signature=signature(q,eda.view);
    if(q.parts.some(p=>p.type==='custom'))warnings.add('没有仿真模型的器件按通用件保留引脚，求解时视作开路。');
    if(!eda.signature&&eda.view==='sch'&&window.Layout&&d.layout)window.Layout.arrange(q,'sch');
    warnings.add('导入为近似转换，请核对网表、引脚极性和封装，勿直接投产。');
    validate(q);
    return {project:q,warnings:[...warnings],view:eda.view}
  }
  function signature(q,v){
    return JSON.stringify([v==='pcb'?q.board:null,q.parts.map(p=>[p.id,p[v].x,p[v].y,p[v].r,p.pins.length]),
      q.wires.map(w=>[w.a,w.b,w[v].map(t=>v==='pcb'&&t.via38?[t.x,t.y,true]:[t.x,t.y]),v==='pcb'?w.layer:null,v==='pcb'?w.unrouted:null])])
  }
  function pristine(q,v='pcb'){
    return q.eda?.view===v&&!!q.eda.signature&&signature(q,v)===q.eda.signature
  }
  function pad(e,c){
    const shape=['rect','circle','oval','roundrect'].includes(e.shape)?e.shape:'rect';
    return {...c,w:Math.max(.05,e.w),h:Math.max(.05,e.h),r:e.r||0,drill:e.drill||0,slot:e.slot||0,
      shape,layer:e.layer===1?1:0,npth:!!e.npth,ratio:e.ratio||.2}
  }
  function arcPoints(items,convert){
    return circular(...['start','mid','end'].map(k=>convert(one(items,k))))
  }
  function contour(f,convert){
    const s=convert(one(f,'start')),e=convert(one(f,'end'));
    if(/_line$/.test(f[0])||f[0]==='line')return [s,e];
    if(/rect(?:angle)?$/.test(f[0]))return [s,{x:e.x,y:s.y},e,{x:s.x,y:e.y},s];
    if(/circle$/.test(f[0])){
      const c=convert(one(f,'center'));
      return circle(c,Math.hypot(c.x-e.x,c.y-e.y))
    }
    if(/arc$/.test(f[0])&&one(f,'mid'))return arcPoints(f,convert);
    const pts=many(one(f,'pts'),'xy').map(convert);
    if(/_poly$/.test(f[0])&&pts.length)pts.push(pts[0]);
    return pts
  }
  function pinText(label,origin,tip){
    const dx=tip.x-origin.x,dy=tip.y-origin.y,off=4;
    if(!label||label==='~'||Math.abs(dx)+Math.abs(dy)<.5)return null;
    if(Math.abs(dx)>Math.abs(dy)){
      return {x:tip.x+Math.sign(dx)*off,y:tip.y+3,text:txt(label,18),side:dx>0?1:-1}
    }
    return {x:tip.x,y:tip.y+(dy>0?10:-off),text:txt(label,12),side:0}
  }
  function kicadBoard(root,name){
    const d=newDoc(name,'KiCad PCB','pcb'),{eda,warnings}=d;
    const names=new Map(many(root,'net').map(n=>[n[1],n[2]]));
    if(!names.get('0'))names.set('0','');
    function net(e){
      const n=one(e,'net');if(!n)return '';
      return txt(n[2]??names.get(n[1])??n[1])
    }
    const copper=e=>val(e,'layer')==='B.Cu'?1:0;
    const width=e=>number(val(one(e,'stroke'),'width',val(e,'width',.12)))*MM;
    for(const f of [...many(root,'footprint'),...many(root,'module')]){
      const origin=at(f),angle=direction(f),pads=[],contacts=[],lines=[];
      const fpText=key=>many(f,'fp_text').find(t=>t[1]===key)?.[2];
      const ref=prop(f,'Reference')||fpText('reference')||'U';
      const value=prop(f,'Value')||fpText('value')||f[1];
      const field=many(f,'property').find(t=>t[1]==='Reference')||many(f,'fp_text').find(t=>t[1]==='reference');
      const refPos=field&&one(field,'at')?{...rot(at(field),angle),r:direction(field),
        size:number(val(one(one(field,'effects'),'font'),'size',1))*MM}:null;
      const hideRef=!!field&&(field.includes('hide')||val(field,'hide')==='yes');
      for(const a of many(f,'pad')){
        const size=one(a,'size'),drill=one(a,'drill'),oval=drill?.[1]==='oval';
        if(!size){warnings.add('没有尺寸的焊盘已跳过。');continue}
        const layer=one(a,'layers')?.includes('B.Cu')?1:0;
        const coords=rot(at(a),angle);
        pads.push(pad({shape:a[3],npth:a[2]==='np_thru_hole',w:number(size[1])*MM,h:number(size[2])*MM,
          r:direction(a),drill:number(drill?.[oval?2:1]??0)*MM,slot:oval?number(drill[3])*MM:0,
          layer,ratio:number(val(a,'roundrect_rratio',.2))},coords));
        const fn=val(a,'pinfunction');
        contacts.push({number:a[1],net:net(a),label:fn&&fn!=='~'?a[1]+' '+fn:a[1]});
        if(!['circle','oval','rect','roundrect'].includes(a[3])||one(drill,'offset'))warnings.add('异形焊盘或偏心孔已按基本形状和中心近似。')
      }
      for(const x of f)if(Array.isArray(x)&&/^fp_(line|arc|rect|poly|circle)$/.test(x[0])&&/SilkS|Fab/.test(val(x,'layer'))){
        const start=lines.length;
        stroke(lines,contour(x,p=>xy(p)).map(p=>rot(p,angle)),width(x),copper(f));
        if(/Fab/.test(val(x,'layer')))for(let j=start;j<lines.length;j++)lines[j].fab=true
      }
      if(!pads.length){warnings.add('无焊盘的机械件或图形未转换。');continue}
      add(d,ref,value,contacts,origin,{pads,lines,refPos,hideRef,footprint:txt(f[1]),layer:copper(f)})
    }
    for(const x of root)if(Array.isArray(x)){
      const l=val(x,'layer');
      if(x[0]==='segment'||x[0]==='arc'){
        if(!['F.Cu','B.Cu'].includes(l)){warnings.add('仅显示顶层和底层铜，内层线路未导入。');continue}
        const pts=x[0]==='segment'?[xy(one(x,'start')),xy(one(x,'end'))]:arcPoints(x,t=>xy(t));
        stroke(eda.tracks,pts,width(x),copper(x),net(x));
        if(x[0]==='arc')warnings.add('圆弧走线已离散为短线段。')
      }else if(x[0]==='via'){
        eda.vias.push({...at(x),w:number(val(x,'size',.8))*MM,drill:number(val(x,'drill',.4))*MM,net:net(x)});
        if(['micro','blind'].includes(x[1]))warnings.add('盲孔和微孔仅按通孔预览。')
      }else if(/^gr_(rect|poly|line|circle|arc)$/.test(x[0])&&(l==='Edge.Cuts'||l.includes('SilkS'))){
        stroke(l==='Edge.Cuts'?eda.outline:eda.silk,contour(x,p=>xy(p)),width(x));
      }else if(x[0]==='gr_text'&&l.includes('SilkS')){
        eda.labels.push({...at(x),text:txt(x[1])})
      }else if(x[0]==='zone')warnings.add('未导入铺铜、禁布区和间距规则。')
    }
    warnings.add('板框按外接矩形管理，丝印和孔形为近似显示。未迁移设计规则、尺寸和 3D 模型。');
    return finish(d)
  }

  class Connections {
    parent=new Map();
    points=new Map();
    labels=new Map();
    wires=[];
    pins=[];
    key(p){
      const k=dec(p.x,3)+','+dec(p.y,3);
      this.points.set(k,p);return k
    }
    root(k){
      while(this.parent.has(k)){
        const n=this.parent.get(k);if(this.parent.has(n))this.parent.set(k,this.parent.get(n));
        k=n
      }
      return k
    }
    link(a,b){const r=this.root(a),s=this.root(b);if(r!==s)this.parent.set(s,r)}
    label(p,s){
      if(!s)return;const k=this.key(p),n='L:'+txt(s);
      this.labels.set(n,txt(s));this.link(n,k)
    }
    wire(points){
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i];
        this.link(this.key(a),this.key(b));this.wires.push([a,b])
      }
    }
    register(p,contacts){
      for(let i=0;i<contacts.length;i++){
        const c=contacts[i];this.pins.push({p,c,i,k:this.key(c.position)})
      }
    }
    resolve(d){
      check(this.points.size<=60000&&this.wires.length<=60000,'连线或连接点数量超限。');
      const vertical=new Map(),horizontal=new Map(),allPoints=[];
      for(const [k,p] of this.points){
        const x=dec(p.x,3),y=dec(p.y,3);
        if(!vertical.has(x))vertical.set(x,[]);
        if(!horizontal.has(y))horizontal.set(y,[]);
        vertical.get(x).push([k,p]);horizontal.get(y).push([k,p]);allPoints.push([k,p])
      }
      let cost=0;
      for(const [a,b] of this.wires){
        const dx=b.x-a.x,dy=b.y-a.y;
        const candidates=Math.abs(dx)<.0001?vertical.get(dec(a.x,3)):Math.abs(dy)<.0001?horizontal.get(dec(a.y,3)):allPoints;
        const k=this.key(a);
        for(const [n,p] of candidates){
          check(++cost<1e7,'原理图解析计算量超限。');
          const vx=p.x-a.x,vy=p.y-a.y;
          if(Math.abs(vx*dy-vy*dx)>.001*(Math.abs(dx)+Math.abs(dy)))continue;
          if(vx*(vx-dx)+vy*(vy-dy)<=.0001)this.link(k,n)
        }
      }
      const labels=new Map(),used=new Set(this.labels.values());let index=1;
      for(const [key,name] of this.labels){
        const root=this.root(key);
        if(labels.has(root)&&labels.get(root)!==name)d.warnings.add('同一网络有多个名称，已合并名称。');
        labels.set(root,name)
      }
      const groups=new Map();
      for(const row of this.pins){
        const r=this.root(row.k);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(row)
      }
      for(const [r,group] of groups){
        if(group.length===1&&!labels.has(r))continue;
        let name=labels.get(r);
        if(!name){do{name='N$'+index++}while(used.has(name));used.add(name)}
        for(const {p,c,i} of group){p.eda.nets[i]=name;addGroup(d,name,c.addr)}
      }
    }
  }
  function kicadSch(root,name){
    const d=newDoc(name,'KiCad SCH'),{eda,warnings}=d,g=new Connections();
    const libs=new Map(many(one(root,'lib_symbols'),'symbol').map(x=>[x[1],x]));
    const seen=new Set();
    for(const inst of many(root,'symbol')){
      const key=val(inst,'lib_id'),lib=libs.get(key),o=at(inst,SC),mirror=val(inst,'mirror'),r=direction(inst);
      if(!lib){warnings.add('缺少嵌入符号定义，部分器件未载入。');continue}
      const unit=number(val(inst,'unit',1)),body=number(val(inst,'body_style',val(inst,'convert',1)));
      const ref=prop(inst,'Reference')||'U',value=prop(inst,'Value')||key.split(':').at(-1);
      const convert=x=>rot(pt((mirror==='y'?-1:1)*x.x,(mirror==='x'?1:-1)*x.y),r);
      const fromXY=p=>convert(xy(p,SC));
      const contacts=[],terminals=[],lines=[],pinTextRows=[];
      for(const group of [lib,...many(lib,'symbol')]){
        const type=String(group[1]).match(/_(\d+)_(\d+)$/);
        if(group!==lib&&type&&(+type[1]&&+type[1]!==unit||+type[2]&&+type[2]!==body))continue;
        for(const child of group)if(Array.isArray(child)){
          if(child[0]==='pin'){
            const pos=at(child,SC),offset=convert(pos),a=shift(o,offset);
            const angle=-direction(child),tip=convert(shift(pos,rot(pt(number(val(child,'length',0))*SC,0),angle)));
            const numberName=val(child,'number'),pinName=val(child,'name');
            terminals.push(offset);
            contacts.push({number:numberName,position:a,label:pinName&&pinName!=='~'?numberName+' '+pinName:numberName});
            if(!child.includes('hide')&&val(child,'hide')!=='yes'){
              stroke(lines,[offset,tip],1.2);
              const text=pinText(pinName,offset,tip);if(text)pinTextRows.push(text)
            }
            // PWR_FLAG is an ERC assertion, never a global net label.
            if((one(lib,'power')||/^#PWR/.test(ref))&&!/^#FLG/.test(ref)&&!/^PWR_FLAG$/i.test(value))g.label(a,value)
          }else if(['rectangle','polyline','circle','arc'].includes(child[0])){
            if(child[0]==='circle'){
              const center=fromXY(one(child,'center')),radius=number(val(child,'radius',1))*SC;
              stroke(lines,circle(center,radius),1.4)
            }else stroke(lines,contour(child,fromXY),1.4)
          }
        }
      }
      if(!contacts.length){warnings.add('无可用引脚的符号已跳过。');continue}
      if(seen.has(ref))warnings.add('多单元符号已拆成多个独立位号。');seen.add(ref);
      const p=add(d,ref,value,contacts,o,{terminals,lines,pinTextRows,lib:txt(key)});
      if(contacts.length===1&&value==='GND'&&(one(lib,'power')||/^#PWR/.test(ref)))p.type='ground';
      g.register(p,contacts)
    }
    for(const x of root)if(Array.isArray(x)){
      if(x[0]==='wire'){const pts=many(one(x,'pts'),'xy').map(p=>xy(p,SC));g.wire(pts);stroke(eda.tracks,pts,1.45)}
      else if(x[0]==='junction')g.key(at(x,SC));
      else if(['label','global_label','hierarchical_label'].includes(x[0])){
        const a=at(x,SC);g.label(a,x[1]);eda.labels.push({...a,text:txt(x[1])})
      }else if(['sheet','bus','bus_entry'].includes(x[0]))warnings.add('仅导入当前单页，不展开层次子图、总线和跨页连接。')
    }
    g.resolve(d);
    warnings.add('原理图以嵌入符号和几何连接近似重建。网络标签仅在本页合并，原始线段在改动后改为逻辑连线。');
    return finish(d)
  }
  function eagle(root,name){
    const board=root.querySelector('drawing > board'),sch=root.querySelector('drawing > schematic');
    check(board||sch,'只支持 EAGLE XML 工程。');
    const d=newDoc(name,board?'EAGLE BRD':'EAGLE SCH',board?'pcb':'sch'),{eda,warnings}=d;
    if(board&&typeof Rules51!=='undefined'){
      const spec=Rules51.from(board,warnings)
      if(spec)eda.rules51=spec
    }
    const libraries=new Map(all(board||sch,'libraries > library').map(l=>[attr(l,'name'),l]));
    const contacts=new Map(),ref=(...a)=>a.join('\x1f');
    const point=(el,k=MM)=>pt(attr(el,'x'),-number(attr(el,'y')),k);
    const angle=e=>-number(attr(e,'rot','R0').replace(/^[SM]*R/,''));
    function eagleTrace(t,f,convert,layer=0,net=''){
      const k=board?MM:SC;
      const a=convert(pt(attr(f,'x1'),-number(attr(f,'y1')),k)),b=convert(pt(attr(f,'x2'),-number(attr(f,'y2')),k));
      const turn=number(attr(f,'curve','0'))*Math.PI/180;
      const pts=turn&&Math.abs(turn)<2*Math.PI?circular(a,pt((a.x+b.x-(b.y-a.y)*Math.tan(turn/4))/2,(a.y+b.y+(b.x-a.x)*Math.tan(turn/4))/2),b):[a,b];
      stroke(t,pts,number(attr(f,'width','.12'))*k,layer,net)
    }
    if(!board){
      const parts=new Map(all(sch,'parts > part').map(p=>[attr(p,'name'),p]));
      const symbols=new Map(),sets=new Map();
      for(const [id,l] of libraries){
        for(const s of all(l,'symbols > symbol'))symbols.set(ref(id,attr(s,'name')),s);
        for(const s of all(l,'devicesets > deviceset'))sets.set(ref(id,attr(s,'name')),s)
      }
      let origin=0;
      for(const page of all(sch,'sheets > sheet')){
        const local=p=>shift(p,{x:origin,y:0});
        const start=d.q.parts.length;
        contacts.clear();
        for(const n of all(page,'nets > net')){
          const net=attr(n,'name');
          for(const pin of all(n,'pinref'))contacts.set(ref(attr(pin,'part'),attr(pin,'gate'),attr(pin,'pin')),net);
          for(const wire of all(n,'wire'))eagleTrace(eda.tracks,wire,local,0,net);
          for(const a of all(n,'label'))eda.labels.push({...local(point(a,SC)),text:txt(net)})
        }
        for(const i of all(page,'instances > instance')){
          const id=attr(i,'part'),p=parts.get(id),lib=attr(p,'library'),gate=attr(i,'gate');
          const set=sets.get(ref(lib,attr(p,'deviceset'))),g=all(set,'gates > gate').find(t=>attr(t,'name')===gate);
          const symbol=symbols.get(ref(lib,attr(g,'symbol')));
          const device=all(set,'devices > device').find(t=>attr(t,'name')===attr(p,'device'));
          const table=new Map(all(device,'connect').filter(c=>attr(c,'gate')===gate).map(c=>[attr(c,'pin'),attr(c,'pad')]));
          const terminals=[],pins=[],lines=[],pinTextRows=[],mirror=attr(i,'rot').includes('M'),r=angle(i);
          function convert(p){const q=rot(p,r);return pt(mirror?-q.x:q.x,q.y)}
          for(const c of all(symbol,'pin')){
            const a=point(c,SC),num=attr(c,'name'),pad=table.get(num);
            const length=new Map([['point',0],['short',1],['middle',2],['long',3]]).get(attr(c,'length'))??3;
            const tip=shift(a,rot(pt(length*2.54*SC,0),angle(c)));
            if(length)stroke(lines,[convert(a),convert(tip)],1.2);
            const text=pinText(num,convert(a),convert(tip));
            if(text&&!['off','pad'].includes(attr(c,'visible')))pinTextRows.push(text);
            if(pad?.includes(' '))warnings.add('多焊盘共用引脚时仅保留第一个焊盘号。');
            terminals.push(convert(a));
            pins.push({number:pad?.split(' ')[0]||num,label:num,net:contacts.get(ref(id,gate,num))})
          }
          if(!pins.length){warnings.add('未包含有效引脚的元件或图框已跳过。');continue}
          for(const f of all(symbol,'wire'))eagleTrace(lines,f,convert);
          for(const f of all(symbol,'circle'))stroke(lines,circle(convert(point(f,SC)),number(attr(f,'radius'))*SC),number(attr(f,'width','.12'))*SC);
          for(const f of all(symbol,'rectangle')){
            const a=pt(attr(f,'x1'),-number(attr(f,'y1')),SC),b=pt(attr(f,'x2'),-number(attr(f,'y2')),SC);
            stroke(lines,box(a.x,a.y,b.x,b.y).map(convert),1)
          }
          const part=add(d,id,attr(p,'value')||attr(p,'deviceset'),pins,local(point(i,SC)),{lib:txt(lib),terminals,lines,pinTextRows});
          if(pins.length===1&&pins[0].net==='GND'&&attr(symbol.querySelector('pin'),'direction')==='sup')part.type='ground'
        }
        for(const p of d.q.parts.slice(start))origin=Math.max(origin,p.sch.x);
        origin+=260
      }
      warnings.add('按 EAGLE 的 gate 与 pinref 导入。符号、镜像和引脚位置近似，未导入总线及图框。');
      if(all(sch,'sheets > sheet').length>1)warnings.add('多页电路并入单页，同名网络已合并。');
      return finish(d)
    }
    for(const w of all(board,'plain > wire')){
      if(attr(w,'layer')==='20')eagleTrace(eda.outline,w,p=>p);
      else if(['21','22'].includes(attr(w,'layer')))eagleTrace(eda.silk,w,p=>p)
    }
    for(const t of all(board,'plain > text'))if(attr(t,'layer')==='21'){
      const labels=t.textContent.split(/\r?\n/).map(s=>txt(s)).filter(Boolean),a=point(t),size=number(attr(t,'size','1'))*MM;
      const align=attr(t,'align'),reverse=Math.abs(angle(t))===180;
      labels.forEach((text,i)=>{
        const dx=align.includes('center')?0:(reverse?-1:1)*size*.32*text.length;
        const dy=labels.length>1?((i-(labels.length-1)/2)*1.14+.15)*size:reverse?size:0;
        if(text.length<28)eda.labels.push({x:a.x+dx,y:a.y+dy,size,text})
      })
    }
    for(const n of all(board,'signals > signal')){
      const net=attr(n,'name');
      for(const pin of all(n,'contactref'))contacts.set(ref(attr(pin,'element'),attr(pin,'pad')),net);
      for(const wire of all(n,'wire')){
        const l=attr(wire,'layer');if(!['1','16'].includes(l)){warnings.add('未导入内层布线。');continue}
        eagleTrace(eda.tracks,wire,p=>p,l==='1'?0:1,net)
      }
      for(const v of all(n,'via')){
        const drill=number(attr(v,'drill'))*MM;
        eda.vias.push({...point(v),w:number(attr(v,'diameter','0'))*MM||(eda.rules51&&Rules51.autoSize(eda.rules51,drill/MM)*MM)||1.8*drill,drill,net:txt(net)})
      }
    }
    // Source keepouts use an independent bit for vRestrict. Resolve the
    // package transform before converting to the board coordinate system.
    const restrictions=[]
    function restrictionsFor(pkg,ref,origin,convert,r=0,mirror=false){
      const world=p=>shift(origin,convert(p))
      for(const f of all(pkg,'circle,rectangle,wire,polygon')){
        const n=attr(f,'layer')
        if(!['41','42','43'].includes(n))continue
        const layer=n==='43'?4:(n==='41')!==mirror?1:2
        const save=(kind,a,b,size)=>{
          check(restrictions.length<4096,'禁布区域超过 4096 个。')
          restrictions.push({kind,ref:txt(ref),layer,a,b,size})
        }
        if(f.localName==='circle'){
          const p=world(point(f))
          save(0,p,p,(number(attr(f,'radius'))+number(attr(f,'width','0'))*.5)*MM)
        }else if(f.localName==='rectangle'){
          const [x,y,u,v]=['x1','y1','x2','y2'].map(k=>number(attr(f,k))*MM)
          const w=Math.abs(x-u),h=Math.abs(y-v)
          if(w&&h)save(1,world(pt((x+u)/2,-(y+v)/2)),pt(w,h),(r+angle(f))*(mirror?-1:1))
          else warnings.add('略过零面积禁布矩形。')
        }else if(f.localName==='wire'){
          const list=[]
          eagleTrace(list,f,world)
          for(const t of list)save(0,t.a,t.b,t.w/2)
        }else warnings.add('尚未验证多边形禁布区，请在原软件检查。')
      }
    }
    const plain=all(board,'plain')[0]
    if(plain)restrictionsFor(plain,'',pt(0,0),t=>t)
    eda.restrict51=restrictions
    const packages=new Map();
    for(const [id,l] of libraries)for(const pkg of all(l,'packages > package'))packages.set(ref(id,attr(pkg,'name')),pkg);
    for(const e of all(board,'elements > element')){
      const pkg=packages.get(ref(attr(e,'library'),attr(e,'package'))),id=attr(e,'name');
      const pads=[],pins=[],lines=[],mirror=attr(e,'rot').includes('M'),r=angle(e);
      function convert(p){const q=rot(p,r);return pt(mirror?-q.x:q.x,q.y)}
      if(pkg)restrictionsFor(pkg,id,point(e),convert,r,mirror)
      for(const c of all(pkg,'pad,smd')){
        const smd=c.localName==='smd',num=attr(c,'name'),drill=number(attr(c,'drill','0'))*MM;
        let w=smd?number(attr(c,'dx'))*MM:number(attr(c,'diameter','0'))*MM||
          (eda.rules51&&Rules51.autoSize(eda.rules51,drill/MM,mirror?'PadBottom':'PadTop')*MM)||drill*1.7;
        let h=smd?number(attr(c,'dy'))*MM:w;
        const raw=attr(c,'shape');
        if(raw==='long')w*=2;
        const shape=smd||raw==='square'?'rect':raw==='long'?'oval':'circle';
        pads.push(pad({w,h,shape,drill,layer:(attr(c,'layer')==='16')!==mirror?1:0,r:(r+angle(c))*(mirror?-1:1)},convert(point(c))));
        pins.push({number:num,net:contacts.get(ref(id,num))})
      }
      if(!pads.length){warnings.add('无焊盘元件已略过。');continue}
      for(const f of all(pkg,'wire'))if(['21','22','51','52'].includes(attr(f,'layer'))){
        const first=lines.length;
        eagleTrace(lines,f,convert);
        if(['51','52'].includes(attr(f,'layer')))for(let j=first;j<lines.length;j++)lines[j].fab=true
      }
      const field=all(e,'attribute').find(a=>attr(a,'name')==='NAME'&&a.hasAttribute('x'));
      const hideRef=attr(e,'smashed')==='yes'&&!field;
      let refPos=null;
      if(field){
        const r=angle(field),size=number(attr(field,'size','1'))*MM;
        const center=rot(pt(size*.3*id.length,-size*.42),r);
        refPos={...shift(shift(point(field),point(e),-1),center),r,size}
      }
      add(d,id,attr(e,'value')||attr(e,'package'),pins,point(e),{pads,lines,refPos,hideRef,footprint:txt(attr(e,'package')),layer:mirror?1:0})
    }
    warnings.add('采用 EAGLE XML 的接点和铜线。未导入覆铜。若含原板设计参数，可在设计检查中复核部分外层规则。镜像、圆角及非标准焊盘均需核对。');
    return finish(d)
  }

  function easyeda(json,name){
    const shapes=json?.shape;
    check(Array.isArray(shapes)&&shapes.length<60000&&shapes.every(s=>typeof s==='string'),'仅支持 EasyEDA 标准版单页 JSON 数据。');
    const type=String(json?.head?.docType??json.docType??(typeof json.head==='string'?json.head.split('~')[0]:''));
    const board=type==='3'||type==='4'||shapes.some(s=>/^(?:TRACK|PAD|VIA)~/.test(s)||s.includes('#@$PAD~'));
    const d=newDoc(name,board?'EasyEDA PCB':'EasyEDA SCH',board?'pcb':'sch'),{eda,warnings}=d,g=new Connections();
    const k=board?1:2;
    function points(s){
      const list=txt(s,1500000).split(/[ ,]+/);
      check(list.length%2===0&&list.length<=120000,'EasyEDA 点集不完整。');
      const pts=[];for(let i=0;i<list.length;i+=2)pts.push(pt(list[i],list[i+1],k));
      return pts
    }
    function readShape(s) {
      const [head,...sub]=s.split('#@$'),a=head.split('~'),t=a[0];
      if(t==='LIB'||(board&&t==='PAD')){
        const org=pt(a[t==='LIB'?1:2],a[t==='LIB'?2:3],k);
        const fields=t==='LIB'?sub.map(line=>line.split('~')):[a];
        const get=key=>fields.find(z=>z[0]===(board?'TEXT':'T')&&z[1]===key)?.[board?10:12];
        const contact=[],pads=[],terminals=[],lines=[];
        const params=(a[3]||'').split(String.fromCharCode(96));
        const val=get('N')||params[params.indexOf('package')+1]||'元件';
        for(const z of fields){
          if(z[0]==='PAD'&&board){
            const shape=({ELLIPSE:'circle',OVAL:'oval',RECT:'rect'})[z[1]]||'rect';
            pads.push(pad({w:number(z[4]),h:number(z[5]),layer:z[6]==='2'?1:0,shape,drill:2*number(z[9]||0),r:-number(z[11]||0),npth:z[15]==='N'},shift(pt(z[2],z[3]),org,-1)));
            contact.push({number:z[8],net:z[7]})
          }else if(z[0]==='P'&&!board){
            const parts=z.join('~').split('^^').map(v=>v.split('~'));
            const a=parts[1]?.length>=2?pt(parts[1][0],parts[1][1],k):pt(z[4],z[5],k);
            terminals.push(shift(a,org,-1));contact.push({number:parts[4]?.[4]||z[3],label:parts[3]?.[4],position:a})
          }else if(z[0]==='TRACK'&&['3','4'].includes(z[2]))stroke(lines,points(z[4]).map(c=>shift(c,org,-1)),number(z[1]));
          else if(z[0]==='PL'&&!board)stroke(lines,points(z[1]).map(c=>shift(c,org,-1)),1.5);
          else if(z[0]==='R'&&!board){
            const x=number(z[1]),y=number(z[2]),w=number(z[5]),h=number(z[6]);
            stroke(lines,box(x*k,y*k,(x+w)*k,(y+h)*k).map(c=>shift(c,org,-1)),1.4)
          }
        }
        if(!contact.length){warnings.add('无可用引脚的图块已跳过。');return}
        const p=add(d,get('P')||'U'+(d.q.parts.length+1),val,contact,org,board?{pads,lines}:{terminals,lines});
        if(!board)g.register(p,contact)
      }else if(board&&t==='TRACK'){
        const dst=['1','2'].includes(a[2])?eda.tracks:a[2]==='10'?eda.outline:['3','4'].includes(a[2])?eda.silk:null;
        if(dst)stroke(dst,points(a[4]),number(a[1]),a[2]==='2'?1:0,a[3])
      }else if(board&&t==='VIA'){
        eda.vias.push({...pt(a[1],a[2]),w:number(a[3]),drill:number(a[5])*2,net:txt(a[4])})
      }else if(board&&t==='RECT'&&a[5]==='10'){
        const x=number(a[1]),y=number(a[2]);stroke(eda.outline,box(x,y,x+number(a[3]),y+number(a[4])))
      }else if(!board&&t==='W'){const pts=points(a[1]);stroke(eda.tracks,pts,1.5);g.wire(pts)}
      else if(!board&&t==='J')g.key(pt(a[1],a[2],k));
      else if(!board&&(t==='F'||t==='N')){
        const z=t==='N'?pt(a[1],a[2],k):pt(a[2],a[3],k),label=t==='N'?a[5]:s.split('^^')[2]?.split('~')[0];
        if(label){g.label(z,label);eda.labels.push({...z,text:txt(label)})}
      }
    }
    for(const s of shapes)readShape(s);
    if(!board)g.resolve(d);
    warnings.add('只读取标准版单页的基础图元。未转换铺铜、曲线和复杂图层，异形元件按外接矩形近似。');
    return finish(d)
  }
  function spice(source,name){
    const d=newDoc(name,'SPICE');d.layout=true;
    const {warnings}=d;
    let skip=false;
    const bipolar=new Map(),omitted=[];d.q.importIssues=omitted
    const omit=(i,reason)=>{skip=true;omitted.push({line:expanded.numbers[i],reason})}
    const kinds={R:'resistor',I:'current',V:'battery',D:'diode',C:'capacitor',L:'inductor'};
    const rawLines=source.replace(/\r\n?/g,'\n').split('\n')
    let last=-1
    for(let i=0;i<rawLines.length;i++){
      if(/^\s*\+/.test(rawLines[i])&&last>=0){
        rawLines[last]+=' '+rawLines[i].replace(/^\s*\+/,'')
        rawLines[i]=''
      }else if(rawLines[i].trim())last=i
    }
    const expanded=SpiceBlocks.unfold(rawLines),lines=expanded.lines
    omitted.push(...expanded.warnings)
    if(expanded.expandCount)warnings.add('局部 .SUBCKT 按实例展开，内部节点隔离，仅转换受支持的元器件。无参数求值、命令执行或外部引用。')
    for(const raw of lines){
      const s=raw.split(/[;$]/)[0].trim()
      if(/^\.end(\s|$)/i.test(s))break
      const m=/^\.model\s+(\S+)\s+(npn|pnp)\b(.*)/i.exec(s)
      if(!m)continue
      const bf=/\bBF\s*=\s*([^\s,)]+)/i.exec(m[3])
      const beta=bf?metric(bf[1],true):100
      if(beta>0&&beta<=1e5)bipolar.set(m[1].toLowerCase(),{type:m[2].toLowerCase(),beta})
    }
    for(let i=0;i<lines.length;i++){
      const line=lines[i].split(/[;$]/)[0].trim();
      if(!line||line[0]==='*')continue;
      if(/^\.end(\s|$)/i.test(line))break;
      if(line[0]==='.'){
        if(!/^\.op$/i.test(line)&&!(/^\.model\b/i.test(line)&&bipolar.has(line.split(/\s+/)[1]?.toLowerCase())))omit(i,'未执行的指令或其他器件模型')
        continue
      }
      const [ref,a,b,...args]=line.split(/\s+/),kind=ref[0].toUpperCase();
      if(!b||!args.length){omit(i,'缺少节点或参数');continue}
      if(kind==='X'&&expanded.special.has(ref)){
        const labels=['GND','TRIG','OUT','RST','CTRL','THR','DIS','VCC']
        const nodes=[a,b,...args.slice(0,-1)]
        const p=add(d,ref,expanded.special.get(ref),nodes.map((v,j)=>({number:String(j+1),label:labels[j],net:v.toUpperCase()})))
        p.type='custom'
        warnings.add('555 按标准八脚顺序导入，信号分析仅支持理想无稳态和单稳态连接。请核对模型引脚顺序。')
        continue
      }
      if(kind==='Q'||kind==='E'){
        const model=kind==='Q'?bipolar.get(args[1]?.toLowerCase()):null
        const gain=kind==='E'?metric(args[2],true):model?.beta
        if(!Number.isFinite(gain)||args.length!==(kind==='Q'?2:3)){omit(i,'未知模型、子基板或非线性受控源');continue}
        const nodes=kind==='Q'?[args[0],b,a]:[a,b,args[0],args[1]]
        const p=add(d,ref,ref,nodes.map((v,j)=>({number:String(j+1),net:v.toUpperCase()})))
        p.type=kind==='E'?'vcvs':model.type
        p.value=gain
        p.pins=kind==='E'?['OUT+','OUT−','IN+','IN−']:['E','B','C']
        if(model)warnings.add('三极管按分段模型转换，只读取极性和 BF（未给定时按 100）。')
        continue
      }
      if(!Object.hasOwn(kinds,kind)&&kind!=='B'){omit(i,'未支持的器件或标题');continue}
      if(kind==='V'&&args.some(t=>/^pulse\b/i.test(t))){
        const signal=/^(?:DC\s+(\S+)\s+)?PULSE\s*\(([^()]+)\)$/i.exec(args.join(' '))
        const fields=signal?.[2].trim().split(/[,\s]+/)||[]
        const values=fields.map((s,i)=>metric(i>=2&&i<=6?s.replace(/s$/i,''):s,true))
        const [low,high,delay,rise,fall,width,period,cycles=0]=values
        const dc=signal?.[1]?metric(signal[1],true):low
        if(![7,8].includes(fields.length)||!values.every(Number.isFinite)||!Number.isFinite(dc)||delay<0||rise<0||fall<0||width<=0||width+rise+fall>period||!Number.isInteger(cycles)||cycles<0){
          omit(i,'脉冲源需要完整、有效的数值参数');continue
        }
        const p=add(d,ref,ref+' PULSE',[{number:'1',net:a.toUpperCase()},{number:'2',net:b.toUpperCase()}])
        Object.assign(p,{type:'battery',value:dc,pins:['+','−'],pulse:{low,high,delay,rise,fall,width,period,cycles}})
        warnings.add('PULSE 直流工作点取 DC 或初始值。进入信号分析查看矩形脉冲响应。')
        continue
      }
      let value=metric(args[0].toLowerCase()==='dc'?args[1]:args[0],true),type=kinds[kind];
      if(kind==='D'){
        type=/led/i.test(args[0])?'led':'diode';value=type==='led'?2:.7;
        warnings.add('二极管模型按简化正向压降处理。')
      }else if(kind==='B'){
        // Only the specific piecewise-linear expression emitted by TraceGarden.
        const exp=args.join(''),m=exp.match(/^I=max\(0,\(v\(([^,]+),([^)]+)\)-([\d.e+-]+)\)\/1\)$/i);
        if(!m||m[1]!==a||m[2]!==b){omit(i,'不支持的行为表达式');continue}
        value=Number(m[3]);type=value>1.3?'led':'diode'
      }
      if(!Number.isFinite(value)||(value<=0&&!['battery','current','resistor'].includes(type))||(value<0&&type==='resistor')){omit(i,'无效数值或未支持的源波形');continue}
      const rows=[{number:'1',net:a.toUpperCase()},{number:'2',net:b.toUpperCase()}];
      const p=add(d,ref,ref+' '+args[0],rows);
      p.type=type;p.value=value;
      if(type==='battery'||type==='diode'||type==='led')p.pins=['+','−'];
      if(type==='led')p.color='#de4037'
    }
    if(d.groups.has('0')){
      const g=add(d,'GND','GND',[{number:'1',net:'0'}]);g.type='ground'
    }
    if(skip)warnings.add('略过标题、控制语句、子电路、表达式或不支持的模型。未执行任何命令或外部引用。');
    if(omitted.length)warnings.add('未映射条目 '+omitted.length+' 项，见网络审查中的隔离清单。')
    warnings.add('支持直流 V/I、线性 E、R/C/L、二极管和简化 NPN/PNP。SPICE 中 M 为毫，MEG 为兆。');
    return finish(d)
  }
  function asc(source,name){
    const d=newDoc(name,'LTspice'),g=new Connections(),{warnings,eda}=d;
    check(/^Version\s+\d+/i.test(source.trimStart()),'未识别 LTspice 原理图。');
    const lines=source.replace(/\r/g,'').split('\n');
    const symbols=[];
    for(const line of lines){
      const [op,...a]=line.trim().split(/\s+/);
      if(op==='WIRE'){
        const pts=[pt(a[0],a[1]),pt(a[2],a[3])];
        stroke(eda.tracks,pts,2);g.wire(pts)
      }
      if(op==='FLAG'){
        const p=pt(a[0],a[1]);g.label(p,a[2]);eda.labels.push({...p,text:txt(a[2])})
      }
      if(op==='SYMBOL')symbols.push({name:a[0].toLowerCase().split('\\').pop(),at:pt(a[1],a[2]),rot:a[3]||'R0'});
      if(op==='SYMATTR'&&symbols.length){
        const s=symbols.at(-1);if(a[0]==='InstName')s.id=a[1];
        if(a[0]==='Value')s.value=txt(a.slice(1).join(' '))
      }
    }
    for(const s of symbols){
      const kind=({res:'resistor',cap:'capacitor',ind:'inductor',voltage:'battery',diode:'diode',led:'led'})[s.name];
      if(!kind){warnings.add('只导入常见内置符号，不推断外部 ASY 或子电路。');continue}
      const r=number(s.rot.slice(1)),dx=s.rot.startsWith('M')?-16:16;
      const offsets=[16,kind==='capacitor'||kind==='diode'||kind==='led'?80:96];
      const contacts=offsets.map((y,i)=>({number:i+1,position:shift(s.at,rot(pt(dx,y),r))}));
      const org=shift(s.at,rot(pt(dx,(offsets[0]+offsets[1])/2),r));
      const p=add(d,s.id||'X',s.value||s.name,contacts,org,{terminals:contacts.map(c=>shift(c.position,org,-1)),lines:[]});
      const value=kind==='diode'?.7:kind==='led'?2:metric((s.value||'').replace(/^DC\s+/i,''),true);
      if(value!==null){p.type=kind;p.value=value}
      g.register(p,contacts)
    }
    g.resolve(d);
    warnings.add('ASC 符号库有版本差异，内置两脚器件按典型锚点推算。请核对旋转、引脚、模型和连通性。');
    return finish(d)
  }
  function netlist(root,name){
    const d=newDoc(name,'KiCad NET');d.layout=true;
    const rows=new Map();
    const get=ref=>{if(!rows.has(ref))rows.set(ref,{ref,pins:[]});return rows.get(ref)};
    if(root.nodeType){
      for(const e of all(root,'components > comp'))get(attr(e,'ref')).name=e.querySelector('value')?.textContent;
      for(const e of all(root,'nets > net'))for(const n of all(e,'node'))get(attr(n,'ref')).pins.push({number:attr(n,'pin'),net:attr(e,'name')||'N'+attr(e,'code')})
    }else{
      for(const e of many(one(root,'components'),'comp'))get(val(e,'ref')).name=val(e,'value');
      for(const e of many(one(root,'nets'),'net'))for(const n of many(e,'node'))get(val(n,'ref')).pins.push({number:val(n,'pin'),net:val(e,'name')||'N'+val(e,'code')})
    }
    for(const r of rows.values())if(r.pins.length)add(d,r.ref,r.name,r.pins.sort((a,b)=>a.number.localeCompare(b.number,'en',{numeric:true})));
    d.warnings.add('网表仅含被列出的引脚；缺失引脚、图形和封装需补充。');
    return finish(d)
  }


  function gerber(source,name,ext){
    const d=newDoc(name,ext==='drl'?'Excellon':'Gerber RS-274X','pcb');
    const {eda,warnings}=d,images=[],objects=new Map();
    let x=0,y=0,k=0,integer=0,decimal=0,trim='L',ap=0,mode=1,op=2,dark=true,region=false,contour=[];
    const mask=/^(gts|gbs)$/.test(ext),bottom=/^(gbl|gbs|gbo)$/.test(ext)||/FileFunction,Copper,[^,]+,Bot/i.test(source);
    const ink=mask?'mask':/^(gto|gbo)$/.test(ext)?'silk':/^(gko|gm1)$/.test(ext)?'outline':bottom?'back':'front';
    const drill=ext==='drl';
    let unitAt=''
    function setUnit(newScale,at){
      if(k&&k!==newScale)throw Error('坐标单位冲突 · '+unitAt+' 与 '+at+'，请统一英制或公制后重试。')
      k=newScale
      unitAt=at
    }
    function addImage(kind,points,w=0,h=0,hole=0){
      check(images.length<60000,'制造图图元过多。');
      images.push({kind,points,w,h,hole,dark,ink})
    }
    function value(s){
      check(k,'缺少坐标单位。');
      if(s.includes('.'))return number(s)*k;
      if(!decimal&&drill){
        integer=k===MM?3:2;decimal=k===MM?3:4;
        warnings.add('钻孔未声明整数与小数位，暂按公制 3.3 或英制 2.4 解释。请核对比例。')
      }
      check(integer&&decimal,'未声明 Gerber 坐标格式。');
      const raw=s.replace(/^[+-]/,''),n=trim==='T'?raw.padEnd(integer+decimal,'0'):raw;
      check(raw.length<=integer+decimal,'坐标位数不匹配。');
      return (s[0]==='-'?-1:1)*Number(n)*k/(10**decimal)
    }
    function take(line,key,fallback){
      const match=line.match(new RegExp(key+'([+-]?[0-9.]+)'));
      return match?value(match[1]):fallback
    }
    if(drill){
      check(/M48|^T\d+C/m.test(source),'未找到钻孔刀具表。');
      for(const [i,l] of source.split(/\r?\n/).entries()){
        const line=l.trim().toUpperCase();
        const fmt=line.match(/FILE_FORMAT=(\d):(\d)/);
        if(fmt){integer=+fmt[1];decimal=+fmt[2]}
        if(!line||line.startsWith(';'))continue;
        if(/^(M71|M72|METRIC|INCH)\b/.test(line)){
          setUnit(/^(M71|METRIC)/.test(line)?MM:25.4*MM,'第 '+(i+1)+' 行 '+line.split(',')[0]);
          const fmt=line.match(/,(0+)\.(0+)/);if(fmt){integer=fmt[1].length;decimal=fmt[2].length}
          trim=line.includes(',LZ')?'T':'L';continue
        }
        const tool=line.match(/^T(\d+)(?:.*?C([0-9.]+))?/);
        if(tool){
          if(tool[2]){check(k,'刀具表未声明单位。');objects.set(+tool[1],number(tool[2])*k)}
          else ap=+tool[1];
          continue
        }
        if(/^(?:G0[0-3]|G85|G91|R\d)/.test(line)||line.includes('G85'))throw Error('仅支持绝对坐标单孔，不转换铣槽、重复或增量钻孔。');
        if(!/^[XY]/.test(line))continue;
        const w=objects.get(ap);check(w>0,'未指定有效钻头直径。');
        x=take(line,'X',x);y=take(line,'Y',y);
        addImage('drill',[pt(x,-y)],w,w)
      }
    }else{
      check(/%FS/.test(source)&&source.includes('*'),'未找到 Gerber RS-274X 文件头。');
      const commands=source.replace(/[\n\r]/g,'').split('*');
      for(let [i,cmd] of commands.entries()){
        cmd=cmd.replace(/%/g,'').trim();
        if(!cmd||/^G0?4|^T[AFOD]|^M02|^LN/.test(cmd))continue;
        const fmt=cmd.match(/^FS([LT])A(?:N\d)?X(\d)(\d)Y(\d)(\d)/);
        if(fmt){
          check(fmt[2]===fmt[4]&&fmt[3]===fmt[5],'横纵坐标格式不一致。');
          trim=fmt[1];integer=+fmt[2];decimal=+fmt[3];continue
        }
        if(/^MO(IN|MM)|^G7[01]/.test(cmd)){setUnit(/MOIN|G70/.test(cmd)?MM*25.4:MM,'指令 '+(i+1)+' '+cmd.slice(0,4));continue}
        if(cmd==='LPD'||cmd==='LPC'){dark=cmd==='LPD';continue}
        if(/^(?:AM|AB|SR|LM|LR|LS|IPNEG|G74|G91)/.test(cmd))throw Error('遇到暂不支持的光圈宏、重复、变换、负片或单象限圆弧，请先展平输出。');
        const aperture=cmd.match(/^ADD(\d+)([CROP]),(.+)$/);
        if(aperture){
          check(k,'光圈表未声明单位。');
          const dims=aperture[3].split('X').map(number);
          const type=aperture[2],a=dims[0]*k,b=(type==='R'||type==='O'?dims[1]:dims[0])*k;
          check(a>0&&b>0,'光圈尺寸无效。');
          objects.set(+aperture[1],{w:a,h:b,kind:{C:'round',R:'rect',O:'oval',P:'round'}[type],hole:(dims[type==='C'?1:type==='P'?3:2]||0)*k});
          if(type==='P')warnings.add('正多边形光圈按外接圆近似。');continue
        }
        cmd=cmd.replace(/G0?([123])(?=[XYIJD]|$)/g,(_,v)=>{mode=+v;return ''}).replace(/^G(?:54|75|90)/,'');
        if(!cmd)continue;
        if(cmd==='G36'){region=true;contour=[];continue}
        if(cmd==='G37'){if(contour.length>2)addImage('region',contour);region=false;contour=[];continue}
        const code=cmd.match(/D0*(\d+)$/);
        if(code&&+code[1]>=10){ap=+code[1];continue}
        if(code)op=+code[1];
        if(!/[XYIJ]/.test(cmd)&&op!==3)continue;
        const X=take(cmd,'X',x),Y=take(cmd,'Y',y);
        const prev=pt(x,-y),current=pt(X,-Y),a=objects.get(ap);
        if(op===2&&region){
          if(contour.length>2){warnings.add('存在多轮廓区域，内部挖空会简化。');addImage('region',contour)}
          contour=[current]
        }else if(op===3){
          check(a,'未定义闪光光圈。');addImage(a.kind,[current],a.w,a.h,a.hole)
        }else if(op===1){
          let points=[prev,current];
          if(mode!==1){
            const center=pt(x+take(cmd,'I',0),-y-take(cmd,'J',0));
            const radius=Math.hypot(prev.x-center.x,prev.y-center.y);
            const start=Math.atan2(prev.y-center.y,prev.x-center.x);
            let sweep=Math.atan2(current.y-center.y,current.x-center.x)-start;
            if(mode===2&&sweep<=0)sweep+=Math.PI*2;
            if(mode===3&&sweep>=0)sweep-=Math.PI*2;
            const n=Math.ceil(Math.abs(sweep)*12)||1;
            points=Array.from({length:n+1},(_,i)=>i===0?prev:i===n?current:pt(center.x+radius*Math.cos(start+sweep*i/n),center.y+radius*Math.sin(start+sweep*i/n)))
          }
          if(region){if(!contour.length)contour.push(prev);contour.push(...points.slice(1));check(contour.length<=100000,'单区域图形过大。')}
          else {
            check(a,'未定义画线光圈。');
            if(a.kind!=='round')warnings.add('非圆形光圈描线按宽度近似。');
            addImage('line',points,a.w,a.h)
          }
        }
        x=X;y=Y
      }
      check(!region,'未闭合 Gerber 区域。')
    }
    check(images.length,'未找到可显示的图元。');
    let total=0;for(const im of images)check((total+=im.points.length)<=180000,'制造图点数超限。');
    eda.images=images;
    const b=bounds(images.flatMap(z=>z.points));
    if(ink!=='outline'){
      const margin=Math.max(1,...images.map(z=>Math.max(z.w,z.h)/2));
      b.x-=margin;b.y-=margin;b.w+=2*margin;b.h+=2*margin
    }
    d.q.board={...b,w:Math.max(1,b.w),h:Math.max(1,b.h)};
    eda.box={...d.q.board};
    const approximations=[...warnings]
    warnings.add('仅显示此制造图层的几何底图，不反推元件、连通性和生产板框。尺寸为图形外接范围。');
    warnings.add('圆弧、负极性开窗、复杂区域和钻孔可能简化。不可据此直接生产。');
    validate(d.q);
    return {project:d.q,view:'pcb',warnings:[...warnings],approximations}
  }
  function renderImages(images){
    const inks={front:'#df4d50',back:'#5288e7',mask:'#58b48c',outline:'#d2dbcc',silk:'#ede9da'};
    return '<g pointer-events="none">'+images.map(z=>{
      const c=z.dark?inks[z.ink]:'#10222c',a=z.points[0];
      if(z.kind==='drill')return dot(a,z.w/2+.45,'#daa75e')+dot(a,z.w/2,'#13191e');
      if(z.kind==='region'||z.kind==='line'){
        const points=z.points.map(p=>p.x+','+p.y).join(' ');
        return z.kind==='region'?'<polygon points="'+points+'" fill="'+c+'"/>':'<polyline stroke="'+c+'" stroke-width="'+z.w+'" points="'+points+'" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
      }
      return '<rect x="'+(a.x-z.w/2)+'" y="'+(a.y-z.h/2)+'" width="'+z.w+'" height="'+z.h+'" fill="'+c+'" rx="'+(z.kind==='rect'?0:Math.min(z.w,z.h)/2)+'"/>'+(z.hole?dot(a,z.hole/2,'#10222c'):'')
    }).join('')+'</g>'
  }
  function validate(q){
    const safe=v=>Number.isFinite(v)&&Math.abs(v)<=1e6;
    const point=p=>check(p&&safe(p.x)&&safe(p.y),'外部几何点无效。');
    const size=n=>safe(n)&&n>=0;
    const text=s=>typeof s==='string'&&s.length<=512;
    function list(s,max=60000){check(Array.isArray(s)&&s.length<=max,'外部图元数量超限。');return s}
    let count=0;
    function strokes(a){
      for(const line of list(a)){
        point(line.a);point(line.b);
        check(++count<=120000&&size(line.w)&&text(line.net),'无效的线段。')
      }
    }
    if(q.eda){
      const e=q.eda;
      check(['pcb','sch'].includes(e.view)&&text(e.format),'无效的外部视图。');
      if(e.rules51!==undefined){
        check(e.format==='EAGLE BRD'&&e.view==='pcb','原始规则与文档类型不符。')
        Rules51.validate(e.rules51)
      }
      if(e.restrict51!==undefined){
        check(e.format==='EAGLE BRD'&&e.view==='pcb','禁布区与文档类型不符。')
        for(const t of list(e.restrict51,4096)){
          point(t.a);point(t.b)
          check([1,2,4].includes(t.layer)&&text(t.ref)&&
            (t.kind===0?size(t.size):t.kind===1&&safe(t.size)&&t.b.x>0&&t.b.y>0),'原板禁布区参数无效。')
        }
      }
      strokes(e.tracks);strokes(e.silk);strokes(e.outline);
      if(e.images){
        let n=0;
        for(const im of list(e.images)){
          check(['region','line','drill','round','rect','oval'].includes(im.kind)&&['front','back','mask','outline','silk'].includes(im.ink),'不支持的制造图图元。');
          check(size(im.w)&&size(im.h)&&size(im.hole)&&list(im.points,100000).length&&(n+=im.points.length)<=180000,'制造图坐标无效。');
          im.points.forEach(point)
        }
      }
      for(const l of list(e.labels,16000)){point(l);check(text(l.text)&&(l.size===undefined||size(l.size)),'无效的标注。')}
      for(const v of list(e.vias,16000)){point(v);check(text(v.net)&&size(v.w)&&size(v.drill),'无效的过孔。')}
      if(e.box){point(e.box);check(size(e.box.w)&&size(e.box.h),'无效的板框。')}
    }
    for(const p of q.parts){
      const e=p.eda;if(!e)continue;
      for(const a of [e.nets,e.numbers])check(list(a,1200).length===p.pins.length&&a.every(text),'外部引脚表无效。');
      if(e.pads){
        check(list(e.pads,1200).length===p.pins.length,'封装与端点不一致。');
        for(const pad of e.pads){
          point(pad);check(size(pad.w)&&size(pad.h)&&size(pad.drill)&&size(pad.slot)&&safe(pad.r)&&safe(pad.ratio),'焊盘几何信息错误。')
        }
      }
      if(e.terminals){
        check(list(e.terminals,1200).length===p.pins.length,'符号与端点不一致。');
        e.terminals.forEach(point)
      }
      if(e.pinTextRows)for(const t of list(e.pinTextRows,1200)){
        point(t);check(text(t.text)&&[-1,0,1].includes(t.side),'无效的引脚标注。')
      }
      if(e.refPos){
        point(e.refPos);check(safe(e.refPos.r)&&size(e.refPos.size),'无效的位号位置。')
      }
      if(e.lines)strokes(e.lines)
    }
    return q
  }
  function pins(p,v){
    return v==='pcb'?p.eda?.pads:v==='sch'?p.eda?.terminals:null
  }
  const color=['#df4d50','#5288e7'];
  function linesSVG(lines,c){
    return lines.map(({a,b,w,layer,net,fab})=>'<path d="M'+a.x+' '+a.y+'L'+b.x+' '+b.y+'" fill="none" stroke="'+(c||color[layer===1?1:0])+'" stroke-width="'+w+'" '+(fab?'opacity=".42" ':'')+'stroke-linecap="round"><title>'+xmlEsc(net)+'</title></path>').join('')
  }
  function dot(a,r,c){return '<circle cx="'+a.x+'" cy="'+a.y+'" r="'+r+'" fill="'+c+'"/>'}
  function label(a,t,s,c,anchor='middle'){
    return '<text x="'+a.x+'" y="'+a.y+'" text-anchor="'+anchor+'" fill="'+c+'" font-size="'+s+'" font-family="Consolas,monospace">'+xmlEsc(t)+'</text>'
  }
  function underlay(q,v){
    const e=q.eda;if(!e||e.view!==v)return '';
    if(e.images)return renderImages(e.images);
    const isPCB=v==='pcb',keep=pristine(q,v),sameBox=JSON.stringify(e.box)===JSON.stringify(q.board);
    if(!keep&&!(isPCB&&sameBox))return '';
    let s='<g pointer-events="none">';
    if(isPCB&&sameBox)s+=linesSVG(e.outline.map(t=>({...t,w:Math.max(.32,t.w)})),'#9eb6bc')+linesSVG(e.silk,'#bad1cb');
    if(keep){
      s+=linesSVG(e.tracks,isPCB?null:'#238779');
      s+=e.vias.map(a=>dot(a,a.w/2,'#d7ae6c')+dot(a,a.drill/2,'#0e1921')).join('');
      s+=e.labels.map(l=>l.size?label(l,l.text,l.size,'#d5dcdd'):label({x:l.x+1,y:l.y-2},l.text,isPCB?4.7:9,isPCB?'#d5dcdd':'#196f83','start')).join('')
    }
    return s+'</g>'
  }
  function partSVG(p,v,clean,selected){
    const coords=pins(p,v);if(!coords?.length)return '';
    const isPCB=v==='pcb',e=p.eda,o=p[v],lines=e.lines||[];
    const fill=isPCB?'#c0d0d0':'#263d4d',scale=isPCB?3.4:9;
    const b=bounds([...coords,...lines.flatMap(t=>[t.a,t.b])],isPCB?3:6);
    if(b.w<scale*2){b.x-=scale;b.w+=2*scale}
    if(b.h<scale*2){b.y-=scale;b.h+=2*scale}
    let s='<g class="part" data-part="'+xmlEsc(p.id)+'" transform="translate('+o.x+' '+o.y+') rotate('+o.r+')">';
    const center=b.x+b.w/2;
    s+='<rect x="'+b.x+'" y="'+b.y+'" width="'+b.w+'" height="'+b.h+'" rx="0.6" fill="transparent" stroke="'+(selected?'#24baac':lines.length||isPCB?'none':fill)+'" stroke-width="'+(isPCB?.56:1.24)+'" '+(selected?'stroke-dasharray="3 1"':'')+'/>';
    s+=linesSVG(lines,fill);
    let reference='';
    if(isPCB&&e.refPos&&(selected||!e.hideRef)){
      const a=e.refPos,r=((a.r%180+270)%180)-90;
      reference='<g pointer-events="none" paint-order="stroke" stroke="#10222c" stroke-width=".42" transform="translate('+a.x+' '+a.y+') rotate('+r+')">'+label({x:0,y:a.size*.31},p.id,a.size,fill)+'</g>'
    }else if(selected||coords.length>1&&!e.hideRef)s+=label({x:center,y:b.y-1.45},p.id,scale,fill);
    if(!isPCB)s+=label({x:center,y:b.y+b.h+10},p.name.slice(0,36),scale,fill);
    if(!isPCB&&coords.length>2&&e.pinTextRows){
      for(const t of e.pinTextRows)s+=label(t,t.text,8,fill,t.side===1?'start':t.side===-1?'end':'middle')
    }
    coords.forEach((a,i)=>{
      if(isPCB){
        const w=a.w,h=a.h;
        const radius=a.shape==='rect'?0:Math.min(w,h)*(a.shape==='roundrect'?Math.min(.5,Math.abs(a.ratio)):.5);
        s+='<g transform="translate('+a.x+' '+a.y+') rotate('+a.r+')"><rect x="'+(-w/2)+'" y="'+(-h/2)+'" width="'+w+'" height="'+h+'" rx="'+radius+'" fill="'+(a.npth?'#627680':'#e1b260')+'" stroke="'+(a.layer===1?'#70a2df':'#fbd58e')+'" stroke-width=".16"/>';
        if(a.drill)s+='<rect x="'+(-a.drill/2)+'" y="'+(-(a.slot||a.drill)/2)+'" rx="'+(Math.min(a.drill,a.slot||a.drill)/2)+'" width="'+a.drill+'" height="'+(a.slot||a.drill)+'" fill="#111e24"/>';
        s+='</g>'
      }else{
        s+=dot(a,2.5,'#237a70');
        if(coords.length>2)s+=label({x:a.x+1,y:a.y-3},e.numbers[i],7.3,fill,'start')
      }
      if(!clean)s+='<circle cx="'+a.x+'" cy="'+a.y+'" r="'+(isPCB?Math.max(1,Math.min(4,Math.max(a.w,a.h)/2)):4)+'" class="hit" fill="transparent" data-pin="'+xmlEsc(p.id)+':'+i+'"><title>'+xmlEsc(p.id+' · '+p.pins[i]+' · '+e.nets[i])+'</title></circle>'
    });
    return s+reference+'</g>'
  }
  const fabExt=['gbr','gtl','gbl','gko','gm1','gts','gbs','gto','gbo','drl'];
  function multisim(bytes,name){
    const {version,program,parts}=Multisim.parse(bytes)
    const d=newDoc(name,'Multisim');d.layout=parts.length<=80
    d.q.sourceInfo={format:'Multisim XML',version:(program||'未知')+' / '+version,pathAlerts:0}
    let skipped=0
    for(const item of parts){
      const {contacts,kinds,params,expr}=item
      if(!contacts.length){skipped++;continue}
      const ref=item.name||'U'
      // The order of CiComponent.Ports is not the SPICE %t number.
      const numbered=contacts.every(c=>/^[1-9]\d*$/.test(c.label)&&Number(c.label)<=contacts.length)&&new Set(contacts.map(c=>c.label)).size===contacts.length
      if(numbered)contacts.sort((a,b)=>Number(a.label)-Number(b.label))
      for(const c of contacts)if(numbered)c.number=c.label
      const p=add(d,ref,kinds[1]||kinds[0]||ref,contacts)
      const k=kinds[0]||'',v=params[1]
      const model=({RESISTOR:'resistor',CAPACITOR:'capacitor',INDUCTOR:'inductor'})[k]
      if(model&&contacts.length===2&&v>0&&v<=1e12&&/^[rcl]%p\s+%t[12]\s+%t[12]\s+#1/i.test(expr)){
       p.type=model;p.value=v
      }else if(numbered&&contacts.length===2&&kinds[1]==='DC_POWER'&&Number.isFinite(v)&&/^v%p\s+%t1\s+%t2\s+dc\s+#1\b/i.test(expr)){
       p.type='battery';p.value=v;p.pins=['+','−']
      }else if(contacts.length===1&&kinds[1]==='GROUND')p.type='ground'
      else if(numbered&&contacts.length===2&&kinds[1]==='AC_VOLTAGE'&&/^v%p %t1 %t2 dc #3\b.*sin\(#3 #1 #5 #7 #9 #11\)/i.test(expr)&&params[7]===0&&params[9]===0){
       const g={shape:'sine',amplitude:v,offset:params[3],hz:params[5],phase:params[11],duty:50}
       try{checkGenerator(g);p.type='battery';p.generator=g;p.value=g.offset;p.pins=['+','−']}
       catch{d.warnings.add(p.id+' 的正弦源参数超出范围。')}
      }else if(!k&&!expr&&contacts.length===1&&contacts[0].net&&contacts[0].name){
       p.type='junction';p.name=ref
      }else if(!k&&!expr&&numbered&&contacts.length===6&&/^XSC\d+$/i.test(ref)){
       p.msScope=true
      }else if(['ANALOG_VIRTUAL','OPAMP'].includes(k)&&contacts.length===5&&contacts.map(c=>c.label.replace(/^\d+/,'' )).join(',')==='IN+,IN-,VS-,VS+,OUT'){
       p.opamp={gain:100000,gbw:1000000}
       d.warnings.add(p.id+' 在信号分析中使用通用单极点运放近似，未复现厂家模型。')
      }else if(numbered&&contacts.length===4&&Number.isFinite(v)&&/^e%p %t4 %t3 %t2 %t1 #1\s*$/i.test(expr)){
       p.type='vcvs';p.value=v
       p.pins.reverse();p.eda.nets.reverse();p.eda.numbers.reverse()
       for(const g of d.groups.values()){
        const entries=[...g].filter(s=>s.startsWith(p.id+':'))
        for(const key of entries)g.delete(key)
        for(const key of entries)g.add(p.id+':'+(3-Number(key.split(':')[1])))
       }
      }else p.type='custom'
    }
    if(skipped)d.warnings.add(skipped+' 个无引脚对象未映射。')
    d.warnings.add('按 Multisim 端口标识与同电路同名节点重建逻辑连接，原图坐标、仪器状态、层次结构和专用模型不随图转换。请核对电源与地。')
    return finish(d)
  }
  const supports=n=>/\.(?:ms1[0-9]|kicad_pcb|kicad_sch|brd|sch|cir|sp|spice|net|asc|json)$/i.test(n)||fabExt.includes(String(n).split('.').at(-1).toLowerCase());
  async function read(file){
    check(file?.size>0&&file.size<=cap&&supports(file.name),'请选择不超过 16 MiB 的已支持工程。');
    const ext=file.name.toLowerCase().split('.').at(-1),name=txt(file.name.slice(0,-ext.length-1),100);
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(/^ms1[0-9]$/.test(ext))return multisim(bytes,name)
    const encoding=(bytes[0]===255&&bytes[1]===254||bytes[1]===0)?'utf-16le':(bytes[0]===254&&bytes[1]===255)?'utf-16be':'utf-8';
    const s=new TextDecoder(encoding).decode(bytes).trimStart();
    if(fabExt.includes(ext))return gerber(s,name,ext);
    if(ext==='json')return easyeda(JSON.parse(s),name);
    if(ext==='brd'||ext==='sch')return eagle(xml(s,'eagle'),name);
    if(ext==='asc')return asc(s,name);
    if(ext==='net'&&s.startsWith('<'))return netlist(xml(s,'export'),name);
    if(['cir','sp','spice'].includes(ext)||ext==='net'&&!s.startsWith('('))return spice(s,name);
    const root=sexpr(s);
    if(root[0]==='kicad_pcb')return kicadBoard(root,name);
    if(root[0]==='kicad_sch')return kicadSch(root,name);
    if(root[0]==='export')return netlist(root,name);
    throw Error('不支持的 EDA 文件结构。')
  }

  const quote=s=>JSON.stringify(txt(s,511));
  const mm=n=>dec(n/MM);
  const printed=p=>p.type==='custom'||p.type==='note'?p.name:['resistor','capacitor','inductor'].includes(p.type)?String(p.value):p.type==='battery'?p.value+'V':p.name;
  function physical(q,p,v){
    const a=pins(p,v);
    if(a)return a;
    check(typeof window.localPins==='function','缺少本地引脚模型。');
    return window.localPins(p,v)
  }
  function graph(q){
    const c=typeof window.conductive==='function'?window.conductive(q):q;
    const set=new Connections(),groups=new Map(),pinToNet=new Map(),names=new Map(),nets=[],taken=new Set();
    let ground;
    for(const p of q.parts)if(p.type==='ground'){
      const id=p.id+':0';
      if(ground)set.link(ground,id);else ground=id
    }
    for(const w of c.wires)set.link(w.a,w.b);
    for(const p of q.parts){
      p.pins.forEach((label,i)=>{
        const key=p.id+':'+i,r=set.root(key);
        if(!groups.has(r))groups.set(r,[]);
        groups.get(r).push({key,id:p.id,num:p.eda?.numbers[i]??String(i+1),name:p.eda?.nets[i]||''})
      })
    }
    function net(name=''){
      const base=txt(name)||'TG_'+(nets.length+1);
      let unique=base,n=1;
      while(taken.has(unique))unique=base+'_'+(++n);
      const z={id:nets.length+1,name:unique,pins:[]};
      nets.push(z);taken.add(unique);if(name&&!names.has(name))names.set(name,z);return z
    }
    for(const [r,pins] of groups){
      const origin=pins.find(p=>p.name)?.name;
      if(pins.length===1&&!origin)continue;
      const z=net(origin||(ground&&r===set.root(ground)?'GND':''));
      z.pins=pins;for(const p of pins)pinToNet.set(p.key,z)
    }
    if(pristine(q,'pcb')){
      for(const t of [...q.eda.tracks,...q.eda.vias])if(t.net&&!names.has(t.net))net(t.net)
    }
    return {nets,pinToNet,names,wires:c.wires}
  }
  function writePCB(q,g){
    const base=['(kicad_pcb (version 20221018) (generator tracegarden)',
      '(general (thickness 1.6)) (paper "A4")',
      '(layers (0 "F.Cu" signal) (31 "B.Cu" signal) (34 "B.Paste" user) (35 "F.Paste" user) (36 "B.SilkS" user) (37 "F.SilkS" user) (38 "B.Mask" user) (39 "F.Mask" user) (44 "Edge.Cuts" user) (48 "B.Fab" user) (49 "F.Fab" user))',
      '(setup (pad_to_mask_clearance 0))','(net 0 "")'];
    for(const n of g.nets)base.push('(net '+n.id+' '+quote(n.name)+')');
    const coords=p=>mm(p.x)+' '+mm(p.y);
    const graphic=(line,layer,prefix='gr')=>'('+prefix+'_line (start '+coords(line.a)+') (end '+coords(line.b)+') (stroke (width '+mm(line.w)+') (type default)) (layer "'+layer+'"))';
    if(q.board.profile36&&!q.eda){
      Profile36.validateBoard(q.board)
      for(const ring of Profile36.world(q.board))for(const [a,b] of Profile36.pairs(ring))base.push(graphic({a,b,w:0.1/.254},'Edge.Cuts'))
    }else if(q.eda?.outline?.length&&JSON.stringify(q.eda.box)===JSON.stringify(q.board)){
      for(const edge of q.eda.outline)base.push(graphic(edge,'Edge.Cuts'));
      for(const line of q.eda.silk)base.push(graphic(line,'F.SilkS'))
    }else{
      const b=q.board;
      base.push('(gr_rect (start '+coords(b)+') (end '+coords({x:b.x+b.w,y:b.y+b.h})+') (stroke (width 0.1) (type default)) (fill none) (layer "Edge.Cuts"))')
    }
    for(const p of q.parts){
      if(!p.pins.length)continue;
      const o=p.pcb,side=p.eda?.layer===1?'B':'F',pads=physical(q,p,'pcb');
      base.push('(footprint '+quote('TraceGarden:'+p.id)+' (layer "'+side+'.Cu") (at '+coords(o)+' '+dec(-o.r)+')');
      for(const [key,v,y] of [['reference',p.id,-2],['value',printed(p),2]]){
        const r=key==='reference'?p.eda?.refPos:null,size=r?mm(r.size):1;
        const position=r?coords(r)+' '+dec(-o.r-r.r):'0 '+y+' '+dec(-o.r);
        base.push('(fp_text '+key+' '+quote(v)+' (at '+position+') (layer "'+side+'.SilkS") '+(key==='value'||p.eda?.hideRef?'hide ':'')+'(effects (font (size '+size+' '+size+') (thickness 0.15))))')
      }
      if(p.eda?.pads)for(const line of p.eda.lines||[])base.push(graphic(line,side+(line.fab?'.Fab':'.SilkS'),'fp'));
      for(const [i,a] of pads.entries()){
        const z=g.pinToNet.get(p.id+':'+i),num=p.eda?.numbers[i]??String(i+1);
        const pad=p.eda?.pads?a:{w:6.8,h:6.8,drill:.8*MM,shape:'circle',r:0};
        const shape=['rect','roundrect','circle','oval'].includes(pad.shape)?(pad.shape==='circle'&&pad.w!==pad.h?'oval':pad.shape):'rect';
        const type=pad.drill?(pad.npth?'np_thru_hole':'thru_hole'):'smd',l=pad.layer===1?'B':'F';
        const layers=pad.drill?'"*.Cu" "*.Mask"':'"'+l+'.Cu" "'+l+'.Paste" "'+l+'.Mask"';
        const hole=pad.drill?'(drill '+(pad.slot?'oval '+mm(pad.drill)+' '+mm(pad.slot):mm(pad.drill))+')':'';
        base.push('(pad '+quote(num)+' '+type+' '+shape+' (at '+coords(a)+' '+dec(-o.r-pad.r)+') (size '+mm(pad.w)+' '+mm(pad.h)+') '+hole+' (layers '+layers+') '+
          (shape==='roundrect'?'(roundrect_rratio '+Math.min(.5,Math.abs(pad.ratio))+') ':'')+
          (z&&!pad.npth?'(net '+z.id+' '+quote(z.name)+')':'')+')')
      }
      base.push(')')
    }
    function segment(a,b,w,layer,net){
      if(a.x===b.x&&a.y===b.y)return;
      base.push('(segment (start '+coords(a)+') (end '+coords(b)+') (width '+mm(w)+') (layer "'+(layer===1?'B':'F')+'.Cu") (net '+(net?.id||0)+'))')
    }
    if(pristine(q,'pcb')){
      for(const t of q.eda.tracks)segment(t.a,t.b,t.w,t.layer,g.names.get(t.net));
      for(const v of q.eda.vias)base.push('(via (at '+coords(v)+') (size '+mm(v.w)+') (drill '+mm(v.drill)+') (layers "F.Cu" "B.Cu") (net '+(g.names.get(v.net)?.id||0)+'))')
    }else{
      const positions=window.pinPositions(q,'pcb');
      let count=0;
      for(const w of g.wires)if(!w.unrouted&&!w.implicit){
        const pts=[positions[w.a],...w.pcb,positions[w.b]];
        check((count+=pts.length)<=60000,'转换后的线段超限。');
        let side=w.layer===1?1:0
        const net=g.pinToNet.get(w.a)
        for(let i=1;i<pts.length;i++){
          segment(pts[i-1],pts[i],1.4,side,net)
          if(i+1<pts.length&&pts[i].via38){
            base.push('(via (at '+coords(pts[i])+') (size '+mm(3.2)+') (drill 0.4) (layers "F.Cu" "B.Cu") (net '+(net?.id||0)+'))')
            side=1-side
          }
        }
      }
    }
    base.push(')');return base.join('\n')
  }
  function writeSchematic(q,g){
    let index=0;
    const id=()=>('00000000-0000-4000-8000-'+(++index).toString(16).padStart(12,'0'));
    const sheet=id();
    const body=['(kicad_sch (version 20230121) (generator tracegarden) (uuid '+sheet+') (paper "A3")','(lib_symbols'];
    const instances=[],labels=[];
    const effect='(effects (font (size 1.27 1.27)))';
    const attr=(name,value,x,y)=>'(property '+quote(name)+' '+quote(value)+' (at '+dec(x)+' '+dec(y)+' 0) '+effect+')';
    const make=(tag,v)=>'('+tag+' '+quote(v)+' '+effect+')';
    // Generic boxed symbols with labelled connections avoid accidental crossings.
    // Lay them out on a 1.27 mm grid in a packed table, not on top of each other.
    let x=20,y=20,rowHeight=0;
    for(const p of q.parts){
      const n=p.pins.length;if(!n)continue;
      const half=Math.ceil(n/2),r=Math.max(2.54,half*1.27),lib='TraceGarden:'+p.id;
      if(x>395){x=20;y+=rowHeight;rowHeight=0}
      const cy=dec(y+r),uuid=id();
      const pinNames=new Set(),pinUUID=[];
      body.push('(symbol '+quote(lib)+' (pin_names (offset 0.635)) (in_bom yes) (on_board yes)',
        attr('Reference',p.id.replace(/\d+$/,'')||'U',0,r+2.54),attr('Value',printed(p),0,-r-2.54),
        '(symbol '+quote(p.id+'_0_1')+' (rectangle (start -10.16 '+dec(r)+') (end 10.16 '+dec(-r)+') (stroke (width 0.254) (type default)) (fill (type background))))',
        '(symbol '+quote(p.id+'_1_1'));
      for(let i=0;i<n;i++){
        const left=i<half,dx=left?-12.7:12.7,dy=dec((half-1)*1.27-(left?i:n-1-i)*2.54);
        const num=p.eda?.numbers[i]||String(i+1);
        const pin=num+(pinNames.has(num)?'_'+(i+1):'');pinNames.add(pin);
        body.push('(pin passive line (at '+dx+' '+dy+' '+(left?0:180)+') (length 2.54) '+make('name',p.pins[i]||'~')+' '+make('number',pin)+')');
        pinUUID.push('(pin '+quote(pin)+' (uuid '+id()+'))');
        const net=g.pinToNet.get(p.id+':'+i);
        if(net)labels.push('(label '+quote(net.name)+' (at '+dec(x+dx)+' '+dec(cy-dy)+' '+(left?180:0)+') (effects (font (size 1 1)) (justify '+(left?'right':'left')+' bottom)) (uuid '+id()+'))')
      }
      body.push('))');
      instances.push('(symbol (lib_id '+quote(lib)+') (at '+x+' '+cy+' 0) (unit 1) (in_bom yes) (on_board yes) (dnp no) (uuid '+uuid+')',
        attr('Reference',p.id,x,cy-r-2.54),attr('Value',printed(p),x,cy+r+2.54),...pinUUID,
        '(instances (project "TraceGarden" (path "/'+sheet+'" (reference '+quote(p.id)+') (unit 1)))))');
      x=dec(x+55.88);rowHeight=Math.max(rowHeight,dec(2*r+17.78))
    }
    return [...body,')',...labels,...instances,'(sheet_instances (path "/" (page "1")))',' )'].join('\n')
  }
  function writeNet(q,g){
    const body=['(export (version "E") (design (source "TraceGarden") (tool "TraceGarden")) (components'];
    for(const p of q.parts)if(p.pins.length)body.push('(comp (ref '+quote(p.id)+') (value '+quote(printed(p))+') (footprint '+quote('TraceGarden:'+p.id)+') (libsource (lib "TraceGarden") (part '+quote(p.id)+')) (sheetpath (names "/") (tstamps "/")) (tstamps '+quote(p.id)+'))');
    body.push(') (libparts) (libraries) (nets');
    for(const n of g.nets)if(n.pins.length)body.push('(net (code '+n.id+') (name '+quote(n.name)+') '+n.pins.map(p=>'(node (ref '+quote(p.id)+') (pin '+quote(p.num)+'))').join(' ')+')');
    body.push('))');return body.join('\n')
  }
  async function write(q,format){
    const fn=({kicad_pcb:writePCB,kicad_sch:writeSchematic,net:writeNet})[format];
    check(['kicad_pcb','kicad_sch','net'].includes(format),'未知导出类型。');
    check(!q.eda?.images,'单层制造预览图不能直接转换为电路工程。');
    validate(q);
    const s=fn(q,graph(q));
    check(!/\b(?:Infinity|NaN)\b/.test(s),'导出几何无效。');
    const blob=new Blob([s+'\n'],{type:'text/plain;charset=utf-8'});
    check(blob.size<=cap,'导出文件超过 16 MiB。');return blob
  }
  window.Formats=Object.freeze({supports,read,write,pins,partSVG,underlay,validate,pristine});
})();
