// Screenshot a page of the running vite dev server.
// Usage: node tools/shot.mjs "viewer.html?unit=orc_brute&anim=attack&t=0.4" out.png [width height] [port]
// Start the server first: npx vite --port 5199 --strictPort &
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [, , path = 'viewer.html', outFile = 'shot.png', w = '1200', h = '800', port = process.env.VITE_PORT || '5199'] = process.argv;
const url = `http://localhost:${port}/${path.replace(/^\//, '')}`;

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(url, { waitUntil: 'load' });
try {
  await page.waitForFunction(() => window.__viewerReady === true || window.__gameReady === true, null, { timeout: 20000 });
} catch { logs.push('[shot] timed out waiting for window.__viewerReady / __gameReady'); }
await page.waitForTimeout(400);
await page.screenshot({ path: outFile });
await browser.close();
console.log(`saved ${outFile} from ${url}`);
if (logs.length) console.log(logs.join('\n'));
