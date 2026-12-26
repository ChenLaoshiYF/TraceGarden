// Run against two actual imports from the native application, not screenshots.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await b.newPage({viewport:{width:1380,height:820}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(require('node:url').pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
  for(const file of process.argv.slice(2)){
   const q=JSON.parse(fs.readFileSync(file,'utf8'))
   const checks=await p.evaluate(q=>{
    const reject=f=>{const x=structuredClone(q);f(x);try{Seat35.prepare(x);return false}catch{return true}}
    const faults=[reject(x=>x.parts[0].pins[0]='invalid'),reject(x=>x.wires.pop()),reject(x=>x.parts[0].value+=1),reject(x=>x.wires[0].net34='invalid')]
    replace(q)
    return faults
   },q)
   assert.deepEqual(checks,[true,true,true,true])
   for(const mode of ['few','balanced','short']){
    await p.locator('[data-do=seat35]').first().click({timeout:5000})
    await p.locator('[data-seat='+mode+']').click({timeout:90000})
    const stats=await p.evaluate(()=>{
     const x=project.breakout35,layout=Benches.plan(project)
     const moved=structuredClone(project);moved.parts[0].bb.x+=16
     const checks=[x.count===x.limit,layout.issues.length===0,layout.used.size===x.pins+2*project.wires.length,
      Seat35.summary(project).length===1+x.pins+project.wires.length+x.links.length,
      Seat35.summary(moved).slice(1).every(r=>r[3]==='待复核')]
     const count=project.wires.length
     undo()
     return {checks,parts:project.parts,edges:project.wires,count,cross:x.cross,mm:x.mm,tries:x.count}
    })
    assert.deepEqual(stats.checks,[true,true,true,true,true])
    assert.deepEqual(stats.parts,q.parts);assert.deepEqual(stats.edges,q.wires)
    console.log(path.basename(file),mode,stats.count,stats.cross,stats.mm,stats.tries)
   }
  }
  assert.equal(process.argv.length,4)
  assert.deepEqual(errors,[])
  console.log('P38 6/6')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
