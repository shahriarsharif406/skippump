// Interaction screenshots: node tests/shots2.mjs
import puppeteer from 'puppeteer-core'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(new URL('..', import.meta.url).pathname);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(root, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); }).listen(0);
const port = server.address().port;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const logs = [];
async function open(w, h, hash) { const p = await browser.newPage(); await p.setViewport({ width: w, height: h }); p.on('pageerror', e => logs.push('pageerror ' + e.message)); await p.goto(`http://127.0.0.1:${port}/#${hash}`); await p.waitForFunction('window.__skip', { timeout: 60000 }); await new Promise(r => setTimeout(r, 2500)); return p; }
// mobile closed panel
let p = await open(390, 844, 'crop=rice&age=60&last=9&scn=dry'); await p.screenshot({ path: 'shots/mobile.png' });
await p.click('#btnSetup'); await new Promise(r => setTimeout(r, 600)); await p.screenshot({ path: 'shots/mobile_setup.png' }); await p.close();
// bangla
p = await open(1440, 900, 'crop=maize&age=55&last=8&method=sprinkler&lang=bn&scn=rain'); await p.screenshot({ path: 'shots/bangla.png' });
// about dialog
await p.click('#btnHow'); await new Promise(r => setTimeout(r, 500)); await p.screenshot({ path: 'shots/about.png' }); await p.close();
// tablet
p = await open(820, 1100, 'crop=wheat&age=70&last=5&pump=electric&scn=live'); await p.screenshot({ path: 'shots/tablet.png' }); await p.close();
console.log(logs.length ? logs.join('\n') : 'no page errors');
await browser.close(); server.close();
