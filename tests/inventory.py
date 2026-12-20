from pathlib import Path
from tempfile import TemporaryDirectory
import runpy
inspect=runpy.run_path(str(Path(__file__).resolve().parents[1]/'tools/inventory.py'))['inspect']
with TemporaryDirectory() as tmp:
    root=Path(tmp)
    (root/'wrong').write_bytes(b'wrong')
    assert inspect(root,{'missing':'0','wrong':'1'})==(['missing'],['wrong'])
print('PASS missing and changed release inputs')
