// Probe one emitter at a time on the imported wiring. The internal LED
// and 33 ohm GPIO outputs are hypothetical. No changes to original files.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await browser.newPage()
  await page.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
  const cases=await page.evaluate(async corrected=>{
   const records=[]
   const ok=(x,s)=>{if(!x)throw Error(s)}
   const norm=t=>t.match(/^[AD]\d+/)?.[0]
   const programs=PROGRAMS.filter(([f])=>f.endsWith('/Matrix.ino')).map(([f,s])=>{
    const code=atob(s).replace(/\/\/[^\n]*/g,'')
    function pins(names){
     const match=code.match(new RegExp('(?:'+names+')Pins\\[8\\]\\s*=\\s*\\{([^}]+)\\}'))
     return match[1].split(',').map(k=>+k<14?'D'+Number(k):'A'+(k-14))
    }
    return {f,row:pins('row|reihen'),col:pins('col|spalten')}
   })
   ok(programs.length===2&&['row','col'].every(k=>String(programs[0][k])===String(programs[1][k])),'firmware tables')
   for(const [name,data] of EXAMPLES){
    if(!/(?:\/7Segment_direct|\/Matrix|\/Mood-Light|\/LED-Matrix(?:_simple)?)\.fzz$/.test(name))continue
    const {project:q}=await Fritzing.read(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name))
    q.breadboard=false;validate(q)
    const edited=corrected&&['core/7Segment_direct.fzz','core/obsolete/Matrix.fzz'].includes(name)
    if(corrected&&!edited)continue
    if(edited){
     const pair=(a,b)=>q.wires.filter(w=>[w.a,w.b].includes(a)&&[w.a,w.b].includes(b))
     if(name.includes('7Segment')){
      const ww=pair('Digit1:4','Arduino1:32')
      ok(ww.length===1&&q.parts.find(p=>p.id==='Digit1').pins[3]==='Segment C','C pin')
      const w=ww[0]
      w[w.a==='Digit1:4'?'a':'b']='Digit1:3'
      w.bb=[];w.sch=[];w.pcb=[];w.unrouted=true
     }else{
      const ww=pair('R5:0','Arduino1:26')
      ok(ww.length===1&&pair('R5:0','Arduino1:23').length===1,'shared net')
      q.wires=q.wires.filter(w=>w!==ww[0])
     }
     q.name+=' · 逻辑换线试验'
     validate(q)
    }
    const old=JSON.stringify(q),u=q.parts.find(Lab32.uno),raw=Lab32.dc(q,false)
    const key=(p,i)=>p.id+':'+i,net=(p,i)=>raw.pinNet[key(p,i)]
    const pins=new Map()
    u.pins.forEach((s,i)=>{
     const id=norm(s)
     if(!id)return
     if(!pins.has(net(u,i)))pins.set(net(u,i),new Map())
     pins.get(net(u,i)).set(id,key(u,i))
    })
    const supply=key(u,u.pins.indexOf('5V')),ground=key(u,u.pins.indexOf('GND'))
    const loads=q.parts.filter(p=>p.type==='custom'&&p!==u)
    const samples=[],alerts=[],missing=[]
    for(const v of pins.values())if(v.size>1)alerts.push([...v.keys()])
    const at=(dev,i)=>key(dev,i)
    function probe(a,b,high,low,vf=2,basePort){
     ok(high&&low, name+" no drive")
     const clone=structuredClone(conductive(q))
     clone.parts=clone.parts.filter(p=>p.type!=='note')
     let serial=0
     const wire=(x,y)=>clone.wires.push({id:'ZZW'+serial++,a:x,b:y})
     const part=(id,type,value)=>clone.parts.push({...template(type),id,value})
     part('ZZV','battery',5);wire('ZZV:0',supply);wire('ZZV:1',ground)
     part('ZZD','led',vf);wire('ZZD:0',a);wire('ZZD:1',b)
     const drive=(id,terminal,to)=>{
      part(id,'resistor',33);wire(id+':0',terminal);wire(id+':1',to)
     }
     if(high!==supply)drive('ZZH',high,supply)
     if(basePort)drive('ZZB',basePort,ground)
     drive('ZZL',low,ground)
     const on=Engine.analyze(clone)
     const line=clone.wires.find(w=>w.a==='ZZL:1')
     line.b=supply
     const off=Engine.analyze(clone)
     const amps=d=>Math.abs(d.readings.ZZD.current)
     ok(on.ok&&off.ok&&amps(on)>1e-5&&amps(off)<1e-7,name+' '+a+' '+b+' '+amps(on)+' '+amps(off))
     samples.push({a,b,high,low,on:amps(on),off:amps(off)})
    }
    const direct=(p,i,table)=>{
     const available=pins.get(net(p,i))
     if(!available)return
     const t=[...available.keys()].filter(s=>!table||table.includes(s))
     if(t.length===1)return available.get(t[0])
    }
    const series=(p,i,table)=>{
     const n=net(p,i)
     const r=q.parts.find(t=>t.type==='resistor'&&[0,1].some(j=>net(t,j)===n))
     ok(r?.value===220,'series '+name)
     return direct(r,net(r,0)===n?1:0,table)
    }
    for(const m of loads){
     const pairs=m.pins.map((s,i)=>({s,i,id:at(m,i)}))
     if(m.moduleId==='7segment13an'){
      const common=pairs.filter(t=>t.s==='common anode')
      ok(common.length===2&&net(m,common[0].i)===net(m,common[1].i),'anodes')
      for(const t of pairs.filter(t=>t.s.startsWith('Segment '))){
       const low=direct(m,t.i)
       if(!low){missing.push(m.id+'.'+t.s);continue}
       probe(common[0].id,t.id,direct(m,common[0].i),low)
      }
     }else if(name.includes('Mood-Light')){
      const common=pairs.find(t=>t.s==='common anode')
      ok(raw.pinNet[common.id]===raw.pinNet[supply],'5V')
      for(const t of pairs.filter(t=>t.s.includes('cathode')))probe(common.id,t.id,supply,series(m,t.i),t.s.includes('blue')?3:2)
     }else if(m.pins.length===16){
      const r=programs[0],rows=pairs.filter(t=>direct(m,t.i,r.row)),cols=pairs.filter(t=>!rows.includes(t))
      ok(rows.length===8&&cols.length===8,'matrix size')
      const hi=cols.map(t=>series(m,t.i,r.col)),lo=rows.map(t=>direct(m,t.i,r.row))
      ok(new Set([...hi,...lo]).size===16&&[...hi,...lo].every(Boolean),'port coverage')
      for(const [i,c] of cols.entries())for(const [j,d] of rows.entries())probe(c.id,d.id,hi[i],lo[j])
     }else{
      const rows=pairs.filter(t=>t.s.startsWith('Row')),cols=pairs.filter(t=>t.s.startsWith('Column'))
      ok(rows.length===7&&cols.length===5,'5x7')
      for(const c of cols)for(const d of rows){
       let high=direct(m,c.i)
       if(!high){
        const pnp=q.parts.find(p=>p.type==='pnp'&&net(p,p.pins.indexOf('C'))===net(m,c.i))
        ok(pnp&&net(pnp,pnp.pins.indexOf('E'))===raw.pinNet[supply],'PNP')
        const base=net(pnp,pnp.pins.indexOf('B'))
        const r=q.parts.find(t=>t.type==='resistor'&&[0,1].some(j=>net(t,j)===base))
        ok(r?.value===1000,'base resistor')
        const port=direct(r,net(r,0)===base?1:0)
        ok(port,'base IO')
        // Current sinking base, emitter sources from the existing 5 V rail.
        probe(c.id,d.id,supply,direct(m,d.i),2,port)
        samples.at(-1).base=port
       }else probe(c.id,d.id,high,direct(m,d.i))
      }
     }
    }
    ok(old===JSON.stringify(q),'changed')
    records.push({name,samples,alerts,missing,trial:edited?q:undefined})
   }
   return records
  },process.argv.includes('--rewire'))
  for(const r of cases)console.log(r.name,r.samples.length,r.alerts,r.missing)
  const trial=process.argv.includes('--rewire')
  assert.equal(cases.length,trial?2:7)
  const total=cases.flatMap(t=>t.samples).length
  assert.equal(total,trial?92:293)
  const missing=cases.flatMap(t=>t.missing)
  assert.equal(missing.length,4)
  assert.ok(missing.every(t=>t.endsWith(trial?'Segment DP':'Segment C')))
  assert.deepEqual(cases.flatMap(t=>t.alerts),trial?[]:[['A4','D13']])
  if(process.argv[2]&&!process.argv[2].startsWith('--')){
   fs.writeFileSync(process.argv[2],JSON.stringify(cases,null,2))
   if(trial)for(const r of cases)fs.writeFileSync(process.argv[2]+'.'+path.basename(r.name,'.fzz')+'.tgarden',JSON.stringify(r.trial,null,2))
  }
  console.log(trial?'D15 92 /92 (A-G and 8x8), DP disconnected':'D14 293 /297 (including DP)')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
