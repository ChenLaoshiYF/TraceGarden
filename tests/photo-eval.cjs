const fs=require('fs'),{chromium}=require('playwright'),path=require('path')
;(async()=>{const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{ const p=await b.newPage()
 await p.goto(require('url').pathToFileURL(path.resolve(__dirname,'../harmony/entry/src/main/resources/rawfile/index.html')).href)
 const result=[]
 for(const [file,ann] of JSON.parse(fs.readFileSync(process.argv[2],'utf8'))){
 const stats=await p.evaluate(async ([jpg,ann])=>{
 const bmp=await createImageBitmap(new Blob([Uint8Array.from(atob(jpg),s=>s.charCodeAt(0))]))
 const c=document.createElement('canvas'),r=Math.min(1,1500/Math.max(bmp.width,bmp.height))
 c.width=Math.floor(bmp.width*r);c.height=Math.floor(bmp.height*r)
 c.getContext('2d').drawImage(bmp,0,0,c.width,c.height)
 const im=Paper.grayscale(c),boxes=Paper.suggest(im)
 const guesses=boxes.map(v=>Paper.predict(Paper.sample(im,v)).type)
 let hit=0,correct=0,detected=0
 const used=new Set()
 for(const [type,x,y,x2,y2] of ann){
 const a=Math.max(0,Math.round(x*r)),d=Math.max(0,Math.round(y*r)),e=Math.min(c.width,Math.round(x2*r)),f=Math.min(c.height,Math.round(y2*r)),w=e-a,h=f-d
 if(w<1||h<1)continue
 if(Paper.predict(Paper.sample(im,{x:a,y:d,w,h})).type===type)correct++
 for(const [i,t] of boxes.entries()){
 const area=Math.max(0,Math.min(e,t.x+t.w)-Math.max(a,t.x))*Math.max(0,Math.min(f,t.y+t.h)-Math.max(d,t.y))
 if(!used.has(i)&&area/(t.w*t.h+w*h-area)>=.5){detected++;if(guesses[i]===type)hit++;used.add(i);break}
 }
 }
 return {symbols:ann.length,correct,boxes:boxes.length,detected,hit}
 },[fs.readFileSync(file).toString('base64'),ann])
 result.push({file:path.basename(file),...stats})
 }
 console.log(result.length,...['symbols','correct','boxes','detected','hit'].map(k=>[k,result.reduce((n,r)=>n+r[k],0)]))
 fs.writeFileSync(process.argv[3],JSON.stringify(result,null,2))
 }finally{await b.close()}
})()
