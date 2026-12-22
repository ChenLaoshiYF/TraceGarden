function tiles(im){
 const found=[],{w,h,g}=im,W=Math.round(w*.56),H=Math.round(h*.56)
 for(const x of [0,w-W])for(const y of [0,h-H]){
  const data=new Uint8Array(W*H)
  for(let j=0;j<H;j++)data.set(g.subarray((y+j)*w+x,(y+j)*w+x+W),j*W)
  for(const b of locatePaper({w:W,h:H,g:data},Joint20,-.9)){
   if(b.x<4||b.y<4||b.x+b.w>=W-4||b.y+b.h>=H-4)continue
   b.x+=x;b.y+=y
   const p=Paper.predict(Paper.sample(im,b))
   found.push({...b,type:b.category,votes:1,margin:b.score,agreement:p.type===b.category})
  }
 }
 return found
}
// Evaluation only. Avoid adding an overlapping proposal to the editable board.
function mergeTiles(im){
 const items=Hand18.find(im,true)
 for(const t of tiles(im).sort((a,b)=>b.score-a.score)){
  if(t.score<0&&(!t.agreement||t.score<-.65))continue
  if(items.some(p=>Math.hypot((t.x+t.w/2-p.x-p.w/2)/t.w,(t.y+t.h/2-p.y-p.h/2)/t.h)<.45))continue
  items.push(t)
 }
 return items
}
