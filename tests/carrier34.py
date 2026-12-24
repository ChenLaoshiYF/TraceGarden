"""Check the installed carrier against CAD, independently of application pin functions."""
from pathlib import Path
from decimal import Decimal as D
import csv,hashlib,json,sys,zipfile,xml.etree.ElementTree as ET
archive,project,capture,report=map(Path,sys.argv[1:])
assert hashlib.sha256(archive.read_bytes()).hexdigest()=='a0c14d7e4d39ec9f032b6220148bc3d0c6c08d116fc7759126d86206cc677832'
with zipfile.ZipFile(archive) as z:
 b=ET.fromstring(z.read('A00005-cad-files/NanoV3.3.brd'))
actual=json.loads(capture.read_text('utf8'))
q=json.loads(project.read_text('utf8'))
u,=q['parts']
assert q['breadboard'] and q['benches14']==[dict(kind='half',x=0,y=0,cuts=[])] and not q['wires']
assert u['bb']==dict(x=392,y=228,r=0) and u['dip14']==6 and len(u['pins'])==30
assert len(actual)==30 and len({r[3] for r in actual})==30 and len({r[4] for r in actual})==30
assert not {r[3] for r in actual}&{r[4] for r in actual}
contacts={(t.get('element'),int(t.get('pad'))):s.get('name') for s in b.findall('.//signals/signal') for t in s.findall('contactref') if t.get('element') in ('J1','J2')}
assert len(contacts)==30
pitch=D('2.54')
outline=b.findall('.//plain/wire[@layer="20"]')
cx,cy=[max(D(w.get(k)) for w in outline)/2 for k in ('x1','y1')]
assert (2*cx,2*cy)==(pitch*17,pitch*7)
assert D(b.find('.//elements/element[@name="J3"]').get('x'))<cx
out=[]
for i,(ref,pin,signal,seat,free) in enumerate(actual):
 elem=b.find(f'.//elements/element[@name="{ref}"]')
 lib=elem.get('library')
 package=elem.get('package')
 pad=b.find(f'.//library[@name="{lib}"]/packages/package[@name="{package}"]/pad[@name="{pin}"]')
 assert elem.get('rot')=='R180' and pad is not None
 x,y=[D(elem.get(k))-D(pad.get(k)) for k in ('x','y')]
 col=(x-cx)/pitch+15
 row=(cy-y)/pitch
 assert abs(row)==3 and 8<=col<=22 and col==int(col)
 expected='B1.'+('C' if row<0 else 'G')+str(int(col))
 assert seat==expected and free[3] in ('AB' if row<0 else 'HIJ') and free[4:]==seat[4:]
 net=contacts[ref,pin]
 assert u['pins'][i]==signal=={'COM':'GND','+5V':'5V'}.get(net,net)
 out.append([ref,pin,signal,str(x),str(y),expected,seat,free])
assert len({(r[0],r[1]) for r in out})==30
with report.open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.writer(f)
 w.writerow('排针 脚号 信号 CAD横坐标mm CAD纵坐标mm 预期孔位 实际孔位 同组可接线孔'.split())
 w.writerows(sorted(out))
print('P33',len(out),'/30 CAD coordinates, signal names and accessible contacts')
