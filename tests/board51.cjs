// Use the exact same Rust converter as the editor. Only the benchmark
// harness owns the isolated output tree. For interactive use open PCB tools.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const binary=process.env.TRACE_WASM||path.resolve(__dirname,'../core/target/wasm32-unknown-unknown/release/trace_engine.wasm')
const engine=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(binary)),{}).exports
const [from,to,min,margin,options='127']=process.argv.slice(2)
assert.ok(from&&to&&path.resolve(from)!==path.resolve(to))
assert.ok(/\.kicad_pcb$/i.test(from)&&/\.kicad_pcb$/i.test(to))
function convert(input,flags){
 const ptr=engine.pcb_prepare(input.length)
 assert.ok(ptr)
 new Uint8Array(engine.memory.buffer,ptr,input.length).set(input)
 const size=engine.pcb_convert(flags,+min,+margin)
 assert.ok(size,'Invalid KiCad input')
 const bytes=Buffer.from(new Uint8Array(engine.memory.buffer,engine.pcb_result(),size))
 const sep=bytes.indexOf(10)
 const counts=JSON.parse(bytes.subarray(0,sep).toString())
 assert.equal(counts.length,10)
 return {board:bytes.subarray(sep+1),counts}
}
const input=fs.readFileSync(from)
const {board,counts}=convert(input,+options)
const again=convert(board,+options)
assert.ok(again.board.equals(board),'non-idempotent '+from+' '+again.counts.join(','))
// Compare the board both before and after association, changing only
// ownership of coincident anonymous drills. Verify each drill below.
const prior=convert(input,+options & ~(16|32)).board
const invariants=b=>[...b.toString('utf8').matchAll(/\((?:net|net_name|at|drill|zone_connect|thermal_bridge_angle|clearance|solder_paste_margin|solder_paste_margin_ratio|layers? "[FB]\.Paste"|exclude_from_bom|dnp)\s+[^()]*\)/g)].map(m=>m[0])
assert.deepEqual(invariants(prior),invariants(input))
if(!counts[7]&&!counts[8])assert.ok(prior.equals(board))
else{
 const drills=b=>b.toString('utf8').match(/\(drill [0-9.]+/g).sort()
 assert.deepEqual(drills(board),drills(input))
 const nets=b=>b.toString('utf8').match(/\(net [^()]+\)/g)
 if(!counts[8])assert.deepEqual(nets(board),nets(input))
 else assert.equal(nets(board).length-nets(input).length,counts[8])
}
fs.writeFileSync(to,board,{flag:'wx'})
console.log(JSON.stringify(counts))
