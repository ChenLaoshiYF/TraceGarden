"""Independent readback of the two KiCad trees through pcbnew. Keep warnings."""
from collections import Counter
from pathlib import Path
import csv,json
from shapely.geometry import Polygon,box
from shapely.ops import unary_union
from drc51 import STEMS

def shape(polys):
    return unary_union([Polygon(poly).buffer(0) for poly in polys if len(poly)>2])

def stats(data):
    contacts=Counter()
    holes=Counter()
    holes_by_name=Counter()
    for ref,part in data['fp'].items():
        for pad in part['pads']:
            if pad['id']:contacts[ref,pad['id'],pad['net']]+=1
            if pad['hole']:
                holes[tuple(pad['pos']),tuple(shape(pad['hole']).bounds)]+=1
                holes_by_name[ref,pad['id']]+=1
    vias=Counter((tuple(t['a']),t['hole'],t['net']) for t in data['tracks'] if t['kind']=='via')
    return contacts,holes,vias,holes_by_name

def check_shapes(before,after,k):
    if k=='A000073':
        for ref in ('U3','U4'):
            def centres(d):return {p['id']:p['pos'] for p in d['fp'][ref]['pads']}
            assert centres(before)==centres(after) and len(centres(before))==33
            for pad in after['fp'][ref]['pads']:
                if not pad['id'].isdecimal() or int(pad['id'])>32:continue
                xy=shape(pad['cu']['F.Cu'])
                assert xy.area>.14 and xy.is_valid,(ref,pad['id'],xy.area)
    if k=='ABX00031':
        f=after['fp']['IC1']
        pads={p['id']:shape(p['cu']['F.Cu']) for p in f['pads']}
        nc=box(15.10,-6.70,16.25,-5.10)
        assert all(not nc.intersects(p)for p in pads.values())
        for side,contacts in [('19','456'),('20','789')]:
            for c in contacts:
                assert pads[side].intersection(pads[c]).area>.04
        assert pads['19'].disjoint(pads['20'])
        assert f==before['fp']['IC1'],'Copper or net was changed while labelling land functions'
    if k=='A000067':
        for net in ['RESET','PB3','PB2']:
            def chain(d):
                return [v for v in d['tracks'] if v['kind']=='track' and v['net']==net and v['layer']=='F.Cu']
            def endpoints(d):
                counts=Counter(tuple(p)for v in chain(d)for p in (v['a'],v['b']))
                return {p:n for p,n in counts.items()if n!=2}
            assert endpoints(before)==endpoints(after) and len(chain(after))==len(chain(before))+4
            assert {t['width']for t in chain(before)}=={t['width']for t in chain(after)}

def verify(folder):
    read=lambda p:json.loads(p.read_text(encoding='utf-8'))
    result=[];warnings=Counter()
    for name in STEMS:
        old,new=[read(folder/src/(name+'.json'))for src in ('polygon','polygon-review')]
        assert set(old['fp'])==set(new['fp'])
        a,b=stats(old),stats(new)
        assert a[1]==b[1],(name,'mechanical holes changed')
        assert a[2]==b[2],(name,'via changed')
        assert not a[0]-b[0] and set(a[0])==set(b[0]),(name,a[0]-b[0])
        if name in ('A000053','A000057'):
            ref='J3'if name=='A000053'else'J1'
            expected=Counter((ref,'S'+str(i),'GND')for i in range(1,5))
            assert b[0]-a[0]==expected
            assert a[3]-b[3]=={(ref,''):4}
        else:assert a==b
        check_shapes(old,new,name)
        drc=read(folder/'review'/(name+'.json'))
        assert not drc['unconnected_items']
        issues=Counter(v['type']for v in drc['violations'])
        assert all(v['severity']=='warning'for v in drc['violations'])
        warnings+=issues
        result.append([name,*(sum(v.values())for v in a[:3]),sum(issues.values())])
    with (folder/'review'/'readback.csv').open('w',encoding='utf-8-sig',newline='')as f:
        csv.writer(f).writerows([['board','contacts','drills','vias','warning'],*result])
    print('KiCad native readback',len(result),'/',len(STEMS),[sum(row[i]for row in result) for i in range(1,5)])
    print(dict(warnings))

if __name__=='__main__':
    import sys
    if not __debug__:raise RuntimeError('Enable assertions')
    verify(Path(sys.argv[1]))
