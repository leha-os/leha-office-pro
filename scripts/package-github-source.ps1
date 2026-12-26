# Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$Version = (Get-Content -LiteralPath (Join-Path $Root 'package.json') -Raw | ConvertFrom-Json).version
if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw 'Unexpected package version.' }
$Output = Join-Path $Root "dist-release\v$Version"
New-Item -ItemType Directory -Force -Path $Output | Out-Null
$Archive = Join-Path $Output "LEHA-Office-Pro-$Version-github-source.zip"
$Items = @(
    '.github', '.gitignore', 'assets', 'docs', 'public', 'scripts', 'src',
    'src-tauri/icons', 'src-tauri/src', 'src-tauri/capabilities', 'src-tauri/build.rs',
    'src-tauri/Cargo.lock', 'src-tauri/Cargo.toml', 'src-tauri/tauri.conf.json', 'src-tauri/installer-hooks.nsh',
    'CHANGELOG.md', 'LICENSE', 'NOTICE', 'README.md', 'THIRD_PARTY_NOTICES.md',
    'index.html', 'package-lock.json', 'package.json', 'tsconfig.json', 'vite.config.ts'
)
tar.exe -a -cf $Archive -C $Root @Items
if ($LASTEXITCODE -ne 0) { throw 'GitHub source archive failed.' }
$File = Get-Item -LiteralPath $Archive
$File | Select-Object FullName, Length
