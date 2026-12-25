// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const brandDir = path.join(root, 'assets', 'brand');
const pngDir = path.join(brandDir, 'png');
const winDir = path.join(brandDir, 'windows');
const faviconDir = path.join(brandDir, 'favicon');
const androidDir = path.join(brandDir, 'android');
const publicBrand = path.join(root, 'public', 'brand');
const tauriIcons = path.join(root, 'src-tauri', 'icons');

for (const dir of [pngDir, winDir, faviconDir, androidDir, publicBrand, tauriIcons]) {
  fs.mkdirSync(dir, { recursive: true });
}

function renderSvg(svgContent, width) {
  const resvg = new Resvg(svgContent, {
    fitTo: { mode: 'width', value: width },
  });
  return Buffer.from(resvg.render().asPng());
}

/**
 * Packs PNG frames into a standard Windows ICO container (Vista+ PNG-in-ICO format).
 */
function buildIco(entries) {
  const count = entries.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + dirEntrySize * count;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon type
  header.writeUInt16LE(count, 4);

  const dirBuffers = [];
  const dataBuffers = [];

  for (const { size, data } of entries) {
    const entry = Buffer.alloc(dirEntrySize);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // color palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirBuffers.push(entry);
    dataBuffers.push(data);
    offset += data.length;
  }

  return Buffer.concat([header, ...dirBuffers, ...dataBuffers]);
}

const masterSvg = fs.readFileSync(path.join(brandDir, 'leha-office-pro-master.svg'), 'utf8');
const lightSvg = fs.readFileSync(path.join(brandDir, 'logo-light.svg'), 'utf8');
const darkSvg = fs.readFileSync(path.join(brandDir, 'logo-dark.svg'), 'utf8');
const transparentSvg = fs.readFileSync(path.join(brandDir, 'logo-transparent.svg'), 'utf8');
const adaptiveFgSvg = fs.readFileSync(path.join(androidDir, 'adaptive-foreground.svg'), 'utf8');
const adaptiveBgSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><defs><linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#0F2544"/><stop offset="100%" stop-color="#2563EB"/></linearGradient></defs><rect width="512" height="512" fill="url(#bg)"/></svg>`;
const monoSvg = transparentSvg.replace(/#1E3A5F|#2563EB|url\(#leha-mark-accent\)/g, '#000000');

const sizes = [16, 24, 32, 48, 64, 128, 180, 192, 256, 512, 1024];
const rendered = new Map();

for (const size of sizes) {
  const buf = renderSvg(masterSvg, size);
  rendered.set(size, buf);
  fs.writeFileSync(path.join(pngDir, `icon-${size}.png`), buf);
}

fs.writeFileSync(path.join(pngDir, 'logo-light.png'), renderSvg(lightSvg, 1280));
fs.writeFileSync(path.join(pngDir, 'logo-dark.png'), renderSvg(darkSvg, 1280));
fs.writeFileSync(path.join(pngDir, 'logo-transparent-512.png'), renderSvg(transparentSvg, 512));

// Windows multi-size ICO
const winIco = buildIco([16, 24, 32, 48, 64, 128, 256].map((s) => ({ size: s, data: rendered.get(s) })));
fs.writeFileSync(path.join(winDir, 'leha-office-pro.ico'), winIco);

// Favicons
const faviconIco = buildIco([16, 32, 48].map((s) => ({ size: s, data: rendered.get(s) })));
fs.writeFileSync(path.join(faviconDir, 'favicon.ico'), faviconIco);
fs.writeFileSync(path.join(faviconDir, 'favicon-16x16.png'), rendered.get(16));
fs.writeFileSync(path.join(faviconDir, 'favicon-32x32.png'), rendered.get(32));
fs.writeFileSync(path.join(faviconDir, 'apple-touch-icon.png'), rendered.get(180));

// Android legacy + adaptive icons
const mipmaps = [
  ['mipmap-mdpi', 48, 108],
  ['mipmap-hdpi', 72, 162],
  ['mipmap-xhdpi', 96, 216],
  ['mipmap-xxhdpi', 144, 324],
  ['mipmap-xxxhdpi', 192, 432],
];
for (const [folder, legacySize, adaptiveSize] of mipmaps) {
  const dir = path.join(androidDir, folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'ic_launcher.png'), renderSvg(masterSvg, legacySize));
  fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), renderSvg(adaptiveFgSvg, adaptiveSize));
  fs.writeFileSync(path.join(dir, 'ic_launcher_background.png'), renderSvg(adaptiveBgSvg, adaptiveSize));
  fs.writeFileSync(path.join(dir, 'ic_launcher_monochrome.png'), renderSvg(monoSvg, adaptiveSize));
}
fs.writeFileSync(
  path.join(androidDir, 'ic_launcher.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<!-- Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0 -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@mipmap/ic_launcher_background" />
  <foreground android:drawable="@mipmap/ic_launcher_foreground" />
  <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />
</adaptive-icon>
`
);

// Public UI assets
fs.writeFileSync(path.join(publicBrand, 'leha-office-pro-mark.svg'), masterSvg);
fs.writeFileSync(path.join(publicBrand, 'logo-light.svg'), lightSvg);
fs.writeFileSync(path.join(publicBrand, 'logo-dark.svg'), darkSvg);
fs.writeFileSync(path.join(publicBrand, 'logo-transparent.svg'), transparentSvg);
fs.writeFileSync(path.join(publicBrand, 'icon-128.png'), rendered.get(128));
fs.writeFileSync(path.join(publicBrand, 'icon-256.png'), rendered.get(256));
fs.writeFileSync(path.join(publicBrand, 'favicon-32x32.png'), rendered.get(32));
fs.writeFileSync(path.join(publicBrand, 'apple-touch-icon.png'), rendered.get(180));

// Tauri icons
fs.writeFileSync(path.join(tauriIcons, '32x32.png'), rendered.get(32));
fs.writeFileSync(path.join(tauriIcons, '128x128.png'), rendered.get(128));
fs.writeFileSync(path.join(tauriIcons, '128x128@2x.png'), rendered.get(256));
fs.writeFileSync(path.join(tauriIcons, 'icon.png'), rendered.get(512));
fs.writeFileSync(path.join(tauriIcons, 'icon.ico'), winIco);

console.log('Generated brand asset pack successfully.');
