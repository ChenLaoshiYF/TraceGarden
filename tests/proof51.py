"""Independent digital assembly check. The conversion gets no access to this oracle."""
from pathlib import Path
import csv,json,sys,subprocess,zipfile,re,xml.etree.ElementTree as ET
from collections import defaultdict
from copy import deepcopy
if not __debug__:raise RuntimeError('Assertions required')
pdf,archive,schematic,assembly,fixtures=map(Path,sys.argv[1:])
subprocess.run([sys.executable,Path(__file__).with_name('nano40.py'),pdf,archive,schematic,assembly.parent/'audit51'],check=True)
load=lambda p:json.loads(p.read_text('utf-8-sig'))
rows=lambda p:list(csv.reader(p.open(encoding='utf-8-sig')))[1:]
with zipfile.ZipFile(archive) as z:
 board=ET.fromstring(z.read('A00005-cad-files/NanoV3.3.brd'))
nets=[sorted((p.get('element'),p.get('pad')) for p in s.findall('contactref')) for s in board.findall('.//signals/signal') if s.findall('contactref')]
packages={e.get('name'):e.get('package') for e in board.findall('.//elements/element')}
source=load(schematic)
expected={(t['id'],p['pad']) for t in source['parts'] for p in t['evidence34']['pins']}
def check(data):
 q=data['project'];contacts=data['contacts']
 assert q['breadboard'] and q['benches14']==[dict(kind='full',x=0,y=y,cuts=[]) for y in (0,376)]
 assert not data['issues'] and q['breakout35']['links']==[['IC3','33','3','GND']]
 assert len(contacts)==162+2*len(q['wires'])
 pins={v:k for k,v in contacts.items() if ':' in v}
 assert len(pins)==162
 def strip(hole):
  m=re.fullmatch(r'B([12])\.([A-J])(\d+)',hole)
  assert m and 1<=int(m[3])<=63
  return m[1],m[2]<'F',int(m[3])
 parent={strip(h):strip(h) for h in contacts}
 def find(a):
  while parent[a]!=a:a=parent[a]
  return a
 used=set(pins.values())
 for w in q['wires']:
  a,b=[w['seat14'][s] for s in 'ab']
  for side,h in zip('ab',[a,b]):
   assert h not in used and contacts[h]==w['id'] and strip(h)==strip(pins[w[side]])
   used.add(h)
  x,y=find(strip(a)),find(strip(b))
  assert x!=y
  parent[x]=y
 assert used==set(contacts)
 islands=defaultdict(list);holes={};seen=set()
 for t in q['parts']:
  for i,label in enumerate(t['pins']):
   h=pins[t['id']+':'+str(i)]
   k=(t['evidence34']['ref'],label.split()[0])
   holes[k]=h
   seen.add((t['id'],k[1]))
   islands[find(strip(h))].append(k)
 assert seen|{('IC3','33')}==expected and len(holes)==162
 islands[find(strip(holes['IC3','3']))].append(('IC3','33'))
 assert sorted(sorted(g) for g in islands.values() if len(g)>1)==sorted(nets)
 assert sum(len(g)==1 for g in islands.values())==14
 boards=rows(fixtures/'回归.csv')
 assert len(boards)==23 and all(r[3:]==['0','0','0'] for r in boards)
 ports=set();mapped=set()
 for ref,pkg,pad,port,x,y,h,net in rows(fixtures/'引线.csv'):
  assert packages[ref]==pkg and holes[ref,pad]==h and (ref,port) not in ports
  ports.add((ref,port));mapped.add((ref,pad))
  pcb=(fixtures/(ref+'.kicad_pcb')).read_text('utf8')
  def netid(k):return re.search(r'\(pad "'+re.escape(k)+r'" .*?\(net (\d+) ',pcb)[1]
  assert netid(pad)==netid(port)
  if ref=='IC3':assert netid('33')==netid('3')
 assert len(ports)==len(mapped)==124
 assert mapped=={k for k in holes if packages[k[0]] not in ['HEAD15-NOSS','2X03','TP-1.00MM']}
 for ref,*_ in boards:
  drc=load(fixtures/(ref+'.json'))
  assert not drc['violations'] and not drc['unconnected_items']
data=load(assembly)
check(data)
for mode in ('wrong-hole','open','swap'):
 fake=deepcopy(data);q=fake['project']
 if mode=='wrong-hole':q['wires'][0]['seat14']['a']=q['wires'][0]['seat14']['b']
 if mode=='open':q['wires'].pop()
 if mode=='swap':
  p=next(t for t in q['parts'] if t['id']=='IC3')['pins']
  p[0],p[1]=p[1],p[0]
 try:check(fake)
 except AssertionError:continue
 raise RuntimeError(mode)
print('PASS independent PDF, fixture, strips and three negative controls')
