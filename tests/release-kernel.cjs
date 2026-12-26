// Partial pages used for format round trips need the same contact solver as the app.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const html=fs.readFileSync(path.join(root,'harmony/entry/src/main/resources/rawfile/index.html'),'utf8')
const code=html.match(/const CORE_WASM='([A-Za-z0-9+/=]+)'/)[1]
module.exports=async page=>{
 await page.evaluate(bytes=>{window.CORE_WASM=bytes},code)
 await page.addScriptTag({path:path.join(root,'web/engine.js')})
 assert.ok(await page.evaluate(()=>Engine.ready),'Packaged Rust engine unavailable')
}
