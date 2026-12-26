# Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
# One-command repeatable release builder for LEHA Office Pro (Windows x64)
param(
    [switch]$SkipInstaller,
    [string]$SigningThumbprint = $env:LEHA_SIGNING_THUMBPRINT,
    [string]$SigningCommand = $env:LEHA_SIGNING_COMMAND
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$Pkg = Get-Content (Join-Path $Root "package.json") -Raw | ConvertFrom-Json
$Version = $Pkg.version
$OutDir = Join-Path $Root "dist-release\v$Version"
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null

Write-Host "==> [1/6] Generating brand assets"
npm run brand:generate
if ($LASTEXITCODE -ne 0) { throw "brand:generate failed" }

Write-Host "==> [2/6] Running secret scan"
npm run scan:secrets
if ($LASTEXITCODE -ne 0) { throw "scan:secrets failed" }

Write-Host "==> [3/6] Running TypeScript typecheck & unit tests"
npm run typecheck
if ($LASTEXITCODE -ne 0) { throw "typecheck failed" }
npm test
if ($LASTEXITCODE -ne 0) { throw "vitest failed" }

Write-Host "==> [4/6] Running Rust unit tests"
$ManifestDir = Join-Path $Root "src-tauri"
$RustHost = (rustc -vV | Select-String "^host:" | ForEach-Object { $_.ToString().Split(" ")[1].Trim() })
if ($RustHost -eq "x86_64-pc-windows-gnu") {
    $ShortDir = (cmd /c "for %I in (`"$ManifestDir`") do @echo %~sI").Trim()
    if ($ShortDir -and -not ($ShortDir.Contains(" "))) {
        $ManifestDir = $ShortDir
        $env:CARGO_TARGET_DIR = "$ShortDir\target"
    }
    $Sysroot = (rustc --print sysroot).Trim()
    $LldExe = Join-Path $Sysroot "lib\rustlib\x86_64-pc-windows-gnu\bin\rust-lld.exe"
    if (Test-Path $LldExe) {
        $Sep = [char]0x1f
        $env:CARGO_ENCODED_RUSTFLAGS = "-C${Sep}linker=$LldExe${Sep}-C${Sep}linker-flavor=ld.lld${Sep}-C${Sep}link-self-contained=yes"
        Write-Host "    Using bundled rust-lld linker and space-free target path for GNU toolchain."
    }
}
cargo test --manifest-path (Join-Path $ManifestDir "Cargo.toml") --lib
if ($LASTEXITCODE -ne 0) { throw "cargo test failed" }

Write-Host "==> [5/6] Building frontend & Tauri desktop binary"
if ($SkipInstaller) {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "vite build failed" }
    cargo build --release --manifest-path (Join-Path $ManifestDir "Cargo.toml")
    if ($LASTEXITCODE -ne 0) { throw "cargo release build failed" }
} else {
    if ($SigningThumbprint -and $SigningCommand) { throw "Select one signing method." }
    $BuildArgs = @("tauri", "build", "--bundles", "nsis")
    $Signing = $null
    if ($SigningThumbprint) {
        $Thumbprint = $SigningThumbprint.Replace(' ', '')
        if ($Thumbprint -notmatch '^[A-Fa-f0-9]{40}$') { throw "Invalid certificate thumbprint." }
        $Certificate = Get-Item "Cert:\CurrentUser\My\$Thumbprint"
        if (!$Certificate.HasPrivateKey -or $Certificate.NotAfter -le (Get-Date)) { throw "Signing certificate unavailable or expired." }
        $Signing = @{ certificateThumbprint = $Thumbprint; digestAlgorithm = "sha256"; timestampUrl = "http://timestamp.digicert.com"; tsp = $true }
    } elseif ($SigningCommand) {
        if (!$SigningCommand.Contains('%1')) { throw "Signing command must contain the Tauri file placeholder %1." }
        $Signing = @{ signCommand = $SigningCommand }
    }
    if ($Signing) {
        $ConfigFile = Join-Path $OutDir ("sign-config-" + [guid]::NewGuid() + ".json")
        try {
            @{ bundle = @{ windows = $Signing } } | ConvertTo-Json -Depth 6 -Compress |
                Set-Content -LiteralPath $ConfigFile -Encoding utf8
            & npm exec -- tauri build --bundles nsis --config $ConfigFile
            if ($LASTEXITCODE -ne 0) { throw "Tauri signed NSIS build failed." }
        } finally {
            Remove-Item -LiteralPath $ConfigFile -Force -ErrorAction SilentlyContinue
        }
    } else {
        & npx @BuildArgs
    }
    if ($LASTEXITCODE -ne 0) { throw "Tauri NSIS build failed" }
}

Write-Host "==> [6/6] Packaging release artifacts & SHA256SUMS.txt"
$ExePath = Join-Path $Root "src-tauri\target\release\leha-office-pro.exe"
if (!(Test-Path -LiteralPath $ExePath)) { throw "Release executable not found." }
$Setup = $null
if (!$SkipInstaller) {
    $NsisDir = Join-Path $Root "src-tauri\target\release\bundle\nsis"
    $Setup = Get-ChildItem $NsisDir -Filter "*_${Version}_x64-setup.exe" | Select-Object -First 1
    if (!$Setup) { throw "NSIS installer for version $Version not found." }
}
$SigningStatus = "unsigned"
if (!$SkipInstaller -and ($SigningThumbprint -or $SigningCommand)) {
    foreach ($Binary in @($ExePath, $Setup.FullName)) {
        $Signature = Get-AuthenticodeSignature -LiteralPath $Binary
        if ($Signature.Status -ne 'Valid' -or !$Signature.TimeStamperCertificate) {
            throw "Expected a trusted timestamped Authenticode signature on $Binary."
        }
    }
    $SigningStatus = "signed"
}
if (Test-Path $ExePath) {
    $Stage = Join-Path $OutDir ("portable-" + [guid]::NewGuid())
    New-Item -ItemType Directory -Path $Stage | Out-Null
    Copy-Item $ExePath (Join-Path $Stage "leha-office-pro.exe")
    $Loader = Join-Path (Split-Path $ExePath) "WebView2Loader.dll"
    if (Test-Path -LiteralPath $Loader) { Copy-Item -LiteralPath $Loader -Destination $Stage }
    Copy-Item (Join-Path $Root "LICENSE"), (Join-Path $Root "NOTICE"), (Join-Path $Root "THIRD_PARTY_NOTICES.md"), (Join-Path $Root "README.md") $Stage
    $ZipName = "LEHA-Office-Pro-$Version-portable-win-x64.zip"
    Compress-Archive -Path "$Stage\*" -DestinationPath (Join-Path $OutDir $ZipName) -Force
    $ResolvedStage = (Resolve-Path -LiteralPath $Stage).Path
    $ResolvedOut = (Resolve-Path -LiteralPath $OutDir).Path + '\'
    if (!$ResolvedStage.StartsWith($ResolvedOut, [StringComparison]::OrdinalIgnoreCase)) { throw "Unexpected portable staging directory." }
    Remove-Item -LiteralPath $ResolvedStage -Recurse -Force
}

if ($Setup) {
    Copy-Item $Setup.FullName (Join-Path $OutDir "LEHA-Office-Pro-$Version-setup.exe")
}

node --experimental-strip-types scripts/export-rule-pack.mjs (Join-Path $OutDir "leha-rules.json")
if ($LASTEXITCODE -ne 0) { throw "Rule pack export failed" }

$Sums = Get-ChildItem $OutDir -File | Where-Object Name -ne 'SHA256SUMS.txt' | Sort-Object Name | ForEach-Object {
    $Hash = (Get-FileHash -Path $_.FullName -Algorithm SHA256).Hash.ToLower()
    "$Hash  $($_.Name)"
}
$Sums | Set-Content -Path (Join-Path $OutDir "SHA256SUMS.txt") -Encoding ascii

Write-Host "Release complete in $OutDir (status: $SigningStatus):"
Get-ChildItem $OutDir -File | Select-Object Name, Length
