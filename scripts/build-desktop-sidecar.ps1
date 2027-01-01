$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$folder = Join-Path $root 'apps/desktop/src-tauri/binaries'
New-Item -ItemType Directory -Force -Path $folder | Out-Null
$binary = Join-Path $folder 'travelverse-api-x86_64-pc-windows-msvc.exe'
Push-Location -LiteralPath (Join-Path $root 'services/api')
try {
    $env:CGO_ENABLED = '0'
    $env:GOOS = 'windows'
    $env:GOARCH = 'amd64'
    go build -trimpath -ldflags '-s -w' -o $binary ./cmd/desktop
    if ($LASTEXITCODE -ne 0) { throw "Go exited with code $LASTEXITCODE" }
    Write-Output $binary
} finally {
    Pop-Location
}
