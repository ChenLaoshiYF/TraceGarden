"""Build an unsigned OpenHarmony HAP separately from the HarmonyOS Stage project."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--sdk", type=Path, default=os.environ.get("OHOS_BASE_SDK_HOME"))
parser.add_argument("--hvigor", type=Path, required=True, help="npm prefix containing @ohos/hvigor and its OHOS plugin")
parser.add_argument("--out", type=Path, required=True)
opts = parser.parse_args()
if not opts.sdk or not (opts.sdk / "26.0.0/toolchains").is_dir():
    parser.error("Expected an OpenHarmony SDK with 26.0.0/toolchains")
sdk = opts.sdk.resolve()
modules = opts.hvigor.resolve() / "node_modules"
cli = modules / "@ohos/hvigor/bin/hvigor.js"
if not cli.is_file() or not (modules / "@ohos/hvigor-ohos-plugin").is_dir():
    parser.error("Missing Hvigor CLI or OHOS plugin")
if opts.out.exists() or opts.out.suffix != ".hap":
    parser.error("Choose an unused .hap output path")
opts.out.parent.mkdir(parents=True, exist_ok=True)
# Hvigor leaves workers flushing a deep compiler cache on Windows.
# Keep temp paths short and retry only removal of our own private build tree.
from contextlib import contextmanager
@contextmanager
def stage_temp():
    import time
    temp = tempfile.mkdtemp(prefix="tg-hap-")
    try:
        yield temp
    finally:
        for retry in range(6):
            try:
                shutil.rmtree(temp)
                break
            except OSError:
                if not Path(temp).exists():
                    break
                if retry == 5:
                    raise
                time.sleep(.5 * (retry + 1))

with stage_temp() as temp:
    app = Path(temp) / "stage"
    shutil.copytree(ROOT / "harmony", app, ignore=shutil.ignore_patterns(
        "build", ".hvigor", "node_modules", "oh_modules", ".idea", "local.properties",
        "*.p12", "*.p7b", "*.jks", "*.cer", "*.pem"))
    def update(name, transform):
        path = app / name
        data = json.loads(path.read_text("utf8"))
        transform(data)
        path.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf8")

    def product(data):
        data["app"]["signingConfigs"] = []
        default = next(p for p in data["app"]["products"] if p["name"] == "default")
        default.update(runtimeOS="OpenHarmony", compatibleSdkVersion=12,
                       compileSdkVersion="26.0.0", targetSdkVersion="26.0.0")
    update("build-profile.json5", product)
    for config in ("hvigor/hvigor-config.json5", "oh-package.json5"):
        update(config, lambda d: d.update(modelVersion="6.0.0"))
    update("entry/src/main/module.json5", lambda d: d["module"].update(
        deviceTypes=["default", "tablet", "2in1"]))
    (app / "local.properties").write_text("sdk.dir=" + sdk.as_posix() + "\n", encoding="utf8")
    subprocess.run(["node", str(cli), "--mode", "module", "-p", "module=entry@default",
                    "-p", "product=default", "-p", "buildMode=debug", "assembleHap", "--no-daemon"],
                   cwd=app, check=True, env=dict(os.environ, OHOS_BASE_SDK_HOME=str(sdk),
                                                NODE_PATH=str(modules)))
    hap = app / "entry/build/default/outputs/default/entry-default-unsigned.hap"
    with zipfile.ZipFile(hap) as archive:
        assert archive.testzip() is None
        assert archive.read("resources/rawfile/index.html") == (app / "entry/src/main/resources/rawfile/index.html").read_bytes()
        assert archive.getinfo("ets/modules.abc").file_size > 0
    shutil.copyfile(hap, opts.out)
    print(opts.out)
