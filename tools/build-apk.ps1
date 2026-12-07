$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$env:JAVA_HOME = 'C:\azan-toolchain\jdk-21.0.12.1+1'
$env:ANDROID_HOME = 'C:\azan-toolchain\android-sdk'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:PATH = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:PATH"

Set-Location $root
& npx vite build
if ($LASTEXITCODE) { throw 'web build failed' }
& npx cap sync android
if ($LASTEXITCODE) { throw 'cap sync failed' }
& python tools\wire_native.py
if ($LASTEXITCODE) { throw 'native wiring failed' }

Set-Location "$root\android"
& .\gradlew.bat assembleRelease --no-daemon
if ($LASTEXITCODE) { throw 'gradle build failed' }

Set-Location $root
New-Item -ItemType Directory -Force "$root\out" | Out-Null
$gradle = Get-Content "$root\android\app\build.gradle" -Raw
$ver = [regex]::Match($gradle, 'versionName\s+"([^"]+)"').Groups[1].Value
$dest = "$root\out\AzanTime-$ver.apk"
Copy-Item "$root\android\app\build\outputs\apk\release\app-release.apk" $dest -Force
Write-Output "APK: $dest"
