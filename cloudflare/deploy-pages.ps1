param([switch]$UploadBooks)
if ($UploadBooks) { throw 'Book chunks belong to the protected Worker assets binding only.' }

$ErrorActionPreference = 'Stop'
$publicDir = Join-Path (Split-Path -Parent $PSScriptRoot) 'public'
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$staging = Join-Path $tempRoot ('medbank-pages-' + [guid]::NewGuid().ToString('N'))
New-Item -Path $staging -ItemType Directory | Out-Null

try {
    $assets = Join-Path $staging 'site'
    New-Item -Path $assets -ItemType Directory | Out-Null
    $excluded = 'books', 'data', '_redirects', '.assetsignore', 'sw.js.bak'
    $excluded += 'books_chunks', 'MedBank-Pro.apk', 'MedBank-Pro-Windows.exe', 'releases'
    $meta = Get-Content -Raw -LiteralPath (Join-Path $publicDir 'releases.json') | ConvertFrom-Json
    $apk = Join-Path $publicDir 'MedBank-Pro.apk'
    if ((Get-FileHash -LiteralPath $apk).Hash -ne $meta.sha256 -or (Get-Item -LiteralPath $apk).Length -ne $meta.bytes) { throw 'APK does not match releases.json' }
    $target = Join-Path $assets ('releases/' + [int]$meta.android)
    New-Item -Path $target -ItemType Directory -Force | Out-Null
    $source = [IO.File]::OpenRead($apk)
    try {
        $buf = [byte[]]::new([int]$meta.partSize)
        $i = 0
        while ($source.Position -lt $source.Length) {
            $n = [int][Math]::Min([long]$buf.Length, $source.Length - $source.Position)
            $source.ReadExactly($buf,0,$n)
            $out = [IO.File]::Create((Join-Path $target "part-$i.bin"))
            try { $out.Write($buf,0,$n) } finally { $out.Dispose() }
            $i++
        }
    } finally { $source.Dispose() }
    Get-ChildItem -LiteralPath $publicDir |
        Where-Object { $_.Name -notin $excluded } |
        Copy-Item -Destination $assets -Recurse
    if (!(Test-Path -LiteralPath (Join-Path $assets '.well-known/assetlinks.json'))) {
        throw 'Missing Android app association in the staged Pages output.'
    }
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'pages-worker.mjs') -Destination (Join-Path $assets '_worker.js')
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'pages-routes.json') -Destination (Join-Path $assets '_routes.json')
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'pages-wrangler.json') -Destination (Join-Path $staging 'wrangler.json')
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
