/* Shared WebMessagePort (Android) and WKScriptMessageHandlerWithReply (macOS) client. */
(() => {
  'use strict';
  if (top !== self) return;
  const wk = window.webkit?.messageHandlers?.tracegarden;
  const android = location.href === 'https://appassets.androidplatform.net/editor.html';
  if (!android && !(wk && location.protocol === 'file:')) return;
  // Some stock Android 11 emulator images include Chromium 83.
  if (!Object.hasOwn) Object.hasOwn = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
  const at = function(i) { return this[i<0 ? this.length+i : i]; };
  for (const proto of [Array.prototype,String.prototype]) {
    if (!proto.at) Object.defineProperty(proto,'at',{value:at, configurable:true, writable:true});
  }
  if (!String.prototype.replaceAll) Object.defineProperty(String.prototype,'replaceAll',{
    value:function(s,t){return s instanceof RegExp ? this.replace(s,t) : this.split(s).join(t);},configurable:true,writable:true});
  // Project models use only JSON scalar values, arrays and dictionaries.
  if (!window.structuredClone) window.structuredClone = v => v===undefined ? undefined : JSON.parse(JSON.stringify(v));
  const MAX = 16 * 1024 * 1024, CHUNK = 48 * 1024;
  const errors = {
    speech: '没有可用的离线中文语音。请在系统文字转语音设置中安装。',
    busy: '文件选择器正在使用。', size: '单个文件上限 16 MiB。',
    format: '此文件格式或文件名不受支持。', read: '未能读取文件。',
    write: '未能完整写入文件。请检查存储空间和权限。', port: '应用文件通道尚未就绪，请重新打开应用。',
    transfer: '文件数据不完整，请重试。'
  };
  function fail(status) {
    if (status === 'cancel') throw new DOMException('已取消文件选择', 'AbortError');
    throw Error(errors[status] || errors.transfer);
  }
  let port, connect, next = 0, pending, busy = false;
  if (android) {
    connect = new Promise(ok => {
      function listen(ev) {
        if (ev.data !== 'tracegarden-native-v2' || !ev.ports?.length) return;
        window.removeEventListener('message', listen);
        port = ev.ports[0];
        port.onmessage = event => {
          let msg;
          try { msg = JSON.parse(event.data); } catch { return; }
          if (pending && pending.id === msg.id) {
            const cb = pending.ok;
            pending = null;
            cb(msg);
          }
        };
        ok(true);
      }
      window.addEventListener('message', listen);
    });
  }
  async function rpc(op, data = {}) {
    const msg = { op, id: ++next, ...data };
    const result = android
      ? await new Promise((ok, bad) => {
          pending = {id:msg.id,ok};
          try { port.postMessage(JSON.stringify(msg)); } catch(e){ pending = null; bad(e); }
        })
      : await wk.postMessage(msg);
    if (result?.status !== 'ok') fail(result?.status);
    return result;
  }
  async function transaction(fn) {
    if (busy) fail('busy');
    busy = true;
    try {
      if (android && !port && !await Promise.race([connect, new Promise(r => setTimeout(r, 4000, false))])) fail('port');
      return await fn();
    } finally {
      if (!android || port) await rpc('clear').catch(()=>{});
      busy = false;
    }
  }
  function open() {
    return transaction(async () => {
      const {name,size} = await rpc('open');
      if (!Number.isSafeInteger(size) || size < 0 || size > MAX) fail('size');
      const bytes = new Uint8Array(size);
      for (let offset=0; offset<size; offset+=CHUNK) {
        const block = atob((await rpc('read',{offset})).data);
        if (block.length !== Math.min(CHUNK,size-offset)) fail('transfer');
        for (let i=0;i<block.length;i++) bytes[offset+i]=block.charCodeAt(i);
      }
      const ext=name.split('.').at(-1).toLowerCase();
      const type=({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'})[ext]||'application/octet-stream';
      return new File([bytes], name, {type});
    });
  }
  function save(filename, blob) {
    return transaction(async () => {
      if (!(blob instanceof Blob)) throw TypeError('保存内容必须是 Blob。');
      if (blob.size>MAX) fail('size');
      const name=String(filename).replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g,'_').trim();
      await rpc('start',{name,size:blob.size});
      for (let offset=0;offset<blob.size;offset+=CHUNK) {
        const bytes=new Uint8Array(await blob.slice(offset,offset+CHUNK).arrayBuffer());
        await rpc('write',{offset,data:btoa(String.fromCharCode(...bytes))});
      }
      await rpc('save');
    });
  }
  const website=key=>transaction(()=>rpc('website',{key}));
  Object.defineProperty(window,'traceFiles',{value:Object.freeze(android?{open,save,website,speak:async text=>{if(!text){if(port)port.postMessage(JSON.stringify({op:'stopSpeech',id:0}));return}return transaction(()=>rpc('speak',{text}))}}:{open,save,website})});
})();
