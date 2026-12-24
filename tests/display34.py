"""Cross-check connector records in the original example archives, without the JS importer."""
import zipfile,xml.etree.ElementTree as E
from collections import defaultdict
from pathlib import Path
def reach(p,view):
 with zipfile.ZipFile(p) as z:
  d=E.fromstring(z.read(next(t for t in z.namelist() if t.endswith('.fz'))))
 items={m.get('modelIndex'):m for m in d.findall('.//instances/instance')}
 links=defaultdict(set)
 for k,m in items.items():
  v=m.find('views/'+view+'View')
  if v is None:continue
  for c in v.findall('connectors/connector'):
   a=(k,c.get('connectorId'))
   for x in c.findall('.//connect'):
    b=(x.get('modelIndex'),x.get('connectorId'))
    links[a].add(b);links[b].add(a)
  if m.get('moduleIdRef')=='WireModuleID':
   a=(k,'connector0');b=(k,'connector1')
   links[a].add(b);links[b].add(a)
 uno=next(k for k,m in items.items() if 'uno' in m.get('moduleIdRef').lower())
 def trace(n):
  nodes=[(uno,'connector'+str(n))]
  for a in nodes:
   for b in links[a]:
    if b not in nodes:nodes.append(b)
  return [(items[k].findtext('title'),id) for k,id in nodes if k in items and items[k].get('moduleIdRef')!='WireModuleID']
 return trace


for view in ('breadboard','schematic','pcb'):
 trace=reach(Path('data/sketches/core/7Segment_direct.fzz'),view)
 assert {(f'Digit {i}','connector5') for i in range(1,5)}<=set(trace(65))
 assert not any(c=='connector4' and t.startswith('Digit') for t,c in trace(65))
 trace=reach(Path('data/sketches/core/obsolete/Matrix.fzz'),view)
 assert (('Arduino1','connector59') in trace(56))==(view=='breadboard')
print('D16 6/6 source connector groups, including the breadboard-only D13/SDA connection')
