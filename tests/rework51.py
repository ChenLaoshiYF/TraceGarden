"""Engineering-change review of 12 *specific* KiCad translations.

Independent of the generic, interactive Rust migration.  All changes are
geometric proposals in a separate tree. Preserve the original, compare
terminals, drill locations and pad nets, and run KiCad's unmodified DRC.
These are not manufacturing instructions or an approval to fabricate.
"""
from collections import Counter
import csv,json,math,re,shutil,sys,subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from drc51 import STEMS,read,drc,summary,drill_map

FP=re.compile(r'(?ms)^\t\(footprint .*?(?=\n\t\([a-z_]|\n\)|\Z)')
TRACK=re.compile(r'(?ms)^\t\(segment\n.*?^\t\)')
ZONE=re.compile(r'(?ms)^\t\(zone\n.*?^\t\)')
PAD=re.compile(r'(?ms)^\t\t\(pad .*?(?=^\t\t\((?:pad|embedded_fonts|fp_)|^\t\)|\Z)')
def ref(f):
    return re.search(r'\(property "Reference" "([^"]*)"',f)[1]
def point(f,key='at'):
    return tuple(float(v) for v in re.search(r'\('+key+r' ([^()]+)\)',f)[1].split()[:2])
def fmt(v):
    return ('%.7f'%v).rstrip('0').rstrip('.') if abs(v)>1e-8 else '0'
def loc(p):
    return ' '.join(map(fmt,p))
def move(f,key,p):
    def updated(m):
        return '('+key+' '+loc(p)+(m[1] or '')+')'
    return re.sub(r'\('+key+r' [-+.\de]+ [-+.\de]+( [^()]+)?\)',updated,f,count=1)
def net(t):
    m=re.search(r'\(net ("[^"]*"|\d+)\)',t)
    return m[1].strip('"') if m else ''
def idpad(t):
    return re.search(r'\(pad "([^"]*)"',t)[1]
def terminals(s):
    return sorted((ref(f),idpad(p),net(p)) for f in FP.findall(s) for p in PAD.findall(f) if idpad(p))
def apply(name,s,notes):
    def annotate(note):notes.append([name,note])
    def setpart(r,callback):
        nonlocal s
        found=0
        def change(m):
            nonlocal found
            f=m[0]
            if ref(f)==r:
                found+=1
                return callback(f)
            return f
        s=FP.sub(change,s)
        assert found==1,(name,r,found)
    def nudge(r,dx,dy):
        nonlocal s
        pins=[]
        def move_p(f):
            x,y=point(f)
            angle=re.search(r'\(at ([^()]+)\)',f)[1].split()
            theta=-math.radians(float(angle[2]) if len(angle)>2 else 0.)
            assert 'thru_hole' not in f
            for p in PAD.findall(f):
                u,v=point(p)
                pins.append((net(p),x+u*math.cos(theta)-v*math.sin(theta),y+u*math.sin(theta)+v*math.cos(theta)))
            return move(f,'at',(x+dx,y+dy))
        setpart(r,move_p)
        def endpoint(t):
            q=t[0]
            for key in ['start','end']:
                a,b=point(q,key)
                if any(math.dist((x,y),(a,b))<1e-5 and net(q)==n and n for n,x,y in pins):
                    q=move(q,key,(a+dx,b+dy))
            return q
        s=TRACK.sub(endpoint,s)
        annotate(f'{r} shift {fmt(dx)},{fmt(dy)} mm. Move matching track ends only.')
    def vertices(n,moves,minimum,layer='F.Cu'):
        nonlocal s
        count=0
        def apply_one(t):
            nonlocal count
            q=t[0]
            if f'(layer "{layer}")' not in q or net(q)!=n:return q
            for key in ['start','end']:
                a=point(q,key)
                if a in moves:
                    q=move(q,key,moves[a]);count+=1
            return q
        s=TRACK.sub(apply_one,s)
        assert count>=minimum,(name,n,count)
        annotate(f'{n} adjust {count} trace endpoints on {layer}.')
    def escape(n,x,y,sign):
        # Extend the horizontal fanout 100 um before turning. Keep the
        # original via position; finish the 45-degree segment on a short stub.
        nonlocal s
        near=(x,y)
        bend=(round(x+.10,6),y)
        count=0
        def fix(m):
            nonlocal count
            t=m[0]
            if '(layer "F.Cu")' not in t or net(t)!=n:return t
            a,b=point(t,'start'),point(t,'end')
            if near not in (a,b):return t
            count+=1
            if a==near:
                assert abs(b[0]-x-(b[1]-y)*sign)<1e-5
                waypoint=(b[0],b[1]-sign*.10)
                first=move(move(t,'start',bend),'end',waypoint)
                extra=re.sub(r'\s*\(uuid "[^"]+"\)','',move(t,'start',waypoint))
                return first+'\n'+extra
            return move(t,'end',bend)
        s=TRACK.sub(fix,s)
        assert count==2,(name,n,count)
        annotate(n+' extend fanout past pad 5. Keep via centre, angle and track width.')
    if name in {'ABX00017','ABX00018','ABX00019','ABX00029'}:
        layers=['F.Cu','B.Cu'] if name in {'ABX00017','ABX00029'} else ['F.Cu']
        for layer in layers:
            def target(t):return net(t)=='GND' and f'(layer "{layer}")' in t and '(priority 6)' in t
            zones=[u for u in ZONE.findall(s) if target(u)]
            assert len(zones)==2
            # More conservative isolation gets priority; retain both polygons.
            def order(t):
                v=float(re.search(r'\(clearance ([0-9.]+)\)',t)[1])
                return v,-point(t,'xy')[0]
            z=max(zones,key=order)
            s=s.replace(z,z.replace('(priority 6)','(priority 7)',1),1)
            annotate(layer+' order overlapping GND pours by original isolation.')
    if name in {'ABX00018','ABX00019','ABX00023','ABX00029'}:
        escape('N17852357',30.05,-12.25,1)
    if name=='ABX00017':
        def reference(m):
            v=m[0]
            if net(v)=='PA03_VREFA' and '(layer "F.Cu")' in v and (23.375,-13.1) in (point(v,'start'),point(v,'end')):
                return v.replace('(width 0.254)','(width 0.22)')
            return v
        s=TRACK.sub(reference,s)
        annotate('PA03_VREFA single fanout uses 0.22 mm width, above 0.2032 mm minimum.')
    if name in {'ABX00018','ABX00019'}:
        nudge('C14',-.10,0.)
    if name in {'ABX00023','ABX00029'}:
        # Turn the decoupler parallel to the long connector edge.
        def pivot(f):
            assert '(at 13.1 -7.9 -90)' in f and f.count(' 270)')>=2
            u=f.replace('(at 13.1 -7.9 -90)','(at 12.6 -8.75)',1)
            return PAD.sub(lambda m: m[0].replace(' 270)',' 0)',1),u)
        setpart('C14',pivot)
        vertices('N$17',{(13.1,-8.35):(12.15,-8.75),(12.35,-8.35):(12.15,-8.45)},1)
        annotate('C14 now horizontal, same front layer and two original nets.')
    if name=='ABX00019':
        nudge('C28',.075,0.)
    if name=='ABX00012':
        nudge('Q1',0.,-.10)
    if name=='ABX00004':
        nudge('Q3',0.,.04)
        def probe(f):
            assert f.count('(end 0.9 0)')==1
            return f.replace('(end 0.9 0)','(end 0.65 0)')
        setpart('TP4',probe)
        annotate('TP4 courtyard radius 0.65 mm for 1.025 mm probe land. Only for narrow probe tips.')
        def npth(f):
            assert f.count('(size 1.308 1.308)')==2 and f.count('(drill 0.8)')==2
            return f.replace('(size 1.308 1.308)','(size 0.8 0.8) (solder_mask_margin 0.254)')
        setpart('PB1',npth)
        annotate('PB1: keep 0.8 mm mechanical drills, remove accidental conductive annuli and retain mask diameter.')
        for r,n in [('Q3','K2'),('R6','2')]:
            def direct(f):
                def fix(m):
                    t=m[0]
                    if idpad(t)!=n:return t
                    assert '(zone_connect' not in t
                    return t.replace('(thermal_bridge_angle','(zone_connect 2)\n\t\t\t(thermal_bridge_angle',1)
                return PAD.sub(fix,f)
            setpart(r,direct)
            annotate(r+'.'+n+' use direct pour connection. Confirm heat sinking and solder profile.')
    if name in {'A000053','A000057'}:
        # Explicit alternative process, isolated from automatic migration.
        # Retain four oval slot dimensions and coordinates. Make them plated
        # USB shield terminals, taking each pin number and net from the
        # original same-side overlapping shell land, not from a net name.
        refid='J3' if name=='A000053' else 'J1'
        ring=.16 if name=='A000053' else .254
        def shield(f):
            assert 'CON2_USB_MICRO_B_AT' in f
            pads=PAD.findall(f);seen=set()
            lands=[p for p in pads if idpad(p) in ('S1','S2','S3','S4')]
            assert len(lands)==4
            def slot(m):
                t=m[0]
                if 'np_thru_hole oval' not in t:return t
                match=min(lands,key=lambda v:math.dist(point(t),point(v)))
                n=idpad(match)
                assert n not in seen and math.dist(point(t),point(match))<.21 and net(match)=='GND'
                seen.add(n)
                w,h=point(t,'size')
                t=t.replace('(pad "" np_thru_hole oval',f'(pad "{n}" thru_hole oval')
                t=move(t,'size',(w+2*ring,h+2*ring))
                t=re.sub(r'\(solder_mask_margin [^()]+\)','(solder_mask_margin 0.025) (net "GND")',t)
                assert '(net "GND")' in t
                return t
            b=PAD.sub(slot,f)
            assert len(seen)==4
            return b
        setpart(refid,shield)
        annotate(f'USB shield variant: four plated oval slots on existing shell contacts. Ring {ring} mm. Recheck finished slot width, plating and plug tolerance.')
        if name=='A000057':
            def outside(f):
                def land(m):
                    v=m[0]
                    return v.replace('(size 0.4064 1.3462)','(size 0.36 1.3462)') if idpad(v) in ('P1','P5') else v
                return PAD.sub(land,f)
            setpart('J1',outside)
            def neck(m):
                t=m[0]
                if net(t) in ('XUSB','UGND') and point(t,'start')[0]==4.1402 and '(layer "F.Cu")' in t:
                    return t.replace('(width 0.4064)','(width 0.36)')
                return t
            s=TRACK.sub(neck,s)
            annotate('J1 outer contact lands and 3.5306 mm exits set to 0.36 mm for plated-slot option. Check contact tolerance, stencil and current.')
        if name=='A000053':
            nudge('RESET0',0.,.10)
            nudge('U4',.45,0.)
            vertices('+5V',{(12.258,-4.953):(12.708,-5.12),(10.541,-4.953):(10.708,-5.12)},5,'B.Cu')
    if name=='A000073':
        # End the two outline segments at the measured arc ends.
        edge='(start 0 -52.324)\n\t\t(end 0 -1.016)'
        assert s.count(edge)==1
        s=s.replace(edge,'(start 0 -52.34)\n\t\t(end 0 -1)')
        annotate('Left edge extended by 16 um at both ends to close the two corner arcs.')
        nudge('ORIGIN0',1.6,-1.6)
        for r,count in [('J1',14),('J2',18)]:
            def header(f):
                assert f.count('(size 1.905 1.27)')==f.count('(drill 1.016)')==count
                return f.replace('(size 1.905 1.27)','(size 1.905 1.524)')
            setpart(r,header)
            annotate(r+' oval pads 1.905 x 1.524 mm. Keep 1.016 mm finished drill and pitch.')
        # Preserve the placement and 0.5 mm centre pitch. Fan the contacts
        # towards the outer toe only (31.5 um maximum), where 10 mil traces
        # require >=0.508 mm spacing. Keep paste/mask separate from copper.
        offsets={};startpoints={}
        def contact(f):
            x,y=point(f)
            def rotation(a):
                co=round(math.cos(math.radians(a)));sn=round(math.sin(math.radians(a)))
                return lambda u,v:(co*u+sn*v,co*v-sn*u)
            A=rotation(float(re.search(r'\(at [^() ]+ [^() ]+ ([^() ]+)\)',f)[1]))
            def pad(m):
                t=m[0]
                if not idpad(t).isdecimal() or not 1<=int(idpad(t))<=32:return t
                assert 'smd roundrect' in t
                theta=re.search(r'\(at ([^()]+)\)',t)[1].split()
                local=rotation(-float(theta[2]) if len(theta)>2 else 0)
                off=A(*point(t));v=int(abs(off[1])>abs(off[0]));u=1-v
                sign=math.copysign(1,off[v])
                shift=off[u]*.018
                def pt(h,d):
                    arr=[0.,0.];arr[v]=h*sign;arr[u]=d
                    return arr
                pos=(round(x+off[0],6),round(y+off[1],6))
                startpoints[net(t),pos]=(v,sign,shift)
                def corner(h,d):
                    return '(xy '+loc(local(*pt(h,d)))+')'
                inner=.282 if ref(f)=='U3'else .34
                pts=' '.join(corner(h,k)for h,k in [
                    (-inner,-.113),(0,-.113),(.25,shift-.113),(.35,shift-.113),
                    (.35,shift+.113),(.25,shift+.113),(0,.113),(-inner,.113)])
                t=t.replace('smd roundrect','smd custom')
                t=re.sub(r'\(size [^()]+\)','(size 0.18 0.18)',t,count=1)
                t=re.sub(r'\(roundrect_rratio [^()]+\)','',t)
                t=t.replace('(solder_paste_margin -0.0508)','(solder_paste_margin -0.022)')
                i=t.rindex(')')
                return t[:i]+'(options (clearance outline) (anchor circle)) (primitives (gr_poly (pts '+pts+') (width 0) (fill yes)))'+t[i:]
            return PAD.sub(pad,f)
        for r in ['U3','U4']:
            setpart(r,contact)
            annotate(r+' retain 0.50 mm pitch, 0.226 mm copper with up to 31.5 um toe splay. Check stencil and contact overlap before build.')
        assert len(startpoints)==64
        fixed={point(z)for z in re.findall(r'(?ms)^\t\(via\n.*?^\t\)',s)}
        def update(pt,axis,step):
            p=list(pt);p[axis]+=step
            return tuple(round(v,6)for v in p)
        for t in TRACK.findall(s):
            if '(layer "F.Cu")'not in t:continue
            n=net(t)
            for a,b in [('start','end'),('end','start')]:
                p,q=point(t,a),point(t,b)
                if (n,p) not in startpoints:continue
                v,sign,shift=startpoints[n,p];u=1-v
                direct=(q[v]-p[v])*sign
                if direct<.25:continue
                dst=update(update(p,u,shift),v,.28*sign)
                if abs(q[u]-p[u])<1e-6 and q not in fixed:
                    offsets[n,q]=update(q,u,shift)
                offsets[n,p]=dst
        # Pin 32 currently turns before the toe. Start its escape at
        # the outer end to keep the turn clear of neighbouring pin 31.
        offsets['+5V',(17.5882,-32.921)]=(17.33,-32.8895)
        offsets['+5V',(17.427,-32.921)]=(17.26,-32.8895)
        def leads(m):
            t=m[0]
            if '(layer "B.Cu")' in t:
                if net(t)=='+5V' and (9.525,-28.829)in(point(t,'start'),point(t,'end')):
                    return t.replace('(width 0.6096)','(width 0.60)')
                return t
            for key in ['start','end']:
                k=(net(t),point(t,key))
                # U3.3 has two exits. Keep the inward tab at the nominal
                # centre and join both traces through its uninterrupted land.
                inner=k==('GND',(19.189,-32.3202)) and '-33.389)' in t
                if k in offsets and not inner:t=move(t,key,offsets[k])
                if k in startpoints or k in offsets:t=t.replace('(width 0.2794)','(width 0.254)')
            return t
        s=TRACK.sub(leads,s)
        annotate('U3 and U4 escapes 0.254 mm at 0.509 mm pitch outside the land. Review trace currents and USB impedance.')
    if name=='A000067':
        vertices('RESET',{(.6604,-42.5704):(.86,-42.77),(.6604,-12.7508):(.86,-12.5512)},4,'B.Cu')
        def finepitch(f):
            assert f.count('(size 1.5 0.3)')==50 and f.count('(size 0.3 1.5)')==50
            return f.replace('(size 1.5 0.3)','(size 1.5 0.29)').replace('(size 0.3 1.5)','(size 0.29 1.5)')
        setpart('IC3',finepitch)
        annotate('IC3 TQFP100: reduce 0.30 to 0.29 mm for 0.21 mm air gap. Check toe and stencil tolerances.')
        # Route the whole affected parallel bank, not just the RESET trace.
        bank=[];packet=[]
        cx,cy=66.04,-7.62
        for t in TRACK.findall(s):
            if '(layer "F.Cu")' not in t:continue
            (x,y),(u,v)=point(t,'start'),point(t,'end')
            if y!=v or not (-17<y<cy and min(x,u)<=cx<=max(x,u)):continue
            w=float(re.search(r'\(width ([0-9.]+)\)',t)[1])
            bank.append(t)
            packet.extend([x-cx,u-cx,cy-y,w,int('(locked yes)' in t)])
        assert len(bank)==15
        raw=[1.6,.6858,.1778,len(bank),*packet]
        res=json.loads(subprocess.check_output(['node',str(Path(__file__).with_name('shove51.cjs'))],input=json.dumps(raw).encode('ascii')))
        assert res[0]==0 and res[1]>1
        edited=[]
        for k in range(2,len(res),9):
            t=bank[res[k]]
            pts=[point(t,'start'),*((cx+res[i],cy-res[i+1]) for i in range(k+1,k+9,2)),point(t,'end')]
            edited.append(net(t))
            def segment(i):
                part=move(move(t,'start',pts[i]),'end',pts[i+1])
                return re.sub(r'\s*\(uuid "[^"]+"\)','',part) if i else part
            assert s.count(t)==1
            s=s.replace(t,'\n'.join(segment(i) for i in range(5)),1)
        annotate('Rust task 25: 45 degree shove around mounting hole, retained ends and widths on '+', '.join(edited)+'.')
    if name=='ABX00031':
        # MPM3610 Rev 1.01 pp. 11 & 23. These two polygon fingers are
        # NOT physical NC pins 19 and 20: they sit at +/-1.0 mm along the
        # SW and OUT lands. The real central NC island is a keep-out. Only
        # identify a composite SW contact when the original footprint shape,
        # unassigned nets and keepout all match the manufacturer's drawing.
        def mpm(f):
            pads={idpad(p):p for p in PAD.findall(f)}
            assert len(pads)==20 and 'MPM3610' in f and '(net_tie_pad_groups' not in f
            assert all('(xy '+coord+')' in f for coord in ('15.1 -5.1','16.25 -5.1','16.25 -6.7','15.1 -6.7'))
            assert all('('+entity+' not_allowed)' in f for entity in ('tracks','vias','pads','copperpour'))
            for side,bar,indices in [(-1,'19',['4','5','6']),(1,'20',['9','8','7'])]:
                assert point(pads[bar])==(side,1.25) and point(pads[bar],'size')==(1.95,.6)
                assert '(at '+loc((side,1.25))+' 90)' in pads[bar]
                assert [point(pads[n])for n in indices]==[(side*1.45,y)for y in (.4,1.25,2.1)]
                assert all(point(pads[n],'size')==(.25,.7)for n in indices)
                assert {net(pads[n])for n in [bar,*indices]}==({''}if side<0 else {'N$16'})
            def functional(m):
                p=m[0]
                role={'19':'SW-land-4-5-6','20':'OUT-land-7-8-9'}.get(idpad(p))
                return p.replace('(thermal_bridge_angle',f'(pinfunction "{role}") (thermal_bridge_angle',1) if role else p
            f=PAD.sub(functional,f)
            assert f.count('(pinfunction')==2
            return f.replace('(embedded_fonts no)','(net_tie_pad_groups "4,5,6,19")\n\t\t(embedded_fonts no)',1)
        setpart('IC1',mpm)
        annotate('MPM3610 Rev 1.01 p23: identify common SW land (4 5 6 and library extension 19) and OUT land (7 8 9 and extension 20). Physical 19/20 remain in central no-copper area. Recheck part marking and mask. No net assigned or removed.')
        def fid(f):
            # The keepout polygon uses absolute coordinates in the board.
            assert '(at 7.94 -12.99)' in f and '(width 1.2)' in f
            i=f.index('(zone\n')
            a=f[:i].replace('(at 7.94 -12.99)','(at 7.94 -12.79)',1).replace('(width 1.2)','(width 1)')
            b=re.sub(r'\(xy ([^() ]+) ([^() ]+)\)',lambda m:'(xy '+m[1]+' '+fmt(float(m[2])+.20)+')',f[i:])
            return a+b
        setpart('FD1',fid)
        annotate('Shift FD1 and keepout by 0.2 mm. Mask opening diameter 2.0 mm, clear original fiducial and via.')
        nudge('C21',0.,.05)
        def sj(f):
            assert f.count('(layer "B.Mask")')==1 and f.count('"B.Cu" "B.Mask"')==2
            return f.replace('(layer "B.Mask")','(layer "Cmts.User")')
        setpart('SJ3',sj)
        sj4=next(v for v in FP.findall(s)if ref(v)=='SJ4')
        assert sj4.count('"B.Cu" "B.Mask"')==2
        bar=next(v for v in re.findall(r'(?ms)^\t\(gr_line\n.*?^\t\)',s)if '"B.Mask"'in v and point(v,'start')==(16.6,-4.175))
        s=s.replace(bar,bar.replace('"B.Mask"','"Cmts.User"'),1)
        annotate('SJ3 and SJ4 retain their two original apertures. Move extra bridge markers to comments, review jumper use.')
        def imu(f):
            assert f.count('(size 0.65 0.27)')==24
            return f.replace('(size 0.65 0.27)','(size 0.60 0.22)')
        setpart('U2',imu)
        annotate('U2 0.43 mm pitch, 0.22 x 0.60 mm pads. Verify assembled sensor footprint and stencil.')
        def lps(f):
            assert f.count('(size 0.3 0.5)')==10
            return f.replace('(size 0.3 0.5)','(size 0.28 0.40)')
        setpart('LPS-1',lps)
        annotate('Pressure sensor lands 0.28 x 0.40 mm, fixed pad anchors.')
        def son(f):
            assert f.count('smd custom')==7 and f.count('smd roundrect')==9
            def scallop(m):
                t=m[0]
                if 'smd custom'in t:
                    return re.sub(r'\(xy ([^() ]+) ([^() ]+)\)',lambda r:'(xy '+fmt(float(r[1])*.87)+' '+fmt(float(r[2])*.96)+')',t)
                for orig,new in [('0.3302000 0.8763000','0.28 0.85'),('0.3 0.7','0.28 0.68'),('0.3 0.85','0.28 0.85')]:
                    t=t.replace('(size '+orig+')','(size '+new+')')
                return t
            return PAD.sub(scallop,f)
        setpart('U4',son)
        annotate('DNP SON contacts. Resize both overlay primitives and lands, keep both pad IDs for each terminal.')
        vertices('GND',{(22.65,-13.675):(22.622,-13.675),(22.65,-13.33605):(22.622,-13.33605)},4)
        vertices('VDD_ENV',{(19.69035,-12.3164):(19.69035,-12.34),(19.166662,-12.3164):(19.166662,-12.34)},3)
        vertices('SCL1',{(20.05,-12.795):(20.05,-12.78),(18.28,-12.795):(18.28,-12.78)},2)
    if name=='ABX00029':
        # The redundant free mask line crosses a normally open jumper.
        # Two independent B.Mask pad windows are already present.
        line=next(v for v in re.findall(r'(?ms)^\t\(gr_line\n.*?^\t\)',s)
              if '"B.Mask"' in v and point(v,'start')==(14.75,-1.8) and point(v,'end')==(16.25,-1.8))
        sj=next(t for t in FP.findall(s) if ref(t)=='SJ1')
        assert sj.count('"B.Mask"')>=2
        s=s.replace(line,line.replace('"B.Mask"','"Cmts.User"'),1)
        annotate('SJ1 separate mask apertures retained. Open jumper bridge marker placed on comments layer.')
    return s

def review(root,name,tool):
    oldpath=root/'geometry'
    source=oldpath/(name+'.kicad_pcb')
    out=root/'review'
    out.mkdir(parents=True,exist_ok=True)
    notes=[]
    for ext in ['.kicad_pro','.kicad_dru']:
        shutil.copyfile(oldpath/(name+ext),out/(name+ext))
    old=source.read_text('utf8')
    updated=apply(name,old,notes)
    assert set(terminals(updated))==set(terminals(old)),(name,'terminal net assignment changed')
    if name in {'A000053','A000057'}:
        assert len(terminals(updated))==len(terminals(old))+4
        slots=lambda s:sorted((point(p),re.search(r'\(drill oval ([^()]*)\)',p)[1]) for f in FP.findall(s)
                              for p in PAD.findall(f) if '(drill oval ' in p)
        assert slots(old)==slots(updated) and len(slots(old))>=4
    else:assert terminals(updated)==terminals(old)
    t=out/source.name
    t.write_text(updated,'utf8')
    assert drill_map(source)==drill_map(t)
    oldreport=read(oldpath/(name+'.json'))
    report=drc(out,name,tool,oldreport)
    findings=summary(report)
    stats=[name,sum(summary(oldreport).values()),sum(findings.values()),len(report['unconnected_items']),findings['shorting_items']]
    print(*stats,dict(findings) if len(findings)<6 else 'see report',flush=True)
    return stats,notes

def suite(root,names,cli):
    with ThreadPoolExecutor(max_workers=2)as pool:rows=list(pool.map(lambda k:review(root,k,cli),names))
    if set(names)==set(STEMS):
        for f,data in [('summary',[['board','geometry','review','opens','shorts'],*[v[0] for v in rows]]),
                       ('changes',[['board','review note'],*[z for v in rows for z in v[1]]])]:
            with (root/'review'/(f+'.csv')).open('w',encoding='utf-8-sig',newline='')as fp:csv.writer(fp).writerows(data)
    total=list(map(sum,zip(*(v[0][1:]for v in rows))))
    assert total[-2:]==[0,0],total
    print('P94',sum(v[0][2]==0 for v in rows),'/',len(rows),total)
if __name__=='__main__':
    if not __debug__:raise RuntimeError('Enable assertions')
    suite(Path(sys.argv[1]).resolve(),sys.argv[3:]or STEMS,sys.argv[2])
