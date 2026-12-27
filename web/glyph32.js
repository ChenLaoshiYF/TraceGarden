// Recover stroked CAD text from adjacent pen paths. Normalize geometry in
// sixths of cap height; keep unknown letters, never silently complete a model.
const Glyph32=(()=>{
 function groups(paths){
  const glyphs=[]
  let prev
  for(const p of paths){
   if(p.fill||p.lines.length!==1||p.curves.length||!['#505050','#808080','#008000','#808000'].includes(p.ink)){prev=null;continue}
   const [[x,y],[X,Y]]=p.lines[0]
   const l=Math.min(x,X),r=Math.max(x,X),t=Math.min(y,Y),b=Math.max(y,Y)
   if(r-l>11||b-t>11){prev=null;continue}
   if(!prev||prev.ink!==p.ink||l>prev.r+.1||r<prev.l-.1||t>prev.b+1.3||b<prev.t-1.3||Math.max(prev.r,r)-Math.min(prev.l,l)>12||Math.max(prev.b,b)-Math.min(prev.t,t)>12){
    prev={l,r,t,b,ink:p.ink,paths:[]};glyphs.push(prev)
   }
   Object.assign(prev,{l:Math.min(prev.l,l),r:Math.max(prev.r,r),t:Math.min(prev.t,t),b:Math.max(prev.b,b)})
   prev.paths.push(p)
  }
  // The two uprights of a number sign do not touch until the crossbars
  // arrive. Joining only the full outlined glyph preserves adjacent I's.
  const out=[]
  for(const g of glyphs){
   const a=out.at(-1)
   if(a&&a.ink===g.ink&&a.paths.length===1&&g.paths.length===4&&
      a.l===a.r&&a.l>g.l&&a.r<g.r&&Math.abs(a.b-g.b)<.12&&Math.abs(a.t-g.t)<.12){
    const joined={...g,paths:[a.paths[0],...g.paths]}
    if(signature(joined)==='16103036023232420444'){out[out.length-1]=joined;continue}
   }
   out.push(g)
  }
  return out
 }
 function signature(g){
  const pitch=Math.max(g.r-g.l,g.b-g.t)/6
  const code=n=>Math.round(n/pitch)
  return g.paths.map(p=>p.lines[0].map(([x,y])=>''+code(x-g.l)+code(y-g.t)).join('')).join('')
 }
 const map={"16103036023232420444":"#","022020260646":"1","000606363645454141303000":"D","4130301010010105051616363645":"C","060000303041414343343404":"P","06020220204242460343":"A","460606424241413030101001":"2","41303010100101020213133333444445453636161605":"S","01101030304141424233332333444445453636161605":"3","0060":"-","060000464640":"N","062616100020":"I","26200040":"T","050101101030304141454536361616050541":"0","0640":"/","30101001010505161636364545414130":"O","363030030343":"4","0600003030414143433434042446":"R","400000030322223232434345453636161605":"5","260404020220":"(","062424222200":")","413030101001010505161636364545434323":"G","0004042626444440":"V","0600003030414142423333444445453636060333":"B","015151601210":"+","402121030305051616363645454444333303":"6","0600002222404046":"M","4000000606460323":"E","00050516163636454540":"U","00464006":"X","00060646":"L","060000400323":"F","03633036":"+","011010303041414242333344444545363616160505040413130202011333":"8","0516163636454541413030101001010202131343":"9","001010160636":"1","000604401346":"K","060003434046":"H","0066066003633630":"*","0006062424464640":"W","6000":"-","56161605050101101050506161636303":"e","404646161605050303121242":"d","000606363645454343323202":"b","00060312123232434346":"h","161111200323":"f"}
 Object.assign(map,{"0040404141050506": "7", "0006": "I", "0600": "I", "015151601210": "t", "101515260121": "t"})
 function outlines(v){
  const groups=[]
  for(const p of v.paths){
   if(!p.fill||p.ink||p.lines.length+p.curves.length<4)continue
   const parts=[...p.lines,...p.curves].map(l=>({l:Math.min(l[0][0],l[1][0]),r:Math.max(l[0][0],l[1][0]),line:l})).sort((a,b)=>a.l-b.l)
   const line=[]
   for(const g of parts){
    if(!line.length||line.at(-1).r<g.l-.015)line.push({l:g.l,r:g.r,paths:[]})
    const a=line.at(-1);a.r=Math.max(g.r,a.r);a.paths.push({lines:[g.line]})
   }
   for(const a of line){
    const ys=a.paths.flatMap(p=>p.lines[0].map(x=>x[1]))
    a.b=Math.max(...ys);a.t=Math.min(...ys)
   }
   if(line.length&&line.length<90)groups.push(line)
  }
  return groups
 }
 const contours={"06050525460621020201012025212020202525454546":"1","2606060000202111111515254121204125354626354443415546444341535355":"D","16060600003034141416211111131323422123423040433452434052":"P","060546060515120202101514102011121545151514232111241523233121203033242332323132324233304242424546":"2","1606060000104611111111121216104556464440405045445056":"N","0600001016061016":"I","0514260502020210130213131415102011121212122223131525211122333323462631212040254533334433334341314444454443435141444440514353544653545454":"S","03110503160511301113131531113616153541313040354546365434343333635241455565464051515255546365":"G","04141604120202102616102014251112211123131313132323323423312120304626253533334233334332323231343435343042444642424344":"3","1503030101202615111313152111152545262535204131213533333143454143":"0","050303111605113011131315361631111535304046364131355452415446405151525454":"C","350505040430141414341414311431313131304046363635343145464044444445454445":"4","0503031116051130111313153616311115354636354530404131554653414553405163555163":"O","160606202416442432242444203031323131313132314432306656446656":"A","1606060000303414141631111113133346344131334330403356533342414342564640525253":"R","051516051303030000402616152513131113132241112313452625353323224334333534444543444041":"5","060000104606101515454546":"L","3101010000402616162424312426332441334041":"7","060000505606511111131343431313151555434350515556":"E","260000101034362634353534345060365060":"V","15030311261511201113131213141415211123131525122233232535352631212041223334333534413144353344":"6","21010100005036262621313651315051":"T","16040403020101100313130226161020131414251112121223131313211112232030322133232332362625353232333342333343343335343042443642424344":"8","16060600001011111111111212161211103436123636343535353535353452363450515250605652665652516066":"M","0302021105151605240311202616111212131525211113233424352625352333312120313333333432313533333243353143":"9","0620160620162020":"/","0400001005041605101414152616152525454626454455464440405054555054":"U","26060600002021111113132323131315152520413121233244232535462632314233334332323544414254464354":"B","0100006061016061":"-","010011010020111131112020203041313041424141515142516061516061":"-","160606000010231414161013134046235023235640505646":"K","14000010101324141324242323303124303031313231443230435444434444444443435060545060":"W","040000100604260610141415151515253626253545363543434040504545454546454646564650555556":"U","0414260414151525312121202040362625252534343144364044":"J","330303030333363636333330303033363033336363336363":"+","001001001606060110101011111111111120131611133111203031313040413142414642564640525256":"N","0200006062026062":"-","160606232300001033161032563332405033335640505656":"X","1606060000101016":"I","230303020232261515233426322020404634326240326343435555466263":"*","160606000010141414161014143236144224244632424636":"K","00100100060116061011111111201316111321112020312120303031":"R","0414160412020210261610201425111221112313131313232332342331212030462625354233334332323231343435343042444642424344":"3","1606060000401113134344141416411143444041":"F","12020201011115122615111010101011112122121215151515252626252521222526":"T","06040413120202302606132214141415231415252112312133233626253522423131304143333544453642314444424245454443464556464152525454555555665655656566":"a","050404222605141512141525221226262222253532223526223235343432323232303040353536353636463640454546":"d","150303113615113053131315124211121535311141313053354555364544424144555353":"e","240000100605160605151524161610222516242422232323242523242423233040243040":"y","16060600001012121212121212121316101212132212122222222232332233333636363332333336":"h","160606000010431313161013134346434340405056465056":"H","240000101033362626243350343650345050":"Y"}
 function recover(v,inventory=false){
  const extra=inventory===true?{'05161626263535302040':'J','00010123234141402326':'Y','00404041410505060646':'Z','050101101030304141454536361616052446':'Q'}:{}
  if(v.words.length)return v
  const words=[],omit=new Set()
  for(const rot of [false,true]){
   const filtered=v.paths.filter(p=>!omit.has(p))
   const list=rot?filtered.map(p=>({...p,origin:p,lines:p.lines.map(l=>l.map(([x,y])=>[-y,x]))})):filtered
   let line=[]
   function flush(){
    if(!line.length||line.length>120||line.length===1&&!/^\d$/.test(map[signature(line[0])]))return
    const s=line.map(g=>map[signature(g)]||extra[signature(g)]||'?').join('')
    if(!/[A-Za-z0-9]/.test(s)||s.split('?').length>1+line.length*.24)return
    const l=Math.min(...line.map(g=>g.l)),r=Math.max(...line.map(g=>g.r)),b=Math.max(...line.map(g=>g.b)),t=Math.min(...line.map(g=>g.t))
    const x=(l+r)/2,y=(t+b)/2
    words.push({s,x:rot?y:x,y:rot?-x:y,w:r-l,h:b-t,stroke32:true,...(inventory===true?{ink:line[0].ink}:{})})
    for(const g of line)for(const p of g.paths)omit.add(p.origin||p)
   }
   for(const g of groups(list)){
    const a=line.at(-1)
    // A minus is centered on the cap, so its bottom is above the baseline.
    // Only absorb a short, same-colour suffix inside a label, never a net.
    const minus=a&&['#505050','#808080'].includes(g.ink)&&map[signature(g)]==='-'&&
     g.r-g.l<(a.b-a.t)*.93&&g.r-g.l>(a.b-a.t)*.28&&Math.abs(g.b-(a.b+a.t)/2)<(a.b-a.t)*.17&&
     g.l-a.r<(a.b-a.t)*.58&&/^[A-Za-z0-9]$/.test(map[signature(a)]||'')
    const pre=line.at(-2)
    const suffix=pre&&map[signature(a)]==='-'&&Math.abs(g.b-pre.b)<.44&&Math.abs(g.t-pre.t)<.44&&
     g.l-a.r<(pre.b-pre.t)*.55&&/^[A-Za-z0-9]$/.test(map[signature(g)]||'')
    if(a&&(g.ink!==a.ink||g.l<a.r-.02||g.l>a.r+Math.max(2.2,(a.b-a.t)*.78)||!minus&&!suffix&&Math.abs(g.b-a.b)>1.45)){
     flush();line=[]
    }
    line.push(g)
   }
   flush()
  }
  // Assembly exclusions use the symbol ink. Read only full adjacent codes
  // there and leave the actual symbol strokes available to the pin detector.
  const red=groups(v.paths.map(p=>p.ink==='#800000'?{...p,ink:'#505050'}:{...p,ink:''}))
  for(let i=0;i<red.length;i++){
   const letters=red.slice(i,i+7)
   const code=letters.map(g=>map[signature(g)]||'?').join('')
   if(code!=='NOTUSED')continue
   const g=letters[0],h=g.b-g.t
   if(h<2||!letters.every((z,j)=>Math.abs(z.t-g.t)<.5&&Math.abs(z.b-g.b)<.5&&(!j||z.l>letters[j-1].r&&z.l-letters[j-1].r<h*1.7)))continue
   words.push({s:'NOT USED',x:(g.l+letters[6].r)/2,y:(g.t+g.b)/2,h,w:letters[6].r-g.l,stroke32:true})
  }
  for(const list of outlines(v)){
   const s=list.map(g=>contours[signature(g)]||'?').join('')
   if(!/[A-Z0-9]/.test(s)||s.split('?').length>1+list.length*.2)continue
   const l=list[0].l,r=list.at(-1).r,t=Math.min(...list.map(g=>g.t)),b=Math.max(...list.map(g=>g.b))
   if(b-t>16||r-l>260)continue
   words.push({s,x:(l+r)/2,y:(b+t)/2,w:r-l,h:b-t,stroke32:true})
  }
  return {...v,words,paths:v.paths.filter(p=>!omit.has(p)),stroke32:words.length}
 }
 return {groups,signature,map,recover,outlines}
})()
if(typeof module!=='undefined')module.exports=Glyph32
