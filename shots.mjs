// shots.mjs — captures screenshots/ from the game's own code: serves game/ on
// localhost, opens each ?shot= scene in headless Chromium, waits for
// window.__shotReady, and saves a 1280x720 JPEG. Any console error, page
// error or non-localhost request fails the run.
// Usage: node shots.mjs [shots.json path] [port]
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire('/home/hatch/workspace/makefun/token-radar-01/package.json');
const { chromium } = require('playwright-core');

const shotsFile = process.argv[2] ?? './shots.json';
const port = Number(process.argv[3] ?? 8197);
const shots = JSON.parse(readFileSync(shotsFile, 'utf8'));

const server = spawn(process.execPath, ['serve.ts', '--port', String(port)],
  { cwd: new URL('.', import.meta.url).pathname, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((resolve) => {
  server.stdout.on('data', () => resolve());
  setTimeout(resolve, 5000);
});

const errors = [];
try {
  const browser = await chromium.launch({
    executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell',
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('request', (req) => {
    if (!req.url().startsWith('http://localhost')) errors.push(`network: ${req.url()}`);
  });
  for (const shot of shots) {
    await page.goto(`http://localhost:${port}/index.html${shot.query}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__shotReady === true, { timeout: 30000 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `./screenshots/${shot.name}`, type: 'jpeg', quality: 88 });
    console.log(`captured screenshots/${shot.name}`);
  }
  await browser.close();
} finally {
  server.kill();
}
if (errors.length > 0) {
  console.error('ERRORS:\n' + errors.join('\n'));
  process.exitCode = 1;
}
