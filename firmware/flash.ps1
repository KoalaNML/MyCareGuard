# Build and flash the MyCareGuard ESP32-C3 beacon.
#
# Usage:
#   .\flash.ps1                 # build + flash on COM7
#   .\flash.ps1 -Port COM5      # different port
#   .\flash.ps1 -Erase          # full chip erase first
#
# Requires: python -m pip install --user platformio esptool
#
# Why the junction? PlatformIO's ESP-IDF builder refuses project paths that
# contain spaces, and this repo lives under "CAT project". We build through a
# space-free junction (%USERPROFILE%\mcg-firmware) so the sources stay in the
# repository.

param(
  [string]$Port = 'COM7',
  [switch]$Erase
)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$project = Join-Path $here 'esp32c3-beacon'
$buildRoot = Join-Path $env:USERPROFILE 'mcg-firmware'
$build = Join-Path $buildRoot '.pio\build\esp32c3'

if (Test-Path $buildRoot) {
  $link = Get-Item $buildRoot
  if ($link.LinkType -ne 'Junction') {
    throw "$buildRoot already exists and is not a junction. Remove it or rename it, then retry."
  }
} else {
  Write-Host ">> Creating space-free build junction $buildRoot" -ForegroundColor Cyan
  New-Item -ItemType Junction -Path $buildRoot -Target $project | Out-Null
}

Push-Location $buildRoot
try {
  Write-Host '>> Building firmware...' -ForegroundColor Cyan
  python -m platformio run
  if ($LASTEXITCODE -ne 0) { throw "PlatformIO build failed ($LASTEXITCODE)." }

  if ($Erase) {
    Write-Host '>> Erasing flash...' -ForegroundColor Yellow
    python -m esptool --chip esp32c3 --port $Port erase_flash
    if ($LASTEXITCODE -ne 0) { throw "Flash erase failed ($LASTEXITCODE)." }
  }

  Write-Host ">> Flashing $Port..." -ForegroundColor Cyan
  python -m esptool --chip esp32c3 --port $Port --baud 460800 `
    write_flash --flash_mode dio --flash_freq 80m --flash_size 4MB `
    "0x0" (Join-Path $build 'bootloader.bin') `
    "0x8000" (Join-Path $build 'partitions.bin') `
    "0x10000" (Join-Path $build 'firmware.bin')
  if ($LASTEXITCODE -ne 0) { throw "Flashing failed ($LASTEXITCODE)." }

  Write-Host ''
  Write-Host 'Beacon flashed. It advertises continuously at 100 ms.' -ForegroundColor Green
  Write-Host 'Open the app -> Settings -> Live mode, then watch the Proximity radar.'
  Write-Host ''
  Write-Host 'Monitor logs with:' -ForegroundColor DarkGray
  Write-Host "  python -m platformio device monitor --port $Port --baud 115200" -ForegroundColor DarkGray
}
finally {
  Pop-Location
}
