"""Verify shipped payload, model and assets with the Python standard library."""
from pathlib import Path
from zipfile import ZipFile
import base64,json,re,hashlib
root=Path(__file__).resolve().parents[1]
html=(root/'harmony/entry/src/main/resources/rawfile/index.html').read_text('utf8')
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
assert (root/'native/macos/Mark.png').read_bytes()[:8]==bytes([137,80,78,71,13,10,26,10])
for source in (root/'web').glob('*.js'):
    assert source.read_text('utf8').strip() in html,source
apk=next((root/'packages').glob('*.apk'))
with ZipFile(apk) as z:
    assert z.testzip() is None
    editor=z.read(next(i for i in z.namelist() if i.endswith('.html'))).decode()
    check_models(editor)
    assert not any(op in editor for op in ('??=','||=','&&=')), 'WebView 83 syntax'
    for name in ('studio.js','locator-net.js','locator.js','paper-net.js','paper.js','paper-editor.js','controllers.js','meter.js','benches.js','bench-editor.js','weights.js','lab.js','recognition.js','substitute.js','spiceblocks.js','formats.js','fab.js','files.js','desk.js','engineering.js','signals.js','linked.js','transfer.js','quality.js','review.js','fixture.js','revisions.js','lettering.js','merge.js','sheets.js','assembly.js','photos.js','step.js','cast.js','film.js','datum.js','integrity.js','strip.js','strip-editor.js','room.js','room-editor.js','tooling.js','copper.js','traces.js','modules.js','workspace.js','wiring.js','catalog.js','multisim.js'):
        module=(root/'web'/name).read_text('utf8').strip()
        if name=='files.js':
            module=module.replace('(project.busRoutes??={})','(project.busRoutes = project.busRoutes ?? {})')
        assert module in editor,name
assert len(set(re.findall(r'^- \[[ x]\] (\d+)',(root/'docs/ideas.md').read_text('utf8'),re.M)))==150
with ZipFile(root/'packages/TraceGarden-0.16-MCU.zip') as projects:
    fixtures=root/'examples/controllers'
    assert len(list(fixtures.glob('*.tgarden')))==23
    assert len(projects.namelist())==25
    assert projects.testzip() is None
    for file in fixtures.iterdir():
        if file.suffix in ('.md','.tgarden','.json'):
            assert file.read_bytes().replace(b'\r\n',b'\n')==projects.read(file.name)
for file in sorted((root/'packages').iterdir()):
    print(hashlib.sha256(file.read_bytes()).hexdigest(),file.name)
