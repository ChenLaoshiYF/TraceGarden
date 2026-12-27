#!/usr/bin/env python3
"""Build a local, self-contained Android review APK. No Gradle or network required."""
from __future__ import annotations

import argparse
import base64
import hashlib
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import zipfile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "tools"))
from wasm_compat import embedded


def run(*args, env=None):
    subprocess.run([str(v) for v in args],check=True,env=env)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--sdk",default=os.getenv("ANDROID_SDK_ROOT") or os.getenv("ANDROID_HOME"))
    p.add_argument("--jdk",default=os.getenv("JAVA_HOME"))
    p.add_argument("--android-api",default="34")
    p.add_argument("--build-tools",default="35.0.0")
    p.add_argument("--r8",type=Path,help="Optional standalone R8 jar for newer JDKs")
    p.add_argument("--editor",type=Path,default=HERE.parents[2]/"TraceGarden.html")
    p.add_argument("--wasm",type=Path,help="Optional Wasm with compact relocation encodings for old WebViews")
    p.add_argument("--output",type=Path,default=HERE.parents[2]/"TraceGarden-0.40.1-Android.apk")
    p.add_argument("--work",type=Path,required=True,help="Private build directory, outside the source tree.")
    args = p.parse_args()
    if not args.sdk or not args.jdk:
        p.error("Specify Android SDK and JDK directories.")
    root = args.work.resolve()
    if root.is_relative_to(HERE.parents[1]):
        p.error("The review signing key must be outside the source tree.")
    root.mkdir(exist_ok=True,parents=True)
    exe = ".exe" if os.name == "nt" else ""
    sdk = Path(args.sdk)
    jdk = Path(args.jdk)/"bin"
    bt = sdk/"build-tools"/args.build_tools
    android = sdk/"platforms"/("android-"+args.android_api)/"android.jar"
    aapt,align = (bt/(v+exe) for v in ["aapt2","zipalign"])
    signer,d8 = bt/"lib/apksigner.jar",args.r8 or bt/"lib/d8.jar"
    java,javac,keytool = (jdk/(v+exe) for v in ["java","javac","keytool"])
    for path in (android,aapt,align,d8,signer,java,javac,keytool,args.editor):
        if not path.is_file():
            p.error("Missing tool or input file: "+str(path))
    html = args.editor.read_text("utf8")
    if args.wasm:
        wasm = args.wasm.read_bytes()
        if not wasm.startswith(b"\x00asm\x01\x00\x00\x00"):
            p.error("Expected compiled WebAssembly")
        html,count = re.subn(r"const CORE_WASM='[A-Za-z0-9+/=]+';",
            "const CORE_WASM='"+base64.b64encode(wasm).decode()+"';", html, count=1)
        if not count:
            p.error("Rust kernel not found")
    if "</head>" not in html or "CORE_WASM" not in html:
        p.error("Build the shared editor first.")
    script = (HERE/"bridge.js").read_text("utf8")
    try:
        embedded(html)
    except ValueError as exc:
        p.error(str(exc))

    # Chromium 83 lacks replaceChildren. These empty calls only clear
    # the wire toolbar and the two PDF review lists.
    for node in ('ui', 'list'):
        html = html.replace(node+'.replaceChildren()', node+".textContent=''")
    # Match the editor's uses of ES2021 assignment operators for historic
    # WebViews. Never transform embedded Fritzing programs or user data.
    html = html.replace("(project.busRoutes??={})","(project.busRoutes = project.busRoutes ?? {})")
    html = html.replace("ground ??= pin;","ground = ground ?? pin;")
    html = html.replace("item[v] ||= {x:0,y:0,r:0};","item[v] = item[v] || {x:0,y:0,r:0};")
    html = html.replace("inset:0 var(--right) 0 var(--left);",
                        "top:0;right:var(--right);bottom:0;left:var(--left);")
    html = html.replace("inset:0;","top:0;right:0;bottom:0;left:0;")
    # An older Android dialog stays at its initial y coordinate after adding
    # search results, making the end of a long dynamic list unreachable.
    html = html.replace("</style>", """
@supports not (inset:0) {
  dialog[open] { position:fixed; top:50%!important; left:50%; bottom:auto; right:auto;
    margin:0; transform:translate(-50%,-50%); max-height:90vh; overflow:auto }
  #popup { width: min(340px, 84vw); max-width:calc(100vw - 40px) }
  /* WebView 83 ignores :is(), inset and gap on flex rows. */
  body #stage #tools #tune10,body #stage #tools #push10,body #stage #tools [data-do=repeatWire] {
    flex:none; width:auto; min-width:42px; padding:0 8px; font-size:12px; margin:0 2px }
  body #stage #tools select { flex:none; margin:0 4px }
  #source15>pre,#source15 #editor { top:0;left:55px;right:0;bottom:0 }
  body.full15:not(.collapsed) #stage,body.full15 #stage { top:0;left:0;right:0;bottom:0 }
  #modal:not(.cad11) input:not([type=range]),#modal:not(.cad11) select,#modal:not(.cad11) textarea {
    background:#fff;color:var(--ink);border-color:#b7c6d2 }
  #modal.pick15 #content>#searchTask15{background:var(--field);color:var(--text)}
  /* Avoid :is, :has, flex gaps and dynamic viewport units on older Android. */
  #modal.cad11 .work36 input:not([type=range]),#modal.cad11 .work36 select,
  #modal.cad11 .work36 textarea,#modal.cad11 #trace36 input {
    background:var(--field);color:var(--text);border:1px solid var(--line);
    border-radius:3px;padding:6px 9px;min-height:44px }
  #modal.cad11 .work36 button:not(.primary) {
    color:var(--text);border:1px solid var(--line);background:var(--field) }
  #modal.cad11 .work36 button { min-height:44px }
  #modal.cad11 .work36 .actions36 button + button { margin-left:5px }
  #modal.cad11 .work36 .pair36 { display:grid;grid-template-columns:1fr 1fr;grid-gap:5px }
  #modal.cad11 .work36 select { -webkit-appearance:none;
    background-image:linear-gradient(45deg,transparent 50%,var(--minor) 50%),linear-gradient(135deg,var(--minor) 50%,transparent 50%);
    background-position:calc(100% - 16px) center,calc(100% - 11px) center;
    background-repeat:no-repeat;background-size:5px 5px;padding-right:23px }
  #modal.cad11 #plot36 { height:24vh }
  #modal.cad11 #draw36 svg { max-height:29vh }
}
</style>""",1)
    # Chromium before 95 refuses synchronous Wasm compilation over 4 KiB
    # on Android. Only adapt older editions that have a sync bootstrap.
    sync = "wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes), {}).exports;"
    if sync in html and "Engine.ready" not in html:
        html = html.replace(sync, """window.__tgReady = WebAssembly.instantiate(bytes, {})
          .then(r=>{wasm=r.instance.exports;})
          .catch(e=>console.warn('Rust/Wasm',e));""")
        html = html.replace("available:!!wasm","get available(){return !!wasm;}")
        html = html.replace("\nsetup();","\nPromise.resolve(window.__tgReady).then(setup);")
    # Some WebViews support gzip streams yet do not accept deflate-raw.
    # Reuse ZIP's original CRC32 and length for a complete gzip member.
    html=html.replace("async function inflate(data, size)", "async function inflate(data, size, checksum)")
    html=html.replace("await inflate(src, size);","await inflate(src, size, crc);")
    html=html.replace("try { stream = new DecompressionStream('deflate-raw'); }","""
      try {
        try { stream = new DecompressionStream('deflate-raw'); }
        catch {
          stream = new DecompressionStream('gzip');
          const tail = new DataView(new ArrayBuffer(8));
          tail.setUint32(0,checksum,true); tail.setUint32(4,size,true);
          data = new Blob([new Uint8Array([31,139,8,0,0,0,0,0,0,255]),data,tail.buffer]);
        }
      }""")
    if "</script" in script.lower():
        p.error("Unexpected closing script tag in the native bridge.")
    html = html.replace("</head>",'<link rel="icon" href="data:,"><script>\n'+script+"\n</script>\n</head>",1)
    # Restrict executable content to the exact scripts bundled in this APK.
    # Chromium 83-96 predates CSP's Wasm-specific keyword. The legacy policy
    # grants compilation only inside this private, hash-pinned application.
    scripts = re.findall(r"<script>(.*?)</script>",html,re.S)
    hashes = " ".join("'sha256-"+base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()+"'" for s in scripts)
    rule = "script-src blob: 'unsafe-inline' 'wasm-unsafe-eval'"
    if not scripts or rule not in html or "<style>" not in html:
        p.error("Missing expected CSP rule, review the packaged editor.")
    html = html.replace(rule,"script-src blob: "+hashes+" 'wasm-unsafe-eval'",1)
    head=html[:html.index("<style>")]
    legacy=head.replace("'wasm-unsafe-eval'","'unsafe-eval'     ",1)
    assert len(legacy)==len(head)
    with TemporaryDirectory(prefix="tracegarden-apk-",dir=root) as tmp:
        out = Path(tmp)
        assets = out/"assets"
        classes = out/"classes"
        dex = out/"dex"
        for d in (assets,classes,dex):
            d.mkdir()
        (assets/"editor.html").write_bytes(html.encode("utf8"))
        (assets/"legacy-head").write_bytes(legacy.encode("utf8"))
        for notice in ("NOTICE.md","LICENSE.CC-BY-SA","LICENSE.GPL3","data/LICENSE.parts.txt"):
            shutil.copyfile(HERE.parents[1]/notice,assets/Path(notice).name)
        run(aapt,"compile","--dir",HERE/"res","-o",out/"res.zip")
        run(aapt,"link","-I",android,"--manifest",HERE/"AndroidManifest.xml","-A",assets,
            "-o",out/"base.apk",out/"res.zip")
        run(javac,"-encoding","UTF-8","--release","8","-g:source,lines","-Xlint:-options","-classpath",android,
            "-d",classes,*sorted((HERE/"src").rglob("*.java")))
        run(java,"-cp",d8,"com.android.tools.r8.D8","--lib",android,"--min-api","26",
            "--output",dex,*sorted(classes.rglob("*.class")))
        with zipfile.ZipFile(out/"base.apk","a") as package:
            for f in sorted(dex.glob("classes*.dex")):
                package.write(f,f.name)
        run(align,"-p","4",out/"base.apk",out/"aligned.apk")

        # This identity is local to a review workstation. It is never bundled.
        keystore, password = root/"review.p12",root/"review.password"
        if keystore.exists() and not password.exists():
            p.error("The local identity is missing its passphrase file.")
        if not password.exists():
            password.write_text(secrets.token_urlsafe(40),encoding="ascii")
            password.chmod(0o600)
        env = dict(os.environ, TG_SIGN_PASS=password.read_text("ascii"))
        if not keystore.exists():
            run(keytool,"-genkeypair","-storetype","PKCS12","-keystore",keystore,
                "-alias","review","-keyalg","RSA","-keysize","3072","-validity","3650",
                "-storepass:env","TG_SIGN_PASS","-dname","CN=TraceGarden Local Review",env=env)
            keystore.chmod(0o600)
        run(java,"-jar",signer,"sign","--ks",keystore,"--ks-key-alias","review",
            "--ks-pass","env:TG_SIGN_PASS","--v4-signing-enabled","false",
            "--out",out/"signed.apk",out/"aligned.apk",env=env)
        run(java,"-jar",signer,"verify","--verbose","--print-certs",out/"signed.apk")
        run(align,"-c","4",out/"signed.apk")
        run(aapt,"dump","permissions",out/"signed.apk")
        with zipfile.ZipFile(out/"signed.apk") as apk:
            assert apk.testzip() is None
            assert "classes.dex" in apk.namelist()
            assert apk.read("assets/editor.html")==html.encode("utf8")
            assert "assets/NOTICE.md" in apk.namelist()
        args.output.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(out/"signed.apk",args.output)
    print("APK built and verified:",args.output,args.output.stat().st_size,"bytes")


if __name__ == "__main__":
    main()
