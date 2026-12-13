param([switch]$UploadBooks)

$ErrorActionPreference = 'Stop'
$publicDir = Join-Path (Split-Path -Parent $PSScriptRoot) 'public'
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$staging = Join-Path $tempRoot ('medbank-pages-' + [guid]::NewGuid().ToString('N'))
New-Item -Path $staging -ItemType Directory | Out-Null

try {
    $assets = Join-Path $staging 'site'
    New-Item -Path $assets -ItemType Directory | Out-Null
    $excluded = 'books', 'data', '_redirects', '.assetsignore', 'sw.js.bak'
    if (!$UploadBooks) { $excluded += 'books_chunks' }
    Get-ChildItem -LiteralPath $publicDir |
        Where-Object { $_.Name -notin $excluded } |
        Copy-Item -Destination $assets -Recurse
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'pages-worker.mjs') -Destination (Join-Path $assets '_worker.js')
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'pages-routes.json') -Destination (Join-Path $assets '_routes.json')
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'pages-wrangler.json') -Destination (Join-Path $staging 'wrangler.json')
    if (!$UploadBooks) {
        # Reuse the existing immutable Pages deployment for the identical book chunks.
        Set-Content -LiteralPath (Join-Path $assets '_redirects') -Encoding utf8 -Value '/books_chunks/* https://d04f9ade.medbank-pro.pages.dev/books_chunks/:splat 302'
    }
    Add-Content -LiteralPath (Join-Path $assets '_headers') -Encoding utf8 -Value @'

/books_chunks/*
  Content-Type: application/octet-stream
  Cache-Control: public, max-age=2592000, immutable
  Access-Control-Allow-Origin: *
'@

    # The Workers config belongs to the API host and must not be applied to Pages.
    Push-Location -LiteralPath $staging
    try {
        npx --yes wrangler@4.173.1 pages deploy --project-name medbank-pro --branch main
        if ($LASTEXITCODE -ne 0) { throw "Cloudflare Pages deployment exited with code $LASTEXITCODE." }
    } finally {
        Pop-Location
    }
} finally {
    $resolved = (Resolve-Path -LiteralPath $staging).Path
    if ((Split-Path -Parent $resolved).TrimEnd('\') -eq $tempRoot.TrimEnd('\') -and
        (Split-Path -Leaf $resolved) -match '^medbank-pages-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
