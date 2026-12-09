$ErrorActionPreference = 'Stop'
$project = 'D:\pakthai\PakThai-Tech-AI-Sourcing-FINAL'
Set-Location $project

Write-Host 'PakThai Tech - secure TikTok credential setup' -ForegroundColor Cyan
Write-Host 'Enter the Client Key and Client Secret from TikTok Developer Portal > Credentials.'
Write-Host 'Values are sent directly to Cloudflare Worker secrets and are not printed.'

$clientKey = Read-Host 'TikTok Client Key'
if ([string]::IsNullOrWhiteSpace($clientKey)) { throw 'Client Key is required.' }

$secureSecret = Read-Host 'TikTok Client Secret' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureSecret)
try {
    $clientSecret = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    if ([string]::IsNullOrWhiteSpace($clientSecret)) { throw 'Client Secret is required.' }

    $clientKey | npx wrangler secret put TIKTOK_CLIENT_KEY --name pakthai-ai-sourcing --config .\wrangler.jsonc
    if ($LASTEXITCODE -ne 0) { throw 'Cloudflare did not save TIKTOK_CLIENT_KEY.' }

    $clientSecret | npx wrangler secret put TIKTOK_CLIENT_SECRET --name pakthai-ai-sourcing --config .\wrangler.jsonc
    if ($LASTEXITCODE -ne 0) { throw 'Cloudflare did not save TIKTOK_CLIENT_SECRET.' }
}
finally {
    if ($ptr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
    $clientSecret = $null
    $clientKey = $null
    $secureSecret.Dispose()
}

Write-Host 'Both TikTok credentials were submitted to Cloudflare. Secret values were not displayed.' -ForegroundColor Green
