"""Check the release inputs and the exact packaged binaries without credentials."""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def digest(root, path):
    data = path.read_bytes()
    if path.relative_to(root).parts[0] != 'data' and path.suffix.lower() not in ('.apk','.dmg','.msi','.ico','.png') and b'\0' not in data:
        data = data.replace(b'\r\n', b'\n')
    return hashlib.sha256(data).hexdigest()

def inspect(root, inventory):
    missing, changed = [], []
    for name, expected in inventory.items():
        path = root / name
        if not path.is_file():
            missing.append(name)
        elif digest(root, path) != expected:
            changed.append(name)
    return missing, changed

def manifest(root):
    files = [root / name for name in ('NOTICE.md','LICENSE.CC-BY-SA','LICENSE.GPL3','mcp/server.cjs','mcp/live.cjs','mcp/figure34.cjs','examples/duplex32.tgarden','examples/layer-swap38.tgarden',
                                      'tools/bundle-mcu.py','tools/render-parts.py','tools/train-paper.py','tools/train-locator.py','tools/train-joint.py','tools/build.py','tools/wasm_compat.py','tools/build-openharmony.py','tools/icons.cjs','tools/inventory.py','desktop/TraceGarden.ico','core/Cargo.toml','core/Cargo.lock')]
    for folder in ('web','core/src','core/examples','data','harmony','native','packages'):
        files.extend(p for p in (root / folder).rglob('*') if p.is_file() and
                     not {'__pycache__', '.hvigor', 'oh_modules', 'node_modules', '.idea'}.intersection(p.parts) and
                     not (folder == 'harmony' and ('build' in p.parts or p.name == 'local.properties')) and
                     p.suffix not in ('.pyc','.keystore','.jks','.p12','.pem','.pfx'))
    files.extend(f for f in (root/'examples/controllers').iterdir() if f.suffix in ('.md','.tgarden','.json'))
    files.extend((root/'examples/tutorial36').glob('*.tgarden'))
    return {p.relative_to(root).as_posix():digest(root, p) for p in sorted(files)}

if __name__ == '__main__':
    inventory = json.loads((ROOT/'docs/files33.json').read_text('utf8'))
    missing, changed = inspect(ROOT, inventory)
    print('Files',len(inventory),'Missing',missing,'Modified',changed)
    if missing or changed:
        raise SystemExit(1)
