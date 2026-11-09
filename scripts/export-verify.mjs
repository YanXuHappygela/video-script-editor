import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const DL = '/home/ubuntu/vellum/.shots/dl';
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1500, height: 950 },
});
const page = await browser.newPage();
const client = await page.createCDPSession();
await client.send('Browser.setDownloadBehavior', {
  behavior: 'allow',
  downloadPath: DL,
  eventsEnabled: true,
});

await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');

// delete "uh," near the start so the export must jump a cut
const words = await page.$$('.doc-body .word');
const target = await page.evaluate(() => {
  const els = [...document.querySelectorAll('.doc-body .word')];
  return els.findIndex((el) => el.textContent.trim() === 'uh,');
});
const a = await words[target].boundingBox();
const b = await words[target + 1].boundingBox();
await page.mouse.move(a.x + 2, a.y + a.height / 2);
await page.mouse.down();
await page.mouse.move(b.x + b.width - 2, b.y + b.height / 2, { steps: 4 });
await page.mouse.up();
await page.keyboard.press('Backspace');
await new Promise((r) => setTimeout(r, 300));

// crop to 9:16
await page.evaluate(() => {
  [...document.querySelectorAll('.tool')].find((b) => b.textContent.includes('Transform'))?.click();
});
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  [...document.querySelectorAll('.aspect-btn')].find((b) => b.textContent.includes('9:16'))?.click();
});
await new Promise((r) => setTimeout(r, 400));

const readout = await page.$eval('.readout', (el) => el.textContent.trim());
console.log('program readout:', readout);

await page.click('.btn-export');
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll('.btn.primary')].find((b) => b.textContent.includes('Export video'))?.click();
});

const started = Date.now();
for (let i = 0; i < 300; i += 1) {
  await new Promise((r) => setTimeout(r, 1000));
  const done = await page.evaluate(() => /rendered with[^\n]*/.exec(document.body.innerText)?.[0] ?? null);
  const err = await page.evaluate(
    () => document.querySelector('.dialog [style*="fdf4f2"]')?.textContent ?? null,
  );
  if (done) {
    console.log('render:', done, ((Date.now() - started) / 1000).toFixed(1) + 's');
    break;
  }
  if (err) {
    console.log('ERROR', err.slice(0, 300));
    break;
  }
}

await new Promise((r) => setTimeout(r, 3000));
const files = fs.readdirSync(DL).filter((f) => !f.endsWith('.crdownload'));
console.log('downloads:', files);
for (const f of files) {
  const full = path.join(DL, f);
  const stat = fs.statSync(full);
  let probe = '';
  try {
    probe = execFileSync('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration,size',
      '-show_entries', 'stream=codec_name,width,height,nb_frames',
      '-of', 'default=nw=1', full,
    ]).toString();
  } catch (e) {
    probe = `ffprobe failed: ${e.message}`;
  }
  console.log(`--- ${f} ${(stat.size / 1048576).toFixed(2)} MB\n${probe}`);
  try {
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', '6', '-i', full, '-frames:v', '1', `/home/ubuntu/vellum/.shots/frame-export.png`]);
  } catch (e) {
    console.log('frame extract failed', e.message);
  }
}
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/verify-final.png' });
await browser.close();
