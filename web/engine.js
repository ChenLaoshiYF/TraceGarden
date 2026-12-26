// Synchronous offline bridge for TraceGarden's Rust/Wasm calculation kernel.
(() => {
  'use strict';
  let wasm;
  // Older mobile WebViews limit synchronous compilation to 4 KiB.
  // Keep the synchronous entry point for desktop, with the same binary
  // and solver on the asynchronous path. Never synthesize fallback readings.
  const ready = (async () => {
    try {
      const bytes = Uint8Array.from(atob(CORE_WASM), c => c.charCodeAt(0));
      let instance;
      try {
        instance = new WebAssembly.Instance(new WebAssembly.Module(bytes), {});
      } catch {
        instance = (await WebAssembly.instantiate(bytes, {})).instance;
      }
      if (!['prepare','execute','result_ptr'].every(k=>typeof instance.exports[k]==='function') ||
          !instance.exports.memory) throw Error('计算核心接口不兼容');
      wasm = instance.exports;
      return true;
    } catch (error) {
      console.warn('TraceGarden 无法载入 Rust 计算核心', error);
      return false;
    }
  })();
  const kinds = new Map(['battery','resistor','led','diode','switch','capacitor','inductor','ground','npn','pnp','pot','voltmeter','ammeter','current','vcvs','ohmmeter','junction']
    .map((name,i) => [name,i+1]));
  const dict = () => Object.create(null);
  const problem = (message,id='',level='error') => ({level,id,message});
  const valid = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);
  const pretty = v => Number(v.toPrecision(4));

  function run(task, input) {
    const address = wasm.prepare(input.length);
    if (!address) throw Error('输入数据过大。');
    new Float64Array(wasm.memory.buffer,address,input.length).set(input);
    const len = wasm.execute(task);
    if (!len) throw Error('数据无效或计算规模超过限制。');
    const ptr = wasm.result_ptr();
    return new Float64Array(wasm.memory.buffer,ptr,len);
  }

  function indexProject({parts,wires}) {
    if (parts.length > 4096 || wires.length > 16384) throw Error('当前上限为 4096 个元件、16384 根导线。');
    const ids = new Set(), pins = [], owner = [], pinIndex = new Map();
    for (const p of parts) {
      if (!p.id || ids.has(p.id)) throw Error('请使用唯一的元件编号。');
      ids.add(p.id);
      if (!Array.isArray(p.pins) || pins.length+p.pins.length > 32768) throw Error('引脚列表无效或超过 32768 脚。');
      for (let j=0; j<p.pins.length; j++) {
        const key = p.id+':'+j;
        pinIndex.set(key,pins.length);
        owner.push(p.id);
        pins.push(key);
      }
    }
    const wireIds = new Set();
    for (const wire of wires) {
      if (!wire.id || wireIds.has(wire.id)) throw Error('请使用唯一的导线编号。');
      wireIds.add(wire.id);
    }
    return {pins,owner,index:key => pinIndex.get(key) ?? pins.length};
  }

  const explanations = [
    null,
    ['warning',() => '无此元件的直流模型，求解时按开路处理。'],
    ['error', n => '当前模型需要 '+n+' 脚，请检查引脚定义。'],
    ['error', () => '参数无效或超出模型范围。'],
    ['error', () => '导线端点对应的引脚不存在。'],
    ['warning', () => '导线的两个端点为同一引脚。'],
    ['warning', () => '这两个引脚之间已有导线。'],
    ['warning', n => n+' 个引脚未连接。'],
    ['error', () => '电源正负极短接，已停止求解该回路。'],
    ['info', () => '添加直流电源后可计算工作点。'],
    ['info', n => n+' 个独立供电区域，电位分别以各自参考点为零。'],
    ['error', n => '该供电区域有 '+n+' 个未知量，超过单区上限 192。'],
    ['error', () => '方程无唯一解，请检查并联理想电源及电源闭环。'],
    ['error', () => '非线性器件迭代未收敛，暂缺该回路读数。'],
    ['warning', a => 'LED 电流约 '+pretty(a*1000)+' mA，超过预设 20 mA 提醒值。'],
    ['warning', w => '电阻功耗约 '+pretty(w)+' W，超过预设 0.25 W 提醒值。'],
    ['warning', () => '已达到计算量上限，请拆分电路后重试。']
  ];

  // Connectivity remains inspectable on WebViews that disable WebAssembly.
  function connectivity({parts,wires}, {pins,index}, copperOnly=false) {
    const parent = pins.map((_,i) => i);
    const root = v => {
      while (v !== parent[v]) { parent[v] = parent[parent[v]]; v = parent[v]; }
      return v;
    };
    let ground;
    for (const p of parts) {
      if (copperOnly || p.type !== 'ground' || p.pins.length !== 1) continue;
      const pin = index(p.id+':0');
      ground ??= pin;
      parent[pin] = ground;
    }
    for (const wire of wires) {
      if (copperOnly && (wire.implicit || wire.unrouted)) continue;
      const a = index(wire.a), b = index(wire.b);
      if (a < pins.length && b < pins.length) parent[root(b)] = root(a);
    }
    const ids = new Map();
    return pins.map((_,i) => {
      const k = root(i);
      if (!ids.has(k)) ids.set(k,ids.size);
      return ids.get(k);
    });
  }

  function analyze(project) {
    const response = {nets:[],pinNet:dict(),readings:dict(),issues:[],unmodeled:[],ok:false};
    try {
      const {parts,wires} = project;
      const model = indexProject(project);
      const {pins,index} = model;
      let result, labels;
      if (wasm) {
        const input = [parts.length,wires.length];
        for (const p of parts) {
          const value = p.value === '' || p.value == null ? NaN : Number(p.value);
          input.push(p.scope ? 18 : kinds.get(p.type) ?? 0,p.pins.length,value);
          if(p.type==='pot')input.push(p.tap??.5);
        }
        for (const w of wires) input.push(index(w.a),index(w.b));
        result = run(1,input);
        labels = result.subarray(2,2+pins.length);
        response.ok = result[0] === 1;
      } else {
        response.issues.push(problem('Rust 计算核心未载入，仅保留网络连接检查。'));
        labels = connectivity(project,model);
      }
      let cursor = 2+pins.length;
      for (let i=0;i<pins.length;i++) {
        const n = labels[i];
        if (!response.nets[n]) {
          const v = result?.[cursor+n];
          response.nets[n] = {id:'N'+(n+1),pins:[],voltage:Number.isFinite(v) ? v : null};
        }
        const net = response.nets[n];
        net.pins.push(pins[i]);
        response.pinNet[pins[i]] = net.id;
      }
      if (!result) return response;
      cursor += result[1];
      for (const p of parts) {
        const voltage = result[cursor++], current = result[cursor++];
        if (Number.isFinite(voltage) && Number.isFinite(current)) {
          const pin=i=>response.nets[labels[model.index(p.id+':'+i)]]?.voltage
          let power=voltage*current
          if(p.type==='pot')power+=(pin(2)-pin(1))**2/Math.max(.001,p.value*(1-(p.tap??.5)))
          if(p.type==='npn'||p.type==='pnp'){
            const vbe=pin(1)-pin(0)
            power+=Math.abs(vbe)*Math.max(0,((p.type==='npn'?1:-1)*vbe-.65)/100)
          }
          response.readings[p.id] = {voltage,current,power};
          if(p.type==='ohmmeter')response.readings[p.id].ohms=current?Math.abs(voltage/current):null;
        }
      }
      while (cursor < result.length) {
        const code = result[cursor++], i = result[cursor++], detail = result[cursor++];
        const id = code === 9 || code === 10 ? '' : (code >= 4 && code <= 6 ? wires : parts)[i].id;
        if(code===1)response.unmodeled.push(id);
        const [level,label] = explanations[code];
        const explanation=code===3&&parts[i]?.type==='ohmmeter'?'欧姆表使用 1 V 测试源，请移除外部激励和其他欧姆表。':label(detail)
        response.issues.push({...problem(explanation,id,level),code});
      }
    } catch (error) {
      response.ok = false;
      response.issues.push(problem('分析未完成。'+error.message));
    }
    for(const w of project.wires)if(w.pair10){
      const net=response.nets.find(t=>t.id===response.pinNet[w.a])
      if(net)net.alias=w.pair10.name+(w.pair10.plus?'_P':'_N')
    }
    return response;
  }

  function route(project, positions) {
    const {wires,board} = project;
    const routes = dict(), failed = [];
    try {
      if (!wasm) throw Error('Rust 计算核心未载入。');
      const {pins,index} = indexProject(project);
      if (pins.length > 4096 || wires.length > 1024) throw Error('布线上限为 4096 脚、1024 根线。');
      const input = [board.x,board.y,board.w,board.h,pins.length,wires.length];
      for (const key of pins) {
        const p = positions[key];
        if (!valid(p)) throw Error('缺少有效的焊盘位置。');
        input.push(p.x,p.y);
      }
      for (const w of wires) input.push(index(w.a),index(w.b),w.layer === 1 ? 1 : 0);
      const keep = wires.map((w,i)=>w.routeLock&&!w.unrouted?i:-1).filter(i=>i>=0);
      input.push(keep.length);
      for(const i of keep){
        const points=wires[i].pcb||[];
        input.push(i,points.length);
        for(const point of points) input.push(point.x,point.y);
      }
      if(board.profile36){
        Profile36.validateBoard(board)
        const loops=Profile36.world(board)
        input.push(-36,loops.length)
        for(const r of loops){input.push(r.length);for(const p of r)input.push(p.x,p.y)}
      }
      const result = run(2,input);
      let cursor = 1;
      for (const w of wires) {
        const layer = result[cursor++], n = result[cursor++];
        if (layer < 0) { failed.push(w.id); continue; }
        const pcb = [];
        for (let i=0;i<n;i++) pcb.push({x:result[cursor++],y:result[cursor++]});
        routes[w.id] = {layer,pcb};
      }
      return {routes,failed};
    } catch (error) {
      return {routes:dict(),failed:wires.map(w => w.id),error:error.message};
    }
  }

  function distanceSquared(point, a, b) {
    const dx = b.x-a.x, dy = b.y-a.y;
    const t = (dx*(point.x-a.x)+dy*(point.y-a.y))/(dx*dx+dy*dy || 1);
    const u = Math.max(0,Math.min(1,t));
    return (point.x-a.x-dx*u)**2+(point.y-a.y-dy*u)**2;
  }
  const side = (a,b,p) => (b.x-a.x)*(p.y-a.y) - (b.y-a.y)*(p.x-a.x);
  function intersects({a,b},{a:c,b:d},threshold) {
    if (side(a,b,c)*side(a,b,d)<0 && side(c,d,a)*side(c,d,b)<0) return true;
    return Math.min(distanceSquared(a,c,d),distanceSquared(b,c,d),
      distanceSquared(c,a,b),distanceSquared(d,a,b)) < threshold**2-1e-8;
  }

  // DRC for the editor's circular through-hole pads and straight trace segments.
  // The optional third argument avoids recomputing connectivity in the inspector.
  function check(project,positions,analysis) {
    const issues = [];
    try {
      const {wires,board} = project;
      const model = indexProject(project);
      const {pins,owner,index} = model;
      const net = analysis?.pinNet && pins.every(key=>analysis.pinNet[key])
        ? pins.map(key=>analysis.pinNet[key]) : connectivity(project,model);
      if (!valid(board) || !Number.isFinite(board.w) || !Number.isFinite(board.h)
        || board.w<10 || board.h<10) throw Error('请检查板框尺寸。');
      const profile=board.profile36?Profile36.test(board):null
      const outside = p => p.x<board.x+5 || p.y<board.y+5 || p.x>board.x+board.w-5 || p.y>board.y+board.h-5;
      const entries = [], seen = new Set();
      function flag(id,message) {
        const key = JSON.stringify([id,message]);
        if (seen.has(key)) return;
        if (issues.length >= 200) throw Error('已列出前 200 个问题，请修正后再次检查。');
        seen.add(key);
        issues.push(problem(message,id));
      }
      function insert(a,b,id,network,layer) {
        if (entries.length >= 60000) throw Error('最多支持 60000 个焊盘和线段。');
        if(profile&&!profile.segment(a,b))flag(id,layer<0?'焊盘与板边或内铣槽的间距不足。':'走线跨越板边、铣槽或净距不足。');
        else if (outside(a) || outside(b)) flag(id,layer<0?'焊盘超出板框或距板边不足。':'走线超出板框或距板边不足。');
        entries.push({a,b,id,network,layer,left:Math.min(a.x,b.x),right:Math.max(a.x,b.x),
          top:Math.min(a.y,b.y),bottom:Math.max(a.y,b.y)});
      }
      // Ground symbols share a voltage reference but don't lay down copper.
      const grounds = project.parts.filter(p=>p.type==='ground' && p.pins.length===1);
      if (grounds.length>1) {
        const physical = connectivity(project,model,true);
        const groups = new Set(grounds.map(p=>physical[index(p.id+':0')]));
        if (groups.size>1) issues.push(problem('地符号之间缺少显式走线，请核对接地连接。',grounds[0].id,'warning'));
      }
      for (let i=0;i<pins.length;i++) {
        const p = positions[pins[i]];
        if (!valid(p)) { flag(owner[i],'缺少有效的焊盘位置。'); continue; }
        insert(p,p,owner[i],net[i],-1);
      }
      for (const w of wires) {
        if (w.implicit || w.unrouted) continue;
        let prev = positions[w.a];
        const end = positions[w.b];
        if (!valid(prev) || !valid(end) || index(w.a)>=pins.length || index(w.b)>=pins.length) {
          flag(w.id,'焊盘位置或连线端点无效。');
          continue;
        }
        const bends = w.pcb || [];
        if (bends.length>60000) throw Error('单条走线折点过多。');
        for (let i=0;i<=bends.length;i++) {
          const point = i===bends.length ? end : bends[i];
          if (!valid(point)) { flag(w.id,'折点坐标无效。'); break; }
          insert(prev,point,w.id,net[index(w.a)],w.layer===1 ? 1 : 0);
          prev = point;
        }
      }
      entries.sort((a,b)=>a.left-b.left);
      let budget = 3000000;
      for (let i=0;i<entries.length;i++) {
        const a = entries[i];
        for (let j=i+1;j<entries.length;j++) {
          const b = entries[j];
          if (a.right+7.7 < b.left) break;
          if (--budget<0) throw Error('检查量超限，请分区检查。');
          if (a.layer>=0 && b.layer>=0 && a.layer!==b.layer) continue;
          const pads = Number(a.layer<0)+Number(b.layer<0);
          if (a.network===b.network && pads!==2) continue;
          const clearance = [2.4,5,7.7][pads];
          if (a.bottom+clearance < b.top || b.bottom+clearance < a.top) continue;
          if (intersects(a,b,clearance)) {
            flag(a.id,'与 '+b.id+' 的'+['同层异网走线相交或过近。','异网焊盘与走线过近。','焊盘重叠或过近。'][pads]);
          }
        }
      }
      if(board.cap11||project.parts.some(t=>t.room11))for(const e of Room.run(project,positions).issues)flag(e.id,e.message)
      if(board.mount11)for(const e of Fixture.check(project,positions))flag(e.id,e.message)
    } catch (error) {
      issues.push(problem('PCB 检查未完成。'+error.message));
    }
    return issues;
  }
  function meander(a,b,extra,pitch,height,count,reverse){
    if(!wasm)throw Error('等长调节需要 Rust 核心。')
    if(count<1||count>64||pitch<8||pitch*(count-.5)+10>Math.hypot(a.x-b.x,a.y-b.y))return []
    const pts=[]
    try{
      const data=run(3,[a.x,a.y,b.x,b.y,extra,pitch,height,count,Number(reverse)])
      for(let i=0;i<data.length;i+=2)pts.push({x:data[i],y:data[i+1]})
    }catch{return []}
    return pts
  }
  // execute() returns a shared Wasm scratch buffer. Copy the result before
  // any calls made by the inspector, renderer, or the next user operation.
  function contacts(op,input){
    if(!wasm)throw Error('面包板计算核心尚未就绪。');
    const id=({pins:4,plugs:5,move:6,coverage:9,snap:10,form:11})[op];
    if(!id)throw Error('未知插孔操作。');
    return run(id,input).slice(1);
  }
  function linear(rows){
    if(!wasm)throw Error('模拟计算核心尚未就绪。');
    const n=rows.length;
    if(n>384)throw Error('线性系统超过 384 个未知量。');
    const data=new Float64Array(1+n*(n+1));
    data[0]=n;
    for(let i=0;i<n;i++){
      if(rows[i].length!==n+1)throw Error('方程系数个数不匹配。');
      data.set(rows[i],1+i*(n+1));
    }
    const x=run(8,data);
    if(x[0])throw Error('电路浮空或矩阵奇异，请检查回路。');
    return x.slice(1);
  }
  function mixed(input,sources){
    if(!wasm)throw Error('模拟计算核心尚未就绪。');
    const x=run(7,input);
    if(x[0]===1)throw Error('电路浮空或矩阵奇异，请检查回路。');
    if(x[0]===2)throw Error(sources[x[1]].p.id+' 请核对运放供电');
    if(x[0]===3)throw Error('二极管或运放限幅迭代未收敛，请检查反馈或缩短步长');
    if(x[0])throw Error('联合模拟计算量过大，请减小步数或拆分电路。');
    return x.slice(1);
  }
  window.Engine = Object.freeze({analyze,route,check,meander,intersects,distanceSquared,contacts,linear,mixed,ready,get available(){return !!wasm}});
})();
