# Verify a freshly built, trusted TraceGarden MSI without registering an installation.
[CmdletBinding()]
param([string]$Package,[string]$Work)
$ErrorActionPreference='Stop'
$root=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
if (!$Package) { $Package=Join-Path $root '../TraceGarden-0.40.2-Windows-x64-Setup.msi' }
if (!$Work) { $Work=Join-Path $root 'build/windows' }
$Work=[IO.Path]::GetFullPath($Work)
$Package=(Resolve-Path -LiteralPath $Package).Path
$payload=Join-Path $Work 'payload'
if (!(Test-Path -LiteralPath (Join-Path $payload 'TraceGarden.exe'))) {throw 'Build before testing.'}
$dest=[IO.Directory]::CreateDirectory((Join-Path $Work ('check-'+[guid]::NewGuid().ToString('N')))).FullName
$log=Join-Path $dest 'image.log'
$argv=@('/a',('"'+$Package+'"'),'/qn',('TARGETDIR="'+$dest+'"'),'/L*v',('"'+$log+'"'))
$msi=Start-Process -FilePath "$env:SystemRoot\System32\msiexec.exe" -WindowStyle Hidden -ArgumentList $argv -Wait -PassThru
if ($msi.ExitCode -ne 0) {throw "MSI administrative image failed with $($msi.ExitCode). Log in $log"}
$installed=(Resolve-Path -LiteralPath (Join-Path $dest 'Programs\TraceGarden')).Path
$members=Get-ChildItem -LiteralPath $installed -File
$expected=Get-ChildItem -LiteralPath $payload -File
if ($members.Count -ne 12 -or 'TraceGarden.Build.exe' -notin $members.Name -or $members.Count -ne $expected.Count -or 'live.cjs' -notin $members.Name -or
    (Compare-Object -ReferenceObject $expected.Name -DifferenceObject $members.Name)) {
    throw 'MSI file list must match the entire 11-file payload including live.cjs'
}
foreach ($member in $members) {
    $src=Join-Path $payload $member.Name
    if ((Get-FileHash -LiteralPath $member.FullName).Hash -ne (Get-FileHash -LiteralPath $src).Hash) {
        throw "Extracted file differs from payload: $($member.Name)"
    }
}
Write-Output "MSI image verified: $($members.Count) files at $installed"
$oldTemp=$env:TEMP
$oldTmp=$env:TMP
try {
    $env:TEMP=$dest
    $env:TMP=$dest
    $exe=Join-Path $installed 'TraceGarden.exe'
    $native=Start-Process -FilePath $exe -ArgumentList '--self-test' -WindowStyle Hidden -PassThru
    if (!$native.WaitForExit(60000)) {throw 'TraceGarden self-test timed out.'}
    $testLog=Join-Path $dest ('TraceGarden-Test-'+$native.Id+'.log')
    if (!(Test-Path -LiteralPath $testLog)) {throw "Missing self-test log. Process exit $($native.ExitCode)"}
    $text=Get-Content -LiteralPath $testLog -Raw
    Write-Output $text
    if ($native.ExitCode -ne 0 -or !$text.Contains('"PASS"')) {throw 'Native WebView2 smoke test failed.'}
} finally {
    $env:TEMP=$oldTemp
    $env:TMP=$oldTmp
}
