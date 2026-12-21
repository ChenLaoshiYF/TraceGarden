"""Bake the original workbench models. Example: blender -b -t 4 -P tools/render-parts.py
One breadboard interval is 16 drawing units (2.54 mm). +Y points up on screen.
The lens and can are shown inclined so their leads remain visible in plan view.
"""
import bpy, math, sys
from math import pi, sin, cos
from pathlib import Path
from mathutils import Vector
out=Path(__file__).resolve().parents[1]/'web'/'materials'
out.mkdir(exist_ok=True)
only=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
try:
    pref=bpy.context.preferences.addons['cycles'].preferences
    pref.compute_device_type='OPTIX'
    pref.get_devices()
    for dev in pref.devices:dev.use=dev.type=='OPTIX'
    if any(dev.use for dev in pref.devices):sc.cycles.device='GPU'
except (RuntimeError,TypeError,KeyError):pass
sc.cycles.samples=36
sc.cycles.use_denoising=True
sc.cycles.max_bounces=8
sc.cycles.transmission_bounces=6
sc.render.film_transparent=True
sc.render.image_settings.file_format='WEBP'
sc.render.image_settings.color_mode='RGBA'
sc.render.image_settings.quality=94
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.world=bpy.data.worlds.new('Studio')
sc.world.color=(.44,.46,.51)
bpy.ops.object.camera_add(location=(0,0,450))
cam=sc.camera=bpy.context.object
cam.data.type='ORTHO'
cam.data.clip_end=1200
def card(pos,size,strength,color):
    bpy.ops.object.light_add(type='AREA',location=pos)
    obj=bpy.context.object
    obj.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    obj.data.shape='RECTANGLE'
    obj.data.size,obj.data.size_y=size
    obj.data.energy=strength
    obj.data.color=color
card((-78,115,152),(230,60),420000,(1,.975,.94))
card((130,-90,95),(36,210),145000,(.8,.9,1))
card((-143,-23,37),(14,178),88000,(1,.87,.68))
def mat(name,hex,metal=0,rough=.43,coat=0,glass=0,tooth=0):
    m=bpy.data.materials.new(name);m.use_nodes=True
    nodes=m.node_tree.nodes
    p=nodes.get('Principled BSDF')
    rgb=tuple((int(hex[i:i+2],16)/255)**2.2 for i in (0,2,4))
    for k,v in [('Base Color',(*rgb,1)),('Metallic',metal),('Roughness',rough),('Coat Weight',coat),('Transmission Weight',glass),('IOR',1.51)]:
        p.inputs[k].default_value=v
    if tooth:
        n=nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=100
        b=nodes.new('ShaderNodeBump');b.inputs['Strength'].default_value=tooth;b.inputs['Distance'].default_value=.15
        m.node_tree.links.new(n.outputs['Fac'],b.inputs['Height'])
        m.node_tree.links.new(b.outputs['Normal'],p.inputs['Normal'])
    return m
tin=mat('Tin','cdd3d6',.94,.24)
brass=mat('Brass','e2b76b',.89,.25)
copper=mat('Copper enamel','b95522',.8,.21,.4)
black=mat('ABS','202024',0,.39,0,0,.3)
nylon=mat('PA66','373738',0,.41,0,0,.25)
blackout=mat('Recess','09090b',.2,.68)
paint=mat('Lettering','eaeae8',.05)
red=mat('Positive','aa2514')
amber=mat('Safety overmold','e8950e',0,.41,0,0,.25)
blue=mat('PET blue','123663',.35,.23,.3)
cream=mat('Resin','deb785',.02,.35,.16)
gun=mat('Nickel gray','6e757a',.85,.32)
def finish(m,bevel=0,smooth=False):
    ob=bpy.context.object
    ob.data.materials.append(m)
    ob.name=m.name
    if smooth:
        for face in ob.data.polygons:face.use_smooth=True
    if bevel:
        mod=ob.modifiers.new('Edge radius','BEVEL')
        mod.width=bevel;mod.segments=5;mod.harden_normals=True
        ob.modifiers.new('Face normals','WEIGHTED_NORMAL')
    return ob
def box(x,y,z,w,h,d,m,b=.5):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z))
    bpy.context.object.dimensions=(w,h,d)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(m,b)
def cyl(x,y,z,r,d,m,b=.3,axis=2):
    bpy.ops.mesh.primitive_cylinder_add(vertices=80,radius=r,depth=d,location=(x,y,z),rotation=(0,pi/2,0) if axis==0 else (pi/2,0,0) if axis==1 else (0,0,0))
    return finish(m,b,True)
def ring(x,y,z,r,d,m,axis=2):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=d,major_segments=72,minor_segments=16,location=(x,y,z),rotation=(0,pi/2,0) if axis==0 else (pi/2,0,0) if axis==1 else (0,0,0))
    return finish(m,0,True)
def ball(x,y,z,r,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=72,ring_count=40,radius=r,location=(x,y,z))
    return finish(m,0,True)
def line(coords,m,d):
    c=bpy.data.curves.new('Bent lead','CURVE');c.dimensions='3D';c.bevel_depth=d;c.bevel_resolution=5
    s=c.splines.new('POLY');s.points.add(len(coords)-1)
    for p,co in zip(s.points,coords):p.co=(*co,1)
    ob=bpy.data.objects.new('Formed conductor',c)
    sc.collection.objects.link(ob);ob.data.materials.append(m)
def text(x,y,z,string,m,size):
    bpy.ops.object.text_add(location=(x,y,z))
    c=bpy.context.object.data;c.body=string;c.align_x='CENTER';c.align_y='CENTER';c.size=size;c.extrude=.025;c.materials.append(m)
def screw(x,y,z,r=2):
    cyl(x,y,z,r,1.2,gun)
    for a in (.7,2.27):box(x,y,z+.61,r*1.6,.54,.12,blackout,.04).rotation_euler.z=a
def render(name,w,h,cy=0,res=5):
    if not only or name in only:
        sc.render.resolution_x=w*res;sc.render.resolution_y=h*res;sc.render.resolution_percentage=100
        cam.data.ortho_scale=max(w,h);cam.location.y=cy
        sc.render.filepath=str(out/(name+'.webp'))
        bpy.ops.render.render(write_still=True)
        print('Rendered',name,flush=True)
    for o in list(sc.objects):
        if o.type not in ('CAMERA','LIGHT'):bpy.data.objects.remove(o,do_unlink=True)
def lead():
    cyl(0,0,0,1.8,96,tin,.5,0)
for i,col in enumerate(['d60807','ef5e04','f69802','009d45','0081de','7833cf','374653']):
    lens=mat('Polished resin',col,0,.16,.48,.58)
    cup=mat('Epoxy flange',col,0,.26,.28,.23)
    for sign in (-1,1):
        line([(16*sign,0,-8),(16*sign,3,0),(15*sign,6,0),(9*sign,11,0),(9*sign,18,0)],tin,1.65)
        box(9*sign,24,0,4,25,2,tin,.5)
    cyl(0,16,0,17.5,5,cup,1.1,1)
    cyl(0,27,0,14.7,20,lens,.8,1)
    ball(0,36,0,14.7,lens)
    box(5,34,1,11,9,4,tin,1.8)
    box(-7,35,1,4,6,3,tin,.6)
    line([(-7,38,1),(-3,42,2),(3,37,3)],brass,.4)
    render('led'+str(i),44,58,25,7)
for val,code in [('220','221'),('330','331'),('1000','102'),('10000','103'),('470','471'),('plain',''),('bare','')]:
    lead()
    cyl(0,0,0,7.6,43,cream,2,0)
    for sign in (-1,1):
        cyl(20*sign,0,0,9,15,cream,4,0)
        cyl(27*sign,0,0,3.4,2.6,cream,.8,0)
    for i,band in enumerate(code):
        ink=mat('Paint '+band,['1b1b19','7e351b','c31a0b','ee6507','fbc800','038742','0743a5','8b15ae','969695','ecebe8'][int(band)],.01,.38)
        cyl([-19,-9,-1][i],0,0,9.08 if i==0 else 7.68,4.25,ink,.1,0)
    if val!='bare':cyl(19,0,0,9.1,3.35,brass,.12,0)
    render('r'+val,100,24,0,5)
for i in [0,1]:
    cyl(0,0,0,1.65,64,tin,.4,0)
    box(0,0,1,53,35,10,black,2.8)
    box(0,0,6,51,33,4,tin,1.35)
    box(0,0,9,38,21,2.4,gun,1.1)
    box(0,0,10,36,19,1.6,blackout,.6)
    for sign in [-1,1]:
        for y in [-9,9]:box(23*sign,y,8,4.1,8,2,nylon,.65)
    x=i*17-8.5
    box(x,0,13,18,20,7,nylon,1.4)
    for dx in range(-6,7,3):box(x+dx,0,17,1.7,19,2,black,.8)
    render('switch'+str(i),68,40)
lead()
cyl(0,0,0,8.8,40,black,1.25,0)
cyl(13,0,0,8.95,5,paint,.08,0)
text(-3,.2,9,'4007',paint,6)
render('diode',100,24)
lead()
cyl(0,0,0,9,56,black,2,0)
line([(-27+54*i/720,12*cos(i*pi/30),12*sin(i*pi/30)) for i in range(721)],copper,1.87)
render('coil',100,32)
cyl(0,0,0,1.65,32,tin,.4,0)
cyl(0,2,1,14.3,9,blue,1.4)
cyl(0,2,5,12.9,1.4,gun)
cyl(0,2,6,12,1.6,tin)
for a in range(3):
    t=a*2*pi/3
    line([(0,2,6.8),(10*cos(t),2+10*sin(t),6.8)],gun,.46)
box(13,2,4,2,9,5,paint,.65)
render('cap',38,40)
# Two opposite AA cells in an injection moulded carrier with spring contacts.
sleeve=mat('Graphite wrapper','282934',.62,.27,.17)
jacket=mat('Copper foil','b0693b',.87,.27,.24)
box(0,0,0,226,87,18,black,7)
box(0,0,8,221,82,5,nylon,2)
box(0,0,10,216,77,4,blackout,2)
for s in [1,-1]:
    y=s*19
    cyl(0,y,17,16,187,sleeve,1.6,0)
    cyl(-74*s,y,17,16.1,39,jacket,1,0)
    for a in (94,-94):cyl(a,y,17,14.4,2,tin,.5,0)
    cyl(-97*s,y,17,5.4,7,tin,1,0)
    line([(s*(95+i/34),y+(8+i/70)*cos(i*pi/23),17+(8+i/70)*sin(i*pi/23)) for i in range(345)],tin,1.05)
    box(-102*s,y,16,4,25,15,tin,.7)
    ring(-54*s,y,17,16,.7,brass,0)
    text(-76*s,y,33.2,'+',paint,15)
    text(78*s,y,33.2,'−',paint,16)
    text(3,y+2.8,33.3,'TRACE   /   AA',paint,9)
    text(3,y-5.3,33.3,'1.5 V    •    LR6    ALKALINE',paint,4.2)
    box(s*72,42,8,14,7,12,red if s<0 else nylon,1)
    cyl(s*72,43,14,4.6,3.2,brass,.35)
    for x in (-108,108):screw(x,s*37,12)
render('cells',232,96,0,4)
# Slotted trimmer and TO-92 package
for a in [-16,0,16]:line([(a,-29,-4),(a,-17,1),(a*.64,0,1)],tin,1.9)
box(0,1,7,49,39,11,blue,2)
box(0,1,13,45,35,5,mat('Trimmer','185d99',0,.3),2)
ring(0,1,16,13,2,gun)
cyl(0,1,17,12,5,tin,.6)
for s in [-1,1]:screw(s*18,1+12*s,16)
render('trim',58,62)
for a in [-16,0,16]:line([(a,-29,-4),(a,-17,1),(a*.64,-8,1),(a*.64,2,1)],tin,1.85)
cyl(0,3,6,15,25,black,2,0)
box(0,3,18,25,18,7,nylon,1.2)
render('to92',50,64)
# Multimeter overmould. The LCD, scale, dial pointer and cables are drawn by the editor.
box(0,0,1,138,218,34,amber,12)
box(0,1,15,125,210,18,black,8)
box(0,2,23,119,202,8,nylon,3)
for s in [-1,1]:
    for j in range(11):box(65*s,31-j*7,16,7,4.7,6,black,2)
    for y in [94,-95]:screw(s*52,y,28,2.6)
box(0,59,28,114,55,5,blackout,2.3)
for j,s in enumerate([-1,0,1]):
    box(36*s,21,29,31,15,5,blackout,2)
    box(36*s,21,32,28,12,5,amber if not j else gun,2)
cyl(0,-23,27,33,3,blackout)
cyl(0,-23,29,30,4,gun)
cyl(0,-23,32,28,5,black)
for j in range(40):
    t=pi*j/20
    box(26*cos(t),-23+26*sin(t),34,4,2,3,nylon,.7).rotation_euler.z=t
cyl(0,-23,35,24,5,nylon,2)
for i in range(3):
    x=40*(i-1)
    cyl(x,-82,29,12,4,blackout)
    ring(x,-82,31,9,2.7,red if i else black)
    ring(x,-82,31,5,1,brass)
    cyl(x,-82,31,4.1,2,blackout)
render('meter',148,228,0,4)

# Double-in-line housings. The editor adds the device code and package references.
for pins,pitch in [(8,3),(14,3),(16,3),(18,3),(20,3),(28,3),(40,6),(8,4)]:
    w,h=8*pins,8*pitch
    for side in [-1,1]:
        for i in range(pins//2):
            x=-w/2+8+i*16
            box(x,side*(h-4),1,6.8,9,2,tin,.65)
            box(x,side*(h-1),-1,3.2,4,6,tin,.65)
    box(0,0,4,w,2*h-12,12,black,2.6)
    box(0,0,9,w-2,2*h-15,4,nylon,1.85)
    cyl(-w/2+6,h-14,11.1,2.9,.3,blackout,.14)
    cyl(-w/2+5,0,11.2,4,.25,black,.1)
    render('dip%d_%d'%(pins,pitch),w+6,2*h+8,0,4)
# Instrument casing with BNC connectors. Screen values and active traces stay live.
box(0,0,0,160,84,24,nylon,6)
box(0,1,10,156,81,10,paint,4.5)
box(-24,9,15,94,54,6,black,2.8)
box(-24,9,18,89,49,2,blackout,.7)
for i in range(6):
    x=-62+i*15
    box(x,-24,16,12,6,4,gun,.9)
for i in range(3):
    for j in range(3):
        x=35+i*15;y=8+j*10
        box(x,y,16,11,6.6,2,gun,.6)
        box(x,y,17,10,6,2,amber if (i,j)==(2,2) else nylon,.7)
    x=35+i*15
    cyl(x,-7,15,6.5,4,black)
    cyl(x,-7,18,5.7,4,tin)
    box(x,-4,20.2,.9,4,.5,black,.1)
for i in range(3):
    x=-52+52*i
    cyl(x,-36,15,6,2,black)
    cyl(x,-36,17,5,4,tin)
    cyl(x,-36,20,3.7,3,blackout)
    ring(x,-36,21,3.5,.65,tin)
    cyl(x,-36,21,1.3,1,brass)
render('scope',166,92)
# Metal shell and QFN insert used by variable-width controller boards.
box(0,0,0,41,40,10,tin,1.5)
box(0,0,5,38,32,2,gun,.5)
box(1,0,6,37,29,1.5,tin,.55)
for s in [-1,1]:
    box(-6,8*s,7,9,4,1.2,blackout,.3)
    box(-3,8*s,7.8,4,3,1,gun,.2)
    box(-12.5,15*s,7,3,4,1.5,gun,.4)
box(-20,0,5,4,38,4,black,.6)
render('usbb',48,46)
for a in range(4):
    ang=a*pi/2
    for j in range(-6,7):
        x,y=j*3.45,26
        box(x*cos(ang)-y*sin(ang),y*cos(ang)+x*sin(ang),1,2.05,6,2,tin,.38).rotation_euler.z=ang
box(0,0,3,48,48,7,black,1.1)
cyl(-19,19,6.6,2,.3,gun,.1)
render('qfn',62,62)

# Board-side top views. Apertures match the stock 5.08 mm two-way connector.
for i,col in enumerate(['d60807','ef5e04','f69802','009d45','0081de','7833cf','374653']):
    resin=mat('Tinted lens',col,0,.135,.62,.39)
    cyl(0,0,1,10.6,2,resin,.6)
    for x in (-5,5):box(x,0,3,4,3,4,tin)
    ball(0,0,4,9.5,resin)
    cyl(0,0,4,9.5,6,resin,.6)
    render('lens'+str(i),24,24,0,10)
bluecase=mat('Terminal block','046298',.03,.37,.13)
box(0,0,1,39,27,7,bluecase,1.1)
for x in [-10,10]:
    box(x,0,5,19.6,27,7,bluecase,.8)
    box(x,-9,8,13,5,4,gun,.5)
    box(x,-9,10,10,4,1,blackout,.3)
    cyl(x,3,8,7,3,blackout,.4)
    ring(x,3,9,7,.85,bluecase)
    cyl(x,3,9,5.8,2,tin,.7)
    box(x,3,9.97,11.6,1.55,.3,gun,.1).rotation_euler.z=x*.085
render('connector',42,30,0,8)
