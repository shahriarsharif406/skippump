// Headless screenshot + console check. Usage: node tests/shots.mjs [name] [w] [h] [hash]
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(0);
const port = server.address().port;

const [name = 'desktop', w = '1440', h = '900', hash = ''] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
});
const page = await browser.newPage();
await page.setViewport({ width: +w, height: +h, deviceScaleFactor: 1 });
const logs = [];
page.on('console', m => { logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', e => logs.push('[pageerror] ' + e.message));
page.on('requestfailed', r => logs.push('[reqfailed] ' + r.url()));
await page.goto(`http://127.0.0.1:${port}/${hash ? '#' + hash : ''}`, { waitUntil: 'load' });
await page.waitForFunction('window.__skip', { timeout: 60000 }).catch(() => logs.push('[timeout] __skip never set'));
await new Promise(r => setTimeout(r, 3500));
fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
await page.screenshot({ path: path.join(root, 'shots', `${name}.png`) });
const info = await page.evaluate(() => ({ v: window.__skip?.v?.status, src: window.__skip?.source, rc: window.__skip?.receipt && { water: window.__skip.receipt.water, pump: window.__skip.receipt.pump, ch4: window.__skip.receipt.methane, total: window.__skip.receipt.totalCO2e, stress: window.__skip.receipt.stress } }));
console.log(JSON.stringify(info, null, 1));
console.log('console issues:', logs.length ? '\n' + logs.join('\n') : 'none');
await browser.close(); server.close();
