"""Independent continuous segment, copper, layer and drill checks on Rust trial outputs."""
from pathlib import Path
from math import isfinite,hypot
from collections import Counter
import sys,json
folder=Path(sys.argv[1]).resolve()
rows={r['idx']:r for r in json.loads((folder/'inputs.json').read_text('utf8'))}
def distance(a,b):
 return hypot(max(0,a[0]-b[2],b[0]-a[2]),max(0,a[1]-b[3],b[1]-a[3]))
def check(r,data):
 x,y,w,h,n,m=r['values'][:6]
 pins=list(zip(r['values'][6:6+2*n:2],r['values'][7:6+2*n:2]))
 pairs=[r['values'][i:i+3] for i in range(6+2*n,6+2*n+3*m,3)]
 assert len(pins)==n and len(pairs)==m
 assert data[0]==m
 parent=list(range(n))
 def root(i):
  while parent[i]!=i:
   parent[i]=parent[parent[i]]
   i=parent[i]
  return i
 for i,j,_ in pairs:parent[root(j)]=root(i)
 copper=[]
 def insert(a,b,radius,layer,net,label):
  assert a[0]==b[0] or a[1]==b[1],(label,a,b)
  for z in a,b:
   assert x+5-1e-8<=z[0]<=x+w-5+1e-8 and y+5-1e-8<=z[1]<=y+h-5+1e-8,(z,'outside')
  copper.append((min(a[0],b[0]),min(a[1],b[1]),max(a[0],b[0]),max(a[1],b[1]),radius,layer,net,label))
 for i,pos in enumerate(pins):insert(pos,pos,3.4,-1,root(i),r['keys'][i])
 cur=1;count=open_count=length=legs=0
 for k,(u,v,_) in enumerate(pairs):
  layer,bends=map(int,data[cur:cur+2]);cur+=2
  assert layer in (-1,0,1) and 0<=bends<=2048
  if layer==-1:
   assert not bends
   open_count+=1;continue
  last=pins[u];net=root(u)
  for j in range(bends+1):
   if j==bends:pt=pins[v];via=0
   else:
    pt=tuple(data[cur:cur+2]);via=data[cur+2];cur+=3
   assert via in (0,1) and all(map(isfinite,pt))
   assert last!=pt,(last,pt,'degenerate')
   insert(last,pt,.7,layer,net,r['ids'][k])
   legs+=1
   length+=hypot(last[0]-pt[0],last[1]-pt[1])
   if via:
    insert(pt,pt,1.6,-1,net,'via:'+r['ids'][k])
    count+=1;layer=1-layer
   last=pt
 assert cur==len(data)
 copper.sort()
 for i,a in enumerate(copper):
  for j in range(i+1,len(copper)):
   b=copper[j]
   if b[0]>=a[2]+7.7:break
   if a[5]!=b[5] and min(a[5],b[5])>=0:continue
   if a[6]==b[6] and max(a[5],b[5])>=0:continue
   gap=distance(a,b)-a[4]-b[4]
   assert gap>=.9-1e-7,('clearance',gap,a,b)
 return (not open_count,open_count,count,legs,round(length*.254,4))
if __name__=='__main__':
 for file in ['res-24.txt']:
  results={};errors=[]
  for line in (folder/file).read_text().splitlines():
   idx,s=line.split(' ',1);i=int(idx)
   try:results[i]=check(rows[i],json.loads(s))
   except AssertionError as exc:
    if len(errors)<4:print('problem',i,str(exc)[:251])
    errors.append(i)
  values=list(map(sum,zip(*results.values())))
  print(file,'tested',len(results)+len(errors),'clear DRC',len(results),'[zero open, open routes, vias, segments, length mm]',values,'bad',errors)
  (folder/(file+'.json')).write_text(json.dumps(dict(rows=results,failed=errors)))
  if errors or len(results)!=122 or values[:2]!=[122,0]:raise SystemExit(1)
