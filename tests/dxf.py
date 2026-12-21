"""Read emitted CAD files with ezdxf, independent of the application."""
from pathlib import Path
import sys
import ezdxf
from collections import Counter

base=Path(sys.argv[1])
def read(name,layers):
    doc=ezdxf.readfile(base/(name+'11.dxf'))
    audit=doc.audit()
    assert not audit.errors and not audit.fixes and doc.units==4
    elements=list(doc.modelspace())
    assert Counter(e.dxf.layer for e in elements)==layers
    return elements

def corners(objects,layer,x0,y0,w,h):
    pts={(round(e.dxf.start.x,6),round(e.dxf.start.y,6)) for e in objects if e.dxf.layer==layer}
    assert pts=={(round(x,6),round(y,6)) for x in (x0,x0+w) for y in (y0,y0+h)},pts

def holes(objects,xs,ys):
    pts={(round(e.dxf.center.x,6),round(e.dxf.center.y,6),e.dxf.radius) for e in objects if e.dxftype()=='CIRCLE'}
    assert pts=={(round(x,6),round(y,6),1.6) for x in xs for y in ys},pts

edges=read('board',{'EDGE.CUTS':4})
corners(edges,'EDGE.CUTS',0,0,40.64,40.64)
jig=read('jig',{'FIXTURE':4,'POCKET':4,'NPTH':4})
corners(jig,'FIXTURE',0,0,56.64,56.64)
corners(jig,'POCKET',7.85,7.85,40.94,40.94)
holes(jig,[13,43.64],[13,43.64])
panel=read('panel',{'PANEL':4,'SEPARATION':10,'NPTH':24})
corners(panel,'PANEL',0,0,135.92,93.28)
holes(panel,[10,40.64,52.64,83.28,95.28,125.92],[10,40.64,52.64,83.28])
print('PASS independent DXF audit, units, layers, jig clearance, 3x2 panel, mounting coordinates')
