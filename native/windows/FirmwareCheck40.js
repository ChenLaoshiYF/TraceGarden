// --check-compiler opens an isolated hidden profile and builds only the bundled Uno heartbeat.
// Firmware40 refuses hardware writes and serial connections in every test profile.
(() => {
 if (!window.traceBench || !Engine.available) return false
 ;(async()=>{
  const check=(ok,label)=>{if(!ok)throw Error(label)}
  const wait=async(f,n=2000)=>{for(let i=0;i<n;i++){if(f())return;await new Promise(r=>setTimeout(r,100))}throw Error('Timeout')}
  try{
   const state=await traceBench.request('status')
   check(state.ok&&/PlatformIO/i.test(state.log),'PlatformIO unavailable '+state.log.slice(0,150))
   const denied=await traceBench.request('compile',{board:'invalid',code:'void setup(){}'}).then(()=>false,()=>true)
   check(denied,'unknown board')
   replace(blank('固件验证'))
   changeView('code');Code40.bind('uno');Code40.loadExample()
   Firmware40.open()
   await wait(()=>!$('#fwBuild40').disabled,220)
   check($('#fwUpload40').disabled,'upload before build')
   $('#fwBuild40').click()
   await wait(()=>!Firmware40.busy())
   check(!$('#fwBinary40').disabled,'build '+$('#fwState40').textContent+' '+$('#log40').textContent.slice(-180))
   const digest=$('#fwStamp40').title
   check(/^[0-9a-f]{64}$/.test(digest),'manifest SHA-256')
   const proof={board:'uno',code:Code40.get(),proof:digest}
   const result=await traceBench.request('binary',proof)
   check(result.files.some(x=>x.name==='firmware.hex'&&atob(x.bytes).startsWith(':')),'Intel HEX')
   for(const override of [{board:'nanoatmega328'},{code:proof.code+' '},{proof:'0'.repeat(64)}]){
    check(await traceBench.request('binary',{...proof,...override}).then(()=>false,()=>true),'stale build')
   }
   // Deliberately no physical upload request, even with a forged port.
   $('#fwBoard40').value='nanoatmega328'
   $('#fwBoard40').dispatchEvent(new Event('change'))
   check($('#fwUpload40').disabled&&$('#fwBinary40').disabled,'stale board UI')
   $('#modal').close()
   $('#editor').value+='// change'
   $('#editor').dispatchEvent(new Event('input'))
   Firmware40.open()
   check($('#fwUpload40').disabled&&$('#fwBinary40').disabled,'stale code UI')
   $('#modal').close()
   $('#editor').value='#include <Arduino.h>\nvoid setup() {}\nvoid loop() {\n  TraceGarden_UNKNOWN_40();\n}\n'
   $('#editor').dispatchEvent(new Event('input'))
   Code40.bind('uno');Firmware40.open()
   await wait(()=>!$('#fwBuild40').disabled,220)
   $('#fwBuild40').click()
   await wait(()=>!Firmware40.busy())
   check($('#fwUpload40').disabled&&$('#fwBinary40').disabled,'failed build UI')
   const jump=$('#jumpError40')
   check(!jump.hidden&&jump.textContent.includes('4 行 3 列'),'diagnostic '+$('#log40').textContent.slice(-440))
   jump.click()
   const editor=$('#editor')
   check(!$('#modal').open&&editor.value.slice(editor.selectionStart,editor.selectionEnd)==='TraceGarden_UNKNOWN_40();','wrong source position')
   window.tgReport={platformio:state.log.trim(),target:'uno',digest,format:'hex',rejected:7,diagnostic:[4,3],devicesWritten:0}
   window.tgSmokeResult='PASS'
  }catch(e){window.tgSmokeResult=String(e)}
 })()
 return true
})()
