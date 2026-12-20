const assert = require('node:assert/strict')
global.window = { Fritzing: { zip: files => files } }
require('../web/fab.js')
const part = {id:'R1', type:'resistor', pins:['1','2'], pcb:{x:30,y:20}}
const line = {id:'w1', a:'R1:0', b:'R1:1'}
const write = (changes={}, x=50, start=10) => window.Fab.write({
  board:{x:0,y:0,w:100,h:60}, parts:[part], wires:[line], ...changes
}, {'R1:0':{x:start,y:20}, 'R1:1':{x,y:20}})
const reject = (changes, pattern) => assert.rejects(write(changes), pattern)
async function run() {
  await write()
  // 禁止空板生成钻孔文件
  await reject({parts:[],wires:[]}, /没有焊盘/)
  // 禁止将外部自定义封装降级成圆焊盘
  await reject({eda:{}}, /封装/)
  // 拒绝无引脚的非注释器件
  await reject({parts:[{...part,pins:[]}]}, /引脚/)
  // 拦截中心在板内但铜盘越界的孔
  await assert.rejects(write({},50,2), /板边/)
  // 阻止不同中心的铜盘相交
  await assert.rejects(write({},15), /重叠/)
  // 提示阻焊桥低于 0.10 mm，标出两个引脚
  await assert.rejects(write({},17.5), /R1:1.*R1:0.*阻焊桥/)
  // 拒绝把飞线当作铜线
  await reject({wires:[{...line,unrouted:true}]}, /飞线/)
  // 拦截同引脚自连
  await reject({wires:[{...line,b:line.a}]}, /自连/)
  // 拒绝重复线号导致走线覆盖
  await reject({wires:[line,line]}, /线号/)
  // 拦截弯折处走线外缘越界
  await reject({wires:[{...line,pcb:[{x:1,y:12}]}]}, /板边/)
  // 补齐双面阻焊开窗与负极性声明
  for (const ext of ['GTS','GBS']) {
    const mask = (await write())['preview.'+ext]
    assert.ok(mask?.includes('FilePolarity,Negative'), ext+' polarity')
    assert.equal(mask.match(/D03/g).length,2)
    assert.ok(mask.includes('1.827200'))
  }
  // 增加钻孔坐标与引脚对应表
  assert.ok((await write())['holes.csv']?.includes('"R1:0",2.540000,10.160000,0.800'), 'missing hole map')
}
run().catch(e=>{console.error(e.message); process.exitCode=1})
