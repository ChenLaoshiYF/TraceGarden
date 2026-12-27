const fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const p=await b.newPage(),errors=[],out={}
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(require('url').pathToFileURL(path.resolve(process.argv[4]||'harmony/entry/src/main/resources/rawfile/index.html')).href)
 for(const t of require('../docs/benchmark32.json')){
 if(!/^(A0000(53|57|67|73)|ABX000(04|12|17|18|19|23|28|29|31)|sbaa69[47]|sboa1(53|61|63))[-.]/.test(t.file))continue
 const data=fs.readFileSync(path.join(process.argv[2]||'../../work',t.group==='复测'?'set32':'fresh32',t.file))
 assert.equal(require('crypto').createHash('sha256').update(data).digest('hex'),t.sha256)
 const r=await p.evaluate(async s=>{
 const f=new File([Uint8Array.from(atob(s),c=>c.charCodeAt(0))],'document.pdf',{type:'application/pdf'})
 const result=await Inventory41.scan(f)
 await PrintScan.open(f)
 if(!document.querySelector('#inventory41')||document.querySelector('#inventory41').hidden)throw Error('inventory inaccessible')
 document.querySelector('#inventory41').click()
 return result},data.toString('base64'))
 await p.waitForSelector('#csv41',{timeout:12000})
 assert.equal(await p.locator('#content tbody tr').count(),r.rows.length)
 assert.ok(!r.rows.some(x=>x.type==='位号待核'&&/^P\d/.test(x.value)))
 await p.locator('[data-pin41]').last().click()
 await p.waitForFunction(()=>document.querySelector('#source41').textContent.includes('首个证据位置'))
 assert.equal(await p.locator('#detail41').isVisible(),true)
 console.log(t.file,r.catalog,r.rows.length,r.rows.filter(x=>x.type==='位号待核').length,r.rows[0]?.value)
 assert.equal(r.failed.length,0);assert.equal(r.truncated,false)
 assert.ok(r.rows.length)
 assert.equal(r.catalog,t.file==='sboa153.pdf')
 if(t.file.startsWith('A'))assert.ok(r.rows.filter(x=>x.type==='位号待核').length>=10)
 out[t.file]=r
 await p.evaluate(()=>document.querySelector('#modal').close())
 }
 assert.equal(Object.keys(out).length,18)
 assert.deepEqual(errors,[])
 if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(out,null,2))
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,350));process.exitCode=1})