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

  // Synthetic two-resistor circuit. Literal-only DCL blocks avoid redistributing NI projects.
  const parts=[['V1','POWER_SOURCES','DC_POWER',6,'v%p %t1 %t2 dc #1'],['R1','RESISTOR','RESISTOR_VIRTUAL',1000,'r%p %t1 %t2 #1'],['R2','RESISTOR','RESISTOR_VIRTUAL',2000,'r%p %t1 %t2 #1']]
  const ports=ids=>'<Ports>'+ids.map(id=>'<'+'Item CiID="'+id+'"/>').join('')+'</Ports>'
  const xml='<MSMElectronicsWorkbench Schema="1">'+[10,11,12,13,14,15].map((n,i)=>'<Item CiID="'+n+'"><CiPort LocalName="'+(1+i%2)+'"/></Item>').join('')+parts.map(([id,group,name,v,expr],i)=>`<Item CiID="${i+1}"><CiComponent LocalName="${id}">${ports([2*i+11,2*i+10])}<Attributes><Item><CiaCollString><strings><Item Value="${group}"/><Item Value="${name}"/></strings></CiaCollString></Item><Item><CiaParamList><doubles><Item Value="0"/><Item Value="${v}"/></doubles></CiaParamList></Item><Item><CiaSpiceTmpltExprt String="${expr}"/></Item></Attributes></CiComponent></Item>`).join('')+[[10,12],[13,14],[11,15]].map((ids,i)=>`<Item CiID="${i+30}"><CiNode LocalName="net${i}">${ports(ids)}</CiNode></Item>`).join('')+'</MSMElectronicsWorkbench>'
  const pack=data=>{
   const b=Buffer.alloc(2+Math.ceil((data.length*9+16)/8))
   b[1]=6
   let pos=16
   const add=(v,n)=>{for(let i=0;i<n;i++,pos++)b[pos>>3]|=(v>>i&1)<<(pos&7)}
   for(const byte of data)add(byte<<1,9)
   add(1,8);add(255,8)
   const h=Buffer.alloc(8)
   h.writeUInt32LE(data.length);h.writeUInt32LE(b.length,4)
   return Buffer.concat([h,b])
  }
  const bytes=Buffer.from(xml),total=Buffer.alloc(8)
  total.writeUInt32LE(bytes.length)
  const source=Buffer.concat([Buffer.from('MSMCompressedElectronicsWorkbenchXML'),total,pack(bytes.subarray(0,87)),pack(bytes.subarray(87))]).toString('base64')
  const result=await page.evaluate(async source=>{
   const bytes=Uint8Array.from(atob(source),c=>c.charCodeAt(0))
   await importFile(new File([bytes],'divider.ms14'))
   validate(project)
   const rejected=[]
   for(const index of [0,39,40,45,52]){
    const bad=bytes.slice()
    bad[index]=255
    try{Multisim.parse(bad)}catch(e){rejected.push(index)}
   }
   return {rejected,original:project.original.data===source,parts:project.parts.map(p=>p.type),pins:analysis.pinNet,readings:analysis.readings,wires:project.wires.length}
  },source)
  console.log(result)
  assert.deepEqual(result.rejected,[0,39,40,45,52])
  assert.deepEqual(result.parts,['battery','resistor','resistor'])
  assert.equal(result.wires,3)
  assert.equal(result.pins['V1:0'],result.pins['R1:0'])
  assert.equal(result.pins['R1:1'],result.pins['R2:0'])
  assert.ok(Math.abs(result.readings.R2.voltage-4)<1e-6)
  assert.ok(result.original)
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
