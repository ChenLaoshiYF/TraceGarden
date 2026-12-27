"""Assemble an offline browser bundle and the HarmonyOS rawfile. No network."""
import argparse, base64, json, os, subprocess
from pathlib import Path
from wasm_compat import check as check_wasm

home = Path(__file__).resolve().parents[1]
args = argparse.ArgumentParser()
args.add_argument('--wasm',type=Path,help='Use existing compiled Rust module')
args.add_argument('--out',type=Path,default=home.parent/'TraceGarden.html')
args.add_argument('--standalone', action='store_true', help='Write only the requested bundle, leaving the packaged app untouched')
opts = args.parse_args()
wasm=opts.wasm
if wasm is None:
    # Link for WebViews whose decoder expects the MVP call_indirect
    # reserved byte. Remove padded relocations after final linking.
    build_env = os.environ.copy()
    flags = '-C target-cpu=mvp -C link-arg=--compress-relocations -C link-arg=--strip-debug'
    if 'CARGO_ENCODED_RUSTFLAGS' in build_env:
        build_env['CARGO_ENCODED_RUSTFLAGS'] = '\x1f'.join(filter(None, [
            build_env['CARGO_ENCODED_RUSTFLAGS'], *flags.split()]))
    else:
        build_env['RUSTFLAGS'] = (build_env.get('RUSTFLAGS','')+' '+flags).strip()
    subprocess.run(['cargo','build','--manifest-path',str(home/'core/Cargo.toml'),'--offline',
                    '--release','--target','wasm32-unknown-unknown'],env=build_env,check=True)
    wasm=Path(os.environ.get('CARGO_TARGET_DIR',home/'core/target'))/'wasm32-unknown-unknown/release/trace_engine.wasm'

try:
    check_wasm(wasm.read_bytes())
except ValueError as exc:
    args.error(str(exc))

def read(p):
    return (home/p).read_text('utf8')

def packed(path):
    return base64.b64encode(path.read_bytes()).decode('ascii')

def safe(data):
    return json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')

examples=home/'data/sketches'
demo=[[f.relative_to(examples).as_posix(),packed(f)] for f in sorted(examples.rglob('*.fzz'))]
bins=[[f.name,packed(f)] for f in sorted((home/'data/bins').rglob('*.fzb'),key=lambda p:(p.name!='core.fzb',p.name.lower()))]
data=f"const CORE_WASM='{packed(wasm)}';\nconst PARTS=JSON.parse({safe(read('data/parts.json'))});\nconst EXAMPLES={safe(demo)};\n"
data+=f"const BINS={safe(bins)};\n"
targets=[line.split('\t') for line in read('native/firmware/targets.tsv').splitlines()]
assert all(len(row)==5 for row in targets) and len(targets)==len(set(row[0] for row in targets))
lessons={p.stem:json.loads(p.read_text('utf8')) for p in sorted((home/'examples/controllers').glob('*.tgarden'))}
assert all(q['parts'][0]['moduleId']==key and len(q['wires'])==4 for key,q in lessons.items())
data+=f"const BUTTON40={safe(lessons)};\n"
data+=f"const FLASH40={safe(targets)},HEART40={safe(read('native/firmware/heartbeat.ino'))};\n"
sources=[[f.relative_to(examples).as_posix(),packed(f)] for f in sorted(examples.rglob('*')) if f.suffix.lower() in ('.ino','.pde')]
data+=f"const PROGRAMS={safe(sources)};\n"
data+='/* PDF.js 5.7.284 / Mozilla / Apache-2.0\n'+read('data/vendor/pdfjs.LICENSE')+'*/\n'
data+="const PDF_MODULES="+safe([packed(home/'data/vendor'/f) for f in ['pdf.min.mjs','pdf.worker.min.mjs']])+";\n"
scripts=['harmony/bridge','web/engine','web/fzseat39','web/compat','web/multisim','web/spiceblocks','web/rules51','web/formats','web/fab','web/meter','data/vendor/avr23','web/mixed','web/parallel','web/rack','web/art','web/model','web/nucleo40','web/controllers','web/board-art40','web/benches','web/physical37','web/leads37','web/bench-editor','web/canvas','web/ui','web/files','web/sweep','web/layout','web/weights','web/lab','web/recognition','web/locator-net','web/extended-net','web/locator','web/paper-net','web/paper','web/leadfit','web/ohm17','web/glyph32','web/vector18','web/sheets32','web/pump34','web/eagle34','web/module36','web/profile36','web/contours36','web/shape36','web/lesson36','web/seat35','web/assembly18','web/joint20','web/hand18','web/review18','web/raster20','web/printscan','web/review17','web/paper-editor','web/substitute','web/engineering','web/quality','web/desk','web/signals','web/linked','web/transfer','web/review','web/fixture','web/revisions','web/lettering','web/merge','web/sheets','data/vendor/qrcode','data/vendor/jsQR','web/assembly','web/photos','web/step','web/cast','web/film','web/datum','web/integrity','web/strip','web/strip-editor','web/room','web/room-editor','web/tooling','web/copper','web/traces','web/modules','web/wiring','web/catalog','web/workspace','web/studio','web/replug32','web/power33','web/probe35','web/blocks35','web/reg35','web/scope38','web/lab32','web/devices51','web/compute51','web/sketch34','web/route38','web/live32','web/workbench40','web/codeaid40','web/firmware40','web/main']
data+="const DUPLEX32="+safe(json.loads(read("examples/duplex32.tgarden")))+";"+chr(10)
code='\n'.join('<script>\n'+read(f+'.js')+'\n</script>' for f in scripts)
# One local texture per asset, referenced from the canvas, parts drawer and inspector.
assets=''.join(f'<image id="part15-{p.stem}" width="1" height="1" preserveAspectRatio="none" href="data:image/webp;base64,{packed(p)}"/>' for p in sorted((home/'web/materials').glob('*.webp')))
result=read('web/index.html').replace('<!--MODELS-->',assets).replace('<!--MARK-->',read('web/mark.svg')).replace('/*STYLE*/',read('web/style.css')+'\n'+read('web/workspace.css')+'\n'+read('web/studio.css')+chr(10)+read('web/scope32.css')+chr(10)+read('web/workbench40.css')+chr(10)+read('web/devices51.css')).replace('<!--SCRIPTS-->',code).replace('/*DATA*/',data).encode()
for path in ([opts.out] if opts.standalone else [opts.out,home/'harmony/entry/src/main/resources/rawfile/index.html']):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(result)
    print(len(result),path)
