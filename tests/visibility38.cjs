// Visibility regressions for physical editing and scope sampling.
const fs=require('node:fs'),assert=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const six=JSON.parse(fs.readFileSync(path.join(__dirname,'../examples/duplex32.tgarden')))
const url=pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href
function count(){
 const physical=project.parts.filter(t=>!['note','ground','junction'].includes(t.type)).length
 const n=project.parts.filter(t=>t.temporary37).length
 const shown=parseInt(document.querySelector('#stats').textContent,10)
 const bom=bomRows().slice(1).reduce((s,t)=>s+Number(t[1]),0)
 const plugs=Benches.ledger(project).slice(1).map(t=>[t[0],t[2],t[4]])
 return {physical,shown,bom,n,plugs}
}
async function lift(id){
 const run=async(name,args={})=>{
  await Live32.submit('lift',btoa(JSON.stringify({name,args})))
  const result=JSON.parse(Live32.take('lift'))
  if(result.error)throw Error(result.error)
  return result
 }
 const {rev}=await run('tg_state')
 const move=id==='U6'?{x:1448,y:708}:{x:376,y:340}
 await run('tg_edit',{rev,edits:[{op:'move',view:'bb',id,...move}]})
}
function sizes(){
 const el=s=>document.querySelector(s)
 const compact=innerHeight<=475,node=el(compact?'#scopeNotice38':'#toast')
 const toast=node.getBoundingClientRect(),scope=el('#scope32').getBoundingClientRect(),lower=el('#lower').getBoundingClientRect()
 const header=el('#scope32 header'),ch=el('#scope32 canvas')
 const clipped=[...header.querySelectorAll('button,select')].filter(b=>b.offsetWidth&&(
    b.getBoundingClientRect().right>scope.right+1||b.getBoundingClientRect().left<scope.left-1||
    Number.parseFloat(getComputedStyle(b).fontSize)<11
 )).map(b=>b.id||b.tagName)
 return {top:Math.round(toast.top),toolsGap:Math.round(lower.top-toast.bottom),gap:Math.round(scope.top-toast.bottom),compact,
   inset:toast.top>=header.getBoundingClientRect().bottom-1&&toast.bottom<=ch.getBoundingClientRect().top+1&&lower.height===0,overflow:Math.max(0,header.scrollWidth-header.clientWidth),clipped,
   chart:ch.clientHeight,width:ch.clientWidth,visible:!node.hidden&&toast.height>0,fit:toast.left>=0&&toast.right<=innerWidth}
}
async function main(){
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 const errors=[]
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1440,height:900}})
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(url)
  for(const id of ['R1','U6']){
   await page.evaluate(async q=>{await Engine.ready;replace(q||demo(1))},id==='U6'?six:null)
   const before=await page.evaluate(count)
   await page.evaluate(lift,id)
   const after=await page.evaluate(count)
   console.log(id,'before/after',before.shown,after.shown,'physical',after.physical,'BOM',after.bom,'lifted ends',after.n)
   assert.equal(after.physical,after.bom)
   assert.equal(after.shown,before.shown)
   assert.equal(after.shown,after.physical)
   assert.ok(after.n>0)
   assert.deepEqual(before.plugs,after.plugs)
   await page.evaluate(()=>undo())
   assert.deepEqual(await page.evaluate(count),before)
  }
  await page.evaluate(()=>Lab32.scope())
  let ok=0
  const widths=[[1440,900],[1280,720],[1090,660],[768,1024],[844,390],[390,844],[360,740],[320,640]]
  for(const [width,height] of widths){
   await page.setViewportSize({width,height})
   await page.evaluate(()=>{show('六板采样 · 6 MCU · 512 周期 · 10 通道 · 16 子步')})
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))))
   const v=await page.evaluate(sizes)
   const valid=v.top>=0&&(v.compact?v.inset:v.toolsGap>=4&&v.gap>=6)&&!v.clipped.length&&v.visible&&v.fit&&v.overflow<=1&&v.chart>80&&v.width>280
   if(process.argv[2]){
    fs.mkdirSync(process.argv[2],{recursive:true})
    await page.screenshot({path:path.join(process.argv[2],'scope-'+width+'.png')})
   }
   ok+=valid?1:0
   console.log(width,valid,v.compact?"inline":v.gap,v.chart,valid?'':JSON.stringify(v))
  }
  assert.deepEqual(errors,[])
  console.log('BB11 2/2 BB12',ok,'/',widths.length)
  assert.equal(ok,widths.length)
  await page.evaluate(()=>Lab32.hide())
  assert.equal(await page.locator('body').getAttribute('data-scope38'),null)
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack.slice(0,790));process.exitCode=1})
