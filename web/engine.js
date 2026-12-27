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
    ['error', n => '该供电区域有 '+n+' 个未知量，超过直流单区上限 8192。'],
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

  function analyze(project, devices=null) {
    const response = {nets:[],pinNet:dict(),readings:dict(),issues:[],unmodeled:[],ok:false};
    try {
      const {parts,wires} = project;
      const model = indexProject(project);
      const {pins,index} = model;
      let result, labels;
      const channels=[];
      if (wasm) {
        const input = [parts.length,wires.length];
        for (const p of parts) {
          const value = p.value === '' || p.value == null ? NaN : Number(p.value);
          const profile=p.type==='custom' && devices?.get(p.id);
          input.push(profile ? (profile.connector?20:19) : p.scope ? 18 : kinds.get(p.type) ?? 0,p.pins.length,value);
          if(p.type==='pot')input.push(p.tap??.5);
        }
        for (const w of wires) input.push(index(w.a),index(w.b));
        if(devices){
          parts.forEach((p,owner)=>{
            if(p.type==='custom') for(const c of devices.get(p.id)?.channels||[]){
              if(channels.length>=8192)throw Error('器件模型超过 8192 个支路。');
              channels.push({...c,id:p.id,owner});
            }
          });
          input.push(channels.length);
          for(const c of channels)input.push(c.owner,c.kind,c.a,c.b,c.plus??0,c.minus??0,c.rail??0,c.value);
        }
        result = run(devices?20:1,input);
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
      if(devices)response.channels=channels.map(({owner,...c})=>{
        const voltage=result[cursor++],current=result[cursor++];
        return {...c,voltage:Number.isFinite(voltage)?voltage:null,current:Number.isFinite(current)?current:null};
      });
      if(cursor>result.length || (result.length-cursor)%3)throw Error('器件计算核心与应用版本不匹配。');
      while (cursor < result.length) {
        const code = result[cursor++], i = result[cursor++], detail = result[cursor++];
        const id = code === 9 || code === 10 ? '' : (code >= 4 && code <= 6 ? wires[i] : parts[i]??channels[i-parts.length]).id;
        if(code===1)response.unmodeled.push(id);
        const [level,label] = explanations[code];
        const explanation=code===3&&parts[i]?.type==='ohmmeter'?'欧姆表使用 1 V 测试源，请移除同一回路的外部激励和其他欧姆表。':label(detail)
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

  // Flatten locked multi-layer routes for the reservation pass. Synthetic pads
  // conservatively reserve space on both layers, never enter the logical graph,
  // and are replaced with the exact saved route at the output boundary.
  function routePacket(project,positions){
    if(!wasm)throw Error('Rust 计算核心未载入。')
    const {wires,board}=project,{pins,index}=indexProject(project)
    const points=pins.map(k=>positions[k]),requests=[],keep=[],owners=[]
    const fixed=dict()
    for(const w of wires){
      const hold=!!w.routeLock&&!w.unrouted&&!w.implicit
      let a=index(w.a),layer=w.layer===1?1:0
      const b=index(w.b),id=w.id
      const add=(to,path)=>{
        if(hold)keep.push([requests.length,path])
        requests.push([a,to,layer]);owners.push(hold?null:id)
      }
      if(hold){
        let part=[]
        for(const p of w.pcb||[]){
          if(p.via38){
            const at=points.length
            points.push(p);add(at,part)
            part=[];layer=1-layer;a=at
          }else part.push(p)
        }
        add(b,part)
        fixed[id]={layer:w.layer===1?1:0,pcb:(w.pcb||[]).map(p=>({...p}))}
      }else add(b,[])
    }
    if(points.length>4096||requests.length>1024)throw Error('布线上限为 4096 脚、1024 根线，含固定换层点。')
    const input=[board.x,board.y,board.w,board.h,points.length,requests.length]
    for(const p of points){
      if(!valid(p))throw Error('缺少有效的焊盘位置。')
      input.push(p.x,p.y)
    }
    for(const r of requests)input.push(...r)
    input.push(keep.length)
    for(const [i,path] of keep){
      input.push(i,path.length)
      for(const p of path)input.push(p.x,p.y)
    }
    if(board.profile36){
      Profile36.validateBoard(board)
      const loops=Profile36.world(board)
      input.push(-36,loops.length)
      for(const r of loops){input.push(r.length);for(const p of r)input.push(p.x,p.y)}
    }
    return {input,owners,fixed}
  }
  function unpackRoutes(result,packet,advanced){
    const {owners,fixed:routes}=packet,failed=[]
    if(result[0]!==owners.length)throw Error('布线结果长度不匹配。')
    let cursor=1,vias=0
    for(const id of owners){
      const layer=result[cursor++],n=result[cursor++]
      if(layer<0){if(id!==null)failed.push(id);continue}
      if((layer!==0&&layer!==1)||!Number.isInteger(n)||n<0||n>2048)throw Error('布线结果无效。')
      const pcb=[]
      for(let i=0;i<n;i++){
        const p={x:result[cursor++],y:result[cursor++]}
        if(!valid(p))throw Error('缺少折点坐标。')
        if(advanced&&result[cursor++]===1){p.via38=true;vias++}
        pcb.push(p)
      }
      if(id!==null)routes[id]={layer,pcb}
    }
    if(cursor!==result.length)throw Error('布线数据有多余字段。')
    return advanced?{routes,failed,vias}:{routes,failed}
  }
  function route(project,positions){
    try{
      const packet=routePacket(project,positions)
      return unpackRoutes(run(2,packet.input),packet,false)
    }catch(error){
      return {routes:dict(),failed:project.wires.map(w=>w.id),error:error.message}
    }
  }

  // An isolated calculation, with no DOM, filesystem or network access.
  // Only the compiled kernel and the numeric request enter the worker.
  function solveDetached(){
    self.onmessage=async event=>{
      try{
        const {bytes,request}=event.data
        const result=await WebAssembly.instantiate(bytes,{})
        const kernel=result.instance.exports
        const offset=kernel.prepare(request.length)
        if(!offset)throw Error('输入数据过大。')
        new Float64Array(kernel.memory.buffer,offset,request.length).set(request)
        const count=kernel.execute(12)
        if(!count)throw Error('布线输入无效或搜索规模超过限制。')
        const data=new Float64Array(kernel.memory.buffer,kernel.result_ptr(),count).slice()
        self.postMessage({data},[data.buffer])
      }catch(err){self.postMessage({error:err.message})}
    }
  }
  async function routeAdvanced(project,positions,{passes=24,drill=true,signal}={}){
    await ready
    if(!Number.isInteger(passes)||passes<1||passes>24||typeof drill!=='boolean')throw Error('请选择 1 到 24 轮搜索并明确是否允许换层。')
    const packet=routePacket(project,positions)
    const request=Float64Array.from([passes,Number(drill),...packet.input])
    if(signal?.aborted)throw Error('已取消布线。')
    if(typeof Worker==='undefined')return unpackRoutes(run(12,request),packet,true)
    const job=new Blob(['('+solveDetached.toString()+')()'],{type:'text/javascript'})
    const url=URL.createObjectURL(job)
    let thread,cancel,timeout
    try{
      thread=new Worker(url)
      const bytes=Uint8Array.from(atob(CORE_WASM),c=>c.charCodeAt(0))
      const result=await new Promise((resolve,reject)=>{
        cancel=()=>reject(Error('已取消布线。'))
        if(signal)signal.addEventListener('abort',cancel,{once:true})
        timeout=setTimeout(()=>reject(Error('布线超时，请分区布线。')),90000)
        thread.onerror=e=>reject(Error(e.message||'布线进程无法启动。'))
        thread.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data.data)
        thread.postMessage({bytes,request},[bytes.buffer,request.buffer])
      })
      return unpackRoutes(result,packet,true)
    }finally{
      clearTimeout(timeout)
      if(signal&&cancel)signal.removeEventListener('abort',cancel)
      thread?.terminate()
      URL.revokeObjectURL(url)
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
      function flag(id,message,related) {
        const key = JSON.stringify([id,message]);
        if (seen.has(key)) return;
        if (issues.length >= 200) throw Error('已列出前 200 个问题，请修正后再次检查。');
        seen.add(key);
        issues.push(related ? {...problem(message,id),related} : problem(message,id));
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
        let layer=w.layer===1?1:0;
        for (let i=0;i<=bends.length;i++) {
          const point = i===bends.length ? end : bends[i];
          if (!valid(point)) { flag(w.id,'折点坐标无效。'); break; }
          insert(prev,point,w.id,net[index(w.a)],layer);
          if(i<bends.length&&point.via38){
            insert(point,point,w.id,net[index(w.a)],-2)
            layer=1-layer
          }
          prev = point;
        }
      }
      function report(a,b){
        const holes=Number(a.layer<0)+Number(b.layer<0)
        const via=a.layer===-2||b.layer===-2
        const message=via?(holes===2?'过孔或焊盘重叠或过近。':'异网过孔与走线过近。'):
          ['同层异网走线相交或过近。','异网焊盘与走线过近。','焊盘重叠或过近。'][holes]
        flag(a.id,'与 '+b.id+' 的'+message,b.id)
      }
      if(wasm){
        const input=[entries.length],labels=new Map()
        for(const e of entries){
          if(!labels.has(e.network))labels.set(e.network,labels.size)
          input.push(e.a.x,e.a.y,e.b.x,e.b.y,e.layer<0?1-e.layer:e.layer,labels.get(e.network))
        }
        const hits=run(13,input)
        for(let j=1;j<hits.length;j+=2)report(entries[hits[j]],entries[hits[j+1]])
        if(hits[0])throw Error('检测到超过 2,048 对冲突，请分区检查。')
      }else{
        // Before Wasm is available retain conservative, offline-only DRC.
        const reach=e=>e.layer===-2?1.6:e.layer===-1?3.4:.7
        entries.sort((a,b)=>a.left-b.left)
        let budget=3000000
        for(let i=0;i<entries.length;i++){
          const a=entries[i]
          for(let j=i+1;j<entries.length;j++){
            const b=entries[j]
            if(a.right+7.7<b.left)break
            if(--budget<0)throw Error('检查量超限，请分区检查。')
            if(a.layer>=0&&b.layer>=0&&a.layer!==b.layer)continue
            if(a.network===b.network&&(a.layer>=0||b.layer>=0))continue
            const clearance=a.layer>=0&&b.layer>=0?2.4:reach(a)+reach(b)+.9
            if(a.bottom+clearance<b.top||b.bottom+clearance<a.top)continue
            if(intersects(a,b,clearance))report(a,b)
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
    const id=({pins:4,plugs:5,move:6,coverage:9,snap:10,form:11,sockets:15,cables:16,verify:17,pose:18,dock:19})[op];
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
  function spectrum(samples,window='hann',remove=true){
    if(!wasm||!Number.isInteger(samples?.length)||samples.length<8||samples.length>32768||
       !['hann','rect'].includes(window)||typeof remove!=='boolean'||!samples.every(Number.isFinite))throw Error('频谱需要 8 至 32768 个无缺口的采样点。')
    const packet=new Float64Array(samples.length+3)
    packet.set([samples.length,window==='hann'?1:0,Number(remove)])
    packet.set(samples,3)
    const data=run(21,packet),size=data[0]
    if(data.length!==size+4)throw Error('FFT 数据不完整。')
    return {size,mean:data[1],amplitude:Float64Array.from({length:size/2+1},(_,k)=>data[2+k*2]),phase:Float64Array.from({length:size/2+1},(_,k)=>data[3+k*2])}
  }
  function correlate(input,reference,radius){
    if(!wasm||!Array.isArray(input)||!input.length||input.length>20||reference.length<8||reference.length>32768||
       !Number.isInteger(radius)||radius<0||radius>=reference.length||radius>256||!reference.every(Number.isFinite)||
       input.some(row=>row.length!==reference.length||!row.every(Number.isFinite)))throw Error('互相关输入长度或范围无效。')
    const n=reference.length,bins=radius*2+1
    const step=Math.min(Math.floor(359998/n)-1,Math.floor(48000000/n/bins))
    const all=new Float64Array(input.length*bins)
    for(let m=0;m<input.length;m+=step){
      const count=Math.min(input.length-m,step)
      const packet=new Float64Array(3+n*(count+1))
      packet.set([n,count,radius]);packet.set(reference,3)
      for(let j=0;j<count;j++)packet.set(input[m+j],3+n*(j+1))
      const block=run(22,packet)
      if(block.length!==count*bins)throw Error('互相关返回数据不完整。')
      all.set(block,m*bins)
    }
    return all
  }
  function waveform(samples,hz){
    if(!wasm)throw Error('Rust 波形内核尚未就绪。')
    const n=samples.length,m=samples[0]?.length
    if(!Number.isInteger(m)||m<1||m>20||n<2||n>32768)throw Error('波形记录长度或通道数无效。')
    const limit=Math.floor(359998/(2*n))
    if(m>limit){
      const result=[]
      if(samples.some(row=>row.length!==m))throw Error('波形通道数不一致。')
      for(let i=0;i<m;i+=limit)result.push(...waveform(samples.map(row=>row.slice(i,i+limit)),hz))
      return result
    }
    const raw=new Float64Array(3+2*m*n)
    raw.set([hz,m,n])
    let k=3
    for(const row of samples){
      if(row.length!==m)throw Error('波形通道数不一致。')
      for(const v of row){
        if(v!==null&&!Number.isFinite(v))throw Error('波形值无效。')
        raw[k++]=v!==null?1:0
        raw[k++]=v??0
      }
    }
    const data=run(n>4096?23:14,raw)
    if(data.length!==m*9)throw Error('波形测量返回字段不完整。')
    return Array.from({length:m},(_,i)=>{
      const [valid,lo,hi,mean,rms,pp,edges,hertz,duty]=data.subarray(i*9,(i+1)*9)
      return {valid,min:valid?lo:null,max:valid?hi:null,mean:valid?mean:null,rms:valid?rms:null,
        peakToPeak:valid?pp:null,risingEdges:edges,frequencyHz:hertz<0?null:hertz,highFraction:duty<0?null:duty}
    })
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
  // Separate bounded UTF-8 input keeps full board syntax and opaque data intact.
  function boardCopy(bytes,flags,annulus,expansion){
    if(!wasm?.pcb_prepare)throw Error('板图转换核心尚未就绪。')
    if(!(bytes instanceof Uint8Array)||!Number.isInteger(flags)||flags<1||flags>127||
       !Number.isFinite(annulus)||!Number.isFinite(expansion)||annulus<0||annulus>1||expansion<0||expansion>.25||
       ((flags&2)&&annulus<=0))throw Error('请选择处理项并核对孔环和阻焊参数。')
    const ptr=wasm.pcb_prepare(bytes.byteLength)
    if(!ptr)throw Error('需要不超过 16 MiB 的 KiCad 板图。')
    new Uint8Array(wasm.memory.buffer,ptr,bytes.byteLength).set(bytes)
    const len=wasm.pcb_convert(flags,annulus,expansion)
    if(!len)throw Error('板图语法或尺寸无效，需使用 KiCad 6 及以上版本另存的板文件。')
    const data=new Uint8Array(wasm.memory.buffer,wasm.pcb_result(),len)
    const end=data.indexOf(10)
    const counts=JSON.parse(new TextDecoder().decode(data.subarray(0,end)))
    return {counts,bytes:data.slice(end+1)}
  }
  window.Engine = Object.freeze({boardCopy,restrict:raw=>run(26,raw).slice(),shove:raw=>run(25,raw).slice(),analyze,route,routeAdvanced,check,importRules:raw=>run(24,raw).slice(),meander,intersects,distanceSquared,contacts,linear,mixed,waveform,spectrum,correlate,ready,get available(){return !!wasm}});
})();
