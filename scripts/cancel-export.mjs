import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const DL = '/home/ubuntu/vellum/.shots/cancelexp';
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
await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 200)));

await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');

// a few cuts so the export uses several workers
await page.evaluate(() => { window.__cuts = 3; }, 3);
for (let i = 1; i <= 3; i += 1) {
  const box = await page.evaluate((n) => {
    const els = [...document.querySelectorAll('.doc-body .word')];
    const el = els[Math.floor((els.length * n) / 4)];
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

await page.click('.btn-export');
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('.dialog .btn.primary')].find((b) => b.textContent.includes('Export video'))?.click();
});

// let the workers get going, then cancel
await new Promise((r) => setTimeout(r, 9000));
const before = await page.evaluate(() => document.querySelector('.dialog .progress div')?.style.width ?? '');
await page.evaluate(() => {
  [...document.querySelectorAll('.dialog button')].find((b) => b.textContent.trim() === 'Cancel')?.click();
});
console.log('progress before cancel:', before);

let state = null;
for (let i = 0; i < 60; i += 1) {
  await new Promise((r) => setTimeout(r, 500));
  state = await page.evaluate(() => ({
    msg: document.querySelector('.dialog')?.innerText.match(/cancell?ing…|cancelled/)?.[0] ?? null,
    running: !!document.querySelector('.dialog .progress'),
    err: document.querySelector('.dialog [style*="fdf4f2"]')?.textContent ?? null,
  }));
  if (state.msg && !state.running) break;
}
console.log('state:', JSON.stringify(state));

// the app must still respond afterwards
await page.evaluate(() => {
  [...document.querySelectorAll('.dialog button')].find((b) => b.textContent.trim() === 'Close')?.click();
});
await new Promise((r) => setTimeout(r, 500));
const alive = await page.evaluate(() => !!document.querySelector('.word'));
console.log('app alive after cancel:', alive);
console.log('downloads:', fs.readdirSync(DL));
await browser.close();
