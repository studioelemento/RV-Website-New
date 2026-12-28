$ErrorActionPreference = 'Stop'
$workspacePath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$cacheSource = Join-Path $workspacePath '.npm-cache/android-gradle'
$cacheTarget = Join-Path $workspacePath '.g'
$markerPath = Join-Path $cacheTarget 'rv-brothers-android-cache.marker'
if (-not $cacheTarget.StartsWith($workspacePath + [IO.Path]::DirectorySeparatorChar)) { throw 'Unexpected cache target' }
if ((Test-Path -LiteralPath $cacheTarget) -and -not (Test-Path -LiteralPath $markerPath)) { throw 'Existing cache target is not owned by this helper' }
$sourceBytes = 0
if (Test-Path -LiteralPath $cacheSource) {
  $sourceBytes = (Get-ChildItem -LiteralPath $cacheSource -File -Recurse | Measure-Object -Property Length -Sum).Sum
}
$drive = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($cacheTarget))
if ($drive.AvailableFreeSpace -lt ($sourceBytes + 2GB)) { throw 'Insufficient space for the short-path build cache' }
New-Item -ItemType Directory -Path $cacheTarget -Force | Out-Null
Set-Content -LiteralPath $markerPath -Value 'RV Brothers generated Android build cache'
if (-not (Test-Path -LiteralPath (Join-Path $cacheTarget 'cache-copy-complete.marker'))) {
  foreach ($folder in @('wrapper', 'caches')) {
    $folderSource = Join-Path $cacheSource $folder
    if (Test-Path -LiteralPath $folderSource) { Copy-Item -LiteralPath $folderSource -Destination $cacheTarget -Recurse -Force }
  }
  Set-Content -LiteralPath (Join-Path $cacheTarget 'cache-copy-complete.marker') -Value 'Copied without modifying original cache'
}
Write-Output "Short-path cache ready at $cacheTarget. Original cache preserved."
