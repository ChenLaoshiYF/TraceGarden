"""Run with Gerbonara 1.6.3 and the path prefix of the Windows --self-test outputs."""
import csv, json, sys
from pathlib import Path
from zipfile import ZipFile
from math import dist
from gerbonara import ExcellonFile, GerberFile

prefix = Path(sys.argv[1])
via_count = 2 if '--two-vias' in sys.argv else 0
hole_count = 7 + via_count
report = json.loads(prefix.with_suffix('.log').read_text('utf-8-sig').splitlines()[-1])
net = json.loads(prefix.with_suffix('.json').read_text('utf8'))
project = json.loads(prefix.with_suffix('.tgarden').read_text('utf8'))
assert next(p['value'] for p in project['parts'] if p['id']=='R1') == 470
assert abs(net['readings']['LED1']['current']-1/471)<1e-9
board = project['board']
pins = {k:(round((p['x']-board['x'])*.254,6),round((board['h']-p['y']+board['y'])*.254,6))
        for k,p in report['pins'].items()}
assert len(pins)==len(set(pins.values()))==hole_count
with ZipFile(prefix.with_suffix('.zip')) as z:
    assert not z.testzip()
    if board.get('mount11'):
        nonplated = ExcellonFile.from_string(z.read('board-NPTH.DRL').decode('ascii')).objects
        mounts = list(csv.DictReader(z.read('mounting.csv').decode().splitlines()))
        expected = {(x,y) for x in (5,35.64) for y in (5,35.64)}
        assert len(nonplated)==4 and {(o.x,o.y) for o in nonplated}==expected
        assert all(abs(o.tool.diameter-3.2)<1e-8 for o in nonplated)
        assert {(float(t['X_mm']),float(t['Y_mm'])) for t in mounts}==expected
        assert len(mounts)==4 and all(float(t['Diameter_mm'])==3.2 for t in mounts)
        print('PASS separate 4 x 3.2 mm NPTH, locations agree with CSV')
    assert {r['Pin']:(float(r['X_mm']),float(r['Y_mm'])) for r in
            csv.DictReader(z.read('holes.csv').decode().splitlines())}==pins
    layers = {ext:(ExcellonFile if ext=='DRL' else GerberFile).from_string(
        z.read('board.'+ext).decode('ascii')).objects for ext in ['GTS','GBS','GTL','GBL','GKO','DRL']}
assert len(layers['GKO'])==4
assert {(o.x1,o.y1) for o in layers['GKO']}=={(x,y) for x in (0,40.64) for y in (0,40.64)}
for ext,diameter in [('GTS',1.8272),('GBS',1.8272),('GTL',1.7272),('GBL',1.7272),('DRL',1)]:
    flashes=[o for o in layers[ext] if hasattr(o,'x')]
    assert len(flashes)==hole_count and {(o.x,o.y) for o in flashes}==set(pins.values())
    assert all(abs(o.aperture.diameter-diameter)<1e-7 for o in flashes)
    print(ext, len(layers[ext]), 'objects, all centers and diameters OK')

# For the orthogonal test board, shortest distance between axis-aligned
# segments is the distance between their bounding boxes. Include copper width.
def gap(a,b):
    return dist([max(0,max(min(u),min(v))-min(max(u),max(v))) for u,v in zip(a[:2],b[:2])],[0,0])-a[2]-b[2]

groups = {k:{k} for k in pins}
for ext in ('GTL','GBL'):
    copper={k:((x,x),(y,y),.8636) for k,(x,y) in pins.items()}
    for i,o in enumerate(layers[ext]):
        if hasattr(o,'x'): continue
        assert o.x1==o.x2 or o.y1==o.y2
        key=(ext,i)
        groups[key]={key}
        copper[key]=((o.x1,o.x2),(o.y1,o.y2),o.aperture.diameter/2)
    for k,a in copper.items():
        for j,b in copper.items():
            if gap(a,b)<=1e-8:
                merged=groups[k]|groups[j]
                for t in merged: groups[t]=merged
vias = [p['id']+':0' for p in project['parts'] if p.get('via10')]
assert len(vias)==via_count
for key in vias:
    x,y=pins[key]
    for layer in ('GTL','GBL'):
        assert any(hasattr(o,'x1') and (x,y) in ((o.x1,o.y1),(o.x2,o.y2))
                   for o in layers[layer]), (key,layer)
assert all(g & pins.keys() for g in groups.values())
actual={frozenset(g & pins.keys()) for g in groups.values()}
expected={frozenset(n['pins']) for n in net['nets']}
assert actual==expected and len(actual)==3,(actual,expected)
print(f'PASS 40.64 mm square, {hole_count} drills, 3 copper nets match simulation, no isolated traces')
