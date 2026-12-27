"""Recheck an isolated copy of the KiCad 10 boards with explicit EAGLE source limits.
Regenerates all reports. Never writes to the two input trees."""
from pathlib import Path
from collections import Counter
import argparse,csv,hashlib,json,math,re,subprocess,shutil
from concurrent.futures import ThreadPoolExecutor

STEMS='A000053 A000057 A000067 A000073 ABX00004 ABX00012 ABX00017 ABX00018 ABX00019 ABX00023 ABX00029 ABX00031'.split()

def read(p):
    return json.loads(p.read_text('utf8'))

def summary(data):
    return Counter(v['type'] for v in data['violations'] if v['severity']=='error')

def drc(folder,name,tool,default):
    f=folder/(name+'.json')
    if f.exists():f.unlink()
    subprocess.run([tool,'pcb','drc','--refill-zones','--format','json','-o',f.name,name+'.kicad_pcb'],
                   cwd=folder,check=True,stdout=subprocess.PIPE,timeout=240)
    data=read(f)
    assert data['ignored_checks']==default['ignored_checks']
    assert not [x for x in data['violations'] if x['severity']=='exclusion']
    return data

def drill_map(file):
    """Independent board-coordinate audit on the KiCad 10 corpus."""
    s=file.read_text('utf8')
    pos=[]
    for f in re.findall(r'(?ms)^\t\(footprint .*?(?=\n\t\([a-z_]|\n\)|\Z)',s):
        a=re.search(r'\(at ([^()]+)\)',f)
        if not a:continue
        x,y,*rot=map(float,a[1].split())
        angle=-math.radians(rot[0] if rot else 0)
        for m in re.finditer(r'\(pad "" np_thru_hole circle\b(.*?)(?=\(pad |\(embedded_fonts|\Z)',f,flags=re.S):
            p=m[0]
            d=re.search(r'\(drill ([\d.]+)\)',p)
            xy=re.search(r'\(at ([^()]+)\)',p)
            assert d and xy
            u,v=map(float,xy[1].split()[:2])
            h,k=x+u*math.cos(angle)-v*math.sin(angle),y+u*math.sin(angle)+v*math.cos(angle)
            pos.append((round(h,6),round(k,6),float(d[1])))
    assert len(pos)==s.count('np_thru_hole circle')
    return sorted(pos)

def check(name):
    current=src/(name+'.kicad_pcb')
    old=read(src/(name+'.json'))
    assert old['source'].endswith(name+'.kicad_pcb')
    assert not old['unconnected_items'] and not summary(old)['shorting_items']
    config=read(rules/(name+'.json'))
    pro=config['paired']['pro']
    dru=config['paired']['dru']
    values=config['values']
    limits=pro['board']['design_settings']['rules']
    assert set(pro['board']['design_settings'])=={'rules'}
    assert set(limits)<=set('min_track_width min_through_hole_diameter min_via_annular_width min_via_diameter min_clearance min_hole_to_hole min_hole_clearance min_copper_edge_clearance'.split())
    pairs='mdWireWire mdWirePad mdWireVia mdPadPad mdPadVia mdViaVia'.split()
    assert limits['min_clearance']==min(values[key] for key in pairs)
    for key in pairs:
        assert f'"EAGLE {key}" (constraint clearance (min {values[key]}mm))' in dru
    assert 'mdSmd' not in dru and 'mdViaViaSameLayer' not in dru
    assert 'ignore' not in dru and 'severity' not in dru
    assert limits['min_copper_edge_clearance']==values['mdCopperDimension']
    assert abs(limits['min_via_diameter']-values['msDrill']-2*values['rlMinViaOuter'])<1e-7
    assert limits['min_through_hole_diameter']==values['msDrill']
    assert (limits.get('min_track_width')==values['msWidth'] if values['msWidth']>=.0254 else 'min_track_width' not in limits)
    dest=work/'source_rules'
    shutil.copyfile(current,dest/current.name)
    (dest/(name+'.kicad_pro')).write_text(json.dumps(pro,indent=2),'utf8')
    (dest/(name+'.kicad_dru')).write_text(dru,'utf8')
    stamp=hashlib.sha256(current.read_bytes()+(dest/(name+'.kicad_pro')).read_bytes()+(dest/(name+'.kicad_dru')).read_bytes()).hexdigest()
    meta=dest/(name+'.hash')
    if a.reuse and meta.exists() and meta.read_text()==stamp and (dest/(name+'.json')).exists():
        adapted=read(dest/(name+'.json'))
    else:
        adapted=drc(dest,name,a.cli,old)
        meta.write_text(stamp)
    assert not adapted['unconnected_items'] and not summary(adapted)['shorting_items'],name
    target=work/'geometry'
    for ext in ('.kicad_pro','.kicad_dru'):
        shutil.copyfile(dest/(name+ext),target/(name+ext))
    t=target/current.name
    if t.exists():t.unlink()
    data=subprocess.check_output(['node',Path(__file__).resolve().with_name('board51.cjs'),current,t,
             str(values['rlMinViaOuter']),'0.025'],text=True,timeout=90)
    measurements=json.loads(data)
    if measurements[8]:
        # Verify the half holes against their own header lands, never just
        # counts. Every paired hole retains the old bore and board position.
        a0,b0=drill_map(current),drill_map(t)
        legacy=current.read_text('utf8')
        changed=t.read_text('utf8')
        assert len(a0)-len(b0)==measurements[8]==30 and name=='ABX00031'
        for ref in ('JP2','JP3'):
            def lands(s):
                f=next(f for f in re.findall(r'(?ms)^\t\(footprint .*?(?=\n\t\([a-z_]|\n\)|\Z)',s)
                       if f'(property "Reference" "{ref}"' in f)
                return re.findall(r'(?ms)^\t\t\(pad .*?(?=^\t\t\(pad |^\t\t\(embedded_|\Z)',f)
            def key(v):
                x,y=map(float,re.search(r'\(at ([^()]+)\)',v)[1].split()[:2])
                n=re.search(r'\(net "([^"]+)"',v)
                return (x,y,float(re.search(r'\(drill ([0-9.]+)',v)[1]),
                        re.search(r'\(pad "([^"]*)"',v)[1],n[1] if n else '')
            pads=lands(legacy)
            originals={key(v)[0]:key(v) for v in pads if 'thru_hole oval' in v}
            holes={key(v)[0]:key(v) for v in pads if 'np_thru_hole circle' in v}
            restored=lands(changed)
            assert len(originals)==len(holes)==15 and len(restored)==30
            for v in restored:
                q=key(v)
                if 'pad_prop_castellated' in v:
                    assert q[:3]==holes[q[0]][:3] and q[3:]==originals[q[0]][3:]
                else:assert q==originals[q[0]]
            assert sum('pad_prop_castellated' in p for p in restored)==15
    else:assert drill_map(current)==drill_map(t),name
    (target/(name+'.changes')).write_text(data,'utf8')
    final=drc(target,name,a.cli,old)
    assert not final['unconnected_items'] and not summary(final)['shorting_items'],name
    sets=list(map(summary,(old,adapted,final)))
    counts=[sum(s.values()) for s in sets]
    print(name,*counts,flush=True)
    rows=[[name,key,*[s[key] for s in sets]] for key in sorted(set().union(*sets))]
    return [name,*counts,len(final['unconnected_items']),summary(final)['shorting_items']],rows,sets

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('boards',type=Path)
    p.add_argument('rules',type=Path)
    p.add_argument('work',type=Path)
    p.add_argument('--cli',default='kicad-cli')
    p.add_argument('--reuse',action='store_true',help='reuse identical input comparison only, never reuse candidate DRC')
    p.add_argument('--jobs',type=int,default=2)
    a=p.parse_args()
    src,rules,work=[v.resolve() for v in (a.boards,a.rules,a.work)]
    if not __debug__ or any(work==f or work in f.parents or f in work.parents for f in (src,rules)):
        raise ValueError('Use separate input/output directories with assertions enabled.')
    assert {p.stem for p in src.glob('*.kicad_pcb')}==set(STEMS)
    (work/'source_rules').mkdir(parents=True,exist_ok=True)
    (work/'geometry').mkdir(parents=True,exist_ok=True)
    with ThreadPoolExecutor(max_workers=min(4,a.jobs)) as pool:
        report=list(pool.map(check,STEMS))
    for f,items in [('summary',[['board','reference','source rules','geometry + source rules','opens','shorts'],*[r[0] for r in report]]),
                    ('types',[['board','code','reference','source rules','geometry + source rules'],*[x for r in report for x in r[1]]])]:
        with (work/(f+'.csv')).open('w',encoding='utf-8-sig',newline='')as out:csv.writer(out).writerows(items)
    total=list(map(sum,zip(*(r[0][1:] for r in report))))
    assert total[0]==6225 and total[-2:]==[0,0],total
    print('P73',sum(r[0][3]==0 for r in report),'/12',total)
    for i in range(3):
        print(sum((r[2][i] for r in report),Counter()))
