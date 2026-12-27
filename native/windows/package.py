"""Create a per-user x64 Windows Installer package using Python's Windows MSI API.
Python 3.11 or 3.12 is required on the build machine only.
"""
from __future__ import annotations
import os
import sys
import tempfile
import uuid
from pathlib import Path
try:
    import msilib as m
    from msilib import schema, sequence
except ImportError:
    raise SystemExit("Use x64 CPython 3.11 or 3.12 on Windows (msilib required)")

NAME = "TraceGarden EDA"
VERSION = "0.40.0"
FAMILY = uuid.UUID("034182ee-6f5a-47e7-bf10-2a79c14af61b")
UPGRADE = "{" + str(FAMILY).upper() + "}"
def guid(tag):
    return "{" + str(uuid.uuid5(FAMILY, tag)).upper() + "}"

PAYLOAD = {
    "Firmware": ("TGWORK~1.EXE","TraceGarden.Build.exe"),
    "LiveMcp": ("LIVE.CJS","live.cjs"),
    "Editor": ("TRACEG~1.EXE","TraceGarden.exe"),
    "Core": ("WEBVIE~1.DLL","Microsoft.Web.WebView2.Core.dll"),
    "Forms": ("WEBVIE~2.DLL","Microsoft.Web.WebView2.WinForms.dll"),
    "Loader": ("WEBVIE~3.DLL","WebView2Loader.dll"),
    "WvLicense": ("WEBVIE~1.TXT","WebView2-LICENSE.txt"),
    "WvNotice": ("WEBVIE~2.TXT","WebView2-NOTICE.txt"),
    "Credits": ("NOTICE.MD","NOTICE.md"),
    "FzLicense": ("LICENS~1.GPL","LICENSE.GPL3"),
    "FzDesign": ("LICENS~2.CC","LICENSE.CC-BY-SA"),
    "FzParts": ("LICENS~3.TXT","LICENSE.parts.txt"),
}

def rows(db, table):
    view=db.OpenView("SELECT * FROM " + table)
    view.Execute(None)
    try:
        while rec:=view.Fetch():
            yield rec
    finally:
        view.Close()

def resources(db, payload: Path, icon: Path, tmp: Path):
    add=lambda t,*r:m.add_data(db,t,list(r))
    add("Property",
        ("UpgradeCode", UPGRADE),
        ("SecureCustomProperties", "PREVIOUSVERSIONS;NEWERVERSION;DESKTOPICON"),
        ("ARPPRODUCTICON", "TraceGarden.ico"),
        ("ARPNOMODIFY","1"),
        ("INSTALLLEVEL","1"),
        ("DefaultUIFont","Normal"))
    add("Upgrade",
        (UPGRADE,None,VERSION,None,0,None,"PREVIOUSVERSIONS"),
        (UPGRADE,VERSION,None,None,2,None,"NEWERVERSION"))
    add("LaunchCondition",
        ("Installed OR VersionNT64 >= 603","Requires a supported x64 version of Windows 10 or 11."),
        ("Installed OR NOT NEWERVERSION","A newer version of TraceGarden EDA is already installed."))
    add("Directory",
        ("TARGETDIR",None,"SourceDir"),
        ("LocalAppDataFolder","TARGETDIR","."),
        ("UserPrograms","LocalAppDataFolder","Programs"),
        ("INSTALLDIR","UserPrograms","TRACEG~1|TraceGarden"),
        ("ProgramMenuFolder","TARGETDIR","."),
        ("DesktopFolder","TARGETDIR","."))
    add("Feature",("Complete",None,"Editor","TraceGarden offline editor",1,1,"INSTALLDIR",0))
    add("Icon",("TraceGarden.ico",m.Binary(str(icon))))
    def component(tag, condition=None):
        # HKCU key paths keep per-user components within a single profile.
        cid,reg="C_"+tag,"R_"+tag
        add("Component",(cid,guid("component:"+tag),"INSTALLDIR",260,condition,reg))
        add("Registry",(reg,1,r"Software\TraceGarden\EDA\Installer",tag,VERSION,cid))
        add("FeatureComponents",("Complete",cid))
        return cid
    cabinet=[]
    for i,(file_id,(short,long)) in enumerate(PAYLOAD.items(),1):
        src=payload/long
        size=src.stat().st_size
        if not (0<size<150_000_000):
            raise ValueError("Unexpected payload size: "+long)
        comp=component(file_id)
        add("File",(file_id,comp,short+'|'+long,size,VERSION+".0" if file_id=="Editor" else None,None,512,i))
        cabinet.append((long,file_id))
    for tag,folder,condition in [("Start","ProgramMenuFolder",None),("Desktop","DesktopFolder","DESKTOPICON")]:
        add("Shortcut",(tag,folder,"TRACEG~1|TraceGarden EDA",component(tag,condition),"[#Editor]",None,
            "Offline electronic design workspace",None,"TraceGarden.ico",0,1,"INSTALLDIR"))
    # Remove only the empty install directory. Drafts and project files are never enumerated.
    add("RemoveFile",("EmptyAppDirectory","C_Editor",None,"INSTALLDIR",2))
    cab_name="TraceGarden.cab"
    # FCICreate uses ANSI paths. Relative ASCII file names also work in Unicode workspaces.
    previous=os.getcwd()
    try:
        os.chdir(payload)
        m.FCICreate(os.path.relpath(tmp/cab_name,payload),cabinet)
    finally:
        os.chdir(previous)
    add("Media",(1,len(cabinet),None,"#"+cab_name,None,None))
    m.add_stream(db,cab_name,str(tmp/cab_name))

def author_ui(db):
    add=lambda t,*r:m.add_data(db,t,list(r))
    add("TextStyle",("Normal","Segoe UI",9,0,0),("Heading","Segoe UI",15,0x443221,1))
    add("CheckBox",("DESKTOPICON","1"))
    def dialog(key,title,body,primary,choice=False,desktop=False):
        d=m.Dialog(db,key,50,50,365,195,3,"[ProductName]  /  [ProductVersion]","Accept","Accept","Cancel" if choice else "Accept")
        d.text("Title",18,13,330,25,3,"{\\Heading}"+title)
        d.line("Horizon",18,43,329,1)
        d.text("Description",18,53,330,84,3,body)
        d.line("Divider",18,152,329,1)
        ok=d.pushbutton("Accept",204 if choice else 279,162,68,22,3,primary,"Cancel" if choice else "Accept")
        if choice:
            cancel=d.pushbutton("Cancel",279,162,68,22,3,"Cancel","Desktop" if desktop else "Accept")
            cancel.event("EndDialog","Exit")
        if desktop:
            d.checkbox("Desktop",18,128,314,18,3,"DESKTOPICON","Add a desktop shortcut","Accept")
        return ok
    ok=dialog("Welcome","Install TraceGarden EDA",
        "Install the offline editor for this Windows account only. The Start menu shortcut opens the desktop app.\r\n\r\n"
        "Requires .NET Framework 4.8 and Microsoft Edge WebView2 Runtime. Close any running copy before upgrading.",
        "Install",True,True)
    ok.event("EndDialog","Return")
    remove=dialog("Maintenance","Remove TraceGarden EDA?",
        "Uninstall the editor and shortcuts for this account. Saved projects and the local draft profile will be preserved.",
        "Remove",True)
    remove.event("[REMOVE]","ALL","1",1)
    remove.event("EndDialog","Return","1",2)
    finish=dialog("Finished","Setup completed","Windows Installer has finished updating TraceGarden EDA.","Finish")
    finish.event("EndDialog","Return")
    failed=dialog("Failed","Setup failed","The operation could not be completed. Check your Windows Installer log for details.","Close")
    failed.event("EndDialog","Exit")

def author_sequences(db):
    def pick(table, names, extra=()):
        enabled=set(names.split())
        data=[r for r in getattr(sequence,table) if r[0] in enabled]
        assert len(data)==len(enabled), (table,enabled-set(r[0] for r in data))
        m.add_data(db,table,data+list(extra))
    costs="CostInitialize FileCost CostFinalize "
    pick("AdminExecuteSequence",costs+"InstallValidate InstallInitialize InstallAdminPackage InstallFiles InstallFinalize")
    pick("AdminUISequence",costs+"ExecuteAction")
    pick("InstallExecuteSequence",costs+
        "FindRelatedProducts InstallValidate InstallInitialize ProcessComponents UnpublishFeatures "
        "RemoveRegistryValues RemoveShortcuts RemoveFiles RemoveFolders InstallFiles CreateShortcuts "
        "WriteRegistryValues RegisterUser RegisterProduct PublishFeatures PublishProduct InstallFinalize",
        [("LaunchConditions",None,300),("RemoveExistingProducts","PREVIOUSVERSIONS",1520)])
    pick("InstallUISequence",costs+"FindRelatedProducts ExecuteAction",[
        ("LaunchConditions",None,300),
        ("Welcome","NOT Installed AND NOT REMOVE",1100),
        ("Maintenance","Installed AND NOT (REMOVE OR REINSTALL OR UPGRADINGPRODUCTCODE)",1150),
        ("Finished",None,-1),("Failed",None,-3)])
    pick("AdvtExecuteSequence","CostInitialize CostFinalize InstallValidate InstallInitialize CreateShortcuts PublishFeatures PublishProduct InstallFinalize")

def build(payload: Path, icon: Path, dest: Path):
    if not m.AMD64: raise SystemExit("64-bit Python is required")
    dest.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="tgmsi-",dir=payload.parent) as t:
        tmp=Path(t)
        out=tmp/"package.msi"
        db=m.init_database(str(out),schema,NAME,guid("product:"+VERSION),VERSION,"TraceGarden")
        try:
            info=db.GetSummaryInformation(10)
            info.SetProperty(m.PID_WORDCOUNT,10)  # embedded cabinet + no elevation requested
            info.SetProperty(m.PID_PAGECOUNT,500)
            info.Persist()
            del info
            resources(db,payload,icon,tmp)
            author_ui(db)
            author_sequences(db)
            db.Commit()
        finally:
            db.Close()
        db=m.OpenDatabase(str(out),m.MSIDBOPEN_READONLY)
        try:
            assert {r.GetString(1) for r in rows(db,"File")}==set(PAYLOAD)
            assert {r.GetString(1) for r in rows(db,"Shortcut")}=={"Start","Desktop"}
            assert {r.GetString(1) for r in rows(db,"CustomAction")}==set()
            assert all(r.GetInteger(2)==1 for r in rows(db,"Registry"))
            assert len(list(rows(db,"Upgrade")))==2
            assert "TraceGarden.cab" in {r.GetString(1) for r in rows(db,"_Streams")}
        finally:
            db.Close()
        export=dest.with_name(dest.name+"."+uuid.uuid4().hex+".tmp")
        import shutil
        shutil.copyfile(out,export)
        export.replace(dest)
        print("MSI package verified:",dest)

if __name__=="__main__":
    build(*(Path(p).resolve() for p in sys.argv[1:]))
