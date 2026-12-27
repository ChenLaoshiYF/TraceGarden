const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
;(async()=>{
 const b=await require('playwright').chromium.launch()
 try{
 const p=await b.newPage({viewport:{width:1500,height:950}})
 p.on('pageerror',e=>console.error(e.message))
 await p.goto(require('url').pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
 await p.evaluate(async data=>{
  const file=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'raw.pdf',{type:'application/pdf'})
  await PrintScan.open(file)
  window.origin43=structuredClone(project)
 },fs.readFileSync(process.argv[2]).toString('base64'))
 const button=p.locator('[data-do=auto43]')
 await button.click({timeout:4500})
 await p.keyboard.press('Escape')
 await p.waitForTimeout(400)
 assert.ok(await p.evaluate(()=>!project.breakout35))
 await button.click({timeout:4500})
 await p.waitForFunction(()=>project.breakout35||!document.querySelector('#modal').open,null,{timeout:90000})
 const result=await p.evaluate(()=>{
  if(!project.breakout35)throw Error(document.body.innerText.slice(-260))
  const stats=Seat35.audit(project,origin43)
  const fake=structuredClone(project)
  fake.wires[0].seat14.a=fake.wires[0].seat14.b
  let refused=false
  try{Seat35.audit(fake,origin43)}catch{refused=true}
  undo()
  return {stats,refused,restored:JSON.stringify(project.wires)===JSON.stringify(origin43.wires)}
 })
 console.log(result)
 assert.equal(result.stats.networks,43)
 assert.ok(result.restored&&result.refused)
 }finally{await b.close()}
})()
