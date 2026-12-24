from pathlib import Path
import argparse,hashlib,zipfile,csv,json,xml.etree.ElementTree as ET
from collections import defaultdict,Counter
parser=argparse.ArgumentParser(description='Compare saved Nano connectivity to independent EAGLE CAD, without trusting net labels.')
parser.add_argument('archive',type=Path)
parser.add_argument('project',type=Path)
parser.add_argument('report',type=Path)
args=parser.parse_args()
dest=args.report
dest.mkdir(parents=True,exist_ok=True)
def get(p):return json.loads(p.read_text('utf-8-sig'))
f=args.archive
assert hashlib.sha256(f.read_bytes()).hexdigest()=='a0c14d7e4d39ec9f032b6220148bc3d0c6c08d116fc7759126d86206cc677832'
with zipfile.ZipFile(f) as z:
 brd=ET.fromstring(z.read('A00005-cad-files/NanoV3.3.brd'))
 sch=ET.fromstring(bytes(k for k in z.read('A00005-cad-files/NanoV3.3.sch') if k>=32 or k in (9,10,13)))
nets={s.get('name'):sorted((p.get('element'),p.get('pad')) for p in s.findall('./contactref')) for s in brd.findall('.//signals/signal') if s.findall('contactref')}
lookup={t:k for k,l in nets.items() for t in l}
assert len(lookup)==149 and len(nets)==43
models={e.get('name'):e.get('value') for e in brd.findall('.//elements/element') if e.get('name') in {p[0] for p in lookup}}
q=get(args.project)
items={t['evidence34']['ref']:t for t in q['parts']}
assert len(items)==len(q['parts']) and set(items)==set(models)
def expected(name):
 model=models[name]
 if name in ['RX','TX','PWR','L']:return model+' LED'
 if name in ['RP1','RP2']:return '4 × '+model
 if name in ['J1','J2']:return '排针 1×15'
 if name=='J3':return 'USB · 屏蔽端子'
 if name=='J4':return '双排插针'
 if name=='SW1':return '常开开关'
 if model=='DNP':return '测试点'
 return model.replace('_','-')
def csvout(fname,head,rows):
 with (dest/fname).open('w',encoding='utf-8-sig',newline='') as out:
  w=csv.writer(out);w.writerow(head.split('|'));w.writerows(rows)
rows=[]
for name,p in sorted(items.items()):
 good=expected(name)==p['name']
 rows.append([name,models[name],p['name'],len(p['pins']),good,p['evidence34'].get('assumed','')])
 if name.startswith('C'):
  s=models[name].split('_')[0]
  assert abs(p['value']-float(s[:-2].replace(',','.'))*{'u':1e-6,'n':1e-9}[s[-2]])<1e-15
 if name.startswith('RP'):
  part=sch.find('.//parts/part[@name="'+name+'"]')
  ds=sch.find('.//library[@name="'+part.get('library')+'"]//deviceset[@name="'+part.get('deviceset')+'"]/devices/device[@name="'+part.get('device')+'"]')
  assert len(p['evidence34']['units'])==4
  for unit in p['evidence34']['units']:
   assert unit['value']==models[name]
   assert sorted(x['pad'] for x in unit['pins'])==sorted(c.get('pad') for c in ds.findall('.//connect') if c.get('gate')==unit['id'][-1])
csvout('28对象核对.csv','位号|CAD 原值|安装版读回|脚数|型号或种类相符|试算假设',rows)
assert all(r[4] for r in rows),[r for r in rows if not r[4]]
print('P23',sum(r[1]!='DNP' for r in rows),'/26 +',sum(r[1]=='DNP' for r in rows),'test points')
# Use only actual saved pin labels and wires. Ignore net34, track and detector-assigned net strings.
pads={};label={}
for ref,p in items.items():
 for i,s in enumerate(p['pins']):
  key=p['id']+':'+str(i)
  pads[key]=(ref,s.split()[0]);label[key]=s
assert len(set(pads.values()))==len(pads)
parent={t:t for t in pads}
def find(x):
 while parent[x]!=x:x=parent[x]
 return x
for w in q['wires']:
 a,b=find(w['a']),find(w['b'])
 assert a!=b,'cycle or duplicate wire'
 parent[a]=b
groups=defaultdict(list)
for k in pads:groups[find(k)].append(k)
raw={k:[pads[t] for t in vals] for k,vals in groups.items() if len(vals)>1}
# Non-polar ceramic capacitors have interchangeable contacts. Keep the raw
# result as a separate metric. No changes to the imported netlist are made.
neutral={k for k in models if k.startswith('C') and k not in ['C2','C5']}
norm=lambda group:tuple(sorted((a,'*' if a in neutral else b) for a,b in group))
targets=Counter(map(norm,nets.values()))
seen=Counter(map(norm,raw.values()))
rawmatch=sum(tuple(v) in [tuple(sorted(t)) for t in raw.values()] for v in nets.values())
out=[];contacts=[]
for name,v in nets.items():
 candidates=[k for k,g in raw.items() if norm(g)==norm(v)]
 if len(candidates)!=1:raise AssertionError((name,candidates))
 k=candidates[0];actual=sorted(raw[k])
 out.append([name,len(v),str(v),str(actual),actual==v,True])
 for t in groups[k]:
  ref,no=pads[t]
  contacts.append([name,ref,no,label[t],lookup.get((ref,no))==name,ref=='IC3' and no=='33'])
assert targets==seen and len(contacts)==149
csvout('43组逐网对照.csv','源网络|接点|源网络端子|工程实际连线|焊盘号严格一致|无极性电容允许对调',out)
csvout('149接点明细.csv','源网络|位号|脚号|读回标注|脚号严格一致|CAD辅助推断',contacts)
print('P24',len(out),'/43 equivalent, extra',sum((seen-targets).values()),'P25',rawmatch,'/43 strict')
print('P26',len(contacts),'/149 electrical, raw',sum(r[4] for r in contacts),'differences',[r[:3] for r in contacts if not r[4]])
print('P27',sum(not r[5] for r in contacts),'/149 excluding shared thermal pad')
print('unwired',len(pads)-len(contacts),'wires',len(q['wires']),'physical',q['breadboard'])

assert rawmatch==43 and len(raw)==43 and all(t[4] for t in contacts)
assert len(q['wires'])==106 and not q['breadboard']

pairs=sum(k*(k-1)//2 for g in raw.values() for k in [sum(a in ('IC1','IC3') and (a,b)!=('IC3','33') for a,b in g)])
assert pairs==38
print('P12',pairs,'/38 IC1 and IC3 visible pairs on saved netlist')
print('P18 / P21',len(items)-2,'/26 current installed coverage')
