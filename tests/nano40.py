"""Audit a real TraceGarden Nano import against unmodified source documents.

Only this test reads the archival SCH/BRD. The editor receives just the PDF.
Coordinates are checked against the EAGLE instance and symbol transforms.
"""
import argparse
import csv
from collections import Counter, defaultdict
from hashlib import sha256
import json
import math
from pathlib import Path
import re
import xml.etree.ElementTree as ET
import zipfile

cmd=argparse.ArgumentParser(description=__doc__)
cmd.add_argument('pdf',type=Path)
cmd.add_argument('archive',type=Path)
cmd.add_argument('project',type=Path)
cmd.add_argument('report',type=Path)
cmd.add_argument('--images',action='store_true',help='Render nearby original ink for every symbol with PyMuPDF.')
args=cmd.parse_args()
args.report.mkdir(exist_ok=True,parents=True)
digest=lambda f:sha256(f.read_bytes()).hexdigest()
assert digest(args.pdf)=='e90b0a893ee464169b59638bdfa7d102db5c5360d8589d8f8d62b3a953f9c1aa'
assert digest(args.archive)=='a0c14d7e4d39ec9f032b6220148bc3d0c6c08d116fc7759126d86206cc677832'
with zipfile.ZipFile(args.archive) as z:
 brd=ET.fromstring(z.read('A00005-cad-files/NanoV3.3.brd'))
 sch=ET.fromstring(bytes(k for k in z.read('A00005-cad-files/NanoV3.3.sch') if k>=32 or k in (9,10,13)))
q=json.loads(args.project.read_text('utf-8-sig'))
assert not q['breadboard'] and q['pdf34']['page']==1
items={p['evidence34']['ref']:p for p in q['parts']}
ev={key:p['evidence34'] for key,p in items.items()}
elems={e.get('name'):e for e in brd.findall('.//elements/element')}
ex={e.get('name'):e for e in sch.findall('.//parts/part')}
nets={s.get('name'):sorted((p.get('element'),p.get('pad')) for p in s.findall('./contactref')) for s in brd.findall('.//signals/signal') if s.findall('contactref')}
lookup={t:k for k,l in nets.items() for t in l}
components={name for name,e in elems.items() if e.get('value')!='DNP'}
markers={k[0] for k in lookup}-components
assert set(items)==components|markers and len(components)==26 and len(items)==len(q['parts'])==28
assert len(nets)==43 and len(lookup)==149 and markers=={'D+','D-'}
first=set(['IC1','IC3','RP1','RP2']+['C'+str(i) for i in range(1,10)])
remaining=components-first
assert len(remaining)==len(first)==13

# The bottom-left drawing frame is at PDF (46.80, 789.60) pt. EAGLE
# instances are in millimetres, y increasing upwards. The tolerance is
# smaller than 1/30 of the 7.2 pt grid and includes PDF coordinate rounding.
origin=(46.80,789.60)
tol=.20
devices={}
locations={}
gatemap=defaultdict(list)
padnames={}
instance_points=defaultdict(list)
for ref in sorted(items):
 elem=elems[ref]
 t=ex[ref]
 lib=sch.find('.//library[@name="'+t.get('library')+'"]')
 ds=lib.find('./devicesets/deviceset[@name="'+t.get("deviceset")+'"]')
 dev=ds.find('devices/device[@name="'+t.get("device","")+'"]')
 assert dev.get('package')==elem.get('package')
 pack=brd.find('.//library[@name="'+elem.get('library')+'"]/packages/package[@name="'+elem.get("package")+'"]')
 pads={p.get('name') for p in list(pack.findall('pad'))+list(pack.findall('smd'))}
 devices[ref]=pads
 for inst in sch.findall('.//instances/instance[@part="'+ref+'"]'):
  gate=inst.get("gate")
  g=ds.find('gates/gate[@name="'+gate+'"]')
  sym=lib.find('symbols/symbol[@name="'+g.get('symbol')+'"]')
  rot=inst.get('rot','R0')
  angle=math.radians(int(rot.split('R')[-1]))
  ca,sa=round(math.cos(angle)),round(math.sin(angle))
  for pin in sym.findall('pin'):
   x,y=float(pin.get('x')),float(pin.get('y'))
   u=x*ca-y*sa
   v=x*sa+y*ca
   if 'M' in rot:u=-u
   at=(origin[0]+(u+float(inst.get('x')))*72/25.4,origin[1]-(v+float(inst.get('y')))*72/25.4)
   label=pin.get('name')
   c=dev.find('connects/connect[@gate="'+gate+'"][@pin="'+label+'"]')
   assert c is not None,(ref,gate,label)
   for pad in c.get('pad').split():
    key=(ref,pad)
    assert pad in pads and key not in locations
    locations[key]=at
    instance_points[(ref,gate)].append(at)
    padnames[key]=label
    gatemap[(ref,gate,label)].append(key)
sch_net=defaultdict(list)
for n in sch.findall('.//nets/net'):
 for k in n.findall('.//pinref'):
  if k.get('part') not in devices:continue
  sch_net[n.get('name')]+=gatemap[(k.get('part'),k.get('gate'),k.get('pin'))]
assert {k:sorted(v) for k,v in sch_net.items()}==nets
assert {(ref,pad)for ref,pads in devices.items() for pad in pads}==set(locations)
assert len(locations)==163

# Read the actual persisted connectors. Include all unused pads as isolated
# nodes. A net string in evidence34 cannot conceal a short or an open.
pads={}
coords={}
labels={}
for ref,item in items.items():
 e=ev[ref]
 assert len(e['pins'])==len(item['pins'])==len(devices[ref])
 for i,(s,p) in enumerate(zip(item['pins'],e['pins'])):
  pad,_,name=s.partition(' ')
  key=(ref,pad)
  assert key not in coords and pad in devices[ref] and p['pad']==pad
  assert name==p['label']
  pads[item['id']+':'+str(i)]=key
  labels[key]=name
  coords[key]=(p['x'],p['y'])
assert set(pads.values())==set(locations)
parent={k:k for k in locations}
def find(x):
 while parent[x]!=x:
  parent[x]=parent[parent[x]]
  x=parent[x]
 return x
for w in q['wires']:
 a,b=find(pads[w['a']]),find(pads[w['b']])
 assert a!=b,w['id']
 parent[a]=b
groups=defaultdict(list)
for key in locations:groups[find(key)].append(key)
actual={tuple(sorted(g)) for g in groups.values() if len(g)>1}
single={g[0] for g in groups.values() if len(g)==1}
wanted={tuple(t) for t in nets.values()}
nc=set(locations)-set(lookup)
summaries={}
def dump(name,header,rows):
 with (args.report/name).open('w',encoding='utf-8-sig',newline='') as f:
  out=csv.writer(f)
  out.writerow(header.split('|'))
  out.writerows(rows)
def fmt(xs):return ' '.join(a+'.'+b for a,b in sorted(xs))
def ordered(xs):return sorted(xs,key=lambda s:(s.rstrip('0123456789'),int(re.search(r'\d+$',s)[0]) if s[-1].isdecimal() else 0))
def mark(ok):return '一致' if ok else '差异'
def score(code,n,total):
 summaries[code]=[int(n),total]
 print(code,str(n)+'/'+str(total))
def raw(key):return tuple(sorted(groups[find(key)]))
def check_net(key):
 return key in single if key not in lookup else raw(key)==tuple(nets[lookup[key]])
def tag(key):return lookup.get(key,'NC')
def err(k):return math.dist(coords[k],locations[k])
def label_ok(k):
 # Only compare names actually printed as signal names. The numbers for
 # passive devices plus their polarity are checked separately.
 if k[0] in ('IC1','IC3','J3','D1') or k[0]=='IC2' and k[1]!='1':
  return labels[k]==padnames[k].split('@')[0]
 return True
ep=('IC3','33')
assert [(ref,p['pad']) for ref,e in ev.items() for p in e['pins'] if p.get('fromCad33')]==[ep]
assert ev['IC3']['pins'][2]['annotation33']=='3*2'
assert coords[ep]==coords['IC3','3'] and lookup[ep]==lookup['IC3','3']=='COM'
visible=set(locations)-{ep}
active_low={k for k in visible if padnames[k].endswith('#')}
assert len(active_low)==7
chip={k for k in visible if k[0] in ('IC1','IC3')}
def model_ok(ref):
 e=ev[ref]
 p=items[ref]
 model=elems[ref].get('value')
 expected=model.replace('_','-')
 if ref.startswith('C'):
  v=model.split('_')[0]
  farads=float(v[:-2].replace(',','.'))*{'u':1e-6,'n':1e-9}[v[-2]]
  positive=padnames[ref,'1']=='+'
  if positive!=e['polar'] or (positive and padnames[ref,'2']!='-'):return False
  if not math.isclose(p['value'],farads,abs_tol=1e-16):return False
 if ref in ('PWR','L','RX','TX'):expected=model+' LED'
 if ref in ('J1','J2'):expected='排针 1×15'
 if ref=='J3':expected='USB · 屏蔽端子'
 if ref=='J4':expected='双排插针'
 if ref=='SW1':expected='常开开关'
 if ref in markers:expected='测试点'
 if ref in ('RP1','RP2'):
  expected='4 × '+model
  units=e['units']
  if sorted(u['id'] for u in units)!=[ref+g for g in 'ABCD']:return False
  for u in units:
   gate=u['id'][-1]
   match={p[1]for k,v in gatemap.items() if k[:2]==(ref,gate) for p in v}
   if u['value']!=model or {p['pad'] for p in u['pins']}!=match:return False
   if any(labels[ref,n]!=ref+gate for n in match):return False
 return p['name']==e['model']==expected
tested={}
crops=defaultdict(list)
if args.images:
 import fitz
 doc=fitz.open(args.pdf)
 assert len(doc)==2 and not doc[0].get_text('words')
 folder=args.report/'source'
 folder.mkdir(exist_ok=True)
 doc[0].get_pixmap(matrix=fitz.Matrix(2,2)).save(folder/'sheet.png')
 for (ref,gate),points in sorted(instance_points.items()):
  xs,ys=zip(*points)
  rect=fitz.Rect(min(xs)-34,min(ys)-24,max(xs)+34,max(ys)+28)
  key=items[ref]['id']+(gate if ref.startswith('RP') else '')
  out=folder/(key+'.png')
  doc[0].get_pixmap(matrix=fitz.Matrix(5,5),clip=rect).save(out)
  crops[ref].append('['+key+'](source/'+out.name+')')
 doc.close()
def links(ref):return ' '.join(crops[ref]) if ref in crops else ref
def pads_of(ref):return [(ref,i) for i in ordered(devices[ref])]
def evidence(key):return '封装共脚推断' if key==ep else '图示'
def pos(xy):return ', '.join('%.3f'%x for x in xy)
def report_name(k):
 return 'COM (GND)' if k=='COM' else k
doc=['# Arduino Nano V3.3 原图、引脚与网络核验','',
 '原件为 A000005-schematics.pdf。只把 PDF 送给编辑器，再用 EAGLE 原生 SCH 重建符号脚与封装映射、用 BRD 重建焊盘网络。独立核对程序没有按参考图修正工程。','',
 '图中排阻一只包含四个单元。D+ 与 D− 是原板上无须装料的测试点。无信号的定位记号与图框不计器件。表中封装来自原生设计，电容耐压按原图有标注时核对，LED 与肖特基二极管的正向压降属于试算假设。','',
 'IC3 的 3 号脚标有 3*2。33 号裸焊盘由封装的共脚映射推断，单列为证据限制。极性电容 1 脚为正。COM 对应原图 GND，N$ 为原板自动编号的网络。网络按严格焊盘集合核验，同一组中无极性器件也不交换脚号。','',
 '端点坐标使用 PDF 点，原点在页面左上角。按原图边框、SCH 的旋转和镜像变换独立计算，容差 0.20 点。空脚必须在工程中保持独立。','']
if args.images:doc+=['[整张原图](source/sheet.png) · [逐脚 CSV](pads.csv) · [网络 CSV](nets.csv) · [器件 CSV](parts.csv)','']
parts=[]
for title,refs in [('最初局部导入以外的 13 个器件',remaining),('最初局部导入的 13 个器件',first),('独立测试点',markers)]:
 doc+=['## '+title,'','|位号与原图|工程读回|原生封装|脚号与网络|结果|','|---|---|---|---|---|']
 for ref in ordered(refs):
  ks=pads_of(ref)
  good=model_ok(ref) and all(err(k)<=tol and check_net(k) and label_ok(k) for k in ks)
  tested[ref]=good
  pack=elems[ref].get('package')
  kinds=[k[1]+' → '+tag(k)+(' *' if k==ep else '') for k in ks]
  note=ev[ref].get('assumed','')
  doc.append('|'+links(ref)+'|'+items[ref]['name']+'|'+pack+'|'+' · '.join(kinds)+'|'+mark(good)+'|')
  parts.append([ref,elems[ref].get('value'),pack,items[ref]['name'],len(ks),sum(k not in nc for k in ks),sum(k in nc for k in ks),mark(good),note])
 doc+=['']
dump('parts.csv','位号|原值|原生封装|工程读回|焊盘数|接入|悬空|核验|仿真假设',parts)
dump('pads.csv','位号|脚号|原生信号|读回标注|网络|同网端点严格相同|原生坐标|读回坐标|误差 pt|位置核验|标注核验|来源',
 ([k[0],k[1],padnames[k],labels[k],tag(k),mark(check_net(k)),pos(locations[k]),pos(coords[k]),round(err(k),4),mark(err(k)<=tol),mark(label_ok(k)),evidence(k)] for ref in ordered(items) for k in pads_of(ref)))
doc+=['## 逐网核对','','|原生网络|焊盘数|工程实际端点|结果|','|---|---:|---|---|']
netrows=[]
for name in ordered(nets):
 pins=nets[name]
 found=raw(pins[0])
 ok=found==tuple(pins)
 netrows.append([name,len(pins),fmt(pins),fmt(found),mark(ok),fmt(set(pins)-set(found)),fmt(set(found)-set(pins))])
 doc.append('|'+report_name(name)+'|'+str(len(pins))+'|'+fmt(found)+'|'+mark(ok)+'|')
dump('nets.csv','网络|端点数|原生焊盘|工程连线反推|结果|遗漏|多出',netrows)
doc+=['','共 '+str(len(actual))+' 组非孤立网络。独立空脚为 '+fmt(single)+'。','','## 数据依据','']
for f in (args.pdf,args.archive,args.project):
 doc+=['- '+f.name+'  SHA-256 '+digest(f)]
doc+=['','参考原图 Arduino Nano V3.3，Arturo Guadalupi，2019-01-23，按图示 CC BY-SA 署名。图像裁片仅作局部核验。']
(args.report/'Nano核对.md').write_text('\n'.join(doc)+'\n','utf8')
score('remaining',sum(tested[r] for r in remaining),13)
score('prior',sum(tested[r] for r in first),13)
score('parts',sum(tested[r] for r in components),26)
score('points',sum(tested[r] for r in markers),2)
score('geometry',sum(err(k)<=tol for k in visible),162)
score('controller_labels',sum(label_ok(k) for k in chip),60)
score('low_active',sum(label_ok(k) for k in active_low),7)
score('contacts',sum(check_net(k) for k in lookup),149)
score('visible_contacts',sum(check_net(k) for k in lookup if k in visible),148)
score('isolated',len(single & nc),14)
score('nets',len(actual & wanted),43)
score('cad_crosscheck',len(sch_net),43)
print('extra_islands',len(actual-wanted),'extra_isolated',len(single-nc),'wires',len(q['wires']),'max_error_pt',round(max(map(err,visible)),4))
for k in sorted(visible):
 if err(k)>tol or not label_ok(k) or not check_net(k):print('mismatch',k,round(err(k),4),labels[k],padnames[k],tag(k))
(args.report/'metrics.json').write_text(json.dumps(summaries,indent=2)+'\n','utf8')
assert all(n==total for n,total in summaries.values()) and actual==wanted and nc==single and len(q['wires'])==106
