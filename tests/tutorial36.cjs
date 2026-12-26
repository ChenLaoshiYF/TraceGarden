// Editable teaching boards. Recreate samples with --write, or verify the shipped files.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const write=process.argv.includes('--write')
const out=process.argv.find(a=>a.startsWith('--cam='))?.slice(6)
const folder=path.resolve('examples/tutorial36')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await b.newPage({viewport:{width:1366,height:890}})
  await p.goto(pathToFileURL(path.resolve('harmony/entry/src/main/resources/rawfile/index.html')).href)
  for(const kind of ['divider','bridge','led']){
   const file=path.join(folder,kind+'.tgarden')
   const data=await p.evaluate(async({kind,saved})=>{
    await Engine.ready
    const div=kind==='divider',led=kind==='led',P=Profile36
    function make(){
     const q=div?Lesson36.solve({load:2000}).project:blank()
     q.name=div?'01 · 带载分压与铣槽':led?'03 · 双支路限流与环形板':'02 · 惠斯通电桥与 U 形板'
     const outline=div?[...P.preset('round',66,44,5),[[27,15],[38,15],[38,34],[27,34]]]:
         led?P.preset('ring',72,52,16):P.preset('u',72,51)
     q.board=P.make({x:130,y:90},outline)
     const pcb=(x,y,r)=>pos(q.board.x+x/.254,q.board.y+y/.254,r)
     if(div){
      q.parts.forEach((j,i)=>j.pcb=pcb(...[[9,23,90],[29,7,0],[47,23,90],[57,23,90]][i]))
     }else{
      const put=(type,id,value,x,y,a,sx,sy,bx,by)=>q.parts.push({
       ...template(type,null,null,value),id,pcb:pcb(x,y,a),sch:pos(sx,sy,90),bb:pos(bx,by)})
      put('battery','BT1',5,...(led?[8,26,90]:[36,42,90]),130,265,384,498)
      put('resistor','R1',led?330:1000,...(led?[31,9,0]:[12,10,90]),345,190,232,180)
      put(led?'led':'resistor',led?'D1':'R2',led?1.9:1000,...(led?[59,13,90]:[12,28,90]),345,340,led?376:440,180)
      put('resistor','R3',1000,...(led?[31,43,0]:[60,10,90]),560,190,232,292)
      put(led?'led':'resistor',led?'D2':'R4',led?2.1:1200,...(led?[59,39,90]:[60,28,90]),560,340,led?376:440,292)
      if(led)q.parts[4].color='#f9c947'
      const add=(a,b,color,sch=[])=>q.wires.push({id:'W'+(q.wires.length+1),a,b,color,
       sch:sch.map(([x,y])=>({x,y})),pcb:[],bb:[],layer:0})
      const red='#e05545',black='#425671',L=led?'D1':'R2',R=led?'D2':'R4'
      add('BT1:0','R1:0',red,[[130,110],[345,110]])
      add('R1:0','R3:0',red,[[345,110],[560,110]])
      add('R1:1',L+':0','#07a594')
      add('R3:1',R+':0','#c78c34')
      add(L+':1','BT1:1',black,[[345,420],[130,420]])
      add(R+':1',L+':1',black,[[560,420],[345,420]])
     }
     q.breadboard=false
     for(const w of q.wires){w.pcb=[];w.unrouted=true}
     const plan=Engine.route(q,pinPositions(q,'pcb'))
     for(const w of q.wires){
      if(!plan.routes[w.id])throw Error(q.name+' unrouted '+w.id+' '+plan.error)
      Object.assign(w,plan.routes[w.id],{unrouted:false})
     }
     return q
    }
    const q=validate(saved||make())
    replace(q);changeView('pcb');fit();refresh()
    const pins=pinPositions(q,'pcb'),drc=Engine.check(q,pins)
    if(drc.length)throw Error(kind+' '+JSON.stringify(drc.slice(0,4)))
    const dc=Engine.analyze(q)
    if(!dc.ok)throw Error(kind+' no DC')
    const at=k=>dc.nets.find(n=>n.id===dc.pinNet[k]).voltage
    const diff=at('R1:1')-at('BT1:1')
    const values=div?[diff]:led?[dc.readings.D1.current,dc.readings.D2.current]:[diff,at('R3:1')-at('BT1:1')]
    const zip=await Fab.write(q,pins,true)
    const copy=await Formats.read(new File([await Formats.write(q,'kicad_pcb')],kind+'.kicad_pcb'))
    return {q,values,area:P.metrics(q.board.profile36).area,read:P.metrics(copy.project.board.profile36).area,
     pads:Object.keys(pins).length,bytes:Array.from(new Uint8Array(await zip.arrayBuffer()))}
   },{kind,saved:write?null:JSON.parse(fs.readFileSync(file))})
   if(kind==='divider')assert.ok(Math.abs(data.values[0]-2.5)<1e-6)
   if(kind==='bridge')assert.ok(Math.abs(data.values[0]-2.5)<1e-6&&Math.abs(data.values[1]-30/11)<1e-6)
   if(kind==='led')assert.ok(data.values[0]>.008&&data.values[0]<.01&&data.values[1]>.002&&data.values[1]<.0035)
   assert.ok(Math.abs(data.area-data.read)<.06)
   if(write){fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(file,JSON.stringify(data.q,null,2)+'\n')}
   if(out){
    fs.mkdirSync(out,{recursive:true})
    fs.writeFileSync(path.join(out,kind+'.zip'),Buffer.from(data.bytes))
    await p.screenshot({path:path.join(out,kind+'.png')})
   }
   console.log(kind,data.values,'area',data.area,'pads',data.pads,'DRC 0, THT, KiCad OK')
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
