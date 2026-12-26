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
        expected=components(holes.values(),planned_edges)
        assert len(expected)>0
        for u in holes:
            for v in holes:
                if u!=v:assert math.dist(u,v)>1.7272
        drill=read('preview.DRL')
        assert 'T01C0.800' in drill
        locations=re.findall(r'X(-?[\d.]+)Y(-?[\d.]+)',drill)
        assert len(locations)==len(holes) and {(float(x),float(y)) for x,y in locations}==set(holes)
        links,paths=[],[]
        for layer in ['preview.GTL','preview.GBL']:
            s=read(layer)
            assert '%ADD10C,1.727200*%' in s and '%ADD11C,0.355600*%' in s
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
                links.append((name,holes[t[-1]]))
                for a,b in zip(t,t[1:]):
                    assert min(gap(a,b,c,d) for c,d in edges)>.42779
                    for point,other in holes.items():
                        if dist(point,a,b)<=.8636+.1778:
                            links.append((name,other))
                    for side,c,d,other in paths:
                        if layer==side and gap(a,b,c,d)<=.3556:
                            links.append((name,other))
                    paths.append((layer,a,b,name))
        planned=expected
        actual=components(holes.values(),links)
        assert planned==actual,"electrical groups changed"
        return [len(holes),len(paths),len(actual)]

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
print('Gerber networks',len(good),'/',len(inputs),'pads, segments, groups',list(map(sum,zip(*good))))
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
