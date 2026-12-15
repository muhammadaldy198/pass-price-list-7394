// take-screenshots.mjs: serves game/ on localhost and saves the four staged ?shot=1..4 states as 1280x720 JPEGs.
import { createServer } from 'node:http';
import { readFile, mkdir, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, extname, normalize } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const gameDir = join(here, 'game');
const outDir = join(here, 'screenshots');
const tools = process.env.BUILDER_TOOLS || join(homedir(), 'workspace/makefun/builder-tools');
const require = createRequire(join(tools, 'package.json'));
const { chromium } = require('playwright');

const SHOTS = [
  { name: '1-cover.jpg', query: '?shot=1&seed=1844' },
  { name: '2-gate.jpg', query: '?shot=2&seed=1844' },
  { name: '3-return.jpg', query: '?shot=3&seed=1844' },
  { name: '4-outcome.jpg', query: '?shot=4&seed=1844' },
];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  const file = join(gameDir, path || 'index.html');
  if (!file.startsWith(gameDir)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const port = server.address().port;

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('requestfailed', (r) => errors.push(`request failed: ${r.url()}`));
for (const shot of SHOTS) {
  await page.goto(`http://127.0.0.1:${port}/index.html${shot.query}`);
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  const path = join(outDir, shot.name);
  await page.locator('#game').screenshot({ path, type: 'jpeg', quality: 78 });
  const { size } = await stat(path);
  console.log(`${shot.name} ${size} bytes${size > 262144 ? '  OVER 256 KiB' : ''}`);
}
await browser.close();
server.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
}
