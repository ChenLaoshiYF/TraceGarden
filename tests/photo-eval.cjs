const fs=require('fs'),{chromium}=require('playwright'),path=require('path')
;(async()=>{const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{ const p=await b.newPage()
 await p.goto(require('url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 if(process.argv.includes('--tiles'))await p.addScriptTag({path:path.join(__dirname,'tiles20.js')})
 const result=[]
 // Groups of pins that share visible strokes. Index = 2*resistor + side in the annotation manifest.
 // Rails repeated by name and paths through other components are excluded.
 const groups={261:[[0,3,4]],262:[[0,3],[5,6]],263:[[0,7],[3,4]],264:[[0,3]],270:[[1,2]],271:[[0,3]],272:[[1,3,4]],274:[[1,2],[4,7]],275:[[1,2]],276:[[0,3],[4,6]],283:[[0,3]],284:[[1,2,4]],292:[[0,3],[1,4,6]],293:[[1,2]],294:[[0,3]],313:[[0,3],[4,7]],322:[[0,3,6]],323:[[0,2,5]],325:[[0,3],[9,10]],326:[[0,3],[7,8]],327:[[0,7]],331:[[1,2],[5,6]],332:[[1,2,4],[6,9]]}
 for(const [file,ann] of JSON.parse(fs.readFileSync(process.argv[2],'utf8'))){
 const stats=await p.evaluate(async ([jpg,ann,printed,groups,compact,extended])=>{
 const bmp=await createImageBitmap(new Blob([Uint8Array.from(atob(jpg),s=>s.charCodeAt(0))]))
 const c=document.createElement('canvas'),r=Math.min(1,1500/Math.max(bmp.width,bmp.height))
 c.width=Math.floor(bmp.width*r);c.height=Math.floor(bmp.height*r)
 c.getContext('2d').drawImage(bmp,0,0,c.width,c.height)
 const im=Paper.grayscale(c),boxes=extended===3?mergeTiles(im):extended===2?Hand18.find(im,true):extended?Hand18.find(im).filter(b=>Paper.kinds.includes(b.type)):compact?PrintScan.scan(im).filter(b=>b.type==='resistor'):printed?Paper.printed(im):Paper.suggest(im)
 const guesses=boxes.map(v=>v.type||Paper.predict(Paper.sample(im,v)).type)
 let hit=0,correct=0,detected=0
 const used=new Set(),matched=[]
 for(const [index,[type,x,y,x2,y2]] of ann.entries()){
 const a=Math.max(0,Math.round(x*r)),d=Math.max(0,Math.round(y*r)),e=Math.min(c.width,Math.round(x2*r)),f=Math.min(c.height,Math.round(y2*r)),w=e-a,h=f-d
 if(w<1||h<1)continue
 if(Paper.predict(Paper.sample(im,{x:a,y:d,w,h})).type===type)correct++
 for(const [i,t] of boxes.entries()){
 const area=Math.max(0,Math.min(e,t.x+t.w)-Math.max(a,t.x))*Math.max(0,Math.min(f,t.y+t.h)-Math.max(d,t.y))
 if(!used.has(i)&&area/(t.w*t.h+w*h-area)>=.5){detected++;if(guesses[i]===type)hit++;used.add(i);matched[index]=i;break}
 }
 }
 const score={}
 if((printed||compact)&&groups){
  const nets=compact?boxes.map(b=>b.nets):Paper.traces(im,boxes)
  const pin=k=>nets[matched[k>>1]]?.[k%2]
  let tp=0,fp=0,fn=0
  for(let a=0;a<ann.length*2;a++)for(let b=a+1;b<ann.length*2;b++){
   const expected=groups.some(g=>g.includes(a)&&g.includes(b))
   if(pin(a)&&pin(a)===pin(b)){if(expected)tp++;else fp++}
   else if(expected)fn++
  }
  Object.assign(score,{tp,fp,fn})
 }
 return {symbols:ann.length,correct,boxes:boxes.length,detected,hit,...score}
 },[fs.readFileSync(file).toString('base64'),ann,process.argv.includes('--printed'),groups[Number(file.slice(-7,-4))],process.argv.includes("--compact"),process.argv.includes("--tiles")?3:process.argv.includes("--all-symbols")?2:process.argv.includes("--extended")])
 result.push({file:path.basename(file),...stats})
 }
 console.log(result.length,...['symbols','correct','boxes','detected','hit'].map(k=>[k,result.reduce((n,r)=>n+r[k],0)]))
 fs.writeFileSync(process.argv[3],JSON.stringify(result,null,2))
 }finally{await b.close()}
})()
