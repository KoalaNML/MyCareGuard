# Build a shareable, self-contained Android APK for MyCareGuard.
#
# Two Windows-specific landmines are handled here:
#
# 1. Path spaces. The project lives under "Desktop\CAT project", and ninja
#    cannot cope with spaces in paths:
#      ninja: error: mkdir(CMakeFiles/worklets.dir/C_/Users/.../CAT_project/...)
#    A junction does not help because CMake resolves it back to the real path.
#    So this script mirrors the project to C:\mcg-build and builds there.
#
# 2. MAX_PATH. Android codegen produces object paths longer than 260 chars,
#    and the ninja bundled with the Android SDK (1.10.2) hard-fails on them
#    even with Windows long paths enabled. This script swaps in ninja 1.13
#    (first release that supports long paths) inside a CMake 3.31 install and
#    points Gradle at it via cmake.dir.
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File scripts\build-android-apk.ps1
#
# Output: android\app\build\outputs\apk\release\app-release.apk
# The release build is signed with the debug keystore, which is fine for
# sideloading (not for Play Store upload).

$ErrorActionPreference = 'Stop'

$appDir = Split-Path -Parent $PSScriptRoot
$buildDir = 'C:\mcg-build'
$sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-17'
$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk
$env:PATH = "$env:JAVA_HOME\bin;$sdk\platform-tools;$env:PATH"

$cmakeVersion = '3.31.4'
$cmakeBin = Join-Path $sdk "cmake\$cmakeVersion\bin"
$sdkManager = Join-Path $sdk 'cmdline-tools\latest\bin\sdkmanager.bat'

function Initialize-CMake {
  param($Sdk, $Version, $BinDir, $SdkManager)

  if (-not (Test-Path (Join-Path $BinDir 'cmake.exe'))) {
    Write-Host "Installing CMake $Version from the Android SDK"
    & $SdkManager --sdk_root=$Sdk "cmake;$Version"
    if ($LASTEXITCODE -ne 0) { throw "sdkmanager failed to install cmake;$Version" }
  }

  $ninja = Join-Path $BinDir 'ninja.exe'
  $version = (& $ninja --version).Trim()
  $major = [int]($version.Split('.')[0])
  $minor = [int]($version.Split('.')[1])
  if ($major -gt 1 -or ($major -eq 1 -and $minor -ge 11)) {
    Write-Host "ninja $version already supports long paths"
    return
  }

  Write-Host "ninja $version cannot handle long paths; installing ninja 1.13.1"
  $zip = Join-Path $env:TEMP 'ninja-win.zip'
  $extract = Join-Path $env:TEMP 'ninja-win'
  Invoke-WebRequest -UseBasicParsing -TimeoutSec 120 `
    -Uri 'https://github.com/ninja-build/ninja/releases/download/v1.13.1/ninja-win.zip' `
    -OutFile $zip
  if (Test-Path $extract) { Remove-Item $extract -Recurse -Force }
  Expand-Archive -Path $zip -DestinationPath $extract -Force
  Copy-Item $ninja "$ninja.$version.exe.bak" -Force
  Copy-Item (Join-Path $extract 'ninja.exe') $ninja -Force
  Write-Host "ninja is now $((& $ninja --version).Trim())"
}

Initialize-CMake -Sdk $sdk -Version $cmakeVersion -BinDir $cmakeBin -SdkManager $sdkManager

if (-not (Test-Path $buildDir)) {
  New-Item -ItemType Directory -Path $buildDir | Out-Null
}

Write-Host "Mirroring $appDir -> $buildDir"
# /E recurse, /MT parallel threads. Skip generated/regenerable output; Gradle
# rebuilds all of it anyway.
robocopy $appDir $buildDir /E /MT:16 /NFL /NDL /NJH /NJS `
  /XD "$appDir\.expo" "$appDir\android\build" "$appDir\android\.gradle" `
      "$appDir\android\app\build" "$appDir\node_modules\.cache" | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy failed with exit code $LASTEXITCODE" }

# CMake caches embed absolute paths and toolchain choices; drop them so they
# regenerate for the mirror and the newer ninja.
@("$buildDir\android\app\.cxx") + @(
  Get-ChildItem -Path (Join-Path $buildDir 'node_modules') -Directory -Depth 3 -Filter '.cxx' -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty FullName
) | Where-Object { Test-Path $_ } | ForEach-Object { Remove-Item $_ -Recurse -Force -ErrorAction SilentlyContinue }

$properties = @(
  "sdk.dir=$($sdk.Replace('\', '\\').Replace(':', '\:'))",
  "cmake.dir=$(($sdk + "\cmake\$cmakeVersion").Replace('\', '\\').Replace(':', '\:'))"
)
Set-Content -Path (Join-Path $buildDir 'android\local.properties') -Value $properties -Encoding ASCII

Push-Location (Join-Path $buildDir 'android')
try {
  & .\gradlew.bat :app:assembleRelease --no-daemon --console=plain `
    '-PreactNativeArchitectures=arm64-v8a,x86_64'
  if ($LASTEXITCODE -ne 0) { throw "Gradle build failed with exit code $LASTEXITCODE" }
} finally {
  Pop-Location
}

$builtApk = Join-Path $buildDir 'android\app\build\outputs\apk\release\app-release.apk'
$apk = Join-Path $appDir 'android\app\build\outputs\apk\release\app-release.apk'
New-Item -ItemType Directory -Path (Split-Path -Parent $apk) -Force | Out-Null
Copy-Item $builtApk $apk -Force

$sizeMb = [math]::Round((Get-Item $apk).Length / 1MB, 1)
Write-Host ""
Write-Host "APK ready: $apk ($sizeMb MB)"
Write-Host "Install on a phone with USB debugging:"
Write-Host "  adb install -r `"$apk`""
