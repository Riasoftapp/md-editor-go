# MD Editor (Go + Wails v3 — Zero Vite / Pure HTML+CSS+JS) — Build Script
$ErrorActionPreference = "Stop"

$env:PATH = "C:\Program Files\Go\bin;$env:USERPROFILE\go\bin;$env:PATH"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $root

Write-Host "[1/3] Generating Wails v3 bindings..." -ForegroundColor Cyan
if (Test-Path "frontend\bindings") { Remove-Item -Recurse -Force "frontend\bindings" }
wails3 generate bindings -d frontend/bindings
if ($LASTEXITCODE -ne 0) { throw "wails3 generate bindings failed" }

Write-Host "[2/3] Embedding Windows icon & version info (.syso)..." -ForegroundColor Cyan
if ((Test-Path "build\windows\icon.ico") -and (Test-Path "build\windows\wails.exe.manifest")) {
    wails3 generate syso -arch amd64 -icon build/windows/icon.ico -manifest build/windows/wails.exe.manifest -info build/windows/info.json -out rsrc_windows_amd64.syso
    if ($LASTEXITCODE -ne 0) { throw "wails3 generate syso failed" }
}

Write-Host "[3/3] Building portable bin\md-editor.exe (Go only, no Vite/npm)..." -ForegroundColor Cyan
New-Item -ItemType Directory -Path "bin" -Force | Out-Null
$env:CGO_ENABLED = "0"
go build -tags production -trimpath -buildvcs=false -ldflags="-w -s -H windowsgui" -o bin\md-editor.exe .
if ($LASTEXITCODE -ne 0) { throw "go build failed" }
if (Test-Path "rsrc_windows_amd64.syso") { Remove-Item -Force "rsrc_windows_amd64.syso" }

# Copy .lang files alongside portable exe
Copy-Item -Path "*.lang" -Destination "bin\" -Force

$exe = Get-Item "bin\md-editor.exe"
$sizeMB = [math]::Round($exe.Length / 1MB, 2)
Write-Host "`nDone! Output: $($exe.FullName) ($sizeMB MB)" -ForegroundColor Green
