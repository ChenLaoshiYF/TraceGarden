"""Explicit network check. Public package bytes must match the selected Git revision."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import hashlib, re, subprocess, sys, time, urllib.request

repo=Path(__file__).resolve().parents[1]
def git(*args):
    return subprocess.check_output(['git',*args],cwd=repo).decode('ascii').strip()
commit=git('rev-parse','--verify',(sys.argv[1] if len(sys.argv)>1 else 'HEAD')+'^{commit}')
assert re.fullmatch('[0-9a-f]{40}',commit)
names=['Windows-x64-Setup.msi','Android.apk','OpenHarmony-unsigned.hap','macOS.dmg','Tutorials.zip','MCU.zip']
def verify(name):
    paths=[p for p in git('ls-tree','-r','--name-only',commit,'--','packages').splitlines() if p.endswith('-'+name)]
    assert paths,name
    prefix=max(paths,key=lambda p:tuple(map(int,re.search(r'TraceGarden-([0-9.]+)-',p)[1].split('.'))))[:-len(name)]
    p=repo/(prefix+name)
    assert git('rev-parse',commit+':'+prefix+name)==git('hash-object',str(p))
    expected=hashlib.sha256(p.read_bytes()).hexdigest()
    for n in range(3):
        try:
            url='https://raw.githubusercontent.com/ChenLaoshiYF/TraceGarden/'+commit+'/'+prefix+name
            if n==1:
                url='https://github.com/ChenLaoshiYF/TraceGarden/raw/'+commit+'/'+prefix+name
            if n==2:
                url+='?download=1'
            req=urllib.request.Request(url,headers={'Accept-Encoding':'identity'})
            with urllib.request.urlopen(req,timeout=60) as r:
                assert r.status==200
                payload=r.read(p.stat().st_size+1)
                assert len(payload)==p.stat().st_size
                assert hashlib.sha256(payload).hexdigest()==expected
            print(name,len(payload),expected,flush=True)
            return True
        except Exception as exc:
            print(name,'attempt',n+1,type(exc).__name__,str(exc)[:92],flush=True)
            if n<2:time.sleep(4)
    return False
with ThreadPoolExecutor(2) as pool:
    total=sum(pool.map(verify,names))
print('G02',commit,total,'/',len(names))
if total!=len(names):
    raise SystemExit(1)
