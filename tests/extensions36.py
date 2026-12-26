"""File pickers must expose the same editor inputs. This does not imply format fidelity."""
from pathlib import Path
import re
import zipfile

root=Path(__file__).resolve().parents[1]
def contents(file):
    return (root/file).read_text('utf-8-sig')
def tables(direction):
    windows=contents('native/windows/NativeFiles.cs').split('const string '+direction.title()+' = ',1)[1].split(';',1)[0]
    android=contents('native/android/src/org/tracegarden/editor/TraceActivity.java').split('String '+direction.upper()[:-1]+' = "',1)[1].split('"',1)[0]
    mac=contents('native/macos/main.swift').split(direction.lower()+' = Set("',1)[1].split('"',1)[0]
    oh=contents('harmony/entry/src/main/ets/files/TracePicker.ets').split('const '+direction.upper()+': string[] = [',1)[1].split(']',1)[0]
    return {key:set(re.findall('[a-z0-9_]+',s)) for key,s in {
        'Windows':windows,'Android':android,'macOS':mac,'OpenHarmony':oh}.items()}
for key in ['inputs','outputs']:
    t=tables(key)
    for os,extensions in t.items():
        print(key,os,len(extensions),'delta',sorted(extensions^t['Windows']))
    if key=='inputs':
        assert {'svg','dxf','kicad_pcb','tgarden','fzz','pdf','ms14'}<=t['Windows']
        assert len(set(map(frozenset,t.values())))==1
    else:
        assert len(set(map(frozenset,t.values())))==1
        assert all({'svg','dxf','tgarden','zip','kicad_pcb'}<=x for x in t.values())
with zipfile.ZipFile(root/'packages/TraceGarden-0.36.1-Tutorials.zip') as z:
    assert z.testzip() is None and len(z.namelist())==4
    for file in (root/'examples/tutorial36').glob('*.tgarden'):
        assert z.read(file.name)==file.read_bytes()
print('Three editable example files match their sources')
