// Offline request from a KiCad engineering-change test. Resolve the exact
// same planner and ABI as the interactive editor, without a second solver.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const binary=process.env.TRACE_WASM||path.resolve(__dirname,'../core/target/wasm32-unknown-unknown/release/trace_engine.wasm')
const wasm=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(binary)),{}).exports
const raw=JSON.parse(fs.readFileSync(0,'utf8'))
const address=wasm.prepare(raw.length)
assert.ok(address)
new Float64Array(wasm.memory.buffer,address,raw.length).set(raw)
const n=wasm.execute(25)
assert.ok(n)
const p=Array.from(new Float64Array(wasm.memory.buffer,wasm.result_ptr(),n))
assert.equal(p[0],0,JSON.stringify(p))
assert.equal(p.length,p[1]*9+2)
process.stdout.write(JSON.stringify(p))
