// Fixed reference cases only. Check the original network before applying
// explicitly hypothetical loads. No changes to the default DC pass count.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
 const page=await b.newPage()
 await page.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 const cases=await page.evaluate(async()=>{
  const out=[]
  const verify=(v,msg)=>{if(!v)throw Error(msg)}
  for(const [name,data] of EXAMPLES){
   if(!['core/Knock.fzz','core/Melody.fzz','core/RGB-LED.fzz','core/obsolete/earthquakeDetection.fzz'].includes(name))continue
   const {project:q}=await Fritzing.read(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name))
   q.breadboard=false;validate(q)
   const uno=q.parts.find(Lab32.uno),signature=JSON.stringify(q)
   const topology=Lab32.dc(q,false)
   const net=(part,i)=>topology.pinNet[part.id+':'+i]
   const ground=net(uno,uno.pins.indexOf('GND'))
   const shape={name,samples:[]}
   if(name.includes('RGB')){
    const rgb=q.parts.find(p=>p.id==='LED')
    verify(rgb.pins.join('|')==='red anode|common cathode|green anode|blue anode'&&net(rgb,1)===ground,'common cathode')
    const copy=structuredClone(q)
    copy.parts=copy.parts.filter(t=>t.id!==rgb.id)
    const channels=[['R',0,11,2],['G',2,10,2.2],['B',3,9,3]]
    for(const [id,index,port,vf] of channels){
     const resistor=q.parts.find(t=>t.type==='resistor'&&net(t,1)===net(rgb,index))
     verify(resistor?.value===220&&net(resistor,0)===net(uno,uno.pins.findIndex(s=>s.split(/[^D0-9]/)[0]==='D'+port)),'driver '+id)
     const at=pos(200+index*100,200)
     copy.parts.push({...template('led'),id,value:vf,bb:at,sch:at,pcb:at})
     for(const w of copy.wires)for(const key of ['a','b'])if(w[key]===rgb.id+':'+index)w[key]=id+':0'
    }
    for(const w of copy.wires)for(const key of ['a','b'])if(w[key]===rgb.id+':1')w[key]='R:1'
    for(const id of ['G','B'])copy.wires.push({id:'CC'+id,a:'R:1',b:id+':1',bb:[],sch:[],pcb:[],color:'#202020',layer:0})
    validate(copy)
    for(let mask=0;mask<8;mask++){
     const outputs=Object.fromEntries(channels.map(([id,k,n],j)=>[uno.id+':D'+n,(mask>>j)&1]))
     const d=Lab32.dc(copy,true,outputs)
     verify(d.ok,'RGB no DC')
     const amps=channels.map(([id],j)=>Math.abs(d.readings[id].current))
     verify(amps.every((a,j)=>Number.isFinite(a)&&((mask>>j)&1?a>1e-3&&a<.02:a<1e-8)),'channel isolation')
     shape.samples.push({mask,amps})
    }
   }else{
    const device=q.parts.find(t=>t.name==='Piezo Speaker'),speaker=name.includes('Melody')
    const high=net(device,1)
    verify(device.pins.length===2&&net(device,0)===ground&&high!==ground,'transducer polarity')
    verify(net(uno,uno.pins.findIndex(s=>s.split(' ')[0]===(speaker?'D9':'A0')))===high,'stimulus port')
    // Each transducer is a two-node circuit. Preserve the measured shunt
    // and clamp orientation when reducing the high-impedance MCU input.
    const passive=q.parts.filter(p=>['resistor','diode'].includes(p.type))
    verify(speaker?!passive.length:passive.some(p=>p.type==='resistor'&&p.value===1e6),'shunt')
    for(const p of passive)verify(net(p,0)===ground&&net(p,1)===high,'shunt topology')
    for(const C of [5e-9,10e-9,20e-9]){
     const model=blank('Transducer equivalent');model.breadboard=false
     const part=(type,id,value)=>({...template(type),id,value,bb:pos(0,0),sch:pos(0,0),pcb:pos(0,0)})
     const link=(a,b)=>model.wires.push({id:'W'+model.wires.length,a,b,layer:0,bb:[],sch:[],pcb:[],color:'#2c6688'})
     model.parts=[part('ground','G',0),part('capacitor','Cp',C),...passive]
     link('G:0','Cp:0')
     const src=part('current','Ip',1e-6)
     if(!speaker)model.parts.push(src)
     for(const t of speaker?passive:[...passive,src])for(const i of [0,1])link(t.id+':'+i,'Cp:'+i)
     const hz=speaker?100e6:1e5,steps=speaker?600:1000
     const solve=Mixed.analog(validate(model),hz)
     const read=v=>solve.step(speaker?[{id:'Cp',pin:1,ref:0,volts:v,ohms:33}]:[]).diff('Cp:1','Cp:0')
     let rise,fall
     for(let i=0;i<steps;i++)rise=read(5)
     src.value=0
     for(let i=0;i<steps;i++)fall=read(0)
     const factor=Math.pow(1+1/(hz*(speaker?33:1e6)*C),-steps)
     const target=(speaker?5:1)*(1-factor)
     verify(Math.abs(rise-target)<.0001&&Math.abs(fall-target*factor)<.0001,'RC mismatch '+name+' '+rise+' '+fall)
     shape.samples.push({C,hz,steps,rise,fall,target})
    }
   }
   verify(JSON.stringify(q)===signature,'modified original')
   out.push(shape)
  }
  return out
 })
 assert.equal(cases.length,4)
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(cases,null,2))
 console.log('D13',cases.length,'/4 controlled equivalents;',cases.flatMap(t=>t.samples).length,'conditions')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
