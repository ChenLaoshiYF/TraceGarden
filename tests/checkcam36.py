"""Read the generated THT subset back without using the application or its router."""
from pathlib import Path
import csv, io, json, math, re, sys, zipfile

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

def verify(kind):
    q=json.loads((Path(__file__).resolve().parents[1]/'examples/tutorial36'/(kind+'.tgarden')).read_text('utf8'))
    board=q['board']
    with zipfile.ZipFile(Path(sys.argv[1])/(kind+'.zip')) as z:
        read=lambda f:z.read(f).decode('utf-8-sig')
        rings,points=records(read('board.GKO'))
        rows=list(csv.DictReader(io.StringIO(read('holes.csv'))))
        assert not points and len(rings)==len(board['profile36'])
        height=board['h']*.254
        for actual,ring in zip(rings,board['profile36']):
            assert len(actual)==len(ring)+1 and actual[0]==actual[-1]
            for pt,(x,y) in zip(actual,ring):
                assert math.dist(pt,(x,height-y))<1e-6
        edges=[(a,b) for r in rings for a,b in zip(r,r[1:])]
        holes={(float(r['X_mm']),float(r['Y_mm'])):r['Pin'] for r in rows}
        assert len(holes)==len(rows)==len(q['parts'])*2
        for part in q['parts']:
            p=part['pcb']
            half={'battery':2.54,'resistor':5.08,'led':1.27}[part['type']]
            for i,d in enumerate([-half,half]):
                ang=math.radians(p['r'])
                pt=((p['x']-board['x'])*.254+d*math.cos(ang),height-(p['y']-board['y'])*.254-d*math.sin(ang))
                assert holes[tuple(round(t,6) for t in pt)]==part['id']+':'+str(i)
        drill=read('board.DRL')
        assert 'T01C1.000' in drill
        locations=re.findall(r'X(-?[\d.]+)Y(-?[\d.]+)',drill)
        assert len(locations)==len(holes) and {(float(x),float(y)) for x,y in locations}==set(holes)
        links,paths=[],[]
        for layer in ['board.GTL','board.GBL']:
            s=read(layer)
            assert '%ADD10C,1.727200*%' in s and '%ADD11C,0.355600*%' in s
            copper,pads=records(s)
            assert len(pads)==len(holes) and set(pads)==set(holes)
            for t in copper:
                assert len(t)>=2 and t[0] in holes and t[-1] in holes
                name=holes[t[0]]
                links.append((name,holes[t[-1]]))
                for a,b in zip(t,t[1:]):
                    assert min(gap(a,b,c,d) for c,d in edges)>1.26
                    for point,other in holes.items():
                        if dist(point,a,b)<=.8636+.1778:
                            links.append((name,other))
                    for side,c,d,other in paths:
                        if layer==side and gap(a,b,c,d)<=.3556:
                            links.append((name,other))
                    paths.append((layer,a,b,name))
        planned=components(holes.values(),[(w['a'],w['b']) for w in q['wires']])
        actual=components(holes.values(),links)
        assert planned==actual,(planned,actual)
        print(kind,len(holes),'drills',len(edges),'edges',len(paths),'traces',len(actual),'nets')
        return len(holes),len(actual)

values=[verify(k) for k in ('divider','bridge','led')]
assert values==[(8,3),(10,4),(10,4)]
print('CAM 28/28 through holes, 11/11 connected groups, three THT designs')
