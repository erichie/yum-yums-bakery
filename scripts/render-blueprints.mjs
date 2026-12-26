import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const PLAYWRIGHT_PATH =
  'C:\\Users\\e4ric\\AppData\\Local\\npm-cache\\_npx\\e41f203b7505f1fb\\node_modules\\playwright';
const { chromium } = require(PLAYWRIGHT_PATH);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BLUEPRINTS_DIR = path.join(ROOT, 'bible', 'blueprints');

const BLUEPRINTS = [
  'bakery_topdown_blueprint',
  'bakery_side_cutaway_blueprint',
  'epicurean_topdown_blueprint',
  'epicurean_side_cutaway_blueprint',
];

async function launchBrowser() {
  const candidates = [
    { channel: 'chrome' },
    { executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' },
    { executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' },
    { channel: 'msedge' },
  ];

  let lastErr;
  for (const opts of candidates) {
    if (opts.executablePath && !fs.existsSync(opts.executablePath)) continue;
    try {
      return await chromium.launch({ headless: true, ...opts });
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error('Unable to launch Chrome or Edge for blueprint rendering.');
}

async function main() {
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({
      viewport: { width: 2560, height: 1440 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    for (const name of BLUEPRINTS) {
      const svgPath = path.join(BLUEPRINTS_DIR, `${name}.svg`);
      const pngPath = path.join(BLUEPRINTS_DIR, `${name}.png`);

      if (!fs.existsSync(svgPath)) {
        throw new Error(`Missing SVG blueprint: ${svgPath}`);
      }

      const svgContent = fs.readFileSync(svgPath, 'utf8');
      const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body {
    margin: 0;
    padding: 0;
    width: 2560px;
    height: 1440px;
    overflow: hidden;
    background: #0d1522;
  }
  svg {
    display: block;
    width: 2560px;
    height: 1440px;
  }
</style>
</head>
<body>${svgContent}</body>
</html>`;

      await page.setContent(html, { waitUntil: 'load' });
      await page.screenshot({ path: pngPath, type: 'png', fullPage: false });
      const stats = fs.statSync(pngPath);
      console.log(`Rendered ${path.relative(ROOT, pngPath)} (${stats.size} bytes)`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
