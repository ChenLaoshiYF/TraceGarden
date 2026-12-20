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

  async function write(project, positions) {
    const { board: b, parts, wires } = project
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
    let elements = 0
    for (const part of parts) {
      if (part.type === 'note') continue
      if (!part.id || ids.has(part.id)) throw Error('元件编号缺失或重复。')
      ids.add(part.id)
      const center = point(part.pcb)
      const angle = part.pcb.r ?? 0
      if (!Number.isFinite(angle)) throw Error('元件旋转角度无效。')
      placement.push([
        csv(part.id), csv(part.type), csv(part.name), csv(part.value),
        fixed(center.x), fixed(center.y), ((angle % 360) + 360) % 360, 'Top'
      ].join(','))
      for (let i = 0; i < part.pins.length; ++i) {
        if (++elements > 60000) throw Error('焊盘和线段总数超出 60000。')
        const key = part.id + ':' + i
        const pad = point(positions[key])
        const code = xy(pad)
        if (holes.has(code)) throw Error('焊盘中心重合，请先调整元件布局。')
        ref.set(key, code)
        holes.set(code, pad)
      }
    }
    const traces = [[], []]
    for (const wire of wires) {
      if (wire.implicit) throw Error('面包板隐式连接还没有实际走线，请先显式布线。')
      const layer = wire.layer ?? 0
      if (layer !== 0 && layer !== 1) throw Error('这版仅支持顶层和底层铜线。')
      const start = ref.get(wire.a), end = ref.get(wire.b)
      if (!start || !end) throw Error('请先修复导线两端的焊盘。')
      const bends = wire.pcb ?? []
      if (!Array.isArray(bends)) throw Error('导线折点格式无效。')
      elements += bends.length + 1
      if (elements > 60000) throw Error('焊盘和线段总数超出 60000。')
      let previous = start
      traces[layer].push(start + 'D02*')
      for (let i = 0; i <= bends.length; ++i) {
        const next = i === bends.length ? end : xy(point(bends[i]))
        if (next !== previous) traces[layer].push(next + 'D01*')
        previous = next
      }
    }

    const pads = [...holes.keys()].map(code => code + 'D03*')
    function copper(layer) {
      return lines([
        ...header(layer === 0 ? 'Copper,L1,Top,Signal' : 'Copper,L2,Bot,Signal'),
        '%ADD10C,' + fixed(6.8 * MM) + '*%', '%ADD11C,' + fixed(1.4 * MM) + '*%',
        'D10*', ...pads, 'G01*', 'D11*', ...traces[layer], 'M02*'
      ])
    }
    const width = b.w * MM, height = b.h * MM
    const outline = lines([
      ...header('Profile,NP'), '%ADD10C,0.100000*%', 'G01*', 'D10*',
      'X0Y0D02*', xy({ x: width, y: 0 }) + 'D01*',
      xy({ x: width, y: height }) + 'D01*', xy({ x: 0, y: height }) + 'D01*',
      'X0Y0D01*', 'M02*'
    ])
    for (const pad of holes.values()) rows.push('X' + fixed(pad.x) + 'Y' + fixed(pad.y))
    const drill = lines([
      'M48', ';TraceGarden geometry preview only - DO NOT FABRICATE',
      'METRIC', 'T01C0.800', 'G90', '%', 'G05', 'T01', ...rows, 'T00', 'M30'
    ])
    const notes = lines([
      '迹光 TraceGarden · PCB 几何预览草稿',
      '仅供检查布局和两层走线，不可用于生产、贴片或下单。',
      '',
      '矩形板框 ' + fixed(width) + ' × ' + fixed(height) + ' mm，' +
        ids.size + ' 个元件，' + holes.size + ' 个通孔，' + wires.length + ' 条连线。',
      '所有文件以板框左下角为原点，单位 mm，沿右、上方向为正。俯视两层，底层未镜像。',
      'preview.GTL / preview.GBL 为顶层和底层铜，preview.GKO 为板框中心线。Gerber 采用 4.6 格式，省略前导零。',
      'preview.DRL 为 Excellon 公制钻孔，小数点坐标。所有引脚均按直径 0.8 mm 的通孔、1.7272 mm 的圆焊盘绘制。',
      '走线宽度固定为 0.3556 mm，按编辑器中已有折点连接，无折点时直接连接。',
      'placement.csv 使用元件插入点及编辑器顺时针角度。元件均从顶面放置，坐标不代表实际贴片吸取中心。',
      '',
      '此草稿未校验真实封装、引脚孔径、工艺公差或板厂设计规则，不包含阻焊、钢网、丝印、铺铜或铣槽。',
      '如需打样，请在专业 PCB 软件中按器件数据手册核对封装并做完整的设计规则与连通性检查。'
    ])
    return window.Fritzing.zip({
      'README.txt': notes, 'preview.GTL': copper(0), 'preview.GBL': copper(1),
      'preview.GKO': outline, 'preview.DRL': drill, 'placement.csv': '\ufeff' + lines(placement)
    })
  }

  window.Fab = Object.freeze({ write })
})();
