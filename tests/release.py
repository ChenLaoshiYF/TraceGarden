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
for source in (root/'web').glob('*.js'):
    assert source.read_text('utf8').strip() in html,source
apk=next((root/'packages').glob('*.apk'))
with ZipFile(apk) as z:
    assert z.testzip() is None
    editor=z.read(next(i for i in z.namelist() if i.endswith('.html'))).decode()
    assert not any(op in editor for op in ('??=','||=','&&=')), 'WebView 83 syntax'
    for name in ('weights.js','lab.js','recognition.js','substitute.js','formats.js','fab.js','files.js','desk.js','engineering.js','signals.js','linked.js','transfer.js','quality.js','review.js','modules.js','wiring.js','catalog.js','multisim.js'):
        module=(root/'web'/name).read_text('utf8').strip()
        if name=='files.js':
            module=module.replace('(project.busRoutes??={})','(project.busRoutes = project.busRoutes ?? {})')
        assert module in editor,name
assert len(set(re.findall(r'^- \[[ x]\] (\d+)',(root/'docs/ideas.md').read_text('utf8'),re.M)))==150
for file in sorted((root/'packages').iterdir()):
    print(hashlib.sha256(file.read_bytes()).hexdigest(),file.name)
