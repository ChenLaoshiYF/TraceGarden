"""Verify shipped payload, model and assets with the Python standard library."""
from pathlib import Path
from zipfile import ZipFile
import base64,json,re,hashlib,struct,sys
from xml.etree import ElementTree as ET
root=Path(__file__).resolve().parents[1]
html=(root/'harmony/entry/src/main/resources/rawfile/index.html').read_text('utf8')
sys.path.insert(0, str(root/'tools'))
from wasm_compat import embedded
kernel = embedded(html)
for script in ['fzseat39','files','live32','compute51','devices51']:
    assert (root/'web'/(script+'.js')).read_text('utf8').strip() in html
for key,n in [('EXAMPLES',124),('PROGRAMS',50),('BINS',28)]:
    records=json.loads(re.search(r'const '+key+r'=(\[.*?\]);\n',html)[1])
    assert len(records)==n
    for name,data in records:
        src=next((root/'data/bins').rglob(name)) if key=='BINS' else root/'data/sketches'/name
        assert src.read_bytes()==base64.b64decode(data)
    print(key,n)
materials=sorted((root/'web/materials').glob('*.webp'))
assert len(materials)>=41
assert (root/'web/studio.css').read_text('utf8').strip() in html
def check_models(doc):
    for src in materials:
        assert 'id="part15-'+src.stem+'"' in doc
        assert base64.b64encode(src.read_bytes()).decode() in doc, src
check_models(html)
assert (root/'web/mark.svg').read_text('utf8').strip() in html
assert (root/'web/workspace.css').read_text('utf8').strip() in html
ico=(root/'native/windows/TraceGarden.ico').read_bytes()
assert ico[:6]==bytes([0,0,1,0,10,0]) and ico==(root/'desktop/TraceGarden.ico').read_bytes()
def check_png(data,size):
    assert data[:8]==bytes([137,80,78,71,13,10,26,10])
    assert struct.unpack_from('>II',data,16)==(size,size)
for index,size in enumerate([16,20,24,32,40,48,64,96,128,256]):
    w,h,depth,length,offset=struct.unpack_from('<BB4xHII',ico,6+index*16)
    assert (w or 256,h or 256,depth)==(size,size,32)
    assert offset+length<=len(ico)
    check_png(ico[offset:offset+length],size)
check_png((root/'native/macos/Mark.png').read_bytes(),1024)
mark=ET.parse(root/'web/mark.svg').getroot()
harmony=ET.parse(root/'harmony/AppScope/resources/base/media/trace_mark.svg').getroot()
assert [(e.tag,e.attrib) for e in mark[1:]]==[(e.tag,e.attrib) for e in harmony[1:]]
android=ET.parse(root/'native/android/res/drawable/circuit.xml').findall('group/path')
ns='{http://schemas.android.com/apk/res/android}'
assert len(android)==len(mark)-1
for source,target in zip(mark[1:],android):
    assert source.attrib['fill']==target.attrib[ns+'fillColor']
    if 'd' in source.attrib:
        assert source.attrib['d']==target.attrib[ns+'pathData']
    else:
        x,y,r=(int(source.attrib[k]) for k in ('cx','cy','r'))
        assert target.attrib[ns+'pathData']==f'M{x-r},{y}a{r},{r} 0,1 0,{2*r} 0a{r},{r} 0,1 0,{-2*r} 0'
print('PASS launcher dimensions and vector layers')
for source in (root/'web').glob('*.js'):
    assert source.read_text('utf8').strip() in html,source
apk=next((root/'packages').glob('*.apk'))
with ZipFile(apk) as z:
    assert z.testzip() is None
    editor=z.read(next(i for i in z.namelist() if i.endswith('.html'))).decode()
    assert embedded(editor) == kernel, "Android and desktop Rust modules differ"
    check_models(editor)
    assert not any(op in editor for op in ('??=','||=','&&=')), 'WebView 83 syntax'
    assert 'get available(){return !!wasm}' in editor and 'Engine.ready.then(' in editor
    assert '#modal.cad11 .work36 input:not([type=range])' in editor
    for name in ('board-art40.js','workbench40.js','codeaid40.js','nucleo40.js','firmware40.js','physical37.js','leads37.js','engine.js','mixed.js','parallel.js','scope38.js','lab32.js','replug32.js','profile36.js','route38.js','contours36.js','module36.js','shape36.js','lesson36.js','live32.js','seat35.js','probe35.js','reg35.js','blocks35.js','studio.js','locator-net.js','locator.js','paper-net.js','paper.js','ohm17.js','vector18.js','assembly18.js','hand18.js','review18.js','extended-net.js','leadfit.js','printscan.js','review17.js','paper-editor.js','controllers.js','meter.js','benches.js','bench-editor.js','weights.js','lab.js','recognition.js','substitute.js','spiceblocks.js','formats.js','fab.js','files.js','desk.js','engineering.js','signals.js','linked.js','transfer.js','quality.js','review.js','fixture.js','revisions.js','lettering.js','merge.js','sheets.js','assembly.js','photos.js','step.js','cast.js','film.js','datum.js','integrity.js','strip.js','strip-editor.js','room.js','room-editor.js','tooling.js','copper.js','traces.js','modules.js','workspace.js','wiring.js','catalog.js','multisim.js'):
        module=(root/'web'/name).read_text('utf8').strip()
        if name=='engine.js':module=module.replace('ground ??= pin;','ground = ground ?? pin;')
        if name=='files.js':
            module=module.replace('(project.busRoutes??={})','(project.busRoutes = project.busRoutes ?? {})')
        for node in ('ui','list'):
            module=module.replace(node+'.replaceChildren()',node+".textContent=''")
        assert module in editor,name
    assert '.replaceChildren(' not in editor
    assert "if(ui.hidden){ui.textContent='';return}" in editor
assert len(set(re.findall(r'^- \[[ x]\] (\d+)',(root/'docs/ideas.md').read_text('utf8'),re.M)))==150
with ZipFile(root/'packages/TraceGarden-0.40.0-MCU.zip') as projects:
    fixtures=root/'examples/controllers'
    assert len(list(fixtures.glob('*.tgarden')))==56
    assert len(projects.namelist())==58
    assert projects.testzip() is None
    for file in fixtures.iterdir():
        if file.suffix in ('.md','.tgarden','.json'):
            assert file.read_bytes().replace(b'\r\n',b'\n')==projects.read(file.name)
with ZipFile(root/'packages/TraceGarden-0.40.4-OpenHarmony-unsigned.hap') as hap:
    assert hap.testzip() is None
    meta=json.loads(hap.read('module.json'))
    assert meta['app']['bundleName']=='org.tracegarden.editor'
    assert meta['app']['versionCode']==4004 and '2in1' in meta['module']['deviceTypes']
    assert hap.read('resources/rawfile/index.html').decode().replace('\r\n','\n')==html
    assert hap.getinfo('ets/modules.abc').file_size>0
    assert not any(n.endswith(('.p7b','.p12','.jks','.pem')) for n in hap.namelist())
for file in sorted((root/'packages').iterdir()):
    print(hashlib.sha256(file.read_bytes()).hexdigest(),file.name)
