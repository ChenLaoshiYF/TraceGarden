// Deterministic placement. The model remains authoritative for pins and topology.
(() => {
  'use strict';
  const up = (x, pitch) => Math.ceil(x/pitch)*pitch;
  const snap = (x, pitch) => Math.round(x/pitch)*pitch;
  const orders = (a,b) => a.index-b.index;
  const partId = pin => pin.split(':')[0];

  // Conservative envelopes include the reference, caption and space for wire exits.
  function envelope(p,v,compact) {
    const n = Math.ceil(p.pins.length/2);
    let w,h;
    if (p.type === 'note') [w,h] = [75,35];
    else if (v === 'pcb') {
      const groupedPins=p.type==='custom'||compact&&p.pins.length===3
      w = Math.max(20, groupedPins ? n*5+5 : 27, p.id.length*2.8+4);
      h = groupedPins ? 32 : 26;
      if (Math.abs(p.pcb.r % 180) === 90) [w,h] = [h,w];
    } else if (v === 'sch') {
      w = Math.max(70,p.id.length*4.8,p.type==='custom'?86:0);
      h = p.type==='custom' ? Math.max(76,n*10+42) : 60;
    } else {
      w = p.type==='battery' ? 128 : p.type==='custom' ? Math.max(48,n*8+14) : 64;
      h = p.type==='custom' && p.pins.length>20 ? 112 :
        p.type==='battery' ? 84 : p.type==='led'||p.type==='custom' ? 72 : 60;
    }
    return {w:up(w,5), h:up(h,5)};
  }
  function graph(q,v,compact) {
    const items = q.parts.map((p,index)=>({p,index,...envelope(p,v,compact),compact,neighbors:[]}));
    const byId = new Map(items.map(item=>[item.p.id,item]));
    for (const wire of q.wires) {
      const a=byId.get(partId(wire.a)), b=byId.get(partId(wire.b));
      if (!a || !b || a===b) continue;
      a.neighbors.push({to:b,pin:+wire.a.split(':')[1]});
      b.neighbors.push({to:a,pin:+wire.b.split(':')[1]});
    }
    for (const a of items) a.neighbors.sort((x,y)=>x.pin-y.pin || orders(x.to,y.to));
    return items;
  }
  function grouped(items) {
    const priority = a => (a.p.type==='battery'?5:0) + a.neighbors.length +
      (a.p.type==='custom'||a.compact&&a.p.pins.length===3?Math.min(a.p.pins.length,100):0);
    const sorted=items.slice().sort((a,b)=>priority(b)-priority(a)||orders(a,b));
    const result=[], seen=new Set();
    for (const initial of sorted) {
      if (seen.has(initial)) continue;
      const queue=[initial];
      seen.add(initial);
      for(let i=0;i<queue.length;i++) {
        const a=queue[i];
        result.push(a);
        for(const edge of a.neighbors) if(!seen.has(edge.to)) {
          seen.add(edge.to);
          queue.push(edge.to);
        }
      }
    }
    return result;
  }
  function shelves(order,span,gap) {
    const rows=[];
    for (const a of order) {
      let row=rows.at(-1);
      if (!row || row.span+gap+a.length>span) {
        row={items:[],span:0,depth:0};
        rows.push(row);
      }
      if(row.items.length) row.span+=gap;
      row.items.push(a);
      row.span+=a.length;
      row.depth=Math.max(row.depth,a.depth);
    }
    return rows;
  }
  function plane(items,v) {
    // Use columns for symbols and rows for a top/bottom pin layout.
    const vertical=v==='sch', gap=vertical?40:48, pitch=vertical?10:16;
    let area=0, widest=0;
    for(const a of items) {
      a.length=up(2*(vertical?a.h:a.w),pitch);
      a.depth=up(2*(vertical?a.w:a.h),pitch);
      area+=(a.length+gap)*(a.depth+gap);
      widest=Math.max(widest,a.length);
    }
    const span=Math.max(widest,Math.sqrt(area*(vertical?0.68:1.65)));
    const notes=items.filter(a=>a.p.type==='note');
    const nodes=grouped(items.filter(a=>a.p.type!=='note'));
    const hub=nodes[0], rows=[];
    if(hub && hub.p.type==='custom' && hub.p.pins.length>=8) {
      // Keep immediate neighbours in pin order on the corresponding side of the IC.
      const sides=[[],[]], seen=new Set([hub]);
      for(const edge of hub.neighbors) {
        if(seen.has(edge.to)) continue;
        const first=edge.pin < Math.ceil(hub.p.pins.length/2);
        const side=first===vertical?0:1;
        if(first) sides[side].push(edge.to);
        else sides[side].unshift(edge.to);
        seen.add(edge.to);
      }
      const rest=nodes.filter(a=>!seen.has(a));
      const outer=sides[0].length>sides[1].length?1:0;
      const extras=shelves(rest,span,gap);
      if(!outer) rows.push(...extras);
      rows.push(...shelves(sides[0],span,gap).reverse(),...shelves([hub],span,gap),...shelves(sides[1],span,gap));
      if(outer) rows.push(...extras);
    } else {
      rows.push(...shelves(nodes,span,gap));
      rows.forEach((r,i)=>{if(i%2)r.items.reverse()});
    }
    rows.push(...shelves(notes,span,gap));
    const extent=Math.max(0,...rows.map(r=>r.span));
    let across=80;
    for (const r of rows) {
      let along=80+(extent-r.span)/2;
      for (const a of r.items) {
        let x=along+a.length/2, y=across+r.depth/2;
        if(vertical) [x,y]=[y,x];
        const pos=a.p[v];
        pos.x=snap(x,pitch); pos.y=snap(y,pitch); pos.r=0;
        along+=a.length+gap;
      }
      across+=r.depth+gap+12;
    }
  }
  function frozen(q){
    const ids=new Set(q.parts.filter(p=>p.placeLock).map(p=>p.id))
    for(const w of q.wires)if(w.routeLock){
      ids.add(partId(w.a));ids.add(partId(w.b))
    }
    return ids
  }
  function localBoard(q,items,locked){
    const b=q.board,occupied=[],edge=10
    const store=a=>occupied.push({x:a.p.pcb.x,y:a.p.pcb.y,w:a.w,h:a.h})
    items.filter(a=>locked.has(a.p.id)).forEach(store)
    const rest=items.filter(a=>!locked.has(a.p.id)&&a.p.type!=='note').sort((a,b)=>b.h-a.h||b.w-a.w)
    let budget=3000000
    for(const a of rest){
      let found=false
      for(let y=b.y+a.h+edge;y<=b.y+b.h-edge-a.h;y+=10){
        if(--budget<0)throw Error('局部布局规模过大，请减少器件数。')
        let x=b.x+a.w+edge
        while(x<=b.x+b.w-edge-a.w){
          if((budget-=occupied.length+1)<0)throw Error('局部布局超过计算量限制。')
          const hit=occupied.find(o=>Math.abs(o.y-y)<o.h+a.h+8&&Math.abs(o.x-x)<o.w+a.w+8)
          if(!hit){Object.assign(a.p.pcb,{x,y});store(a);found=true;break}
          x=hit.x+hit.w+a.w+8
        }
        if(found)break
      }
      if(!found)throw Error('在固定位置周围放不下 '+a.p.id+'，请扩大板框或解锁。')
    }
    for(const w of q.wires)if(!w.routeLock){w.pcb=[];w.unrouted=true}
    delete q.busRoutes
    return {message:'已固定 '+locked.size+' 个元件，局部重排 '+rest.length+' 个。请重新布线并检查净距。'}
  }
  function edgeSnap(q,p){
    if(!p||!p.pins.length||frozen(q).has(p.id))throw Error('请先解锁元件和对应走线。')
    const b=q.board,pos=p.pcb,pins=Object.values(pinPositions({parts:[p]},'pcb'))
    const x=pins.map(t=>t.x-pos.x),y=pins.map(t=>t.y-pos.y)
    const l=b.x+6-Math.min(...x),r=b.x+b.w-6-Math.max(...x),t=b.y+6-Math.min(...y),d=b.y+b.h-6-Math.max(...y)
    if(l>r||t>d)throw Error('板框小于焊盘跨度。')
    const [axis,v]=[['x',l],['x',r],['y',t],['y',d]].sort(([a,u],[b,v])=>Math.abs(pos[a]-u)-Math.abs(pos[b]-v))[0]
    pos[axis]=v;pos.x=Math.min(r,Math.max(l,pos.x));pos.y=Math.min(d,Math.max(t,pos.y))
    p.placeLock=true
    for(const w of q.wires)if([partId(w.a),partId(w.b)].includes(p.id))w.unrouted=true
    delete q.busRoutes
  }
  function board(q,items) {
    const b=q.board, margin=15, gap=10;
    let area=0, min=0;
    const nodes=items.filter(a=>a.p.type!=='note');
    for(const a of nodes) {
      a.length=2*a.w; a.depth=2*a.h;
      area+=(a.length+gap)*(a.depth+gap);
      min=Math.max(min,a.length);
    }
    const ordersToTry=[grouped(nodes),nodes.slice().sort((a,b)=>b.depth-a.depth||orders(a,b))];
    const widths=new Set([Math.max(min,b.w-2*margin),min,...[1,1.25,1.6,2].map(k=>Math.max(min,Math.sqrt(area)*k))]);
    let best;
    for(const list of ordersToTry) for(const width of widths) {
      const rows=shelves(list,width,gap);
      const w=Math.max(b.w, Math.max(0,...rows.map(r=>r.span))+2*margin);
      const h=Math.max(b.h,rows.reduce((n,r)=>n+r.depth+gap,0)-gap+2*margin);
      const score=w*h;
      if(!best || score<best.score) best={rows,w,h,score};
    }
    const expanded=best.w>b.w || best.h>b.h;
    b.w=best.w; b.h=best.h;
    let y=b.y+margin;
    const hGap=Math.min(50,(b.h-2*margin-best.rows.reduce((sum,r)=>sum+r.depth,0))/Math.max(1,best.rows.length-1));
    y+=(b.h-2*margin-best.rows.reduce((sum,r)=>sum+r.depth,0)-hGap*(best.rows.length-1))/2;
    for(const r of best.rows) {
      let x=b.x+(b.w-r.span)/2;
      for (const a of r.items) {
        a.p.pcb.x=snap(x+a.w,5);
        a.p.pcb.y=snap(y+r.depth/2,5);
        x+=a.length+gap;
      }
      y+=r.depth+hGap;
    }
    let note=0;
    for (const a of items.filter(a=>a.p.type==='note')) {
      a.p.pcb.x=b.x+b.w+100; a.p.pcb.y=b.y+45+note++*85; a.p.pcb.r=0;
    }
    for (const wire of q.wires) {
      wire.pcb=[]; wire.unrouted=true;
    }
    delete q.busRoutes;
    return expanded;
  }
  function compact(points) {
    const line=[];
    for(const p of points) {
      const a=line.at(-2),b=line.at(-1);
      if(b && b.x===p.x && b.y===p.y) continue;
      if(a && ((a.x===b.x && b.x===p.x)||(a.y===b.y && b.y===p.y))) line.pop();
      line.push({...p});
    }
    return line.slice(1,-1);
  }
  // Anchor stubs point out of the body. Score Manhattan paths by clearance,
  // length and bends. Routes stay editable as ordinary intermediate points.
  function traces(q,items,v) {
    const pins=window.pinPositions(q,v), map=new Map();
    for(const a of items) {
      const {x,y}=a.p[v];
      Object.assign(a,{x,y,l:x-a.w,r:x+a.w,t:y-a.h,b:y+a.h});
      map.set(a.p.id,a);
    }
    function exit(pin) {
      const node=map.get(partId(pin)), p=pins[pin], type=node.p.type;
      if (type==='ground'||(v==='bb'&&type==='battery')) return {x:p.x,y:node.t};
      if(v==='bb'&&type==='custom') return {x:p.x,y:p.y>node.y?node.b:node.t};
      if(v==='sch'&&Math.abs(p.y-node.y)/node.h>Math.abs(p.x-node.x)/node.w)
        return {x:p.x,y:p.y>node.y?node.b:node.t};
      return {x:p.x>node.x?node.r:node.l,y:p.y};
    }
    const left=Math.min(...items.map(a=>a.l)),right=Math.max(...items.map(a=>a.r));
    const top=Math.min(...items.map(a=>a.t)),bottom=Math.max(...items.map(a=>a.b));
    const used=[];
    for(const w of q.wires) {
      const first=pins[w.a], last=pins[w.b], a=exit(w.a), b=exit(w.b);
      const xmid=snap((a.x+b.x)/2,5), ymid=snap((a.y+b.y)/2,5);
      if(items.length>130 || q.wires.length>250) {
        w[v]=compact([first,a,{x:xmid,y:a.y},{x:xmid,y:b.y},b,last]);
        continue;
      }
      let best;
      function tryPath(bends) {
        const points=[a,...bends,b];
        let cost=0;
        const pieces=[];
        for(let i=1; i<points.length; i++) {
          const p=points[i-1], end=points[i];
          const h=p.y===end.y, c=h?p.y:p.x;
          const lo=h?Math.min(p.x,end.x):Math.min(p.y,end.y);
          const hi=h?Math.max(p.x,end.x):Math.max(p.y,end.y);
          if (lo===hi) continue;
          cost+=hi-lo+14;
          for(const box of items) {
            if(h ? c>box.t&&c<box.b&&lo<box.r&&hi>box.l
                 : c>box.l&&c<box.r&&lo<box.b&&hi>box.t) cost+=50000;
          }
          for(const prev of used) {
            if(h===prev.h && Math.abs(c-prev.c)<8 && lo<prev.hi && hi>prev.lo)
              cost+=100+Math.min(hi,prev.hi)-Math.max(lo,prev.lo);
            if(h!==prev.h && c>prev.lo&&c<prev.hi && lo<prev.c&&hi>prev.c) cost+=16;
          }
          if(best && cost>=best.cost) return;
          pieces.push({h,c,lo,hi});
        }
        if(!best || cost<best.cost) best={cost,points,pieces};
      }
      tryPath([{x:a.x,y:b.y}]);
      tryPath([{x:b.x,y:a.y}]);
      const A=map.get(partId(w.a)),B=map.get(partId(w.b));
      for(const x of [xmid,xmid-12,xmid+12,A.l,A.r,B.l,B.r,left-12,right+12])
        tryPath([{x,y:a.y},{x,y:b.y}]);
      for(const y of [ymid,ymid-12,ymid+12,A.t,A.b,B.t,B.b,top-12,bottom+12])
        tryPath([{x:a.x,y},{x:b.x,y}]);
      if(best.cost>=50000) {
        for(const x of [left-12,right+12]) for(const y of [A.t,A.b]) for(const z of [B.t,B.b])
          tryPath([{x:a.x,y},{x,y},{x,y:z},{x:b.x,y:z}]);
        for(const y of [top-12,bottom+12]) for(const x of [A.l,A.r]) for(const z of [B.l,B.r])
          tryPath([{x,y:a.y},{x,y},{x:z,y},{x:z,y:b.y}]);
      }
      used.push(...best.pieces);
      w[v]=compact([first,...best.points,last]);
    }
  }
  function arrange(q,v,compact=false) {
    if (!['bb','sch','pcb'].includes(v)) throw new Error('请选择电路视图。');
    if (v==='bb' && q.breadboard) throw new Error('面包板孔组导通时不能自动移动元件，请先停用孔组导通。');
    if (!q.parts.length) return {message:'画布上还没有元件。'};
    const items=graph(q,v,compact);
    if(v==='pcb') {
      const locked=frozen(q);if(locked.size)return localBoard(q,items,locked);
      const expanded=board(q,items);
      return {message:(expanded?'已扩大板框并整理元件':'已整理 PCB 元件')+'，请重新布线并检查。'};
    }
    plane(items,v);
    traces(q,items,v);
    return {message:'已整理当前视图的 '+items.length+' 个对象，保留引脚连接。'};
  }
  function zones(q,pcb){
    const items=graph(q,pcb?'pcb':'sch',false)
    const parts=new Map(items.map(a=>[a.p.id,a]))
    const a=Engine.analyze(conductive(q))
    const supply=new Set(),ground=new Set()
    for(const p of q.parts){
      if(p.type==='ground')ground.add(a.pinNet[p.id+':0'])
      if(p.type==='battery'){
        ground.add(a.pinNet[p.id+':1'])
        if(!p.generator)supply.add(a.pinNet[p.id+':0'])
      }
    }
    const edges=new Map(items.map(item=>[item,new Set()]))
    for(const n of a.nets){
      if(ground.has(n.id)||pcb&&supply.has(n.id))continue
      const nodes=[...new Set(n.pins.map(k=>parts.get(partId(k))))]
      const hub=nodes.find(t=>t.p.type==='battery'||t.p.type==='current')||nodes[0]
      for(const t of nodes)if(t!==hub){edges.get(hub).add(t);edges.get(t).add(hub)}
    }
    const order=t=>t.p.generator?0:['current','battery'].includes(t.p.type)?1:t.p.type==='ground'?3:2
    const depth=new Map(),clusters=[]
    for(const start of items.slice().sort((a,b)=>order(a)-order(b))){
      if(depth.has(start)||start.p.type==='note')continue
      const queue=[start]
      depth.set(start,0)
      for(let i=0;i<queue.length;i++){
        const t=queue[i]
        for(const next of edges.get(t))if(!depth.has(next)){
          depth.set(next,depth.get(t)+1);queue.push(next)
        }
      }
      if(!pcb){
        // An explicitly named output may drive an input on the next column.
        for(const t of queue)for(const e of t.neighbors){
          if(!/^(?:out|q\d*$|tx\b)/i.test(t.p.pins[e.pin])||!depth.has(e.to))continue
          if(depth.get(e.to)===depth.get(t)&&t!==e.to)depth.set(e.to,depth.get(t)+1)
        }
      }
      clusters.push(queue)
    }
    return {items,depth,clusters}
  }
  function partition(q,v){
    const pcb=v==='pcb'
    if(q.eda||!['sch','pcb'].includes(v))throw Error('请在内置原理图或 PCB 上排布。')
    if(pcb&&frozen(q).size)throw Error('分簇会移动固定位置，请使用局部重排。')
    const {items,depth,clusters}=zones(q,pcb)
    if(!clusters.length)throw Error('没有可分组的元件。')
    if(!pcb){
      const columns=new Map()
      for(const [item,d] of depth){
        if(!columns.has(d))columns.set(d,[])
        columns.get(d).push(item)
      }
      let x=100
      for(const [,column] of [...columns].sort((a,b)=>a[0]-b[0])){
        const w=Math.max(...column.map(t=>t.w)),total=column.reduce((sum,t)=>sum+2*t.h+25,0)
        let y=250-total/2
        for(const t of column){
          Object.assign(t.p.sch,{x:x+w,y:y+t.h,r:0})
          y+=t.h*2+25
        }
        x+=w*2+70
      }
      traces(q,items,v)
      return '按激励和网络深度排成 '+columns.size+' 列，反馈与多源方向请复核。'
    }
    const b=q.board
    let top=b.y+15,span=0,left=b.x+15
    for(const cluster of clusters.sort((a,b)=>b.length-a.length)){
      const sub={parts:cluster.map(t=>t.p),wires:[],board:{x:0,y:0,w:1,h:1}}
      const ids=new Set(sub.parts.map(p=>p.id))
      sub.wires=q.wires.filter(w=>ids.has(partId(w.a))&&ids.has(partId(w.b)))
      board(sub,graph(sub,'pcb',false))
      const {w,h}=sub.board
      if(left>b.x+15&&left+w>b.x+b.w-15){top+=span+20;span=0;left=b.x+15}
      for(const t of cluster){t.p.pcb.x+=left;t.p.pcb.y+=top}
      span=Math.max(span,h);left+=w+20
      b.w=Math.max(b.w,left-b.x);b.h=Math.max(b.h,top+span-b.y+15)
    }
    for(const w of q.wires){w.pcb=[];w.unrouted=true}
    delete q.busRoutes
    return '按非电源网络分成 '+clusters.length+' 簇，请复核板框并重新布线。'
  }
  function routeSchematic(q){
    const items=graph(q,'sch',false)
    if(items.length&&q.wires.length)traces(q,items,'sch')
  }
  window.Layout={arrange,edgeSnap,frozen,partition,zones,routeSchematic};
})();
