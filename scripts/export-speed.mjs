import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const DL = '/home/ubuntu/vellum/.shots/speed';
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });

const quality = process.argv[2] ?? 'balanced';
const cuts = Number(process.argv[3] ?? 0);

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1500, height: 950 },
});
const page = await browser.newPage();
page.on('console', (m) => { if (m.text().includes('[timing]')) console.log(m.text()); });
const client = await page.createCDPSession();
await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });

await page.goto(`http://127.0.0.1:3000/${process.env.WORKERS ? `?workers=${process.env.WORKERS}` : ''}`, { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');

await page.evaluate((n) => { window.__cuts = n; }, cuts);
for (let i = 1; i <= cuts; i += 1) {
  const box = await page.evaluate((n) => {
    const els = [...document.querySelectorAll('.doc-body .word')];
    const el = els[Math.floor((els.length * n) / (window.__cuts + 1))];
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }, i);
  await page.mouse.move(box.x + 1, box.y + box.h / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.w - 1, box.y + box.h / 2, { steps: 3 });
  await page.mouse.up();
  await page.keyboard.press('Backspace');
  await new Promise((r) => setTimeout(r, 250));
}

await page.evaluate((n) => { window.__cuts = n; }, cuts);
await page.click('.btn-export');
await new Promise((r) => setTimeout(r, 400));

// pick the encoder mode
await page.evaluate((mode) => {
  const label = { fast: 'Fast', balanced: 'Balanced', high: 'High quality' }[mode];
  const seg = [...document.querySelectorAll('.dialog .field')].find((f) => f.textContent.startsWith('Encoder'));
  [...seg.querySelectorAll('button')].find((b) => b.textContent.trim() === label)?.click();
}, quality);
await new Promise((r) => setTimeout(r, 200));

const readout = await page.evaluate(() => document.querySelector('.dialog .summary')?.textContent ?? '');
console.log('summary:', readout.replace(/\s+/g, ' '));

const started = Date.now();
await page.evaluate(() => {
  [...document.querySelectorAll('.dialog .btn.primary')].find((b) => b.textContent.includes('Export video'))?.click();
});

let log = '';
let done = null;
for (let i = 0; i < 900; i += 1) {
  await new Promise((r) => setTimeout(r, 500));
  const state = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('.dialog button')].find((b) => b.textContent.includes('Show encoder log'));
    if (btn) btn.click();
    const logEl = document.querySelector('.dialog .log');
    return {
      log: logEl ? logEl.textContent : '',
      done: /rendered with[^\n]*/.exec(document.body.innerText)?.[0] ?? null,
      err: document.querySelector('.dialog [style*="fdf4f2"]')?.textContent ?? null,
    };
  });
  if (state.log.length > log.length) log = state.log;
  if (state.done) { done = state.done; break; }
  if (state.err) { console.log('ERROR', state.err.slice(0, 400)); break; }
}
const secs = (Date.now() - started) / 1000;
console.log('render:', done, secs.toFixed(1) + 's');
console.log('log:\n' + log.split('\n').slice(-40).join('\n'));

await new Promise((r) => setTimeout(r, 2500));
const files = fs.readdirSync(DL).filter((f) => !f.endsWith('.crdownload'));
for (const f of files) {
  const out = execFileSync('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration,size',
    '-show_entries', 'stream=codec_name,width,height,nb_frames', '-of', 'compact',
    `${DL}/${f}`,
  ]).toString();
  console.log(`--- ${f}\n${out.trim()}`);
}
await browser.close();
