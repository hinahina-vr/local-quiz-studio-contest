[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$artifactRoot = Join-Path $repositoryRoot "artifacts"
$packageName = "Quiz-ZEN-Academy-Windows"
$packageDirectory = Join-Path $artifactRoot $packageName
$archivePath = Join-Path $artifactRoot "$packageName.zip"
$launcherSource = Join-Path $repositoryRoot "portable\windows\QuizZenLauncher.cs"
$portableReadme = Join-Path $repositoryRoot "portable\windows\README-PORTABLE.txt"

Push-Location $repositoryRoot
try {
  & npm.cmd run build:cloudflare
  if ($LASTEXITCODE -ne 0) { throw "The web application build failed." }

  $compilerCandidates = @(
    "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe",
    "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe"
  )
  $compiler = $compilerCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
  if (-not $compiler) { throw "The .NET Framework C# compiler was not found." }

  if (Test-Path -LiteralPath $packageDirectory) {
    $resolvedPackage = (Resolve-Path -LiteralPath $packageDirectory).Path
    if (-not $resolvedPackage.StartsWith($artifactRoot, [StringComparison]::OrdinalIgnoreCase)) {
      throw "The package cleanup target is outside the artifacts directory."
    }
    Remove-Item -LiteralPath $packageDirectory -Recurse -Force
  }
  if (Test-Path -LiteralPath $archivePath) { Remove-Item -LiteralPath $archivePath -Force }

  $appDirectory = Join-Path $packageDirectory "app"
  New-Item -ItemType Directory -Path $appDirectory -Force | Out-Null
  Copy-Item -Path (Join-Path $repositoryRoot "dist\*") -Destination $appDirectory -Recurse -Force
  Copy-Item -LiteralPath $portableReadme -Destination (Join-Path $packageDirectory "README.txt")
  Copy-Item -LiteralPath (Join-Path $repositoryRoot "LICENSE") -Destination $packageDirectory
  Copy-Item -LiteralPath (Join-Path $repositoryRoot "LICENSE-CONTENT") -Destination $packageDirectory
  Copy-Item -LiteralPath (Join-Path $repositoryRoot "THIRD_PARTY_NOTICES.md") -Destination $packageDirectory

  $launcherPath = Join-Path $packageDirectory "Quiz ZEN Academy.exe"
  & $compiler /nologo /target:winexe /optimize+ "/out:$launcherPath" /reference:System.dll /reference:System.Core.dll /reference:System.Drawing.dll /reference:System.Windows.Forms.dll $launcherSource
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $launcherPath)) {
    throw "The Windows launcher build failed."
  }

  Compress-Archive -LiteralPath $packageDirectory -DestinationPath $archivePath -CompressionLevel Optimal
  $stream = [IO.File]::OpenRead($archivePath)
  try {
    $sha256 = [Security.Cryptography.SHA256]::Create()
    try {
      $hash = [BitConverter]::ToString($sha256.ComputeHash($stream)).Replace("-", "")
    }
    finally {
      $sha256.Dispose()
    }
  }
  finally {
    $stream.Dispose()
  }
  Write-Host "Portable ZIP: $archivePath"
  Write-Host "SHA256: $hash"
}
finally {
  Pop-Location
}
