# Windows x64: .NET Framework 4.8 compiler, x64 Python 3.11/3.12, system WebView2 runtime.
[CmdletBinding()]
param(
    [string]$Editor, [string]$Output, [string]$Work,
    [string]$Python='python', [string]$SdkPackage, [switch]$AppOnly
)
$ErrorActionPreference='Stop'
$root=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
if (!$Editor) { $Editor=Join-Path $root '../TraceGarden.html' }
if (!$Output) { $Output=Join-Path $root '../TraceGarden-0.35.1-Windows-x64-Setup.msi' }
if (!$Work) { $Work=Join-Path $root 'build/windows' }
$Editor=(Resolve-Path -LiteralPath $Editor).Path
$Output=[IO.Path]::GetFullPath($Output)
if ([IO.Path]::GetExtension($Output) -ne '.msi') {throw 'Output path must end in .msi'}
$Work=[IO.Path]::GetFullPath($Work)
if (!$SdkPackage) { $SdkPackage=Join-Path $Work 'webview2.nupkg' }
$pkg=Join-Path $Work 'payload'
[IO.Directory]::CreateDirectory($pkg) | Out-Null
if (!(Test-Path -LiteralPath $SdkPackage)) {
    $url='https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.4402.50/microsoft.web.webview2.1.0.4402.50.nupkg'
    Invoke-WebRequest -Uri $url -OutFile $SdkPackage -TimeoutSec 240
}
if ((Get-FileHash -LiteralPath $SdkPackage -Algorithm SHA256).Hash -ne 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B') {
    throw 'WebView2 SDK package checksum mismatch'
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$sdk=[IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $SdkPackage).Path)
try {
    $entries=@{
        'lib/net462/Microsoft.Web.WebView2.Core.dll'='Microsoft.Web.WebView2.Core.dll'
        'lib/net462/Microsoft.Web.WebView2.WinForms.dll'='Microsoft.Web.WebView2.WinForms.dll'
        'runtimes/win-x64/native/WebView2Loader.dll'='WebView2Loader.dll'
        'LICENSE.txt'='WebView2-LICENSE.txt'
        'NOTICE.txt'='WebView2-NOTICE.txt'
    }
    foreach ($key in $entries.Keys) {
        [IO.Compression.ZipFileExtensions]::ExtractToFile($sdk.GetEntry($key),(Join-Path $pkg $entries[$key]),$true)
    }
} finally { $sdk.Dispose() }
foreach ($file in @('LICENSE.GPL3','LICENSE.CC-BY-SA','NOTICE.md','data/LICENSE.parts.txt')) {
    Copy-Item -LiteralPath (Join-Path $root $file) -Destination $pkg -Force
}
Copy-Item -LiteralPath "$root/mcp/live.cjs" -Destination "$pkg/live.cjs" -Force
$csc=Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$exe=Join-Path $pkg 'TraceGarden.exe'
$icon=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot 'TraceGarden.ico')).Path
$compilerArgs=@(
    '/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/warn:4',
    "/out:$exe", "/win32icon:$icon", "/win32manifest:$PSScriptRoot\App.manifest",
    "/r:$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\WPF\System.Speech.dll",
    '/r:System.Drawing.dll' ,'/r:System.Windows.Forms.dll','/r:System.Web.Extensions.dll',
    "/r:$pkg\Microsoft.Web.WebView2.Core.dll","/r:$pkg\Microsoft.Web.WebView2.WinForms.dll",
    "/resource:$Editor,Editor.html","/resource:$PSScriptRoot\bridge.js,Native.js",
    "/resource:$PSScriptRoot\Smoke.js,Smoke.js",
    "$PSScriptRoot\Automation.cs","$PSScriptRoot\App.cs","$PSScriptRoot\NativeFiles.cs","$PSScriptRoot\Cast.cs"
)
& $csc @compilerArgs
if ($LASTEXITCODE -ne 0) {throw 'Compilation failed'}
Write-Output "Built $exe"
if (!$AppOnly) {
   & $Python -W ignore::DeprecationWarning "$PSScriptRoot/package.py" $pkg $icon $Output
   if ($LASTEXITCODE -ne 0) {throw 'MSI packaging failed'}
   Get-FileHash -LiteralPath $Output -Algorithm SHA256
}
