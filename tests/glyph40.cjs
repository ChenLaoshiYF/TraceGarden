// EAGLE plot fonts draw # as two separate verticals followed by crossbars.
// A capital I or adjacent II must stay distinct, including after PDF scaling.
'use strict'
const assert=require('node:assert/strict')
const g=require('../web/glyph32.js')
const vertical=[0,6,0,0], I=[[0,6,2,6],[1,6,1,0],[0,0,2,0]]
const hash=[[1,6,1,0],[3,0,3,6],[0,2,3,2],[3,2,4,2],[0,4,4,4]]
const horizontal=([x,y,u,v])=>[[x,y],[u,v]]
let checks=0
for(const scale of [.45,.66,.9,1,1.33]){
 const make=(lines,at)=>lines.map(x=>({fill:false,ink:'#505050',lines:[horizontal(x).map(([u,v])=>[at+u*scale,24+v*scale])],curves:[]}))
 const recover=(strokes)=>g.recover({words:[],paths:strokes}).words.map(w=>w.s)
 const stem=make(I,15),left=15+3*scale
 assert.deepEqual(recover([...stem,...make(hash,left)]),['I#'])
 assert.deepEqual(recover([...stem,...make(I,left)]),['II'])
 assert.deepEqual(recover([...stem,...make([vertical],left)]),['II'])
 const split=make(hash,left)
 split[1].ink='#008000'
 assert.ok(!recover([...stem,...split]).some(s=>s.includes('#')))
 assert.ok(!recover([...stem,...make(hash.slice(0,-1),left)]).some(s=>s.includes('#')))
 checks+=5
}
console.log('PASS',checks,'vector label checks · hash / I / II / mixed ink / missing stroke')
