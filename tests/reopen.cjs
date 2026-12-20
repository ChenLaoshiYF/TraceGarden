// Pass the .tgarden file produced by the installed Windows --self-test.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const {pathToFileURL}=require('node:url')
async function check(){
  const b=await chromium.launch({channel:'msedge'})
  try {
    const input=process.argv[2]
    const source=fs.readFileSync(path.join(__dirname,'../data/sketches/core/Simulator/EN/simple_led.fzz'))
    assert.ok(source.equals(Buffer.from(JSON.parse(fs.readFileSync(input)).original.data,'base64')))
    for(const width of [390,1024,1600]){
      const p=await b.newPage({viewport:{width,height:844}})
      await p.goto(pathToFileURL(path.join(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
      await p.setInputFiles('#pick',input)
      await p.waitForFunction(()=>project.parts.some(c=>c.id==='R1' && c.value===470),null,{timeout:5000})
      const report=await p.evaluate(async()=>{
        changeView('pcb')
        const pins=pinPositions(project,'pcb')
        const bad={...pins,'R1:1':{...pins['R1:1'],x:pins['R1:1'].x+1}}
        const mismatch=await Fab.write(computed,bad,true).then(()=>'',e=>e.message)
        return [analysis.readings.LED1.current,Engine.check(computed,pins,analysis),mismatch]
      })
      assert.ok(Math.abs(report[0]-1/471)<1e-9)
      assert.deepEqual(report[1],[])
      assert.match(report[2],/引脚间距/)
      const download=p.waitForEvent('download',{timeout:5000})
      await p.evaluate(()=>act('tht'))
      const file=await download
      assert.ok(fs.readFileSync(await file.path()).equals(fs.readFileSync(input.replace(/\.tgarden$/,'.zip'))))
      console.log(width,'px reopened, footprint mismatch blocked, CAM byte-identical')
      await p.close()
    }
  }finally{await b.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})
