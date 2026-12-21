# Optional local benchmark preparation. PyMuPDF reads the PDF, the editor receives only PNG pixels.
# Supply the named TI application notes locally. No downloads or uploads here.
from pathlib import Path
import fitz, json, sys
home=Path(sys.argv[1])
def render(ids,filename):
 cases=[]
 for n in ids:
  p=fitz.open(home/f'sboa{n}.pdf')[0]
  words=p.get_text('words')
  y=next((a[1] for a in words if a[4]=='Notes' and a[1]>330),615)
  r=fitz.Rect(48,230,560,min(666,y))
  groups=[]
  for d in p.get_drawings():
   for item in d['items']:
    if item[0]!='l':continue
    a,b=item[1:3]
    u,v=abs(b.x-a.x),abs(b.y-a.y)
    if not r.contains(a) or min(u,v)<.35 or max(u,v)>13 or not 1.45<max(u,v)/min(u,v)<2.7:continue
    g=[a,b]
    for i in groups[:]:
     if any(abs(x-z)<.35 for x in i for z in g):
      groups.remove(i);g+=i
    groups.append(g)
  ann=[]
  for group in groups:
   if not 12<=len(group)<=36:continue
   x,y=zip(*group)
   w,h=max(x)-min(x),max(y)-min(y)
   if min(w,h)<2 or not 2.1<max(w,h)/min(w,h)<4.3:continue
   a,b=min(x),min(y)
   ann.append(['resistor',round((a-48)*2.9),round((b-230)*2.9),round((a+w-48)*2.9),round((b+h-230)*2.9)])
  f=home/f'sboa{n}.png'
  p.get_pixmap(matrix=fitz.Matrix(2.9,2.9),clip=r).save(str(f))
  print(n,len(ann),end=' / ')
  cases.append([str(f),ann])
 (home/(filename+'.json')).write_text(json.dumps(cases))
render([261,262,263,264,268,269,270,271,272,274,275,276,281,282,283,284,285,286,287,290,291,292,293,294,295,296,299,300,306,310,313], "annotations")
render([317,322,323,324,325,326,327,331,332,336,349], "extra")
# Add manual boxes where the PDF contains raster or compound paths.
for filename in ['annotations','extra']:
 a=json.loads((home/(filename+'.json')).read_text())
 for f,rows in a:
  n=int(f[-7:-4])
  if n==287:
   for x,y,w,h in [(357,290,31,10),(213,417,31,11),(658,261,31,10),(785,261,31,10),(731,548,11,31),(1017,309,31,11),(1163,309,31,11),(1411,498,11,31)]:
    rows.append(['resistor',x-w//2,174+y-h//2,x+w//2,174+y+h//2])
  if n==299:
   for x,y in [(560,215),(1125,268)]:rows.append(['resistor',x-7,203+y-20,x+7,203+y+20])
  for x,y,w,h in {317:[(153,128,14,5),(238,174,5,14)],331:[(135,170,22,8),(191,127,22,8),(135,198,22,8),(191,256,22,8)],332:[(71,155,8,23),(71,219,8,23),(201,138,23,8),(201,265,23,8),(144,209,23,8)]}.get(n,[]):
   rows.append(['resistor',round((x-w/2)*4.125),round((y-h/2)*4.125),round((x+w/2)*4.125),round((y+h/2)*4.125)])
 (home/(filename+'-gold.json')).write_text(json.dumps(a))
