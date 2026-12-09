$ErrorActionPreference = 'Stop'
Set-Location 'D:\pakthai\PakThai-Tech-AI-Sourcing-FINAL'

Write-Host 'PakThai Tech - TikTok Sandbox credential repair' -ForegroundColor Cyan
Write-Host 'Use ONLY Sandbox > Credentials. Rotate any secret exposed in chat/terminal before copying.'
Write-Host 'Never type or paste credential values into PowerShell or ChatGPT.'
Write-Host ''

function Clear-CredentialClipboard {
    try { Clear-Clipboard -ErrorAction SilentlyContinue } catch {}
}

function Read-ClipboardCredential([string]$label) {
    $null = Read-Host "$label - select the credential in TikTok portal, press Ctrl+C, then press Enter here"
    $raw = Get-Clipboard -Raw -ErrorAction Stop
    if ($null -eq $raw -or [string]::IsNullOrWhiteSpace([string]$raw)) {
        throw "$label clipboard was empty. Select and copy the credential first."
    }
    $value = ([string]$raw).Trim()
    if ($value.Length -gt 500 -or $value -match '[\x00-\x1F\x7F]') {
        Clear-CredentialClipboard
        throw "$label has hidden/control characters. Nothing uploaded. Reselect only the credential text."
    }
    if ($value.Length -lt 10) {
        Clear-CredentialClipboard
        throw "$label is too short. Confirm the correct Sandbox field."
    }
    Clear-CredentialClipboard
    return $value
}

$key = Read-ClipboardCredential 'Sandbox Client Key'
$secret = Read-ClipboardCredential 'NEW Sandbox Client Secret'
if ([string]::Equals($key, $secret, [StringComparison]::Ordinal)) {
    $key = $null; $secret = $null
    throw 'Key and Secret copies are identical. Nothing uploaded; copy the distinct Sandbox fields.'
}

Write-Host 'Uploading validated Sandbox credentials to Wrangler; values will not be displayed.' -ForegroundColor Yellow
$key | npx wrangler secret put TIKTOK_SANDBOX_CLIENT_KEY --name pakthai-ai-sourcing --config .\wrangler.jsonc
if ($LASTEXITCODE -ne 0) { throw 'Sandbox Client Key upload failed. Stop and report this message.' }
$secret | npx wrangler secret put TIKTOK_SANDBOX_CLIENT_SECRET --name pakthai-ai-sourcing --config .\wrangler.jsonc
if ($LASTEXITCODE -ne 0) { throw 'Sandbox Client Secret upload failed. Key may already be saved; do not rerun blindly.' }

$key = $null
$secret = $null
[GC]::Collect()
Write-Host 'Both Sandbox secrets accepted by Wrangler. OAuth has NOT been tested.' -ForegroundColor Green
