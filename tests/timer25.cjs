const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const source=['mixed','parallel'].map(n=>fs.readFileSync(__dirname+'/../web/'+n+'.js','utf8')).join('\n')
const {Mixed,Parallel}=vm.runInNewContext(source+';({Mixed,Parallel})')
function run(timer,mode){
 const flag=0x8d+timer*2
 const code=[0x75,137,mode<<(timer*4),0x75,138+timer,255,0x75,140+timer,255,
  0xd2,flag-1,0x30,flag,0xfd,0xc2,0x90]
 const device=Mixed.mcs51({id:'U1'},'test',()=>Uint8Array.from(code))
 for(let n=0;n<6;n++)device.cpu.step()
 return device.ports[1].pinState(0)
}
for(let i=0;i<2;i++){
 for(let j=0;j<3;j++)assert.equal(run(i,j),0)
 assert.throws(()=>run(i,3),/内部时钟/)
}
for(const level of [false,true]){
 const pic=Mixed.pic16({},'relay')
 assert.equal(pic.ports.B.pinState(0),2)
 pic.ports.B.setPin(1,level)
 for(let i=0;i<6;i++)pic.cpu.step()
 assert.equal(pic.ports.B.pinState(0),+level)
 assert.equal(pic.ports.B.pinState(1),2)
}
assert.throws(()=>Mixed.pic16({},'test',()=>[0x3fff]).cpu.step(),/暂不支持/)
const deck=Parallel.pwl([[0,5,null,0],[5,5,0,0]],1000)
assert.ok(deck.includes('0.001 5')&&deck.includes('VCH4')&&!deck.includes('VCH3'))
assert.throws(()=>Parallel.pwl([[null]],1000),/电压/)
console.log('PASS T0/T1 polling and PWL replay')
