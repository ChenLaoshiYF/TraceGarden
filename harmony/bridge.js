// Loaded before the shared editor. No browser privileges are added on desktop.
;(() => {
  'use strict'
  const native = window.TracePicker
  if (!native || window.top !== window ||
      location.href.split('#')[0] !== 'resource://rawfile/index.html') return

  const LIMIT = 16 * 1024 * 1024
  const BLOCK = 24 * 1024 // 32 KiB in Base64
  const errors = {
    size: '鸿蒙版支持的单个文件最大为 16 MiB。',
    format: '此文件的扩展名不受支持。',
    busy: '请先完成当前的文件操作。',
    read: '文件读取失败，请确认文件可以访问后重试。',
    write: '文件写入失败。请检查可用空间，重新另存为新文件。',
    transfer: '文件传输不完整，请重试。'
  }
  function fail(code) {
    if (code === 'cancel') throw new DOMException('已取消文件选择', 'AbortError')
    throw new Error(errors[code] || errors.transfer)
  }
  let active = false
  async function exclusive(action) {
    if (active) fail('busy')
    active = true
    try {
      return await action()
    } finally {
      try { native.clear() } finally { active = false }
    }
  }
  const yieldUI = () => new Promise(resolve => setTimeout(resolve, 0))

  function open() {
    return exclusive(async () => {
      const info = await native.pick()
      if (typeof info !== 'string' || !info.startsWith('{')) fail(info)
      const { name, size } = JSON.parse(info)
      if (!Number.isSafeInteger(size) || size < 0 || size > LIMIT) fail('size')
      const bytes = new Uint8Array(size)
      for (let i = 0; i < size; i += BLOCK) {
        const chunk = atob(native.readBlock(i))
        if (chunk.length !== Math.min(BLOCK, size - i)) fail('transfer')
        for (let k = 0; k < chunk.length; k++) bytes[i + k] = chunk.charCodeAt(k)
        if (i % (16 * BLOCK) === 15 * BLOCK) await yieldUI()
      }
      return new File([bytes], name, { type: 'application/octet-stream' })
    })
  }
  function save(filename, blob) {
    return exclusive(async () => {
      if (!(blob instanceof Blob)) throw new TypeError('保存内容应为 Blob。')
      if (blob.size > LIMIT) fail('size')
      const name = String(filename).replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '_').trim()
      if (!native.prepare(name, blob.size)) fail('format')
      const bytes = new Uint8Array(await blob.arrayBuffer())
      for (let i = 0; i < bytes.length; i += BLOCK) {
        const chunk = btoa(String.fromCharCode(...bytes.subarray(i, i + BLOCK)))
        if (!native.appendBlock(i, chunk)) fail('transfer')
        if (i % (16 * BLOCK) === 15 * BLOCK) await yieldUI()
      }
      const status = await native.commit()
      if (status !== 'ok') fail(status)
    })
  }
  async function website(key) {
    if (await native.website(key) !== 'ok') throw Error('未找到系统浏览器')
  }
  Object.defineProperty(window, 'traceFiles', { value: Object.freeze({ open, save, website }) })
})();
