"""Rebuild connected groups from the exported copper preview. No editor calls."""
from pathlib import Path
import csv, io, json, math, re, sys, zipfile

if not __debug__:
    raise SystemExit('Re-run without -O to enable the verification assertions.')

def records(s):
    assert '%FSLAX46Y46*%' in s and '%MOMM*%' in s and 'M02*' in s
    strokes, pads = [], []
    for x,y,d in re.findall(r'X(-?\d+)Y(-?\d+)D0([123])\*',s):
        z = (int(x)/1e6,int(y)/1e6)
        if d == '3':
            pads.append(z)
        elif d == '2':
            strokes.append([z])
        else:
            strokes[-1].append(z)
    return strokes,pads

def cross(a,b,c):
    return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])

def dist(p,a,b):
    x,y = b[0]-a[0],b[1]-a[1]
    u,v = p[0]-a[0],p[1]-a[1]
    f = max(0,min(1,(u*x+v*y)/(x*x+y*y or 1)))
    return math.hypot(u-x*f,v-y*f)

def gap(a,b,c,d):
    if cross(a,b,c)*cross(a,b,d)<0 and cross(c,d,a)*cross(c,d,b)<0:
        return 0
    return min(dist(a,c,d),dist(b,c,d),dist(c,a,b),dist(d,a,b))

def components(names,links):
    label = {x:x for x in names}
    for a,b in links:
        i,j=label[a],label[b]
        label={k:(i if v==j else v) for k,v in label.items()}
    return {frozenset(k for k,v in label.items() if v==i) for i in label.values()}

def verify(folder,item,mutation=None):
    assert isinstance(item['idx'],int) and 0<=item['idx']<124
    planned_edges=item['links']
    with zipfile.ZipFile(folder/(str(item['idx'])+'.zip')) as z:
        read=lambda f:z.read(f).decode('utf-8-sig')
        rings,points=records(read('preview.GKO'))
        assert not points and rings and all(r[0]==r[-1] for r in rings)
        rows=list(csv.DictReader(io.StringIO(read('holes.csv'))))
        edges=[(a,b) for r in rings for a,b in zip(r,r[1:])]
        holes={(float(r['X_mm']),float(r['Y_mm'])):r['Pin'] for r in rows}
        assert len(holes)==len(rows)==len(set(holes.values()))
        vias={}
        for r in rows:
            assert r['Diameter_mm']==('0.400' if r['Pin'].startswith('~VIA') else '0.800')
        rad={pos:(.4064 if lab.startswith('~VIA') else .8636) for pos,lab in holes.items()}
        pilots={pos for pos,lab in holes.items() if lab.startswith('~VIA')}
        terminals=set(holes)-pilots
        if pilots:
            for r in csv.DictReader(io.StringIO(read('via-map.csv'))):
                loc=(float(r['X_mm']),float(r['Y_mm']))
                assert loc in pilots and r['Hole']==holes[loc] and loc not in vias
                assert r['Drill_mm']=='0.400' and r['Land_mm']=='0.812800'
                assert [r['From'],r['To']] in planned_edges
                vias[loc]=r
            assert set(vias)==pilots
        expected=components(holes.values(),planned_edges+[[holes[k],v['From']] for k,v in vias.items()])
        assert len(expected)>0
        groups={v:i for i,g in enumerate(expected) for v in g}
        for u in holes:
            for v in holes:
                if u!=v:assert math.dist(u,v)>=rad[u]+rad[v]+.2286-2e-6
        drill=read('preview.DRL')
        assert 'T01C0.800' in drill
        if mutation=='drill':drill=drill.replace('T02C0.400','T02C0.800')
        if pilots:assert 'T02C0.400' in drill,'via drill mismatch'
        tools={'T01':set(),'T02':set()}
        current=None
        for line in drill.splitlines():
            if line in tools:current=line
            if line.startswith('X'):
                x,y=line[1:].split('Y')
                p=(float(x),float(y))
                assert current and p not in tools[current]
                tools[current].add(p)
        assert tools['T01']==terminals and tools['T02']==pilots
        # Recover the actual flashes from each Gerber aperture selection.
        # The drill labels alone do not prove a pad or via exists on both faces.
        def validate_flashes(s,mask=False):
            active=None
            shots={10:set(),12:set()}
            for line in s.splitlines():
                if re.fullmatch(r'D(10|11|12)\*',line):active=int(line[1:-1])
                if line.startswith('X') and line.endswith('D03*'):
                    a,b=line[1:-4].split('Y')
                    pos=int(a)/1e6,int(b)/1e6
                    assert active in shots and pos not in shots[active]
                    shots[active].add(pos)
                if line.startswith('X') and line.endswith(('D01*','D02*')):assert active==11
            assert shots[10]==terminals and shots[12]==pilots,'via aperture mismatch'
            if pilots:
                assert ('%ADD12C,'+('0.912800' if mask else '0.812800')+'*%') in s
        for side in ('GTS','GBS'):validate_flashes(read('preview.'+side),True)
        ends={pos:set() for pos in pilots}
        links,paths=[],[]
        bad_gap=False
        for layer in ['preview.GTL','preview.GBL']:
            s=read(layer)
            assert '%ADD10C,1.727200*%' in s and '%ADD11C,0.355600*%' in s
            if mutation=='land' and layer=='preview.GBL':
                s=re.sub(r'(D12\*\s*)X-?\d+Y-?\d+D03\*',r'\1',s,count=1)
            validate_flashes(s)
            copper,pads=records(s)
            if mutation=='cut':
                copper=[]
            if mutation=='short' and layer=='preview.GTL':
                two=sorted(sorted(g) for g in expected)
                xy={label:point for point,label in holes.items()}
                copper.append([xy[two[0][0]],xy[two[1][0]]])
            assert len(pads)==len(holes) and set(pads)==set(holes)
            for t in copper:
                assert len(t)>=2 and t[0] in holes and t[-1] in holes
                name=holes[t[0]]
                for point in (t[0],t[-1]):
                    if point in ends:ends[point].add(layer)
                links.append((name,holes[t[-1]]))
                for a,b in zip(t,t[1:]):
                    assert min(gap(a,b,c,d) for c,d in edges)>.42779
                    for point,other in holes.items():
                        d=dist(point,a,b)
                        if d<=rad[point]+.1778:links.append((name,other))
                        if groups[name]!=groups[other] and d<rad[point]+.1778+.2286-2e-6:bad_gap=True
                    for side,c,d,other in paths:
                        if side!=layer:continue
                        delta=gap(a,b,c,d)
                        if delta<=.3556:links.append((name,other))
                        if groups[name]!=groups[other] and delta<.6096-2e-6:bad_gap=True
                    paths.append((layer,a,b,name))
        actual=components(holes.values(),links)
        assert expected==actual,"electrical groups changed"
        assert not bad_gap,'copper clearance'
        assert all(len(sides)==2 for sides in ends.values()),'via has no trace on one side'
        return [len(holes),len(paths),len(actual),len(pilots)]

folder=Path(sys.argv[1])/'copper'
inputs=json.loads((folder/'nets.json').read_text('utf8'))
manifest=json.loads((folder.parent/'results.json').read_text('utf8'))
assert len(manifest)==124
valid={row['idx']:row['name'] for row in manifest if row.get('after') and not row['after']['checks'] and not row['after']['open']}
assert len(inputs)==len(valid) and {row['idx']:row['name'] for row in inputs}==valid
results=[]
for item in inputs:
    try:
        if item.get('error'):raise ValueError(item['error'])
        counts=verify(folder,item)
        results.append({'idx':item['idx'],'counts':counts})
    except Exception as e:
        print('mismatch',item['idx'],type(e).__name__,str(e)[:80])
        results.append({'idx':item['idx'],'error':type(e).__name__})
(folder/'verified.json').write_text(json.dumps(results,indent=2),encoding='utf8')
good=[r['counts'] for r in results if 'counts' in r]
print('Gerber networks',len(good),'/',len(inputs),'holes, segments, groups, vias',list(map(sum,zip(*good))))
if not inputs or len(good)!=len(inputs):raise SystemExit(1)

# Inject open and short faults into the parsed geometry without touching any ZIP.
control=next(r for r in inputs if r['idx']==0)
for defect in ('cut','short'):
    try:
        verify(folder,control,defect)
    except AssertionError as err:
        if str(err)!='electrical groups changed':raise
    else:raise AssertionError(defect+' escaped')
print('Fault injection 2/2')

if any(c[3] for c in good):
    marked=next(r for r in results if r['counts'][3])
    control=next(r for r in inputs if r['idx']==marked['idx'])
    for defect,message in [('drill','via drill mismatch'),('land','via aperture mismatch')]:
        try:verify(folder,control,defect)
        except AssertionError as err:
            if str(err)!=message:raise
        else:raise AssertionError(defect+' escaped')
    print('Via fault injection 2/2')
