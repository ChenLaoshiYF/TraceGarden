import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { crc32 } from 'node:zlib'

const window = {}
for (const file of ['compat', 'fab']) {
  const code = readFileSync(new URL('../web/' + file + '.js', import.meta.url), 'utf8')
  runInNewContext(code, { window, Blob, TextEncoder, TextDecoder })
}

// Read local headers independently of the editor's ZIP reader.
async function unpack(blob) {
  assert.equal(blob.type, 'application/zip')
  const bytes = Buffer.from(await blob.arrayBuffer()), files = {}
  let i = 0
  while (bytes.readUInt32LE(i) === 0x04034b50) {
    const n = bytes.readUInt16LE(i + 26), size = bytes.readUInt32LE(i + 18)
    assert.equal(bytes.readUInt16LE(i + 8), 0)
    const start = i + 30 + n + bytes.readUInt16LE(i + 28)
    const key = bytes.toString('utf8', i + 30, i + 30 + n)
    const data = bytes.subarray(start, start + size)
    assert.equal(crc32(data), bytes.readUInt32LE(i + 14))
    files[key] = data.toString('utf8')
    i = start + size
  }
  assert.equal(bytes.readUInt32LE(i), 0x02014b50)
  assert.equal(bytes.readUInt32LE(bytes.length - 22), 0x06054b50)
  assert.equal(bytes.readUInt16LE(bytes.length - 12), 6)
  return files
}

const board = { x: -15, y: 10, w: 100, h: 80 }
const parts = [
  { id: 'R1', type: 'resistor', name: '电阻', value: 330, pins: ['A','B'], pcb: { x: 5, y: 20, r: -90 } },
  { id: 'D2', type: 'led', name: '=1,"2"', value: 2.1, pins: ['A','K'], pcb: { x: 65, y: 80, r: 90 } },
  { id: 'T1', type: 'note', pins: [], pcb: { x: -200, y: 100 } }
]
const positions = {
  'R1:0': { x: -5, y: 20 }, 'R1:1': { x: 15, y: 20 },
  'D2:0': { x: 55, y: 80 }, 'D2:1': { x: 75, y: 80 }
}
const wires = [
  { id: 'w1', a: 'R1:0', b: 'D2:0', layer: 0, pcb: [{ x: -5, y: 80 }] },
  { id: 'w2', a: 'R1:1', b: 'D2:1', layer: 1, pcb: [] }
]
const project = { parts, wires, board, name: '../unexpected' }

test('Gerber layers, drill file, outline and placements agree in physical space', async () => {
  const files = await unpack(await window.Fab.write(project, positions))
  const top = files['preview.GTL'], back = files['preview.GBL']
  const edge = files['preview.GKO'], drill = files['preview.DRL']
  assert.match(files['README.txt'], /不可用于生产/)
  for (const layer of [top, back, edge]) {
    assert.ok(layer.includes('%FSLAX46Y46*%\r\n%MOMM*%'))
    assert.ok(layer.endsWith('M02*\r\n'))
  }
  assert.match(top, /FileFunction,Copper,L1,Top/)
  assert.match(back, /FileFunction,Copper,L2,Bot/)
  for (const layer of [top, back]) {
    assert.ok(layer.includes('%ADD10C,1.727200*%'))
    assert.ok(layer.includes('%ADD11C,0.355600*%'))
    assert.equal(layer.match(/D03\*/g).length, 4)
    assert.equal(layer.match(/D02\*/g).length, 1)
  }
  assert.match(top, /X2540000Y17780000D02\*\r\nX2540000Y2540000D01\*\r\nX17780000Y2540000D01\*/)
  assert.match(back, /X7620000Y17780000D02\*\r\nX22860000Y2540000D01\*/)
  assert.equal(top.match(/D01\*/g).length, 2)
  assert.equal(back.match(/D01\*/g).length, 1)
  assert.match(edge, /X0Y0D02\*\r\nX25400000Y0D01\*\r\nX25400000Y20320000D01\*\r\nX0Y20320000D01\*\r\nX0Y0D01\*/)
  assert.ok(drill.includes('METRIC\r\nT01C0.800'))
  const hits = [...drill.matchAll(/X([\d.]+)Y([\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)])
  for (const layer of [top, back]) {
    const pads = [...layer.matchAll(/X(\d+)Y(\d+)D03/g)].map(([, x, y]) => [x / 1e6, y / 1e6])
    assert.deepEqual(pads, hits)
  }
  const csv = files['placement.csv']
  assert.ok(csv.includes('5.080000,17.780000,270,Top'))
  assert.ok(csv.includes('"\u0027=1,""2"""'))
  assert.ok(!csv.includes('T1'))
})

test('invalid positions, unsupported layers and implicit connections do not produce files', async () => {
  const write = window.Fab.write
  await assert.rejects(write(project, {}), /坐标/)
  await assert.rejects(write(project, { ...positions, 'D2:0': positions['D2:1'] }), /重合/)
  await assert.rejects(write({ ...project, board: { ...board, w: 0 } }, positions), /板框/)
  for (const change of [{ a: 'G1:1' }, { layer: 2 }, { implicit: true }, { pcb: [{x: NaN, y: 1}] },
    { pcb: [{x: 41, y: 1111}] }]) {
    await assert.rejects(write({ ...project, wires: [{...wires[0], ...change}] }, positions))
  }
})
