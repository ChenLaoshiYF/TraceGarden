"""Read-only verification of MSI conditions and target paths. Never starts InstallInitialize."""
import ctypes as c
from pathlib import Path
import sys

msi = c.WinDLL("msi.dll")
package = Path(sys.argv[1]).resolve()
assert package.suffix == ".msi"
h = c.c_uint()
length = c.c_uint(32768)
buf = c.create_unicode_buffer(length.value)

def check(code, name):
    if code:
        raise RuntimeError("%s returned MSI status %s"%(name,code))

def read(name, *, path=False):
    fn = msi.MsiGetTargetPathW if path else msi.MsiGetPropertyW
    length.value=len(buf)
    buf.value=""
    check(fn(h,name,buf,c.byref(length)),name)
    return buf.value

msi.MsiSetInternalUI(2, None)
check(msi.MsiOpenPackageExW(str(package), 1, c.byref(h)), "open")
try:
    assert read("ProductName")=="TraceGarden EDA"
    assert read("ALLUSERS")==""
    for action in ("LaunchConditions","CostInitialize","FileCost","CostFinalize"):
        check(msi.MsiDoActionW(h,action),action)
    assert Path(read("INSTALLDIR",path=True)) == Path(read("LocalAppDataFolder",path=True))/"Programs"/"TraceGarden"
    assert read("DESKTOPICON")=="1"
    assert all(read(folder,path=True) for folder in ("DesktopFolder","ProgramMenuFolder"))
    installed, requested = c.c_int(), c.c_int()
    check(msi.MsiGetFeatureStateW(h,"Complete",c.byref(installed),c.byref(requested)),"feature")
    assert requested.value==3, ("INSTALLSTATE_LOCAL expected",requested.value)
    print("PASS per-user install, target resolution, launch conditions, local feature selection.")
finally:
    msi.MsiCloseHandle(h)
