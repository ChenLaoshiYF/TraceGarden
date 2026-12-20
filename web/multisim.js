/* PKWARE DCL lookup values from node-pkware 5.9.1
MIT License

Copyright (c) 2024 Lajos Mészáros

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
const Multisim=(()=>{
 'use strict'
 const LenBase=[0,1,2,3,4,5,6,7,8,10,14,22,38,70,134,262]
 const ExLenBits=[0,0,0,0,0,0,0,0,1,2,3,4,5,6,7,8]
 const LenCode=[5,3,1,6,10,2,12,20,4,24,8,48,16,32,64,0]
 const LenBits=[3,2,3,3,4,4,4,5,5,5,5,6,6,6,7,7]
 const DistCode=[3,13,5,25,9,17,1,62,30,46,14,54,22,38,6,58,26,42,10,50,18,34,66,2,124,60,92,28,108,44,76,12,116,52,84,20,100,36,68,4,120,56,88,24,104,40,72,8,240,112,176,48,208,80,144,16,224,96,160,32,192,64,128,0]
 const DistBits=[2,4,4,5,5,5,5,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8]
 const ChCodeAsc=[1168,4064,2016,3040,992,3552,1504,2528,480,184,98,3808,1760,34,2784,736,3296,1248,2272,224,3936,1888,2912,864,3424,1376,4672,2400,352,3680,1632,2656,15,592,56,608,80,3168,912,216,66,2,88,432,124,41,60,152,92,9,28,108,44,76,24,12,116,232,104,1120,144,52,176,1808,2144,49,84,17,33,23,20,168,40,1,784,304,62,100,30,46,36,1296,14,54,22,68,48,200,464,208,272,72,1552,336,96,136,4000,7,38,6,58,27,26,42,10,11,528,4,19,50,3,29,18,400,13,21,5,25,8,120,240,112,656,1040,16,1952,2976,928,576,7232,3136,5184,1088,6208,2112,4160,64,8064,3968,6016,1920,7040,2944,4992,896,7552,3456,5504,1408,6528,2432,4480,384,7808,3712,5760,1664,6784,2688,4736,640,7296,3200,5248,1152,6272,2176,4224,128,7936,3840,5888,1792,6912,2816,4864,3488,1440,2464,416,3744,1696,2720,672,3232,1184,2208,160,3872,1824,2848,800,3360,1312,2336,288,3616,1568,2592,544,3104,1056,2080,32,4032,1984,3008,960,3520,1472,2496,448,3776,1728,2752,704,3264,1216,2240,192,3904,1856,2880,832,768,3392,7424,3328,5376,1344,1280,6400,2304,2368,4352,256,7680,3584,320,5632,1536,6656,3648,1600,2624,2560,4608,512,7168,3072,5120,1024,6144,2048,4096,0]
 const ChBitsAsc=[11,12,12,12,12,12,12,12,12,8,7,12,12,7,12,12,12,12,12,12,12,12,12,12,12,12,13,12,12,12,12,12,4,10,8,12,10,12,10,8,7,7,8,9,7,6,7,8,7,6,7,7,7,7,8,7,7,8,8,12,11,7,9,11,12,6,7,6,6,5,7,8,8,6,11,9,6,7,6,6,7,11,6,6,6,7,9,8,9,9,11,8,11,9,12,8,12,5,6,6,6,5,6,6,6,5,11,7,5,6,5,5,6,10,5,5,5,5,8,7,8,8,10,11,11,12,12,12,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,13,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,13,12,13,13,13,12,13,13,13,12,13,13,13,13,12,13,13,13,12,12,12,13,13,13,13,13,13,13,13,13,13,13]

 // Fixed PKWARE DCL codes, least significant bit first.
 function lookup(codes,bits){
  const n=Math.max(...bits),t=new Uint16Array(1<<n)
  for(let i=0;i<bits.length;i++)for(let j=codes[i];j<t.length;j+=1<<bits[i])t[j]=(i<<5)|bits[i]
  return t
 }
 const literals=lookup(ChCodeAsc,ChBitsAsc),lengths=lookup(LenCode,LenBits),offsets=lookup(DistCode,DistBits)
 function check(ok){if(!ok)throw Error('Multisim 容器损坏、数据超限或编码暂不支持。')}
 function block(src,out){
  const ascii=src[0],size=src[1]
  check((ascii===0||ascii===1)&&size>=4&&size<=6)
  let bit=16,pos=0
  function peek(){
   const p=bit>>>3
   return (src[p]|(src[p+1]<<8)|(src[p+2]<<16))>>>(bit&7)
  }
  function take(n){
   const v=peek()&((1<<n)-1)
   bit+=n;check(bit<=src.length*8);return v
  }
  function decode(t){
   const v=t[peek()&(t.length-1)]
   check(v>0)
   take(v&31)
   return v>>>5
  }
  while(bit<src.length*8){
   if(take(1)===0){
    check(pos<out.length)
    out[pos++]=ascii?decode(literals):take(8)
   }else{
    const i=decode(lengths),n=2+LenBase[i]+take(ExLenBits[i])
    if(n===519){check(pos===out.length);return}
    const shift=n===2?2:size
    const back=(decode(offsets)<<shift)+take(shift)+1
    check(back<=pos&&n<=out.length-pos)
    for(let j=0;j<n;j++){out[pos]=out[pos-back];pos++}
   }
  }
  throw Error('压缩块提前结束。')
 }
 function unpack(bytes){
  const header='MSMCompressedElectronicsWorkbenchXML'
  check(bytes.length>header.length+8&&new TextDecoder().decode(bytes.subarray(0,header.length))===header)
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  let p=header.length
  function read(){check(p+4<=bytes.length);const n=view.getUint32(p,true);p+=4;return n}
  const total=read()
  check(read()===0&&total>0&&total<=24*1024*1024)
  const out=new Uint8Array(total)
  let end=0,blocks=0
  while(end<total){
   const n=read(),size=read()
   check(++blocks<=1024&&n>0&&n<=total-end&&size>2&&size<=bytes.length-p)
   block(bytes.subarray(p,p+size),out.subarray(end,end+n))
   end+=n;p+=size
  }
  return out
 }
 const text=s=>String(s||'').replace(/^&ASC/,'').trim().slice(0,160)
 function parse(bytes){
  const s=new TextDecoder().decode(unpack(bytes)).replace(/\x00(?="\s*\/>)/g,'')
  check(!/<!\s*(?:DOCTYPE|ENTITY)/i.test(s))
  const root=new DOMParser().parseFromString(s,'application/xml').documentElement
  check(root.tagName==='MSMElectronicsWorkbench'&&!root.querySelector('parsererror'))
  const version=root.getAttribute('Schema')||'未声明'
  const ports=new Map(),nodes=new Map(),aliases=new Map(),components=[]
  const elements=root.querySelectorAll('CiComponent,CiNode,CiPort')
  check(elements.length<=64000)
  for(const t of elements){
   const id=t.parentElement.getAttribute('CiID'),name=text(t.getAttribute('LocalName'))
   if(!id)continue
   if(t.tagName==='CiPort')ports.set(id,name)
   if(t.tagName==='CiNode'){
    // A single logical net can have multiple disconnected drawings in one sheet.
    // Never join local labels across different Circuit identifiers.
    const circuit=t.getAttribute('Circuit'),raw=t.getAttribute('LocalName')
    const key=circuit&&name?JSON.stringify([circuit,raw]):''
    if(key&&!aliases.has(key))aliases.set(key,id)
    const net=key?aliases.get(key):id
    for(const k of t.querySelectorAll(':scope > Ports > Item')){
     const port=k.getAttribute('CiID')
     if(!port)continue
     check(!nodes.has(port)||nodes.get(port).id===net)
     nodes.set(port,{id:net,name})
    }
   }
   if(t.tagName==='CiComponent')components.push({t,id,name})
  }
  if(!components.length)throw Error('Multisim 工程缺少 CiComponent 电路条目，无法推断电气连接。')
  check(components.length<=1000)
  const parts=[]
  for(const {t,id,name} of components){
   const contacts=Array.from(t.querySelectorAll(':scope > Ports > Item'),(p,i)=>{
    const pin=p.getAttribute('CiID'),n=nodes.get(pin)
    return {label:ports.get(pin)||String(i+1),number:String(i+1),net:n?'MS_'+n.id:'',name:n?.name}
   })
   const kinds=Array.from(t.querySelectorAll(':scope > Attributes > Item > CiaCollString > strings > Item')).slice(0,4).map(v=>text(v.getAttribute('Value')))
   const expr=text(t.querySelector('CiaSpiceTmpltExprt')?.getAttribute('String'))
   const params=Array.from(t.querySelectorAll(':scope > Attributes > Item > CiaParamList > doubles > Item')).map(x=>Number(x.getAttribute('Value')))
   parts.push({id,name,contacts,kinds,expr,params})
  }
  return {version,program:text(root.querySelector('Project')?.getAttribute('ProgramVersion')),parts}
 }
 return {unpack,parse}
})()
