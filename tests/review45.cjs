const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
;(async()=>{
 const b=await require('playwright').chromium.launch()
 try{
 const p=await b.newPage()
 await p.goto(require('url').pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
 const file=JSON.parse(fs.readFileSync(process.argv[2])).find(r=>r.name.startsWith('ABX00019-')).file
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const check=await p.evaluate(async data=>{
  const file=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'test.pdf')
  const before=JSON.stringify(project)
  await Sheets32.open(file,async()=>{})
  const panel=document.querySelector('#sheets32').innerText
  const fake={kind:'board',pages:[1,2].map(page=>({page,labels:[{page,net:5,name:'UART_TX'}],devices:[{page,ref:'U'+page,model:'custom',conflicts:[],pins:[{track:5,signal:'UART_TX'}]}]}))}
  fake.links=Sheets32.links(fake.pages)
  const ok=Sheets32.candidates(fake)
  fake.pages[0].labels.push({page:1,net:5,name:'OTHER'})
  return {panel:panel.includes('4 / 4'),unchanged:before===JSON.stringify(project),ok,denied:Sheets32.candidates(fake)}
 },fs.readFileSync(file).toString('base64'))
 assert.deepEqual(check,{panel:true,unchanged:true,ok:['UART_TX'],denied:[]})
 await p.evaluate(()=>document.querySelector('#modal').close())
 const dir=process.argv[3]
 const entries=JSON.parse(fs.readFileSync(path.join(dir,'Uno45/index.json')))
 const q=JSON.parse(fs.readFileSync(path.join(dir,entries.find(r=>r.loads?.length).file)))
 await p.evaluate(q=>{replace(q);Lab32.power()},q)
 const [download]=await Promise.all([p.waitForEvent('download',{timeout:6000}),p.click('#model45')])
 const saved=JSON.parse(fs.readFileSync(await download.path()))
 assert.ok(await p.evaluate(t=>Lab32.dc(validate(t),false).ok,saved))
 assert.deepEqual(errors,[])
 console.log('PASS four pages, port collision guard, static fixture download and DC')
 }finally{await b.close()}
})()
