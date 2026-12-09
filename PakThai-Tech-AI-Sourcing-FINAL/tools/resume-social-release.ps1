$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host 'PakThai Tech — guarded Worker release' -ForegroundColor Cyan
Write-Host 'Scope: Worker source only. Store Pages, paid ads, customer messages and video uploads are not triggered by this script.'

$GitStatus = & git status --porcelain
if ($LASTEXITCODE -ne 0) { throw 'Git status could not be checked. Stop before release.' }
if ($GitStatus) { throw 'Release blocked: working tree is not clean. Commit/review changes and exclude backups, secrets and diagnostic outputs first.' }

Write-Host 'Running complete project tests…'
& npm.cmd test
if ($LASTEXITCODE -ne 0) { throw 'Test suite failed. Worker deployment stopped.' }

Write-Host 'Running Wrangler dry-run…'
& .\node_modules\.bin\wrangler.cmd deploy --dry-run
if ($LASTEXITCODE -ne 0) { throw 'Wrangler dry-run failed. Worker deployment stopped.' }

Write-Host 'Deploying the reviewed Worker release…'
& .\node_modules\.bin\wrangler.cmd deploy
if ($LASTEXITCODE -ne 0) {
  Write-Host 'Deploy failed. Do not retry automatically; inspect the Cloudflare result first.' -ForegroundColor Yellow
  exit $LASTEXITCODE
}

Write-Host 'Worker deploy command completed. Verify deployment version, health, screening run and provider post receipts.' -ForegroundColor Green
