import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { Blob, File } from 'node:buffer'

const bridge=fs.readFileSync(new URL('../bridge.js',import.meta.url),'utf8')
const local='https://appassets.androidplatform.net/editor.html'
function testFrame(platform,href,subframe=false) {
  const state={calls:[],chunks:[],input:new Uint8Array(),name:'板图.tgarden'}
  const handler=async msg=>{
    state.calls.push(msg.op)
    const res={status:'ok',id:msg.id}
    if (state.errorAt===msg.op) return {...res,status:'cancel'}
    switch (msg.op) {
      case 'open':
        return {...res,name:state.name,size:state.sizeOverride ?? state.input.length}
      case 'read':
        return {...res,data:Buffer.from(state.input.slice(msg.offset,msg.offset+49152)).toString('base64')}
      case 'start':
        state.chunks=[];state.outputName=msg.name;state.size=msg.size;break
      case 'write':
        assert.equal(msg.offset,state.chunks.reduce((n,b)=>n+b.length,0))
        state.chunks.push(Buffer.from(msg.data,'base64'));break
      case 'save':
        state.output=Buffer.concat(state.chunks);assert.equal(state.size,state.output.length);break
      case 'clear': break
      default: throw Error('Unknown request')
    }
    return res
  }
  let listener
  const win={
    location:new URL(href),atob,btoa,File,Blob,DOMException,setTimeout,
    addEventListener:(name,cb)=>{if(name==='message')listener=cb},
    removeEventListener:()=>{}
  }
  win.self=win.window=win;win.top=subframe?{}:win
  if(platform==='mac')win.webkit={messageHandlers:{tracegarden:{postMessage:handler}}}
  vm.runInNewContext(bridge,win)
  const port={async postMessage(s){port.onmessage({data:JSON.stringify(await handler(JSON.parse(s)))})}}
  if(listener)listener({data:'tracegarden-native-v2',ports:[port]})
  return {api:win.traceFiles,state}
}
test('Expose no adapter to public pages or frames',()=>{
  for (const url of ['https://example.org/editor.html',local+'?x','about:blank','file:///editor.html'])
    assert.equal(testFrame('android',url).api,undefined)
  assert.equal(testFrame('android',local,true).api,undefined)
  assert.equal(testFrame('mac','https://example.org/').api,undefined)
  assert.equal(testFrame('mac','file:///editor.html',true).api,undefined)
})
for(const platform of ['android','mac']){
  const here=platform==='mac'?'file:///editor.html':local
  test(platform+' binary roundtrip across 48 KiB boundaries, empty and UTF-8 names',async()=>{
    const {api,state}=testFrame(platform,here)
    for (const size of [0,1,49151,49152,49153,143019]) {
      state.input=Uint8Array.from({length:size},(_,i)=>(i*167+32)%256)
      state.name='图层.webp'
      const f=await api.open()
      assert.equal(f.type,'image/webp');assert.equal(f.name,state.name)
      await api.save('试验/板图.fzz',f)
      assert.equal(state.outputName,'试验_板图.fzz')
      assert.deepEqual(state.output,Buffer.from(state.input))
      assert.equal(state.calls.at(-1),'clear')
    }
  })
  test(platform+' cancellation, concurrent use, oversized files and recovery',async()=>{
    const {api,state}=testFrame(platform,here)
    state.errorAt='open';await assert.rejects(api.open(),{name:'AbortError'})
    state.errorAt='save';await assert.rejects(api.save('test.png',new Blob(['abc'])),{name:'AbortError'})
    await assert.rejects(api.save('bad.bin',new Blob([new ArrayBuffer(16*1024*1024+1)])),/16 MiB/)
    const opening=api.open()
    await assert.rejects(api.open(),/文件选择器/)
    assert.equal((await opening).name,'板图.tgarden')
    state.errorAt=null
    await api.save('ok.json',new Blob(['abc']))
    assert.equal(state.output.toString(),'abc')
  })
  test(platform+' rejects inconsistent file sizes and releases the active transaction',async()=>{
    const {api,state}=testFrame(platform,here)
    state.input=Uint8Array.from([0,1,2,3])
    for(const bad of [-1,1.5,16*1024*1024+1]) {
      state.sizeOverride=bad
      await assert.rejects(api.open(),/16 MiB/)
      assert.equal(state.calls.at(-1),'clear')
    }
    assert.ok(!state.calls.includes('read'))
    state.sizeOverride=5
    await assert.rejects(api.open(),/不完整/)
    assert.equal(state.calls.at(-1),'clear')
    state.sizeOverride=undefined
    const next=await api.open()
    assert.deepEqual(new Uint8Array(await next.arrayBuffer()),state.input)
  })
}
