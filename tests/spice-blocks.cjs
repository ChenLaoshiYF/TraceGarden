const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await b.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  const load=text=>page.evaluate(async s=>{
   const q=(await Formats.read(new File([s],'input.cir'))).project
   replace(q)
   return [q.parts.length,analysis.ok,analysis.readings,q.importIssues]
  },text)
  const [count,ok,dc,issues]=await load("* two buffered dividers at separate supply voltages\n.subckt TAP V OUT REF\nRA V LOW 1k\nRB LOW REF 2k\nE1 OUT REF LOW REF 1\n.ends TAP\n.subckt DIV IN MID RET\nX1 IN MID RET TAP\n.ends DIV\nV1 V1P 0 6\nV2 V2P 0 3\nXLEFT V1P O1 0 DIV\nXRIGHT V2P O2 0\n+ DIV\nRL1 O1 0 1k\nRL2 O2 0 1k\n.end")
  console.log('nested dividers',count,ok,dc.RL1?.voltage,dc.RL2?.voltage,issues)
  assert.ok(ok&&count===11)
  assert.deepEqual(issues,[])
  assert.ok(Math.abs(dc.RL1.voltage-4)<.0001&&Math.abs(dc.RL2.voltage-2)<.0001)
  const bad=await load('*test\n.subckt RECUR A B\nX1 A B RECUR\n.ends\nV1 A 0 3\nX2 A 0 RECUR\nX3 A 0 UNDEFINED\nR1 A 0 5k\n.end')
  assert.equal(bad[0],3)
  assert.deepEqual(bad[3].map(t=>t.line),[6,7])
  assert.match(bad[3][0].reason,/循环/)
  const mono="* NE555 trigger test 5 V, 10k, 1u\nV1 VCC 0 5\nV2 TRIG 0 PULSE(5 0 1m 1u 1u 100u 20m 3)\nXU1 0 TRIG OUT VCC CTRL TIM TIM VCC NE555\nR1 VCC TIM 10k\nC1 TIM 0 1u\nC2 CTRL 0 10n\n.end"
  await load(mono)
  const result=await page.evaluate(async()=>{
   const {rows,high,mono}=Signals.timer(computed)
   await act('signals')
   const screen=[$('#mode6').value,$('#model6').textContent,$('#notice6').textContent]
   $('#modal').close()
   return [mono,high,Math.max(...rows.map(r=>r[2])),rows.filter((r,i)=>i&&r[1]&&!rows[i-1][1]).length,screen]
  })
  console.log(result)
  assert.ok(result[0]&&Math.abs(result[1]-.01*Math.log(3))<1e-10)
  assert.ok(Math.abs(result[2]-10/3)<1e-9&&result[3]===3)
  assert.equal(result[4][0],'timer')
  assert.match(result[4][1],/单稳态/)
  assert.equal(result[4][2],'')
  await load(mono.replace('100u','15m'))
  assert.match(await page.evaluate(()=>{try{Signals.timer(computed)}catch(e){return e.message}}),/非重叠/)
  console.log('PASS SPICE nested isolated instances and 555 monostable')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
