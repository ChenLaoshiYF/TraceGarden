from pathlib import Path
import xml.etree.ElementTree as ET,json
import sys
d=Path(sys.argv[1])
root=Path(__file__).resolve().parents[1]
s=(root/'tools/train-paper.py').read_text('utf8')
exec(s[s.index('mapping='):s.index('types=')])
photos=[]
for path in sorted((d/'annotations').glob('*_D1_P1.xml')):
 a=ET.parse(path)
 objects=[]
 for o in a.findall('object'):
  t=mapping.get(o.findtext('name'))
  if t not in ('resistor','led','capacitor','diode','battery','inductor','switch'):continue
  b=o.find('bndbox')
  x,y,x2,y2=[int(float(b.findtext(k))) for k in ('xmin','ymin','xmax','ymax')]
  objects.append([t,x,y,x2,y2])
 photos.append([str((d/'images'/Path(a.findtext('filename')).name).resolve()),objects])
print(len(photos),sum(len(p[1]) for p in photos))
Path(sys.argv[2]).write_text(json.dumps(photos),encoding='utf8')
