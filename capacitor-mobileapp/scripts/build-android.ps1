param(
  [ValidateSet('Demo', 'Emulator', 'Live')][string]$Mode = 'Demo',
  [string]$JdkHome
)
$ErrorActionPreference = 'Stop'
$appRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$workspaceRoot = [IO.Path]::GetFullPath((Join-Path $appRoot '..'))
if (-not $JdkHome) {
  $portableRoot = Join-Path $workspaceRoot '.npm-cache/capacitor-jdk21'
  $portable = Get-ChildItem -LiteralPath $portableRoot -Directory -ErrorAction SilentlyContinue | Select-Object -First 1
  $JdkHome = if ($portable) { $portable.FullName } else { $env:JAVA_HOME }
}
if (-not $JdkHome -or -not (Test-Path -LiteralPath (Join-Path $JdkHome 'bin/java.exe'))) { throw 'JDK 21 is required. Supply -JdkHome or set JAVA_HOME.' }
$env:JAVA_HOME = $JdkHome
$env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android/Sdk'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:GRADLE_USER_HOME = Join-Path $workspaceRoot '.g'
Push-Location -LiteralPath $appRoot
try {
  if ($Mode -eq 'Live') {
    node --import tsx scripts/check-live-config.ts
    if ($LASTEXITCODE) { throw 'Live configuration is incomplete.' }
  }
  $syncScript = if ($Mode -eq 'Live') { 'android:sync' } else { 'android:sync:' + $Mode.ToLowerInvariant() }
  npm run $syncScript
  if ($LASTEXITCODE) { throw 'Web build or Capacitor sync failed.' }
  Push-Location -LiteralPath (Join-Path $appRoot 'android')
  try {
    & .\gradlew.bat assembleDebug --no-daemon --max-workers=2 --no-parallel
    if ($LASTEXITCODE) { throw 'Android build failed.' }
  } finally { Pop-Location }
  $outputDir = Join-Path $appRoot 'artifacts'
  New-Item -ItemType Directory -Path $outputDir -Force | Out-Null
  $apk = Join-Path $outputDir ('rv-brothers-capacitor-' + $Mode.ToLowerInvariant() + '.apk')
  Copy-Item -LiteralPath (Join-Path $appRoot 'android/app/build/outputs/apk/debug/app-debug.apk') -Destination $apk -Force
  Write-Output "Internal debug APK ready: $apk"
} finally { Pop-Location }
