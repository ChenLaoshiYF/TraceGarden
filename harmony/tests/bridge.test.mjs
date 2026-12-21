// Node 22.13+ runs the actual JS bridge and the type-erased ArkTS file adapter.
// Framework calls are mocked. This is not a substitute for an ArkWeb device test.
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const json = path => JSON.parse(source(path))
const main = 'entry/src/main/'
const adapter = source('bridge.js')
const pickerCode = stripTypeScriptTypes(
  source(main + 'ets/files/TracePicker.ets')
    .replace(/^import .*$/gm, '')
    .replace('export class TracePicker', 'class TracePicker')
) + '\nTracePicker;'
const bundledPage = 'resource://rawfile/index.html'
const LIMIT = 16 * 1024 * 1024
const makeBytes = size => Buffer.from(Uint8Array.from({ length: size }, (_, i) => i % 256))

function page(native, href = bundledPage, iframe = false) {
  const window = { TracePicker: native }
  window.top = iframe ? {} : window
  runInNewContext(adapter, {
    window, location: { href }, atob, btoa, DOMException, setTimeout, Blob, File
  })
  return window.traceFiles
}

function setup() {
  const state = {
    name: '蓝图.fzz', input: Buffer.alloc(0), output: Buffer.alloc(0),
    opened: 0, closed: 0, saved: 0, abort: false, shortIO: false
  }
  const picker = {
    DocumentViewPicker: class {
      select(options) {
        assert.equal(options.maxSelectNumber, 1)
        assert.ok(options.fileSuffixFilters[0].includes('.fzz'))
        return state.abort ? [] : ['file://docs/selected']
      }
      save(options) {
        ++state.saved
        state.savedAs = options.newFileNames[0]
        return state.abort ? [] : ['file://docs/saved']
      }
    },
    DocumentSelectOptions: class {}, DocumentSaveOptions: class {}
  }
  const fs = {
    OpenMode: { READ_ONLY: 0, READ_WRITE: 2, TRUNC: 512 },
    open(uri, mode) {
      assert.equal(uri, mode ? 'file://docs/saved' : 'file://docs/selected')
      assert.equal(mode, mode ? 514 : 0)
      if (mode) state.output = Buffer.alloc(0)
      return { fd: ++state.opened }
    },
    stat() { return { size: state.input.length } },
    read(fd, block, { offset }) {
      if (state.failRead) return 0
      const end = offset + Math.min(block.byteLength, state.shortIO ? 8191 : Infinity)
      return state.input.copy(Buffer.from(block), 0, offset, end)
    },
    write(fd, block, { offset }) {
      if (state.failWrite) throw new Error('full')
      assert.equal(offset, state.output.length)
      const bytes = Buffer.from(block).subarray(0, state.shortIO ? 16001 : undefined)
      state.output = Buffer.concat([state.output, bytes])
      return bytes.length
    },
    close() { ++state.closed }
  }
  const fileUri = { FileUri: class { name = state.name } }
  const util = { Base64Helper: class {
    encodeToStringSync(x) { return Buffer.from(x).toString('base64') }
    decodeSync(x) { return Buffer.from(x, 'base64') }
  } }
  const TracePicker = runInNewContext(pickerCode, { picker, fs, util, fileUri })
  const native = new TracePicker()
  native.attach({})
  return { native, state, bridge: page(native) }
}

test('Stage metadata points to bundled resources, with no declared permissions or signing keys', () => {
  const app = json('AppScope/app.json5').app
  const entry = json(main + 'module.json5').module
  const build = json('build-profile.json5')
  const ets = source(main + 'ets/pages/Index.ets')
  assert.deepEqual(entry.deviceTypes, ['phone', 'tablet', '2in1'])
  assert.equal(entry.requestPermissions, undefined)
  assert.deepEqual(build.app.signingConfigs, [])
  assert.equal(build.modules[0].name, entry.name)
  assert.equal(build.app.products[0].runtimeOS, 'HarmonyOS')
  assert.equal(json('oh-package.json5').version, app.versionName)
  assert.equal(json('entry/oh-package.json5').version, app.versionName)
  assert.equal(json('hvigor/hvigor-config.json5').modelVersion, json('oh-package.json5').modelVersion)
  assert.equal(json('entry/build-profile.json5').apiType, 'stageMode')
  assert.equal(entry.abilities[0].name, entry.mainElement)
  assert.ok(source(main + entry.abilities[0].srcEntry).includes("loadContent('pages/Index'"))
  assert.ok(json(main + 'resources/base/profile/main_pages.json').src.includes('pages/Index'))
  assert.ok(ets.includes(bundledPage) && ets.includes('.blockNetwork(true)') && ets.includes('.fileAccess(false)'))
  assert.ok(ets.includes('permission: PERMISSION') && ets.includes('.onLoadIntercept'))
  assert.ok(source('AppScope/resources/base/media/trace_mark.svg').includes('<svg'))
  const paths = svg => Array.from(svg.matchAll(/<path\b[^>]*\sd="([^"]+)"/g),m=>m[1])
  const mark=source('../web/mark.svg')
  assert.equal(paths(mark).length,7)
  assert.equal((mark.match(/<circle\b/g)||[]).length,2)
  assert.equal(source('AppScope/resources/base/media/trace_mark.svg').trim(),
    mark.trim().replace('rx="27"','rx="0"').replace('x="2" y="2" width="124" height="124"','x="0" y="0" width="128" height="128"'))
  assert.deepEqual(paths(source('AppScope/resources/base/media/trace_mark.svg')),paths(mark))
  assert.ok(source('../web/index.html').includes('<!--MARK-->'))
  if (process.env.TRACE_CHECK_BUNDLE === '1') {
    const raw = source(main + 'resources/rawfile/index.html')
    assert.ok(raw.replace(/\r\n/g,'\n').includes(mark.trim().replace(/\r\n/g,'\n')))
    for(const key of ['const Copper=','const Workspace=','const Signals=', 'const Quality=', 'const Linked=', 'const Transfer='])assert.ok(raw.includes(key),key)
    assert.ok(raw.includes('TracePicker') && raw.includes('traceFiles') && raw.includes('viewport'))
    assert.ok(!/<script[^>]+\bsrc\s*=/i.test(raw), 'editor must be self-contained')
  }
})

test('the bridge is visible only to the bundled top-level editor with a native proxy', () => {
  for (const url of ['https://rawfile/index.html', 'file:///index.html', 'resource://rawfile/evil.html']) {
    assert.equal(page({}, url), undefined)
  }
  assert.equal(page({}, bundledPage, true), undefined)
  assert.equal(page(undefined), undefined)
  assert.ok(page({}, bundledPage + '#pcb'))
})

test('both directions preserve binary data across chunk boundaries, including short I/O', async () => {
  const { state, bridge } = setup()
  state.name = '元件.fzpz'
  state.input = makeBytes(128)
  await bridge.save(state.name, await bridge.open())
  assert.equal(state.savedAs, state.name)
  assert.deepEqual(state.output, state.input)
  state.name = '蓝图.fzz'
  for (const size of [0, 1, 24575, 24576, 24577, 511123]) {
    state.shortIO = size > 24577
    state.input = makeBytes(size)
    const file = await bridge.open()
    assert.equal(file.name, state.name)
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), state.input)
    await bridge.save('回读.fzz', file)
    assert.equal(state.savedAs, '回读.fzz')
    assert.deepEqual(state.output, state.input)
    assert.equal(state.closed, state.opened)
  }
})

test('picker cancellation, parallel actions and failed I/O recover without leaking handles', async () => {
  const { state, bridge } = setup()
  state.abort = true
  await assert.rejects(bridge.open(), { name: 'AbortError' })
  await assert.rejects(bridge.save('图.svg', new Blob()), { name: 'AbortError' })
  state.abort = false
  const first = bridge.open()
  await assert.rejects(bridge.open(), /先完成/)
  await first
  state.input = makeBytes(2)
  state.failRead = true
  await assert.rejects(bridge.open(), /读取失败/)
  state.failRead = false
  state.failWrite = true
  await assert.rejects(bridge.save('图.png', await bridge.open()), /写入失败/)
  state.failWrite = false
  await bridge.save('图.png', await bridge.open())
  assert.equal(state.closed, state.opened)
})

test('unsupported extensions, oversized files and incomplete saves fail before writing', async () => {
  const { native, state, bridge } = setup()
  for (const name of ['../demo.ino', 'x:y.tgarden', 'a\\b.zip', 'a.svg.exe', 'a.html', 'x\0.png']) {
    assert.equal(native.prepare(name, 1), false)
  }
  state.input = { length: LIMIT + 1 }
  await assert.rejects(bridge.open(), /16 MiB/)
  await assert.rejects(bridge.save('x.zip', new Blob([new ArrayBuffer(LIMIT + 1)])), /16 MiB/)
  state.name = 'x.js'
  await assert.rejects(bridge.open(), /扩展名/)
  assert.equal(native.prepare('a.zip', LIMIT + 1), false)
  assert.equal(native.prepare('a.zip', 3), true)
  assert.equal(native.appendBlock(1, 'AAAA'), false)
  assert.equal(native.appendBlock(0, 'AA=='), false)
  assert.equal(native.appendBlock(0, '???='), false)
  assert.equal(await native.commit(), 'transfer')
  assert.equal(state.saved, 0)
  assert.equal(state.closed, state.opened)
})
