from pathlib import Path
import csv,json,re,subprocess,shutil
import argparse
ap=argparse.ArgumentParser(description='Regression-only conversion for the 12 reference KiCad imports. Never use as a generic board repair.')
ap.add_argument('source',type=Path)
ap.add_argument('output',type=Path)
ap.add_argument('--cli',default='kicad-cli')
a=ap.parse_args()
src=a.source.resolve()
dest=a.output.resolve()
tool=a.cli
if src==dest or dest in src.parents or src in dest.parents or not __debug__:raise ValueError('Use a separate output directory with assertions enabled')
dest.mkdir(exist_ok=True)
if set(p.stem for p in src.glob('*.kicad_pcb'))!=set('A000053 A000057 A000067 A000073 ABX00004 ABX00012 ABX00017 ABX00018 ABX00019 ABX00023 ABX00029 ABX00031'.split()):raise ValueError('Unexpected corpus')
def relocate(text):
 assert text.count('(at 55.88 -14.3256 90)')==1
 i=text.index('(at 55.88 -14.3256 90)')
 assert '(property "Reference" "R2"' in text[i:i+200]
 s=text.replace('(at 55.88 -14.3256 90)','(at 57.15 -13.32 90)')
 def change(a,b,c,n):
  nonlocal s
  old=f'(start {a})\n\t\t(end {b})\n\t\t(width 0.4064)\n\t\t(layer "B.Cu")\n\t\t(net "{n}")'
  assert s.count(old)==1
  s=s.replace(old,old.replace('(end '+b+')','(end '+c+')'))
 change('57.15 -12.065','55.88 -13.335','57.15 -12.37','AGND')
 change('55.88 -13.335','55.88 -13.6756','57.15 -12.67','AGND')
 s=s.replace('(start 55.88 -13.335)','(start 57.15 -12.37)')
 change('55.88 -14.3106','55.88 -14.9756','56.515 -14.3106','GND')
 change('57.15 -13.97','57.15 -14.9756','57.15 -14.3106','GND')
 change('55.88 -14.9756','57.15 -14.9756','57.15 -14.3106','GND')
 s=s.replace('(start 55.88 -14.9756)','(start 56.515 -14.3106)')
 assert re.findall(r'\(net "[^"]+"\)',text)==re.findall(r'\(net "[^"]+"\)',s)
 assert re.findall(r'\(pad .*',text)==re.findall(r'\(pad .*',s)
 return s
def fix(m):
 f=m[0]
 if '(footprint "CON2_USB_MICRO_B_AT"' in f:
  pairs={}
  def slot(m):
   t=m[0]
   coords=list(map(float,re.search(r'\(at ([^()]+)',t)[1].split()))
   x,y=coords[:2]
   if '(drill 0.9)' not in t:return t
   axis=0 if abs(y+2.6924)<1e-6 else 1
   key=(axis,round(x if axis else (1 if x>0 else -1),5))
   if key not in pairs:
    pairs[key]=coords;return ''
   other=pairs.pop(key)
   assert other[2:]==coords[2:] and abs(other[1-axis]-coords[1-axis])<1e-6
   delta=abs(other[axis]-coords[axis])
   assert abs(delta-(.508 if axis else .254))<1e-5
   coords[axis]=(coords[axis]+other[axis])/2
   w,h=(.9,.9+delta) if axis else (.9+delta,.9)
   dims=f'{w:.5f} {h:.5f}'
   margin=(float(re.search(r'\(size ([^ ]+)',t)[1])-.9)/2
   t=re.sub(r'\(at [^()]+\)','(at '+' '.join(map(str,coords))+')',t)
   t=re.sub(r'\(size [^()]+\)','(size '+dims+')',t)
   t=re.sub(r'\(solder_mask_margin [^)]+\)','',t)
   return t.replace('np_thru_hole circle','np_thru_hole oval').replace('(drill 0.9)','(drill oval '+dims+f') (solder_mask_margin {margin:.6f})')
  f=re.sub(r'\n\t\t\(pad "" np_thru_hole circle.*?\n\t\t\)',slot,f,flags=re.S)
  assert not pairs and f.count('(drill oval ')==4
 if '(footprint "POWERSUPPLY_DC-21MM"' in f:
  pads={int(p[1]):p[0]for p in re.finditer(r'\n\t\t\(pad "(\d+)" thru_hole .*?\n\t\t\)',f,re.S)}
  for n,i,axis in [(1,4,1),(2,8,0),(3,6,0)]:
   parts=[pads[k] for k in (n,i,i+1)]
   def xy(p):return list(map(float,re.search(r'\(at ([^()]+)',p)[1].split()[:2]))
   center,left,right=map(xy,parts)
   dia='1.3' if '(drill 1.3)' in parts[0] else '1.4'
   assert all('(drill '+dia+')' in p for p in parts)and all('(net ' not in p for p in parts[1:])
   assert all(abs((left[j]+right[j])/2-center[j])<1e-6 for j in [0,1]) and abs(abs(right[axis]-left[axis])-1.524)<1e-6
   assert '(size 4.826 4.826)' in parts[0] or '(size 4 4)' in parts[0]
   angle=float(re.search(r'\(at [^ ]+ [^ ]+ ([^()]+)\)',parts[0])[1]);axis^=int(angle%180==0)
   length=str(round(float(dia)+1.524,3))
   for p in parts[1:]:f=f.replace(p,'')
   f=f.replace(parts[0],parts[0].replace('(drill '+dia+')','(drill oval '+(dia+' '+length if axis else length+' '+dia)+')'))
 # Microchip 7810D p.3: ATmega328P 32 MLF bottom pad to ground.
 if sku=='A000073' and '(footprint "MLF32"' in f and '(property "Reference" "U4"' in f:
  assert 'ATMEGA328P-MU' in f
  ep=re.search(r'\n\t\t\(pad "33" smd roundrect.*?\n\t\t\)',f,re.S)[0]
  assert '(at 0 0 90)' in ep and '(size 3.254 3.254)' in ep and '(net ' not in ep
  f=f.replace(ep,ep.replace('(layers "F.Cu")','(layers "F.Cu") (net "GND")'))
 if '(footprint "HCLGA"' in f:
  assert '(pad "GND" smd rect' in f and '(at 0 -1.25 180)' in f and '(net "GND")' in f
  items=[]
  def ring(m):
   if '(layer "F.Cu")' not in m[0]:return m[0]
   assert '(width 0.3)' in m[0]
   coords=' '.join(f'({k} {x} {float(y)+1.25:.6f})' for k,x,y in re.findall(r'\((start|mid|end) ([^ ]+) ([^)]+)\)',m[0]))
   items.append(f'(gr_{m[1]} {coords} (width 0.3))')
   return ''
  f=re.sub(r'\n\t\t\(fp_(line|arc)\n.*?\n\t\t\)',ring,f,flags=re.S)
  assert len(items)>=12
  f=f[:-1]+'(pad "GND" smd custom (at 0 -1.25 180) (size 0.1 0.1) (layers "F.Cu") (net "GND")(options (clearance outline)(anchor circle))(primitives '+' '.join(items)+')))'
 return f
report=[];audit=[]
for pcb in sorted(src.glob('*.kicad_pcb')):
 sku=pcb.stem
 text=pcb.read_text('utf8');new=re.sub(r'\n\t\(footprint .*?\n\t\)',fix,text,flags=re.S)
 # Re-express only physical solder bridges already drawn on bottom copper.
 bridges={'A000067':('GROUND0','GND'),'A000073':('GROUND0','GND'),'ABX00029':('SJ1','N$28'),'ABX00031':('SJ4','N$17')}
 if sku in bridges:
  name,net=bridges[sku]
  i=new.index('(property "Reference" "'+name+'"')
  fp=new[new.rindex('(footprint ',0,i):new.index('\n\t)',i)+3]
  assert '(footprint "SJ"' in fp and '(descr "Solder jumper")' in fp and '(layer "B.Cu")' in fp
  at=list(map(float,re.search(r'\(at ([^()]+)',fp)[1].split()))
  assert len(at)==2 or at[2]==180
  sign=1 if len(at)==2 else -1
  pads=re.findall(r'\(pad "([12])" smd \w+\s+\(at ([^()]+)',fp)
  assert fp.count("(size 1.1684 ")>=2 and len(pads)==2 and {float(pos.split()[0])for n,pos in pads}=={-.762,.762}
  matches=[]
  for m in re.finditer(r'\n\t\(segment\n.*?\n\t\)',new,re.S):
   seg=m[0]
   if '(layer "B.Cu")' not in seg or '(net "'+net+'")'not in seg:continue
   points=[tuple(sign*(float(v)-at[j])for j,v in enumerate(p.split())) for p in re.findall(r'\((?:start|end) ([^()]+)',seg)]
   if len(points)!=2:continue
   if points[0][0]*points[1][0]>=0 or any(abs(y)>.04 or abs(abs(x)-.762)>.39 for x,y in points):continue
   width=float(re.search(r'\(width ([^)]+)',seg)[1])
   assert width in (.3048,.6096)
   (x,y),(u,v)=points
   matches.append((seg,f'(fp_line (start {x:.6f} {y:.6f})(end {u:.6f} {v:.6f})(stroke(width {width})(type solid))(layer "B.Cu"))'))
  assert len(matches)==1,sku
  seg,line=matches[0]
  repl=fp[:-1]+'(net_tie_pad_groups "1,2")'+line+')'
  new=new.replace(seg,'').replace(fp,repl)
 if sku=='A000057':new=relocate(new)
 (dest/pcb.name).write_text(new,'utf8')
 shutil.copy(pcb.with_suffix('.kicad_pro'),dest)
 old=json.loads(pcb.with_suffix('.json').read_text('utf8'))
 subprocess.run([tool,'pcb','drc','--refill-zones','--format','json','-o',sku+'.json',pcb.name],cwd=dest,check=True,stdout=subprocess.PIPE,timeout=180)
 now=json.loads((dest/(sku+'.json')).read_text('utf8'))
 def shorts(t):return [v for v in t['violations'] if v['type']=='shorting_items']
 def signature(v):return sorted((p['description'],str(p['pos'])) for p in v['items'])
 after=[signature(v) for v in shorts(now)]
 for v in shorts(old):
  a,b=signature(v);k=str(a)+str(b)
  if 'NPTH' in k:reason='USB 重叠定位孔改等宽非镀槽。仍需查孔壁间距与屏蔽焊接，不代表可投板'
  elif 'PTH pad' in k:reason='直流插座三联重叠孔，改等跨度镀槽'
  elif 'of U3' in k:reason='麦克风环形铜与 GND 脚重叠，保留原弧与线宽并入焊盘'
  elif 'Pad 33' in k:reason='MLF32 裸焊盘依据 Microchip 7810D 第3页接地，钢网与开窗另核'
  elif sku in bridges:reason='原厂 SJ 两焊盘间已有铜桥，原坐标线宽转显式 net tie，默认导通，保留两侧网名'
  elif 'GND' in k:reason='R2 与 R3 重叠，移位 R2 并改走线，三地网保持分离'
  else:reason='电源或信号铜交叠，核查跳线默认状态'
  status='需复核' if [a,b] in after else '复测已消除'
  audit.append([sku,*a,*b,reason,status])
 assert not now['unconnected_items'] and len(shorts(now))<=len(shorts(old))
 report.append([sku,len(shorts(old)),len(shorts(now)),len(now['unconnected_items']),sum(v['severity']=='error' for v in now['violations'])])
 print(report[-1],flush=True)
for name,rows in [('逐条排查',[['板','对象1','坐标1','对象2','坐标2','依据及处理','状态'],*audit]),('合计',[['板','原短路','现短路','断网','所有错误'],*report])]:
 with (dest/(name+'.csv')).open('w',encoding='utf-8-sig',newline='')as f:csv.writer(f).writerows(rows)
assert len(audit)==57
print(len(audit),list(map(sum,zip(*(r[1:]for r in report)))))
