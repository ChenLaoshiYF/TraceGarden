"""Check firmware contracts offline. --compile [BOARD ...] adds native builds, never uploads."""
import argparse
import configparser
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
source = root / 'native/firmware'
rows = [line.split('\t') for line in (source / 'targets.tsv').read_text('utf8').splitlines()]
targets = {board: (platform, method, chip) for board, platform, method, chip, _ in rows}
assert len(targets) == len(rows) >= 41
sketch = (source / 'heartbeat.ino').read_bytes()
html = (root / 'harmony/entry/src/main/resources/rawfile/index.html').read_text('utf8')
assert json.loads(re.search(r'^const FLASH40=(.+?),HEART40=', html, re.M)[1]) == rows
assert json.loads(re.search(r',HEART40=(.+);$', html, re.M)[1]) == sketch.decode().replace('\r\n','\n')
fixtures = json.loads(re.search(r'^const BUTTON40=(.+);$', html, re.M)[1])
assert len(fixtures) == 56
for module, entry in fixtures.items():
    assert entry == json.loads((root/'examples/controllers'/(module+'.tgarden')).read_text('utf8'))
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--compile', nargs='*', metavar='BOARD', help='build the bundled heartbeat for these profiles, empty for all')
args = parser.parse_args()
with tempfile.TemporaryDirectory(prefix='tg-firmware-') as folder:
    temp = Path(folder)
    suffix = '.exe' if os.name == 'nt' else ''
    test = temp / ('unit'+suffix)
    exe = temp / ('worker'+suffix)
    for dest, opts in [(test, ['--test']), (exe, ['-O'])]:
        subprocess.run(['rustc', '--edition=2021', source/'worker.rs', *opts, '-o', dest], check=True, cwd=temp)
    subprocess.run([test],check=True,cwd=temp)
    for board,(platform,method,chip) in targets.items():
        plan = subprocess.check_output([exe,'plan',board], cwd=temp).decode()
        parser = configparser.ConfigParser()
        parser.read_string(plan)
        assert parser.sections()==['env:tracegarden']
        assert dict(parser.items('env:tracegarden')) == {
            'platform':platform,'board':board,'framework':'arduino','upload_protocol':method,'monitor_speed':'115200'}
    for trial in [('plan','invalid'),('compile','invalid'),('compile','uno'),('serial','COM1')]:
        r = subprocess.run([exe,*trial],input=sketch, capture_output=True,cwd=temp)
        assert r.returncode!=0,trial  # even valid compilation needs an empty work directory
    print('PASS',len(targets),'plans,',len(fixtures),'built-in projects and Rust tests')
    if args.compile is not None:
        ids=args.compile or list(targets)
        assert all(board in targets for board in ids)
        result = []
        for board in ids:
            with tempfile.TemporaryDirectory(dir=temp) as d:
                r=subprocess.run([exe,'compile',board],input=sketch,capture_output=True,cwd=d,timeout=2400)
                method=targets[board][1]
                files=['firmware.hex'] if method in ('arduino','wiring') else ['firmware.bin']
                if method=='esptool':
                    files+=['bootloader.bin','partitions.bin']
                build=Path(d)/'.pio/build/tracegarden'
                if r.returncode or not all((build/f).is_file() and (build/f).stat().st_size>0 for f in files):
                    print('FAIL',board,(r.stdout+r.stderr)[-750:].decode('utf8','replace'),flush=True)
                    continue
                print(board,[(f,hashlib.sha256((build/f).read_bytes()).hexdigest()) for f in files],flush=True)
                result.append(board)
        print(len(result),'/',len(ids),'built, zero hardware connections')
        assert result == ids
