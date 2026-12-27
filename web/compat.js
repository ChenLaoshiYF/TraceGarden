// Offline Fritzing exchange. Parsing never extracts paths, loads images or runs code.
(() => {
  'use strict';
  const KiB = 1024, MiB = 1024 * KiB;
  const views = { bb: 'breadboardView', sch: 'schematicView', pcb: 'pcbView' };
  const unit = 100 / 90; // Fritzing uses 90 units per inch.
  const utf8 = new TextEncoder(), decode = new TextDecoder('utf-8', {fatal: true});
  const attr = (el, key) => el?.getAttribute(key) ?? '';
  const many = (el, path) => Array.from(el?.querySelectorAll(path) || []);
  const one = (el, path) => el?.querySelector(path);
  const label = (value, max = 100) => String(value ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  const number = (s, fallback = 0) => s !== '' && isFinite(+s) ? +s : fallback;
  const coord = s => Math.round(Math.min(1e5, Math.max(-1e5, number(s))) * 1000) / 1000;
  const color = (s, fallback = '#368ab4') => /^#[0-9a-f]{6}$/i.test(s) ? s : fallback;
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });
  function crc32(bytes) {
    let crc = -1;
    for (const b of bytes) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8);
    return (crc ^ -1) >>> 0;
  }
  // Stored UTF-8 ZIP entries. Shared by the exchange and fabrication exporters.
  function zip(entries, sketch=false) {
    const files = [], directory = [];
    let offset = 0, dirSize = 0;
    for (const [name, contents] of Object.entries(entries)) {
      const filename = utf8.encode(name);
      check((sketch===true && name==='src/main.ino') || name && !/[\\/:]|\.\.|[\u0000-\u001f]/.test(name) && filename.length <= 255, '无效的 ZIP 文件名。');
      const data = contents instanceof Uint8Array ? contents : utf8.encode(String(contents));
      const header = new Uint8Array(30 + filename.length), dv = new DataView(header.buffer);
      dv.setUint32(0,0x04034b50,true);
      dv.setUint16(4,20,true);
      dv.setUint16(6,0x0800,true);
      dv.setUint16(12,33,true); // January 1 1980, reproducible archives.
      dv.setUint32(14,crc32(data),true);
      dv.setUint32(18,data.length,true);
      dv.setUint32(22,data.length,true);
      dv.setUint16(26,filename.length,true);
      header.set(filename,30);
      const record = new Uint8Array(46 + filename.length), cd = new DataView(record.buffer);
      cd.setUint32(0,0x02014b50,true);
      cd.setUint16(4,20,true);
      record.set(header.subarray(4,30),6);
      cd.setUint32(42,offset,true);
      record.set(filename,46);
      files.push(header,data);
      directory.push(record);
      offset += data.length + header.length;
      dirSize += record.length;
      check(offset + dirSize <= 64 * MiB - 22 && directory.length <= 6000, '超出 ZIP 导出大小限制。');
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true);
    end.setUint16(8,directory.length,true);
    end.setUint16(10,directory.length,true);
    end.setUint32(12,dirSize,true);
    end.setUint32(16,offset,true);
    return new Blob([...files,...directory,end.buffer], {type:'application/zip'});
  }
  async function inflate(data, size) {
    let stream;
    try { stream = new DecompressionStream('deflate-raw'); }
    catch { throw new Error('当前 Web 内核不能解压，请先解压文件后打开 .fz 或 .fzp。'); }
    const reader = new Blob([data]).stream().pipeThrough(stream).getReader();
    const result = new Uint8Array(size);
    let offset = 0;
    try {
      for (;;) {
        const {value, done} = await reader.read();
        if (done) break;
        check(offset + value.length <= size, '压缩文件超出声明的长度。');
        result.set(value, offset);
        offset += value.length;
      }
    } finally { await reader.cancel().catch(() => {}); }
    check(offset === size, '压缩文件不完整。');
    return result;
  }
  // Read the central directory so deflate streams using a data descriptor work too.
  async function unpack(file,films=false) {
    check(file?.size > 0 && file.size <= 64 * MiB, '请选择不超过 64 MiB 的有效文件。');
    const data = new Uint8Array(await file.arrayBuffer());
    if (data[0] !== 80 || data[1] !== 75) {
      check(!films,'请选择有效的 CAM ZIP。');
      check(data.length <= 20 * MiB, 'XML 文件过大。');
      return [{name: file.name || 'sketch.fz', text: decode.decode(data)}];
    }
    const dv = new DataView(data.buffer), end = data.length;
    const u16 = p => dv.getUint16(p, true), u32 = p => dv.getUint32(p, true);
    let trailer = end - 22;
    for (; trailer >= Math.max(end - 65557, 0); trailer--) {
      if (u32(trailer) === 0x06054b50 && trailer + 22 + u16(trailer + 20) === end) break;
    }
    check(trailer >= Math.max(end - 65557, 0), '没有找到有效的 ZIP 目录。');
    const files = [], count = u16(trailer + 10), directory = u32(trailer + 16);
    check(!u32(trailer + 4) && count <= 6000 && count === u16(trailer + 8) &&
      directory + u32(trailer + 12) <= trailer, '不支持分卷、ZIP64 或超大目录。');
    let expanded = 0, pos = directory;
    const risks=new Set();
    for (let i = 0; i < count; i++) {
      check(pos + 46 <= trailer && u32(pos) === 0x02014b50, 'ZIP 目录项损坏。');
      const flags = u16(pos + 8), method = u16(pos + 10), crc = u32(pos + 16);
      const compressed = u32(pos + 20), size = u32(pos + 24), nameLen = u16(pos + 28);
      const local = u32(pos + 42), bytes = data.subarray(pos + 46, pos + 46 + nameLen);
      pos += 46 + nameLen + u16(pos + 30) + u16(pos + 32);
      check(pos <= trailer, 'ZIP 文件名长度无效。');
      const path=new TextDecoder().decode(bytes)
      if(/(?:^|[/\\])(?:users|home|documents and settings|\.\.)[/\\]|^[\\/]|^[A-Za-z]:|[\w.-]+@[\w.-]+\.[a-z]+/i.test(path))risks.add(i)
      const name = path.split(/[/\\]/).pop();
      if (!(films?/\.(?:gbr|gtl|gbl|gko|gm1|gts|gbs|gto|gbo|drl|gtp|gbp)$/i:/\.(?:fz|fzp|fzb|ino|pde|bas|cpp)$/i).test(name) || name.startsWith('._')) continue;
      check(!(flags & 1) && (method === 0 || method === 8), '不支持此压缩方式或加密文件。');
      check(local + 30 <= directory && u32(local) === 0x04034b50, 'ZIP 文件头损坏。');
      const offset = local + 30 + u16(local + 26) + u16(local + 28);
      expanded += size;
      check(offset + compressed <= directory && size <= 20 * MiB && expanded <= 48 * MiB,
        '压缩内容过大或文件被截断。');
      const src = data.subarray(offset, offset + compressed);
      const body = method === 0 ? src : await inflate(src, size);
      check(body.length === size && crc32(body) === crc, 'ZIP 数据校验失败。');
      try {
        files.push({name, text:decode.decode(body)});
      } catch {
        check(/\.(?:ino|pde|bas|cpp)$/i.test(name), '工程 XML 需要使用 UTF-8 编码。');
        files.push({name, text:new TextDecoder('windows-1252').decode(body), legacy:true});
      }
    }
    files.riskCount=risks.size
    return files;
  }

  function xml(text) {
    check(!/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(text), '无法载入包含 DTD 或外部实体的 XML。');
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    check(!doc.querySelector('parsererror') && doc.documentElement.tagName === 'module',
      '文件不是有效的 Fritzing XML。');
    return doc.documentElement;
  }
  function properties(el) {
    const props = Object.create(null);
    for (const p of many(el, ':scope > properties > property, :scope > property')) {
      const name = label(attr(p, 'name')).toLowerCase();
      props[name] = label(attr(p, 'value') || p.textContent, name === 'buses' ? 256 * KiB : 200);
    }
    return props;
  }
  function definition(el) {
    const cs = many(el, ':scope > connectors > connector'), props = properties(el);
    const connectorIds = cs.map(c => attr(c, 'id'));
    check(connectorIds.length === new Set(connectorIds).size && connectorIds.every(c => c && c.length <= 256),
      '元件定义含无效或重复的引脚编号。');
    return {
      moduleId: attr(el, 'moduleId'), name: label(one(el, ':scope > title')?.textContent),
      pins: cs.map((c, i) => label(attr(c, 'name') || connectorIds[i], 48)),
      connectorIds, family: props.family, props,
      buses: many(el, 'buses > bus').map(bus => many(bus, 'nodeMember').map(m => attr(m, 'connectorId')))
    };
  }
  const config = {
    resistor: ['R', 'resistance', 220, '#ba8043'],
    led: ['D', 'forward voltage', 2, '#e85542'],
    diode: ['D', 'forward voltage', 0.7, '#45515a'],
    capacitor: ['C', 'capacitance', 1e-7, '#3285a6'],
    inductor: ['L', 'inductance', 0.001, '#ce7b39'],
    battery: ['V', 'voltage', 5, '#297b6c'],
    junction:['JX','',0,'#168578'],
    ground: ['GND', '', 0, '#385a52'],
    switch: ['SW', 'state', 0, '#667589'],
    npn:['Q','beta',100,'#415260'],pnp:['Q','beta',100,'#415260'],
    pot:['RV','maximum resistance',10000,'#2764aa'],
    ohmmeter:['OM','test voltage',1,'#1e6375'],
    voltmeter:['VM','input resistance',1e7,'#1e6375'],ammeter:['AM','shunt',.01,'#1e6375'],
    current:['I','current',.001,'#3170a3'],vcvs:['E','gain',10,'#3170a3'],
    custom: ['U', '', 0, '#28616e']
  };
  function scalar(raw, base) {
    const m = String(raw ?? '').replace(',', '.').match(/^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*([pnuμµmkKMG]?)/);
    if (!m) return base;
    const scale = {p:1e-12, n:1e-9, u:1e-6, μ:1e-6, µ:1e-6, m:1e-3, k:1e3, K:1e3, M:1e6, G:1e9};
    return number(Number((+m[1] * (scale[m[2]] ?? 1)).toPrecision(12)), base);
  }
  function classify(def) {
    const family = (def.family || '').toLowerCase();
    const id = (def.moduleId || '').toLowerCase(), n = def.pins.length;
    const tg = def.props?.['tg type'];
    if(tg==='junction'&&n===1)return tg
    if(n===3){
      if(['npn','pnp','pot','ammeter','voltmeter','ohmmeter'].includes(tg))return tg
      const roles=def.pins.join('|').toLowerCase()
      if(roles==='e|b|c'&&/transistor|to92/.test(family+id)){
       const polarity=(def.props?.type||def.name||id).toLowerCase()
       if(/^(npn|pnp)/.test(polarity))return polarity.slice(0,3)
      }
      if(roles==='leg1|wiper|leg2'&&family.includes('potentiometer')&&/^linear$/i.test(def.props?.track||''))return 'pot'
      if(roles==='com probe|v probe|a probe'&&id==='multimeter_r_1')return 'ohmmeter'
      if(roles==='com probe|v probe|a probe'&&/^multimeter_[vc]_dc_1$/.test(id))return id.includes('_v_')?'voltmeter':'ammeter'
    }
    if(tg==='vcvs'&&n===4)return tg
    if (tg === 'custom' || (Object.hasOwn(config,tg) && (tg === 'ground' ? n === 1 : !['npn','pnp','pot','ammeter','voltmeter','ohmmeter','vcvs'].includes(tg)&&n===2))) return tg;
    if (n === 1 && /ground|^gnd/.test(id + family)) return 'ground';
    if (n !== 2) return 'custom';
    if (/^resistor\b/.test(family) || /resistormoduleid$/.test(id)) return 'resistor';
    if (/^led\b|light emitting diode/.test(family) || /ledmoduleid$/.test(id)) return 'led';
    if (/diode/.test(family) || /diodemoduleid$/.test(id)) return 'diode';
    if (/capacitor/.test(family) || /capacitormoduleid$/.test(id)) return 'capacitor';
    if (/inductor/.test(family) || /inductormoduleid$/.test(id)) return 'inductor';
    if (/battery|voltage source/.test(family) || /battery/.test(id)) return 'battery';
    if (/switch|pushbutton/.test(family) || /switchmoduleid$/.test(id)) return 'switch';
    return 'custom';
  }
  function component(def, props, title) {
    const pins = [...def.pins], connectorIds = [...def.connectorIds];
    check(pins.length > 0 && pins.length <= 1200, '仅支持 1 至 1200 个引脚的器件。');
    const type = classify(def), [prefix, key, base, shade] = config[type];
    // TraceGarden always represents the positive side as pin zero.
    if (!def.props?.['tg type'] && ['led', 'diode', 'battery', 'capacitor'].includes(type) &&
      (/cathode|negative|gnd|^[-−k]$/i.test(pins[0]) || /anode|positive|^\+$/i.test(pins[1]))) {
      pins.reverse();
      connectorIds.reverse();
    }
    const value = scalar(props['tg value'] ?? def.props?.['tg value'] ?? props[key] ?? def.props?.[key], base);
    const ledColors = {red:'#e85542',blue:'#3188e2',yellow:'#f5b323',green:'#18ae7b',orange:'#e8892f',white:'#ecefe8'};
    const led = (props.color || def.props?.color || '').toLowerCase().split(' ')[0];
    const tone = type === 'led' && Object.hasOwn(ledColors,led) ? ledColors[led] : shade;
    const tgPulse=def.props?.['tg pulse']
    let pulse
    if(type==='battery'&&tgPulse){
      const [low,high,delay,rise,fall,width,period,cycles]=tgPulse.split(',').map(Number)
      if([low,high,delay,rise,fall,width,period,cycles].every(Number.isFinite))pulse={low,high,delay,rise,fall,width,period,cycles}
    }
    const id = label(title, 40).replace(/[^a-zA-Z0-9_]/g, '') || prefix + '1';
    return {
      ...(pulse?{pulse}:{}),
      ...(type==='pot'?{tap:Math.min(1,Math.max(0,scalar(props['knob status']??def.props?.['knob status'],50)/100))}:{}),
      id, type, name: label(def.name || title || def.moduleId), value,
      pins, connectorIds, moduleId: label(def.moduleId, 256), color: color(props['tg color'], tone),
      bb: {x:300,y:200,r:0}, sch: {x:300,y:200,r:0}, pcb: {x:300,y:200,r:0}
    };
  }
  async function part(file) {
    const defs = (await unpack(file)).filter(f => /\.fzp$/i.test(f.name));
    check(defs.length === 1, '请一次载入一个 .fzp 元件定义或 .fzpz 元件包。');
    const def = definition(xml(defs[0].text));
    check(def.moduleId, '元件定义缺少 moduleId。');
    const result = component(def, def.props, '');
    result.buses = def.buses;
    return result;
  }
  // A bin is an ordered list of module references. Its modelIndex values need not
  // be unique, and section dividers are not references to missing parts.
  async function bin(file) {
    const files=await unpack(file), bins=files.filter(f=>/\.fzb$/i.test(f.name));
    check(bins.length===1, '请选择包含单一 .fzb 的元件箱。');
    const root=xml(bins[0].text), defs=new Map(), parts=[];
    check(one(root,':scope > instances'), '元件箱缺少 instances 节点。');
    const name=label(one(root,':scope > title')?.textContent || bins[0].name.replace(/\.fzb$/i,''));
    for(const f of files.filter(f=>/\.fzp$/i.test(f.name))) {
      try {
        const d=definition(xml(f.text));
        if (d.moduleId) defs.set(d.moduleId,d);
      } catch { /* Unresolvable references are counted below. */ }
    }
    let missing=0, count=0;
    const refs=many(root,':scope > instances > instance');
    check(refs.length<=6000,'元件箱超过 6000 条记录。');
    for (const el of refs) {
      const id=attr(el,'moduleIdRef');
      if(id==='__spacer__') continue;
      const d=defs.get(id) || window.lookupPart?.(id);
      if(!id || !d?.pins?.length || d.pins.length>1200 || d.pins.length!==d.connectorIds?.length) {
        missing++; continue;
      }
      count+=d.pins.length;
      check(count<=100000,'元件箱合计超过 100000 个引脚。');
      const p=component(d,{...d.props,...properties(el)},'');
      p.buses=d.buses || [];
      parts.push(p);
    }
    return {name,parts,missing};
  }

  class Groups {
    constructor() { this.parent = new Map(); }
    root(a) {
      while (this.parent.has(a)) {
        const next = this.parent.get(a);
        if (this.parent.has(next)) this.parent.set(a, this.parent.get(next));
        a = next;
      }
      return a;
    }
    join(a, b) {
      a = this.root(a); b = this.root(b);
      if (a === b) return false;
      this.parent.set(b, a);
      return true;
    }
  }
  const flag = {bb:64, sch:128, pcb:4};
  const geometry = (el, v) => one(el, ':scope > views > ' + views[v] + ' > geometry');
  const key = (index, id) => index + ':' + id;
  function point(g, offset = '') {
    return { x:coord((number(attr(g,'x')) + (offset ? number(attr(g,'x'+offset)) : 0)) * unit),
      y:coord((number(attr(g,'y')) + (offset ? number(attr(g,'y'+offset)) : 0)) * unit) };
  }
  function place(g, fallback) {
    if (!g) return {...fallback, r:0};
    const tx = one(g, 'transform'), p = point(g), parent = g.parentElement;
    const angle = Math.atan2(number(attr(tx,'m12')), number(attr(tx,'m11'), 1)) * 180 / Math.PI;
    // Generated FZP images have the project's rotation already applied.
    if (g.hasAttribute('tgX')) {
      return {x:coord(p.x + number(attr(g, 'tgX'))), y:coord(p.y + number(attr(g, 'tgY'))),
        r:coord(attr(g, 'tgAngle'))};
    }
    // Use the centre of known connector locations to approximate the symbol's origin.
    const cs = many(parent, ':scope > connectors > connector > geometry');
    if (cs.length && cs.some(c => +attr(c,'x') || +attr(c,'y'))) {
      const xs = cs.map(c => number(attr(c,'x'))), ys = cs.map(c => number(attr(c,'y')));
      const x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2;
      p.x = coord(p.x + unit * (x * number(attr(tx,'m11'), 1) + y * number(attr(tx,'m21')) + number(attr(tx,'m31'))));
      p.y = coord(p.y + unit * (x * number(attr(tx,'m12')) + y * number(attr(tx,'m22'), 1) + number(attr(tx,'m32'))));
    }
    return {...p, r:Math.round(angle / 90) * 90};
  }
  function length(s, fallback) {
    const m = String(s || '').match(/^\s*([\d.]+)\s*(cm|in|mm|mil)?\s*$/i);
    if (!m || !(+m[1] > 0)) return fallback;
    return coord(+m[1] * ({cm:100/2.54, in:100, mm:100/25.4, mil:0.1})[(m[2] || 'mm').toLowerCase()]);
  }
  function fallbackDefinition(row) {
    const {moduleId, refs, title} = row;
    const ids = new Set(refs);
    const generic = /^generic_.*(?:pin_header|ic_dip)_(\d+)_/i.exec(moduleId);
    if (generic && +generic[1] <= 1200) {
      for (let i=0; i<+generic[1]; i++) ids.add('connector'+i);
    }
    const named = new Map(many(row.el, ':scope > localConnectors > localConnector')
      .map(el => [attr(el,'id'),label(attr(el,'name'),48)]));
    for (const id of named.keys()) ids.add(id);
    // Infer only numbered pins for otherwise unknown modules, never reorder named pins.
    const numbered = Array.from(refs, c => /^connector(\d+)$/.exec(c)).filter(Boolean);
    if (numbered.length === refs.size) {
      const max = Math.max(/resistor|diode|ledmoduleid|battery|capacitor|inductor/i.test(moduleId) ? 1 : 0,
        ...numbered.map(m => +m[1]));
      if (max < 1200) for (let i = 0; i <= max; i++) ids.add('connector' + i);
    }
    const connectorIds = [...ids].sort((a,b) => a.localeCompare(b, 'en', {numeric:true}));
    const pins = connectorIds.map(c => named.get(c) || c.replace(/^connector/, ''));
    if (/colorledmoduleid$/i.test(moduleId) && pins.length === 2) pins.splice(0, 2, 'Cathode', 'Anode');
    return {moduleId, name:title || moduleId, pins, connectorIds};
  }
  // Stripboard2 stores cut segments, not conductive ones. A hole (x,y) uses
  // connector(1000*y+x). 'h' cuts the segment right and 'v' the segment below it.
  function stripboard(moduleId,index,props,groups) {
    const layout = /^(\d+)\.(\d+)Stripboard(2)?ModuleID$/i.exec(moduleId);
    if (!layout) return false;
    const w = +layout[1], h = +layout[2], legacy = !layout[3];
    check(w && h && w<=1000 && w*h<=16000, '条形洞洞板尺寸超限。');
    const cuts = new Set((props.buses || '').split(/\s+/).filter(Boolean));
    const hole = (x,y) => key(index, 'connector'+(y*1000+x));
    for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
      const position = x+'.'+y;
      if (x+1<w && (legacy || cuts.size) && !cuts.has(position+'h') && !cuts.has(position)) {
        groups.join(hole(x,y),hole(x+1,y));
      }
      if (y+1<h && !legacy && !cuts.has(position+'v')) groups.join(hole(x,y),hole(x,y+1));
    }
    return true;
  }
  function fallbackBreadboard(refs) {
    const rows = new Map();
    for (const c of refs) {
      const m = /^(?:pin(\d+)([A-JW-Z])|([A-JW-Z])(\d+))$/i.exec(c);
      if (!m) continue;
      const side = (m[2] || m[3]).toUpperCase(), row = m[1] || m[4];
      // Infer only five-hole strips. Rail split points vary between board models.
      if (side > 'J') continue;
      const bus = (side < 'F' ? 'A' : 'F') + row;
      if (!rows.has(bus)) rows.set(bus, []);
      rows.get(bus).push(c);
    }
    return [...rows.values()];
  }
  function addSegment(row, segments) {
    const {el, index} = row;
    const flags = number(attr(one(el,'views > * > geometry'), 'wireFlags'));
    const v = Object.keys(views).find(v => flags & flag[v]) ||
      Object.keys(views).find(v => geometry(el, v)) || 'bb';
    const g = geometry(el, v), layer = attr(g?.parentElement, 'layer');
    const extra = one(g?.parentElement, 'wireExtras');
    segments[v].push({
      from:key(index,'connector0'), to:key(index,'connector1'),
      start:point(g, '1'), end:point(g,'2'), layer:layer.startsWith('copper0') ? 1 : 0,
      color:color(attr(extra, 'color'))
    });
  }
  // Fritzing stores a separate wire instance per straight segment and per view.
  // Collapse chains to bend points. A spanning tree reconciles equivalent nets drawn
  // differently on the three planes, including junctions with no physical part.
  function wireGraph(groups, pins, segments, warnings) {
    const edges = new Map(), nets = new Groups(), terminals = new Map();
    const pair = (a,b) => a < b ? a + '/' + b : b + '/' + a;
    let dropped = 0, branches = 0;
    function connect(a, b, v, path = [], style = {}) {
      if (a === b) return;
      const id = pair(a,b);
      let w = edges.get(id);
      if (!w) {
        if (!nets.join(a,b)) { branches++; return; }
        w = {id:'w' + (edges.size + 1), a,b,color:color(style.color),layer:0,bb:[],sch:[],pcb:[]};
        edges.set(id,w);
        check(edges.size <= 5000, '连线超过 5000 条，未载入。');
      }
      if (v === 'bb') w.color = style.color;
      if (v === 'pcb') w.layer = style.layer;
      if (v) w[v] = w.a === a ? path : [...path].reverse();
    }
    for (const [node, pin] of pins) {
      const t = groups.root(node);
      if (terminals.has(t)) connect(terminals.get(t),pin);
      else terminals.set(t, pin);
    }
    const global = new Groups();
    for (const v of ['pcb','sch','bb']) {
      const adj = new Map();
      function add(a,b,end,style) {
        if (!adj.has(a)) adj.set(a, []);
        adj.get(a).push({to:b, end, style});
      }
      for (const s of segments[v]) {
        const a = groups.root(s.from), b = groups.root(s.to);
        global.join(a,b);
        if (a === b) continue;
        add(a,b,s.end,s);
        add(b,a,s.start,s);
      }
      const seen = new Set();
      for (const from of terminals.keys()) {
        if (!adj.has(from) || seen.has(from)) continue;
        const queue = [{node:from, source:terminals.get(from), path:[]}];
        seen.add(from);
        for (let i=0; i<queue.length; i++) {
          const {node, source, path} = queue[i];
          for (const edge of adj.get(node)) {
            if (seen.has(edge.to)) continue;
            seen.add(edge.to);
            const dest = terminals.get(edge.to);
            if (dest) connect(source, dest, v, path, edge.style);
            else if (adj.get(edge.to).length === 1) dropped++;
            check(path.length < 1000, '单条连线拐点过多。');
            queue.push({node:edge.to, source:dest || source, path:dest ? [] : [...path, edge.end]});
          }
        }
      }
      for (const node of adj.keys()) if (!seen.has(node)) dropped++;
    }
    const unified = new Map();
    for (const [node,pin] of terminals) {
      const root = global.root(node), other = unified.get(root);
      if (!other) unified.set(root,pin);
      else if (nets.root(other) !== nets.root(pin)) connect(other,pin);
    }
    if (dropped) warnings.add('存在悬空线段或独立线段，未转为引脚连接。');
    if (branches) warnings.add('同一网络内的并联走线或分支已简化。');
    return [...edges.values()];
  }

  function convert(root, defs, project, warnings, physical) {
    const rows = new Map(), groups = new Groups(), pins = new Map();
    const segments = {bb:[], sch:[], pcb:[]}, ids = new Set();
    const boards = many(root, ':scope > boards > board');
    let unknown = 0, symbols = 0, holes = 0, implicit = 0, totalPins = 0, strips = 0;
    check(one(root, ':scope > instances'), '工程缺少 instances 节点。');
    for (const el of many(root, ':scope > instances > instance')) {
      const index = attr(el, 'modelIndex'), moduleId = attr(el, 'moduleIdRef');
      check(/^-?\d{1,20}$/.test(index) && moduleId && moduleId.length <= 512, '元件索引无效。');
      if (index==='0' && !one(el, ':scope > title, :scope > views > *')) {
        warnings.add('已忽略旧版工程中没有标题和视图的零号占位记录。');
        continue;
      }
      // Some official examples include duplicate empty instances for the same LED.
      if (rows.has(index)) {
        const old = rows.get(index);
        check(old.moduleId === moduleId, '两个器件共用一个 modelIndex。');
        if (one(old.el, 'views > *')) continue;
      }
      const title = label(one(el, ':scope > title')?.textContent);
      rows.set(index, {index, el, moduleId, title, refs:new Set()});
      check(rows.size <= 20000, '工程实例超过 20000 个。');
    }
    for (const row of rows.values()) {
      for (const c of many(row.el, ':scope > views > * > connectors > connector')) {
        const a = attr(c,'connectorId');
        if (!a || a.length > 256) continue;
        row.refs.add(a);
        for (const link of many(c, 'connects > connect')) {
          const target = rows.get(attr(link,'modelIndex')), b = attr(link,'connectorId');
          if (!target || !b || b.length > 256) { warnings.add('原工程含无效连接引用。'); continue; }
          target.refs.add(b);
          groups.join(key(row.index,a), key(target.index,b));
        }
      }
    }
    let boardSet = false;
    if (boards.length > 1) warnings.add('仅载入第一块板的外接矩形。');
    for (const row of rows.values()) {
      const {index, el, moduleId, refs, title} = row;
      if (moduleId === 'WireModuleID') { addSegment(row,segments); continue; }
      if (/^NoteModuleID$/i.test(moduleId)) {
        const raw = one(el, ':scope > text')?.textContent || '';
        // Extract plain text without passing rich-text markup to an HTML parser.
        const note = label(raw.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
          .replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi,' ').replace(/\s+/g,' ')
          .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&'), 200);
        let n = 1, id = title.replace(/[^a-zA-Z0-9_]/g,'') || 'Note1';
        while (ids.has(id) || Object.hasOwn(Object.prototype,id) || /^_link/.test(id)) id = 'Note' + n++;
        ids.add(id);
        const p = {type:'note', name:note || title, value:0, id, pins:[],color:'#e6aa45'};
        const font=raw.match(/font-family\s*:\s*['"]?([\w .\-\u3400-\u9fff]{1,64})/i)?.[1]?.trim()
        if(font)p.sourceFont13=font
        const g = one(el, 'views > * > geometry');
        for (const v of Object.keys(views)) p[v] = place(geometry(el,v) || g,{x:100,y:100});
        project.parts.push(p);
        check(project.parts.length <= 1000, '工程超过 1000 个器件。');
        warnings.add('注释转为纯文本，每条最多 200 字。');
        continue;
      }
      if (/Logo(?:Image|Text)?ModuleID$|^(?:Hole|Ruler|SchematicFrame|GroundPlane)ModuleID$/i.test(moduleId)) { symbols++; continue; }
      const props = properties(el), board = boards.find(b => attr(b,'moduleId') === moduleId);
      if (board || one(el, ':scope > views > pcbView[layer="board"]')) {
        if (!boardSet) {
          const g = geometry(el,'pcb');
          project.board = {
            ...(g ? point(g) : {x:90,y:60}),
            w:length(attr(board,'width') || props.width,620),
            h:length(attr(board,'height') || props.height,380)
          };
          boardSet = true;
        }
        continue;
      }
      let def = defs.get(moduleId) || window.lookupPart?.(moduleId);
      if (/Stripboard2?ModuleID$/i.test(moduleId)) {
        check(++strips <= 10, '条形洞洞板数量超限。');
        if (stripboard(moduleId,index,props,groups)) {
          warnings.add('条形洞洞板已按断点展开为连线。');
          continue;
        }
      }
      if (moduleId === 'GroundModuleID') {
        def = {moduleId, name:'接地', pins:['GND'],connectorIds:['connector0']};
      }
      const breadboard = /^breadboard$/i.test(def?.family) || /breadboard(?:-rsr03mb102-)?moduleid$/i.test(moduleId);
      const buses = def?.buses?.length ? def.buses : breadboard ? fallbackBreadboard(refs) : [];
      if (breadboard) {
        for (const bus of buses) {
          const members = bus.filter(c => refs.has(c));
          for (const c of members.slice(1)) groups.join(key(index,members[0]),key(index,c));
        }
        holes++;
        if (!def?.buses?.length) warnings.add('面包板缺少总线定义，仅推断五孔组，电源轨须人工检查。');
        continue;
      }
      if (/^ViaModuleID$/i.test(moduleId)) {
        for (const c of refs) groups.join(key(index,c),key(index,'connector0'));
        warnings.add('过孔仅保留网络连通性。');
        continue;
      }
      if (/^(?:Left|v5)?NetLabelModuleID$/i.test(moduleId) && props.label) {
        groups.join('label:'+props.label, key(index,'connector0'));
        warnings.add('相同名称的网络标签已转为直接连接。');
        continue;
      }
      if (/^(?:JustPower|PowerLabel|Power)ModuleID$/i.test(moduleId)) {
        const voltage = props.voltage || '5';
        groups.join('supply:' + voltage, key(index,'connector0'));
        if (moduleId === 'PowerModuleID') groups.join('gnd', key(index,'connector1'));
        warnings.add('同电压电源符号已合并，仅表示连通性。');
        continue;
      }
      const mapped=!defs.has(moduleId)&&typeof Revisions!=='undefined'&&Revisions.resolve(moduleId,refs)
      if(mapped){
        def=mapped
        warnings.add('已按本机映射替换旧编号 '+moduleId+' → '+mapped.moduleId+'，请核对引脚功能。')
      }
      if (!def?.pins?.length) { def = fallbackDefinition(row); unknown++; }
      const extra = [...refs].filter(c => !def.connectorIds.includes(c));
      if (extra.length) {
        def = {...def, pins:[...def.pins,...extra], connectorIds:[...def.connectorIds,...extra]};
        warnings.add('有引脚与当前元件库不符，已追加原编号。');
      }
      const p = component(def, props, title);
      if(mapped)p.sourceID13=moduleId
      if(moduleId==='1_PulsePowerSupplyModuleID'&&p.type==='battery'){
       const t=k=>scalar(props[k],0)
       p.pulse={low:t('initial voltage'),high:t('pulsed voltage'),period:t('period'),width:t('pulse width'),delay:t('delay time'),rise:t('rise time'),fall:t('fall time'),cycles:t('number of pulses')}
       warnings.add('脉冲源在直流模式仅取电源标称值。矩形脉冲响应请打开信号分析。')
      }
      const base = /^_link/.test(p.id) ? 'U' : p.id.replace(/\d+$/, '') || 'U';
      let i = 1;
      while (ids.has(p.id) || Object.hasOwn(Object.prototype,p.id) || /^_link/.test(p.id)) p.id = base + i++;
      ids.add(p.id);
      const fallback = {x:150 + (project.parts.length % 6) * 100, y:120 + Math.floor(project.parts.length / 6)*80};
      for (const v of Object.keys(views)) p[v] = place(geometry(el, v),fallback);
      p.connectorIds.forEach((c,i) => pins.set(key(index,c),key(p.id,i)));
      if (buses.length) {
        implicit++;
        // conductive() models internal buses without drawing phantom copper traces.
        p.buses = buses;
      }
      if (p.type === 'ground') groups.join('gnd',key(index,p.connectorIds[0]));
      project.parts.push(p);
      totalPins += p.pins.length;
      check(project.parts.length <= 1000 && totalPins <= 16000, '工程超过 1000 个器件或 16000 个引脚。');
    }
    if (holes) warnings.add(holes + ' 块面包板已按孔组展开为连线。');
    if (unknown) warnings.add(unknown + ' 个器件缺少定义，已按可见引脚推断。');
    if (implicit) warnings.add(implicit + ' 个元件包含内部总线。');
    if (symbols) warnings.add(symbols + ' 个图标、机械孔、铺铜或辅助对象未导入。');
    if (one(root, 'wireExtras > bezier')) warnings.add('贝塞尔曲线段简化为直线。');
    project.wires = wireGraph(groups, pins, segments, warnings);
    let i = 1;
    for (const w of project.wires) {
      while (ids.has('w'+i)) i++;
      w.id = 'w'+i++;
    }
    if(physical)return FzSeat39.prepare(project,rows,pins,segments.bb);
  }
  async function inspect(file) {
    const files = await unpack(file), sketches = files.filter(f => /\.fz$/i.test(f.name));
    check(sketches.length === 1, '请选择包含单一 .fz 的工程。');
    const root = xml(sketches[0].text);
    const sourceVersion=attr(root.documentElement||root,'fritzingVersion')||'未声明'
    let exposed=files.riskCount||0
    for(const el of many(root,'[path]')){
      if(/^(?:[a-z]:|[/\\])|(?:^|[/\\])(?:users|home|\.\.)[/\\]/i.test(attr(el,'path')))exposed++
    }
    return {files,root,exposed,sourceVersion}
  }
  async function read(file,options={}) {
    const {files,root,exposed,sourceVersion}=await inspect(file)
    const warnings=new Set(),defs=new Map()
    const sketches=files.filter(f=>/\.fz$/i.test(f.name))
    if(exposed)warnings.add('原件包含 '+exposed+' 个疑似本机路径或私有目录。分享前请使用无原件副本。')
    for (const f of files.filter(f => /\.fzp$/i.test(f.name))) {
      try {
        const d = definition(xml(f.text));
        if (d.moduleId) defs.set(d.moduleId,d);
      } catch { warnings.add('部分附带元件定义无法使用。'); }
    }
    const programs = files.filter(f => /\.(?:ino|pde|bas|cpp)$/i.test(f.name));
    if (programs[0]?.legacy) warnings.add('程序不是 UTF-8，已按 Windows-1252 转码。');
    if (programs.length > 1) warnings.add('仅载入第一份程序。');
    if (!programs.length && one(root, 'programs > program')) warnings.add('未读取工程包外的程序文件。');
    const project = {
      name:label(attr(root, 'tgName') || (file.name || sketches[0].name).replace(/\.fzz?$/i,'')) || 'Fritzing',
      version:1, parts:[], wires:[], breadboard:false, board:{x:90,y:60,w:620,h:380}, code:programs[0]?.text || ''
    };
    const assembly=convert(root,defs,project,warnings,options.physical);
    warnings.add('图形、封装及板框为近似转换，请核对引脚和布线后再使用。');
    project.sourceInfo={format:'Fritzing',version:label(sourceVersion,48),pathAlerts:exposed}
    if(assembly?.project)assembly.project.sourceInfo=structuredClone(project.sourceInfo);
    return {project,warnings:[...warnings],assembly};
  }
  const escape = value => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'')
    .replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
  const n = x => Math.round(number(x) * 1e5) / 1e5;
  const pos = p => `x="${n(p.x / unit)}" y="${n(p.y / unit)}"`;
  const header = '<?xml version="1.0" encoding="UTF-8"?>\n';
  const layers = {bb:'breadboard', sch:'schematic', pcb:'copper1'};
  const wireLayer = {bb:'breadboardWire', sch:'schematicTrace', pcb:'copper1trace'};
  const entries = (obj, fn) => Object.entries(obj).map(([k,v]) => fn(k,v)).join('');
  const connector = i => 'connector' + i;
  const hashes = s => crc32(utf8.encode(s)).toString(16).padStart(8,'0');
  function packagePart(part, index, positions, files) {
    const p = {id:label(part.id), name:label(part.name), type:Object.hasOwn(config,part.type) ? part.type : 'custom',
      color:color(part.color), value:number(part.value), pins:part.pins.map(t => label(t,48))};
    const offsets = {}, dims = {}, location = {};
    // Bake the orientation into the part SVG. Every wire terminates on the same point
    // that pinPositions supplied, including asymmetrical or rotated components.
    for (const v of Object.keys(views)) {
      const origin = part[v];
      const pins = p.pins.map((_,i) => {
        const xy = positions[v][key(part.id,i)];
        return {x:n(xy.x - origin.x),y:n(xy.y - origin.y)};
      });
      const min = v === 'sch' ? 33 : v === 'bb' ? 11 : 5;
      const dx = Math.max(min,...pins.map(t => Math.abs(t.x) + 5));
      const dy = Math.max(min,...pins.map(t => Math.abs(t.y) + 5));
      dims[v] = {dx,dy,w:dx*2,h:dy*2,r:n(origin.r)};
      location[v] = {x:origin.x-dx,y:origin.y-dy};
      offsets[v] = pins.map(({x,y}) => ({x:n(x+dx),y:n(y+dy)}));
    }
    const fingerprint = JSON.stringify({p, offsets, dims,tap:part.tap,pulse:part.pulse});
    const moduleId = 'tg_' + hashes(fingerprint) + '_' + hashes([...fingerprint].reverse().join(''));
    const file = 'part.' + moduleId + '.fzp';
    const images = {icon:'icon',bb:'breadboard',sch:'schematic',pcb:'pcb'};
    const paths = {};
    const drawing = (v, body) => {
      const {w,h} = dims[v === 'icon' ? 'bb' : v];
      paths[v] = images[v] + '/' + moduleId + '_' + images[v] + '.svg';
      files['svg.' + paths[v].replace('/', '.')] = header +
        `<svg xmlns="http://www.w3.org/2000/svg" version="1.2" width="${n(w/100)}in" height="${n(h/100)}in" viewBox="0 0 ${w} ${h}">${body}</svg>`;
    };
    for (const v of Object.keys(views)) {
      const {dx,dy,w,h,r} = dims[v];
      const pads = offsets[v].map(({x,y},i) =>
        `<circle id="connector${i}pin" cx="${x}" cy="${y}" r="2.35" stroke-width="1.4" stroke="${v==='sch'?'#344554':'#e6b654'}" fill="${v==='pcb'?'none':'#fff'}"/>`).join('');
      if (v === 'pcb') {
        drawing(v,`<g id="silkscreen"><rect x="1" y="1" width="${w-2}" height="${h-2}" fill="none" stroke="#ffffff" stroke-width="0.8"/></g><g id="copper1"><g id="copper0">${pads}</g></g>`);
      } else {
        const bg = v === 'bb' ? p.color : '#ffffff';
        const basic = `<rect x="2" y="2" rx="4" width="${w-4}" height="${h-4}" fill="${bg}" stroke="#344554" stroke-width="1"/><text x="${dx}" y="${dy+2}" text-anchor="middle" font-family="Droid Sans" font-size="6" fill="${v==='bb'?'#ffffff':'#344554'}">${escape(p.id)}</text>`;
        const body = v === 'sch' && typeof window.symbolArt === 'function' && p.type !== 'custom'
          ? `<g transform="translate(${dx},${dy}) rotate(${r})">${window.symbolArt(p)}</g>` : basic;
        drawing(v,`<g id="${layers[v]}">${body}${pads}</g>`);
        if (v === 'bb') drawing('icon',`<g id="icon">${body}</g>`);
      }
    }
    const xmlViews = entries(images, v => {
      const tag = views[v] || 'iconView';
      const list = v === 'pcb' ? ['copper0','copper1','silkscreen'] : [layers[v] || 'icon'];
      return `<${tag}><layers image="${paths[v]}">${list.map(id=>`<layer layerId="${id}"/>`).join('')}</layers></${tag}>`;
    });
    const connectors = p.pins.map((pin,i) => {
      const map = entries(views,(v,tag) => {
        const ids = v==='pcb' ? ['copper0','copper1'] : [layers[v]];
        return `<${tag}>${ids.map(id=>`<p layer="${id}" svgId="connector${i}pin"/>`).join('')}</${tag}>`;
      });
      return `<connector id="connector${i}" type="male" name="${escape(pin)}"><description>${escape(pin)}</description><views>${map}</views></connector>`;
    }).join('');
    const pulse=part.pulse
    const waveform=pulse?'<property name="tg pulse">'+escape([pulse.low,pulse.high,pulse.delay,pulse.rise,pulse.fall,pulse.width,pulse.period,pulse.cycles].join(','))+'</property>':''
    const props = waveform+`<property name="knob status">${(part.tap??.5)*100}%</property><property name="tg type">${p.type}</property><property name="tg value">${p.value}</property><property name="tg color">${p.color}</property>`;
    const buses = (part.buses || []).map((bus,i) => {
      const ids = bus.map(id => part.connectorIds?.indexOf(id) ?? -1).filter(j => j>=0 && j<p.pins.length);
      return ids.length < 2 ? '' : `<bus id="bus${i}">${ids.map(j=>`<nodeMember connectorId="connector${j}"/>`).join('')}</bus>`;
    }).join('');
    files[file] = header + `<module moduleId="${moduleId}" fritzingVersion="1.0.0"><version>1</version><title>${escape(p.name)}</title><label>${config[p.type][0]}</label><author>TraceGarden</author><description>Approximate exchange geometry. Not a verified footprint.</description><properties><property name="family">TraceGarden</property><property name="variant">${moduleId}</property>${props}</properties><views>${xmlViews}</views><connectors>${connectors}</connectors>${buses ? '<buses>'+buses+'</buses>' : ''}</module>`;
    return {part:p,index,moduleId,location,offsets,dims,links:new Map()};
  }

  function associate(left, i, right, j, copper) {
    if (!left.links.has(i)) left.links.set(i, []);
    left.links.get(i).push({target:right,pin:j,copper});
  }
  function link(a,i,b,j,copper) {
    associate(a,i,b,j,copper);
    associate(b,j,a,i,copper);
  }
  function layerFor(item,v,copper) {
    if (v === 'pcb') return (copper ? 'copper0' : 'copper1') + (item.part ? '' : 'trace');
    return (item.part ? layers : wireLayer)[v];
  }
  function contacts(item,v) {
    let result = '';
    for (const [i, links] of item.links) {
      const c = links.map(({target,pin,copper}) =>
        `<connect connectorId="${connector(pin)}" modelIndex="${target.index}" layer="${layerFor(target,v,copper)}"/>`).join('');
      const relative = item.part ? item.offsets[v][i] : {x:0,y:0};
      result += `<connector connectorId="${connector(i)}" layer="${layerFor(item,v,item.copper || links[0].copper)}"><geometry ${pos(relative)}/><connects>${c}</connects></connector>`;
    }
    return result ? '<connectors>' + result + '</connectors>' : '';
  }
  function partXml(item) {
    const {moduleId,index,part:p} = item;
    const planes = entries(views,(v,tag) => {
      const {dx,dy,r} = item.dims[v];
      return `<${tag} layer="${layers[v]}"><geometry z="${v==='pcb'?8:2}" ${pos(item.location[v])} tgX="${dx}" tgY="${dy}" tgAngle="${r}"/>${contacts(item,v)}</${tag}>`;
    });
    return `<instance moduleIdRef="${moduleId}" modelIndex="${index}" path="${moduleId}.fzp"><property name="tg value" value="${p.value}"/><property name="tg color" value="${p.color}"/><title>${escape(p.id)}</title><views>${planes}</views></instance>`;
  }
  function segmentXml(item) {
    const {index, v, a, b, copper, shade} = item;
    const planes = entries(views,(plane,tag) => {
      const layer = layerFor(item,plane,copper);
      const z = {bb:3.5,sch:5.5,pcb:copper?6.5:9.5}[plane];
      return `<${tag} layer="${layer}"><geometry z="${z}" ${pos(a)} x1="0" y1="0" x2="${n((b.x-a.x)/unit)}" y2="${n((b.y-a.y)/unit)}" wireFlags="${flag[v]}"/><wireExtras mils="${plane==='sch'?10:16}" color="${shade}" opacity="1" banded="0"/>${contacts(item,plane)}</${tag}>`;
    });
    return `<instance moduleIdRef="WireModuleID" modelIndex="${index}" path="wire.fzp"><title>Wire${index}</title><views>${planes}</views></instance>`;
  }
  function noteXml(p,index) {
    const planes = entries(views,(v,tag) => `<${tag} layer="${tag.replace('View','Note')}"><geometry z="10" ${pos(p[v])} width="125" height="68"/></${tag}>`);
    const text = '<p>' + escape(label(p.name,200)) + '</p>';
    return `<instance moduleIdRef="NoteModuleID" modelIndex="${index}" path="note.fzp"><title>${escape(p.id)}</title><text>${escape(text)}</text><views>${planes}</views></instance>`;
  }
  async function write(project) {
    const files = Object.create(null), parts = new Map(), segments = [], positions = {};
    const board = project.board, width = n(board.w*0.254), height = n(board.h*0.254);
    const boardModule = 'TwoLayerRectanglePCBModuleID';
    check(typeof window.pinPositions === 'function', '缺少引脚定位模块。');
    for (const v of Object.keys(views)) positions[v] = window.pinPositions(project,v);
    let index = 1, notes = '';
    for (const p of project.parts) {
      if (p.type === 'note') notes += noteXml(p,++index);
      else parts.set(p.id,packagePart(p,++index,positions,files));
    }
    // Per-part buses travel in the FZP. Only breadboard holes require explicit links.
    const withoutBuses = {...project,parts:project.parts.map(p=>({...p,buses:undefined}))};
    const network = typeof window.conductive === 'function' ? window.conductive(withoutBuses) : project;
    const pairs = new Set();
    for (const w of network.wires) {
      const pair = [w.a,w.b].sort().join('/');
      if (w.implicit && pairs.has(pair)) continue;
      pairs.add(pair);
      const [start,i] = w.a.split(':'), [end,j] = w.b.split(':');
      const src = parts.get(start), dst = parts.get(end);
      check(src && dst && positions.bb[w.a] && positions.bb[w.b], '发现没有对应引脚的连线。');
      const copper = w.layer === 1 ? 1 : 0;
      for (const v of Object.keys(views)) {
        const path = [positions[v][w.a], ...(w[v] || []), positions[v][w.b]];
        let prev = src, pin = +i;
        for (let k=1; k<path.length; k++) {
          const segment = {index:++index, v, copper, a:path[k-1], b:path[k], shade:color(w.color),links:new Map()};
          segments.push(segment);
          check(segments.length <= 8500, 'Fritzing 交换包的线段过多，请分拆工程。');
          link(prev, pin, segment, 0, copper);
          prev = segment; pin = 1;
        }
        link(prev,pin,dst,+j,copper);
      }
    }
    const planes = entries(views,(_,tag) => `<view name="${tag}" backgroundColor="#ffffff" gridSize="0.1in" showGrid="1" alignToGrid="1" viewFromBelow="0"/>`);
    const boardXml = `<instance moduleIdRef="${boardModule}" modelIndex="1"><property name="layers" value="2"/><property name="width" value="${width}"/><property name="height" value="${height}"/><title>PCB1</title><views><pcbView layer="board"><geometry z="1.5" ${pos(board)}/></pcbView></views></instance>`;
    const code = project.code ? '<programs><program language="Arduino">sketch.ino</program></programs>' : '';
    files['sketch.fz'] = header + `<module fritzingVersion="1.0.0" tgName="${escape(label(project.name))}"><boards><board moduleId="${boardModule}" title="PCB" instance="PCB1" width="${width}mm" height="${height}mm"/></boards>${code}<views>${planes}</views><instances>${boardXml}${notes}${[...parts.values()].map(partXml).join('')}${segments.map(segmentXml).join('')}</instances></module>`;
    check(utf8.encode(files['sketch.fz']).length <= 20 * MiB, 'Fritzing XML 超过 20 MiB。');
    if (project.code) files['sketch.ino'] = String(project.code);
    return zip(files);
  }
  function writePart(p) {
    check(p && p.pins?.length && p.type !== 'note', '请先选择带有引脚的元件。');
    const files = Object.create(null), positions = {};
    const item = {id:'U1',...p};
    for (const v of Object.keys(views)) item[v] ||= {x:0,y:0,r:0};
    for (const v of Object.keys(views)) positions[v] = window.pinPositions({parts:[item]},v);
    packagePart(item, 1, positions, files);
    return zip(files);
  }
  window.Fritzing = {films:f=>unpack(f,true),inspect,classify,read, part, bin, write, writePart, zip};
})();
