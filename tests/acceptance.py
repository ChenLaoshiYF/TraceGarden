"""Run the repeatable offline checks on the actual bundled editor, from a clean checkout."""
import argparse
import base64
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
bundle = root / "harmony/entry/src/main/resources/rawfile/index.html"


def check(*args, env=None):
    print("→", Path(args[0]).name, *args[1:], flush=True)
    subprocess.run(args, check=True, cwd=root, env=env, timeout=600 if any(x in args for x in ("tests/mouse16.cjs","tests/replug32.cjs")) else 240)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--multisim", type=Path, help="Local NI sample directory, never uploaded")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="tg-check-") as folder:
        tmp = Path(folder)
        check(sys.executable, "tools/inventory.py")
        check(sys.executable, "tests/inventory.py")
        check(sys.executable, "tests/extensions36.py")
        check(sys.executable, "tests/continuity.py")
        check(sys.executable, "tests/wasm38.py")
        check(sys.executable, "tests/release.py")
        check(sys.executable, "tests/firmware40.py")
        check("cargo", "test", "--manifest-path", "core/Cargo.toml", "--locked", "--offline",
              "--target-dir", tmp / "rust")
        # Use the released WASM rather than a possibly different local compiler build.
        wasm = tmp / "released.wasm"
        match = re.search(r"const CORE_WASM='([^']+)'", bundle.read_text("utf8"))
        assert match
        wasm.write_bytes(base64.b64decode(match[1], validate=True))
        check("node", "tests/engine.mjs", wasm)
        check("node", "tests/engine.mjs", "--offline-only")
        check("node", "--test", "tests/fab.mjs", "tests/compat-layout.cjs",
              "native/android/tests/bridge.mjs", "harmony/tests/bridge.test.mjs",
              env=dict(os.environ, TRACE_CHECK_BUNDLE="1"))
        check("node", "tests/glyph40.cjs")
        check("node", "tests/compat-bin.cjs", "data/bins")
        names = ("devices51 models51 compute51 rules51 fixture51 supply42 stimulus42 mouse40 unplug40 pinmap40 headers39 headers40 firmware40 preferences40 code40 button40 routing locks instruments multisim substitute workspace studio mouse16 ark-drag bench14 fzboards39 fzimport39 physical37 contacts37 leads37 mixed37 routes38 visibility38 scope38 mcp38 rack ground21 parallel mixed24 mixed25 timer25 assignments26 dac27 iso28 rails29 analog29 supply30 controls31 nonlinear31 precision31 split33 excitation33 probe35 reg35 branches33 sketch34 audit33 workbench32 replug32 mcu-boards leadfit17 vector18 paper14 revisions merge assembly photos step cast fixture room film strip integrity datum copper copper-boards spice-blocks modules review vision zones quality "
                 "work36 advanced signals migration editor integration sweep formats compat "
                 "board mcp workbench engineering desk").split()
        for name in names:
            check("node", "tests/" + name + ".cjs", *([bundle] if name in ("editor", "sweep") else []))
        check("node", "tests/tutorial36.cjs", "--cam=" + str(tmp / "teaching"))
        check(sys.executable, "tests/checkcam36.py", tmp / "teaching")
        check("node", "tests/corpus.cjs", tmp / "corpus.json")
        expected = json.loads((root / "docs/corpus08.json").read_text("utf8"))
        actual = json.loads((tmp / "corpus.json").read_text("utf8"))
        original = {r["name"]: r for r in expected}
        assert set(original) == {r["name"] for r in actual}
        for row in actual:
            previous = original[row["name"]]
            assert not previous["solved"] or row["solved"], row["name"]
            assert row["unmodeled"] <= previous["unmodeled"], row["name"]
            if previous.get("pcb", {}).get("after"):
                for key in ("unconnected", "checks"):
                    assert row["pcb"]["after"][key] <= previous["pcb"]["after"][key], (row["name"], key)
        if args.multisim:
            check("node", "tests/multisim-samples.cjs", args.multisim.resolve())
        print("PASS", len(names), "application suites and", len(actual), "Fritzing regressions")


if __name__ == "__main__":
    main()
