// Regenerate platform launchers from the original vector, without web access.
const {chromium}=require('playwright')
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..')
const write=(f,data)=>fs.writeFileSync(path.join(root,f),data)
const svg=fs.readFileSync(path.join(root,'web/mark.svg'),'utf8').trim()
async function build(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const p=await browser.newPage()
  await p.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`)
  const xml=await p.evaluate(()=>{
   const paths=[]
   for(const e of document.querySelectorAll('path,circle')){
    let d=e.getAttribute('d')
    if(!d){
     const x=Number(e.getAttribute('cx')),y=Number(e.getAttribute('cy')),r=Number(e.getAttribute('r'))
     d=`M${x-r},${y}a${r},${r} 0,1 0,${2*r} 0a${r},${r} 0,1 0,${-2*r} 0`
    }
    paths.push(`    <path android:fillColor="${e.getAttribute('fill')}" android:pathData="${d}"/>`)
   }
   return paths.join('\n')
  })
  write('native/android/res/drawable/circuit.xml',`<vector xmlns:android="http://schemas.android.com/apk/res/android"
 android:width="108dp" android:height="108dp" android:viewportWidth="192" android:viewportHeight="192">
 <group android:translateX="32" android:translateY="32">
${xml}
 </group>
</vector>
`)
  write('harmony/AppScope/resources/base/media/trace_mark.svg',svg.replace('rx="27"','rx="0"').replace('x="2" y="2" width="124" height="124"','x="0" y="0" width="128" height="128"')+'\n')
  const dims=[16,20,24,32,40,48,64,96,128,256],chunks=[]
  const head=Buffer.alloc(6+16*dims.length)
  head.writeUInt16LE(1,2);head.writeUInt16LE(dims.length,4)
  let offset=head.length
  for(const [i,size] of [...dims,1024].entries()){
   await p.setViewportSize({width:size,height:size})
   const png=await p.screenshot({omitBackground:true})
   if(size===1024){write('native/macos/Mark.png',png);break}
   const ix=6+16*i
   head[ix]=head[ix+1]=size%256
   head.writeUInt16LE(1,ix+4);head.writeUInt16LE(32,ix+6)
   head.writeUInt32LE(png.length,ix+8);head.writeUInt32LE(offset,ix+12)
   chunks.push(png);offset+=png.length
  }
  write('desktop/TraceGarden.ico',Buffer.concat([head,...chunks]))
  write('native/windows/TraceGarden.ico',Buffer.concat([head,...chunks]))
 }finally{await browser.close()}
}
build().catch(e=>{console.error(e);process.exitCode=1})
