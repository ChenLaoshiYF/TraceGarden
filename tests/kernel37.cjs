// Headless numerical checks against the JS and Wasm actually embedded in the
// offline document. No UI emulation, mocked terminal readings or test solver.
'use strict'
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const root=path.join(__dirname,'..')
function kernel(){
 const page=fs.readFileSync(path.join(root,'harmony/entry/src/main/resources/rawfile/index.html'),'utf8')
 const CORE_WASM=page.match(/const CORE_WASM='([A-Za-z0-9+/=]+)'/)[1]
 const c=vm.createContext({PARTS:[],atob,console,structuredClone,CORE_WASM,setTimeout,performance})
 c.window=c
 const files=['web/engine','web/meter','data/vendor/avr23',...['art','model','leadfit','nucleo40','controllers','board-art40','benches','physical37','review','copper','layout','weights','lab','power33','signals','mixed','parallel','rack','lab32'].map(f=>'web/'+f)]
 for(const file of files){
  const script=fs.readFileSync(path.join(root,file+'.js'),'utf8').replaceAll('\r\n','\n')
  if(!page.includes(script))throw Error(file+' differs from packaged script. Rebuild before checking.')
  vm.runInContext(script,c,{filename:file+'.js'})
 }
 return {
  async evaluate(fn,project){
   c.projectForTest=structuredClone(project)
   const result=await vm.runInContext('('+fn.toString()+')(projectForTest)',c,{timeout:15000})
   return structuredClone(result)
  }
 }
}
module.exports={kernel}