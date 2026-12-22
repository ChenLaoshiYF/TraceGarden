#!/bin/bash
set -euo pipefail
[[ "$(uname -s)" == Darwin ]] || { echo 'Requires macOS with Xcode command line tools.' >&2; exit 1; }
here="$(cd "$(dirname "$0")" && pwd -P)"
out="$(cd "$here/../../.." && pwd -P)"
editor="${1:-$out/TraceGarden.html}"
target="${2:-$out/TraceGarden-0.23.0-macOS.dmg}"
[[ -f "$editor" && -f "$here/../android/bridge.js" ]]
[[ ! -e "$target" ]] || { echo "Choose a new DMG path to preserve $target." >&2; exit 1; }
tmp="$(mktemp -d "${TMPDIR:-/tmp}/TraceGarden.XXXXXXXX")"
app="$tmp/disk/TraceGarden.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$tmp/TraceGarden.iconset"
cp "$here/Info.plist" "$app/Contents/Info.plist"
cp "$editor" "$app/Contents/Resources/editor.html"
cp "$here/../android/bridge.js" "$app/Contents/Resources/bridge.js"
for notice in NOTICE.md LICENSE.CC-BY-SA LICENSE.GPL3 data/LICENSE.parts.txt; do
  cp "$here/../../$notice" "$app/Contents/Resources/"
done
plutil -lint "$app/Contents/Info.plist" "$here/Sandbox.entitlements"
xcrun swift "$here/Icon.swift" "$tmp/TraceGarden.iconset" "$here/Mark.png"
iconutil -c icns "$tmp/TraceGarden.iconset" -o "$app/Contents/Resources/TraceGarden.icns"
for arch in x86_64 arm64; do
  xcrun swiftc -parse-as-library -swift-version 5 -O -target "$arch-apple-macos14.0" \
    -framework AppKit -framework WebKit "$here/main.swift" -o "$tmp/$arch"
done
xcrun lipo -create "$tmp/x86_64" "$tmp/arm64" -output "$app/Contents/MacOS/TraceGarden"
xcrun lipo "$app/Contents/MacOS/TraceGarden" -verify_arch x86_64 arm64
codesign --force --sign - --entitlements "$here/Sandbox.entitlements" --timestamp=none "$app"
codesign --verify --strict --verbose=2 "$app"
ln -s /Applications "$tmp/disk/Applications"
hdiutil create -srcfolder "$tmp/disk" -volname TraceGarden -format UDZO "$target"
hdiutil verify "$target"
printf 'Local ad-hoc build.\nDMG: %s\nApp: %s\n' "$target" "$app"
