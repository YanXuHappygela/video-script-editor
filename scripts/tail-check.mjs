import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const DL = '/home/ubuntu/vellum/.shots/tail';
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1500, height: 950 },
});
const page = await browser.newPage();
const client = await page.createCDPSession();
await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
page.on('console', (m) => { const t = m.text(); if (t.includes('[vellum]')) console.log('  log:', t.slice(0, 110)); });
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');

// cut the whole second paragraph (~15 s) by selecting its first and last words
const boxes = await page.evaluate(() => {
  const paras = [...document.querySelectorAll('.doc-body .para')];
  const words = [...paras[1].querySelectorAll('.word')];
  const a = words[0].getBoundingClientRect();
  const b = words[words.length - 1].getBoundingClientRect();
  return { ax: a.x + 2, ay: a.y + a.height / 2, bx: b.x + b.width - 2, by: b.y + b.height / 2 };
});
await page.mouse.move(boxes.ax, boxes.ay);
await page.mouse.down();
await page.mouse.move(boxes.bx, boxes.by, { steps: 15 });
await page.mouse.up();
await page.keyboard.press('Backspace');
await new Promise((r) => setTimeout(r, 600));
const prog = await page.evaluate(() => {
  const s = window.__vellum.getState();
  return { duration: +s.program.duration.toFixed(3), segments: s.program.segments.length, source: +(s.doc.media.duration ?? 0).toFixed(3) };
});
console.log('programme:', JSON.stringify(prog));

for (const format of ['webm']) {
  const before = fs.readdirSync(DL).length;
  await page.click('.btn-export');
  await new Promise((r) => setTimeout(r, 400));
  if (format === 'webm') {
    await page.evaluate(() => [...document.querySelectorAll('.seg button')].find((b) => b.textContent.includes('WebM'))?.click());
    await new Promise((r) => setTimeout(r, 300));
  }
  await page.evaluate(() => [...document.querySelectorAll('.btn.primary')].find((b) => b.textContent.includes('Export video'))?.click());
  const started = Date.now();
  for (let i = 0; i < 300; i += 1) {
    await new Promise((r) => setTimeout(r, 1000));
    const done = await page.evaluate(() => /rendered with[^\n]*/.exec(document.body.innerText)?.[0] ?? null);
    if (done) { console.log(format, 'render:', done, ((Date.now() - started) / 1000).toFixed(0) + 's'); break; }
  }
  await new Promise((r) => setTimeout(r, 4000));
  const files = fs.readdirSync(DL).filter((f) => !f.endsWith('.crdownload'));
  const fresh = files[files.length - 1];
  if (fresh && fs.readdirSync(DL).length > before) {
    const full = path.join(DL, fresh);
    const dur = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', full]).toString().trim();
    console.log(`  ${fresh}: ${Number(dur).toFixed(3)} s | programme ${prog.duration} s | drift ${(Number(dur) - prog.duration).toFixed(3)} s`);
  }
  await page.keyboard.press('Escape');
  await new Promise((r) => setTimeout(r, 800));
}
await browser.close();
