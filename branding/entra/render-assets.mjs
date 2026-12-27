// Exports the SVG sources in source/ to the files that are uploaded to Entra:
//   banner-logo.png  (Company branding > Sign-in form > Banner logo, at most 245 × 36 px)
//   favicon.png      (Company branding > Basics > Favicon: 32 × 32 PNG, at most 5 KB)
//   favicon.ico      (the web app's app/favicon.ico, 16/32/48 px)
//   and copies source/favicon.svg to the web app's app/icon.svg.
// It uses the Chromium that Playwright installs for the web app's E2E tests, so it needs no extra package.
//
// Run from the repository root, after `npm ci` in family-recipes-web:
//   node branding/entra/render-assets.mjs

import { createRequire } from "node:module";
import { writeFile, copyFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..");
const require = createRequire(join(repoRoot, "family-recipes-web", "package.json"));
const { chromium } = require("@playwright/test");

const BANNER_MAX = { width: 245, height: 36 };
const FAVICON_SIZES = [16, 32, 48];

// Renders an SVG file at a given CSS size and device scale, with a transparent background.
const renderSvg = async (browser, svgPath, width, height, scale = 1) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.goto(pathToFileURL(svgPath).href);
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width, height } });
  await page.close();
  return png;
};

// An ICO file can hold PNG images as they are: a 6-byte header, a 16-byte entry per image, then the PNGs.
const packIco = (pngs) => {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = 6 + 16 * pngs.length;
  const entries = pngs.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...pngs.map(({ data }) => data)]);
};

const browser = await chromium.launch();
try {
  const bannerSvg = join(here, "source", "banner-logo.svg");
  const probe = await browser.newPage();
  await probe.goto(pathToFileURL(bannerSvg).href);
  const size = await probe.evaluate(async () => {
    await document.fonts.ready;
    const svg = document.documentElement;
    const text = svg.querySelector("text").getBBox();
    return { width: Number(svg.getAttribute("width")), height: Number(svg.getAttribute("height")), textRight: text.x + text.width };
  });
  await probe.close();

  if (size.width > BANNER_MAX.width || size.height > BANNER_MAX.height) {
    throw new Error(`banner-logo.svg is ${size.width} × ${size.height}; Entra allows at most 245 × 36.`);
  }
  if (size.textRight > size.width) {
    throw new Error(`The wordmark ends at ${size.textRight.toFixed(1)} px but the SVG is ${size.width} px wide.`);
  }

  await writeFile(join(here, "banner-logo.png"), await renderSvg(browser, bannerSvg, size.width, size.height));
  // A 2× copy for preview.html and for judging sharpness; Entra itself only accepts the 1× file.
  await writeFile(join(here, "source", "banner-logo@2x.png"), await renderSvg(browser, bannerSvg, size.width, size.height, 2));

  const faviconSvg = join(here, "source", "favicon.svg");
  const pngs = [];
  for (const px of FAVICON_SIZES) {
    pngs.push({ size: px, data: await renderSvg(browser, faviconSvg, 32, 32, px / 32) });
  }
  // The Entra portal takes the favicon as a 32 × 32 PNG of at most 5 KB, not as an ICO.
  const faviconPng = pngs.find(({ size }) => size === 32).data;
  if (faviconPng.length > 5 * 1024) throw new Error(`favicon.png is ${faviconPng.length} bytes; Entra allows 5 KB.`);
  await writeFile(join(here, "favicon.png"), faviconPng);
  const ico = packIco(pngs);
  await writeFile(join(here, "favicon.ico"), ico);
  await copyFile(join(here, "favicon.ico"), join(repoRoot, "family-recipes-web", "app", "favicon.ico"));
  // Browsers that understand SVG icons pick this one, which stays sharp on any screen.
  await copyFile(faviconSvg, join(repoRoot, "family-recipes-web", "app", "icon.svg"));

  console.log(`banner-logo.png ${size.width} × ${size.height} (wordmark ends at ${size.textRight.toFixed(1)} px)`);
  console.log(`favicon.ico ${FAVICON_SIZES.join(", ")} px, ${ico.length} bytes; copied to family-recipes-web/app/favicon.ico`);
} finally {
  await browser.close();
}
