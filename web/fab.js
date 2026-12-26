// Two-layer Gerber / Excellon geometry for reviewing the editor's abstract PCB.
;(() => {
  'use strict'

  const MM = 0.254
  const fixed = value => (Math.round(value * 1e6) / 1e6).toFixed(6)
  const xy = ({ x, y }) => 'X' + Math.round(x * 1e6) + 'Y' + Math.round(y * 1e6)
  const lines = values => values.join('\r\n') + '\r\n'
  const csv = value => {
    let text = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ')
    if (/^\s*[=+@\-]/.test(text)) text = "'" + text
    return '"' + text.replace(/"/g, '""') + '"'
  }
  const header = role => [
    'G04 TraceGarden geometry preview only - DO NOT FABRICATE*',
    '%FSLAX46Y46*%', '%MOMM*%', '%TF.FileFunction,' + role + '*%',
    '%TF.FilePolarity,Positive*%', '%LPD*%'
  ]

  async function write(project, positions, tht = false) {
    if (project.eda) throw Error('不支持自定义封装。')
    // Explicit preset. Never infer a part's physical footprint from its display name.
    const footprints = new Map([
      ['resistor', ['Axial',10.16]], ['led', ['LED A/K',2.54]],
      ['battery', ['Power + / -',5.08]], ['ground', ['GND test point',0]]
    ])
    const drillSize = tht ? '1.000' : '0.800'
    const { board: b, parts, wires } = project
    const shape=b?.profile36?Profile36.test(b):null
    if(shape)Profile36.validateBoard(b)
    if (!b || ![b.x, b.y, b.w, b.h].every(Number.isFinite) || b.w <= 0 || b.h <= 0 ||
        Math.max(b.w, b.h) * MM >= 10000 || Math.min(b.w, b.h) * MM < 0.001) {
      throw Error('请检查板框尺寸。')
    }
    // All layers share the lower-left origin and are viewed from above.
    function point(p) {
      if (!Number.isFinite(p?.x) || !Number.isFinite(p?.y)) throw Error('缺少有效的 PCB 坐标。')
      const x = (p.x - b.x) * MM
      const y = (b.h - (p.y - b.y)) * MM
      if (x < 0 || y < 0 || x > b.w * MM || y > b.h * MM) throw Error('存在板框之外的坐标，请调整后再导出。')
      return { x, y }
    }
    const ref = new Map(), holes = new Map(), rows = []
    const placement = ['Reference,Type,Name,Value,X_mm,Y_mm,Rotation_CW_deg,Side']
    const ids = new Set()
    const cells = new Map()
    function checkPad(key, pad, radius=3.4*MM) {
      const size = 2.1
      const x = Math.floor(pad.x / size), y = Math.floor(pad.y / size)
      for (let i=x-1; i<=x+1; i++) for (let j=y-1; j<=y+1; j++) {
        for (const other of cells.get(i+','+j) || []) {
          const gap = Math.hypot(other.x-pad.x, other.y-pad.y) - (radius+other.radius)
          if (gap < 0) throw Error(key+' 与 '+other.key+' 焊盘重叠。')
          if (gap < 0.20 - 1e-9) throw Error(key+' 与 '+other.key+' 阻焊桥小于 0.10 mm。')
        }
      }
      const cell = x+','+y
      if (!cells.has(cell)) cells.set(cell, [])
      cells.get(cell).push({...pad,key,radius})
    }
    let elements = 0
    for (const part of parts) {
      if (part.type === 'note') continue
      if (!part.id || ids.has(part.id)) throw Error('元件编号缺失或重复。')
      if (!part.pins?.length) throw Error('元件缺少引脚。')
      ids.add(part.id)
      if (tht) {
        const spec = part.via10===true&&part.type==='junction'?['Plated transition',0]:footprints.get(part.type)
        if (!spec || part.pins.length !== (spec[1] ? 2 : 1)) throw Error(part.id+' 不在通孔工艺表内。')
        if (spec[1]) {
          const a = point(positions[part.id+':0']), b = point(positions[part.id+':1'])
          if (Math.abs(Math.hypot(a.x-b.x,a.y-b.y)-spec[1]) > 0.001)
            throw Error(part.id+' 引脚间距与 '+spec[1]+' mm 工艺不符。')
        }
      }
      const center = point(part.datum12 ? Datum.origin(part) : part.pcb)
      const angle = part.pcb.r ?? 0
      if (!Number.isFinite(angle)) throw Error('元件旋转角度无效。')
      if(!part.via10)placement.push([
        csv(part.id), csv(part.type), csv(part.name), csv(part.value),
        fixed(center.x), fixed(center.y), ((angle % 360) + 360) % 360, 'Top'
      ].join(','))
      for (let i = 0; i < part.pins.length; ++i) {
        if (++elements > 60000) throw Error('焊盘和线段总数超出 60000。')
        const key = part.id + ':' + i
        const pad = point(positions[key])
        if(shape&&!shape.segment(positions[key]))throw Error(key+' 焊盘与板边或铣槽冲突。')
        const code = xy(pad)
        if (holes.has(code)) throw Error('焊盘中心重合，请先调整元件布局。')
        const margin = Math.min(pad.x, pad.y, b.w * MM - pad.x, b.h * MM - pad.y)
        if (margin < 3.4 * MM + 0.25) throw Error(key + ' 焊盘到板边不足 0.25 mm。')
        checkPad(key, pad)
        ref.set(key, code)
        holes.set(code, pad)
      }
    }
    if (!holes.size) throw Error('没有焊盘。')
    const traces = [[], []]
    const vias = new Map()
    const viaTable = ['Hole,Wire,From,To,X_mm,Y_mm,Drill_mm,Land_mm']
    const viaSize = 3.2*MM
    const viaDrill = '0.400'
    if(wires.some(w=>w.pcb?.some(p=>p.via38))){
      if(!window.Engine?.available)throw Error('换层板导出需先载入 Rust 检查内核。')
      const faults=window.Engine.check(project,positions)
      if(faults.length)throw Error('换层板未通过检查。'+faults[0].message)
    }
    const wireIds = new Set()
    for (const wire of wires) {
      if (!wire.id || wireIds.has(wire.id)) throw Error('线号缺失或重复。')
      wireIds.add(wire.id)
      if (wire.implicit) throw Error('面包板隐式连接还没有实际走线，请先显式布线。')
      if (wire.unrouted) throw Error('存在未布线的飞线。')
      let layer = wire.layer ?? 0
      if (layer !== 0 && layer !== 1) throw Error('这版仅支持顶层和底层铜线。')
      const start = ref.get(wire.a), end = ref.get(wire.b)
      if (!start || !end) throw Error('请先修复导线两端的焊盘。')
      if (start === end) throw Error('焊盘不能自连。')
      const bends = wire.pcb ?? []
      if (!Array.isArray(bends)) throw Error('导线折点格式无效。')
      elements += bends.length + 1
      if (elements > 60000) throw Error('焊盘和线段总数超出 60000。')
      if(shape){
        const path=[positions[wire.a],...bends,positions[wire.b]]
        for(let i=1;i<path.length;i++)if(!shape.segment(path[i-1],path[i]))throw Error(wire.id+' 走线与板边或铣槽冲突。')
      }
      let previous = start
      traces[layer].push(start + 'D02*')
      for (let i = 0; i <= bends.length; ++i) {
        let next = end
        if (i < bends.length) {
          const p = point(bends[i])
          if (Math.min(p.x, p.y, b.w*MM-p.x, b.h*MM-p.y) < 0.7*MM + 0.25)
            throw Error(wire.id+' 走线到板边不足 0.25 mm。')
          next = xy(p)
        }
        if (next !== previous) traces[layer].push(next + 'D01*')
        if (i<bends.length && bends[i].via38) {
          if (next===previous||i+1===bends.length&&next===end||holes.has(next)||vias.has(next)) throw Error(wire.id+' 换层点不能与孔或前一个折点重合。')
          const pad=point(bends[i])
          const key='~VIA'+(vias.size+1)
          checkPad(key,pad,viaSize/2)
          vias.set(next,{...pad,key})
          viaTable.push([key,csv(wire.id),csv(wire.a),csv(wire.b),fixed(pad.x),fixed(pad.y),viaDrill,fixed(viaSize)].join(','))
          layer=1-layer
          traces[layer].push(next+'D02*')
        }
        previous = next
      }
    }

    const pads = [...holes.keys()].map(code => code + 'D03*')
    const viaLand=[...vias.keys()].map(code=>code+'D03*')
    function copper(layer) {
      return lines([
        ...header(layer === 0 ? 'Copper,L1,Top,Signal' : 'Copper,L2,Bot,Signal'),
        '%ADD10C,' + fixed(6.8 * MM) + '*%', '%ADD11C,' + fixed(1.4 * MM) + '*%',
        ...(vias.size?['%ADD12C,'+fixed(viaSize)+'*%']:[]),
        'D10*', ...pads, ...(vias.size?['D12*',...viaLand]:[]), 'G01*', 'D11*', ...traces[layer], 'M02*'
      ])
    }
    function mask(side) {
      const attrs = header('Soldermask,' + side).map(s => s.replace('Polarity,Positive','Polarity,Negative'))
      return lines([...attrs, '%ADD10C,' + fixed(6.8 * MM + 0.10) + '*%', ...(vias.size?['%ADD12C,'+fixed(viaSize+.10)+'*%']:[]),
        'D10*', ...pads, ...(vias.size?['D12*',...viaLand]:[]), 'M02*'])
    }
    const width = b.w * MM, height = b.h * MM
    const outline = lines([
      ...header('Profile,NP'), '%ADD10C,0.100000*%', 'G01*', 'D10*',
      ...(shape?b.profile36.flatMap(loop=>[...loop,loop[0]].map(([x,y],i)=>xy({x,y:height-y})+(i?'D01*':'D02*'))):[
        'X0Y0D02*', xy({ x: width, y: 0 }) + 'D01*',
        xy({ x: width, y: height }) + 'D01*', xy({ x: 0, y: height }) + 'D01*',
        'X0Y0D01*']), 'M02*'
    ])
    for (const pad of holes.values()) rows.push('X' + fixed(pad.x) + 'Y' + fixed(pad.y))
    const drill = lines([
      'M48', ';TraceGarden geometry preview only - DO NOT FABRICATE',
      'METRIC', 'T01C'+drillSize, ...(vias.size?['T02C'+viaDrill]:[]), 'G90', '%', 'G05', 'T01', ...rows,
      ...(vias.size?['T02',...[...vias.values()].map(p=>'X'+fixed(p.x)+'Y'+fixed(p.y))]:[]), 'T00', 'M30'
    ])
    const notes = lines([
      tht ? 'TraceGarden · 双层通孔工程 CAM 复核包' : '迹光 TraceGarden · PCB 几何预览草稿',
      tht ? '轴向电阻 10.16 mm，LED 2.54 mm（0 为阳极），电源 5.08 mm（0 为正），地为测试孔。请核对实物与板厂能力后再决定是否投产。' : '仅供检查布局和两层走线，不可用于生产、贴片或下单。',
      '',
      '矩形板框 ' + fixed(width) + ' × ' + fixed(height) + ' mm，' +
        ids.size + ' 个元件，' + holes.size + ' 个通孔，' + wires.length + ' 条连线。',
      '所有文件以板框左下角为原点，单位 mm，沿右、上方向为正。俯视两层，底层未镜像。',
      'preview.GTL / preview.GBL 为顶层和底层铜，preview.GKO 为板框中心线。Gerber 采用 4.6 格式，省略前导零。',
      'preview.DRL 为 Excellon 公制钻孔，小数点坐标。所有引脚均按直径 ' + drillSize + ' mm 的通孔、1.7272 mm 的圆焊盘绘制。',
      '走线宽度固定为 0.3556 mm，按编辑器中已有折点连接，无折点时直接连接。',
      'placement.csv 使用已校正的封装原点或默认插入点及编辑器顺时针角度。元件均从顶面放置，坐标不代表实际贴片吸取中心。',
      '',
      'GTS / GBS 为双面阻焊开窗，单边扩展 0.05 mm。holes.csv 列出钻孔与引脚。未校验真实封装、引脚孔径、工艺公差或板厂设计规则，不包含钢网、丝印、铺铜或铣槽。',
      '如需打样，请在专业 PCB 软件中按器件数据手册核对封装并做完整的设计规则与连通性检查。'
    ])
    const drillMap = ['Pin,X_mm,Y_mm,Diameter_mm']
    for (const [key,code] of ref) {
      const p = holes.get(code)
      drillMap.push([csv(key),fixed(p.x),fixed(p.y),drillSize].join(','))
    }
    for(const p of vias.values())drillMap.push([csv(p.key),fixed(p.x),fixed(p.y),viaDrill].join(','))
    const files = {
      'holes.csv': lines(drillMap),
      'preview.GTS': mask('Top'), 'preview.GBS': mask('Bot'),
      'README.txt': notes, 'preview.GTL': copper(0), 'preview.GBL': copper(1),
      'preview.GKO': outline, 'preview.DRL': drill, 'placement.csv': '\ufeff' + lines(placement)
    }
    if(vias.size){
      files['via-map.csv']=lines(viaTable)
      files['README.txt']+=lines(['自动换层镀通孔 '+vias.size+' 个，钻刀 T02 Ø '+viaDrill+' mm，焊盘 Ø '+fixed(viaSize)+' mm。核对孔壁金属化及最小环宽。'])
    }
    if (b.cap11 || parts.some(t=>t.room11)) {
      const {issues,missing} = Room.run(project,positions)
      if (issues.length) throw Error(issues[0].message)
      if (missing) files['README.txt'] += lines(['限高区域内仍有 '+missing+' 个插入点未定义高度。'])
    }
    if (b.mount11) {
      const conflicts = Fixture.check(project,positions)
      if (conflicts.length) throw Error(conflicts[0].message)
      const drills = Fixture.holes(b)
      const locations = drills.map(t=>[t.id,fixed(t.x),fixed(height-t.y),fixed(2*t.r)])
      const npth = lines(['M48',';NON_PLATED','METRIC','T01C'+fixed(b.mount11.bore),'G90','%','G05','T01',
        ...locations.map(([,x,y])=>'X'+x+'Y'+y),'T00','M30'])
      files['preview-NPTH.DRL'] = npth
      files['mounting.csv'] = lines(['Hole,X_mm,Y_mm,Diameter_mm',...locations.map(row=>row.join(','))])
      files['README.txt'] += lines(['安装孔 '+locations.length+' 个，另见 '+(tht?'board':'preview')+'-NPTH.DRL 非金属化钻孔及 mounting.csv。螺柱外径 '+fixed(b.mount11.boss)+' mm。'])
      if (tht) {
        files['board-NPTH.DRL'] = npth
        delete files['preview-NPTH.DRL']
      }
    }
    if (tht) {
      files['footprints.csv'] = lines(['Reference,Footprint,Pitch_mm',...parts.filter(p=>p.type!=='note')
        .map(p=>[csv(p.id),...(p.via10?['Plated transition',0]:footprints.get(p.type))].join(','))])
      for (const key of Object.keys(files)) if (key.startsWith('preview.')) {
        files[key.replace('preview.', 'board.')] = files[key].replace('geometry preview only - DO NOT FABRICATE','THT - verify before fabrication')
        delete files[key]
      }
    }
    return window.Fritzing.zip(files)
  }

  window.Fab = Object.freeze({ write })
})();
