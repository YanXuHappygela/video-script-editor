import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const dir = '/tmp/vfr-export';
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'],
  defaultViewport: { width: 1600, height: 950 },
});
const page = await browser.newPage();
const client = await page.createCDPSession();
await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });

await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await page.click('.btn-upload');
await page.waitForSelector('.file-input');
await (await page.$('.file-input')).uploadFile('/home/ubuntu/vellum/media/custom/vfr-slides.mp4');
for (let i = 0; i < 90; i += 1) {
  await new Promise((r) => setTimeout(r, 2000));
  const ok = await page.evaluate(() => window.__vellum?.getState().doc.title === 'vfr-slides');
  if (ok) break;
}
const info = await page.evaluate(() => {
  const st = window.__vellum.getState();
  return { words: st.doc.words.length, duration: +st.program.duration.toFixed(2), size: `${st.doc.media.width}x${st.doc.media.height}` };
});
console.log('imported:', JSON.stringify(info));

// crop to 9:16 through the preview toolbar
const clickText = async (text) => {
  const ok = await page.evaluate((t) => {
    const el = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === t);
    if (!el) return false;
    el.click();
    return true;
  }, text);
  if (!ok) console.log('missing button:', text);
  await new Promise((r) => setTimeout(r, 400));
};
await clickText('Crop');
await clickText('9:16');
await clickText('Apply crop');
console.log('crop:', await page.evaluate(() => {
  const st = window.__vellum.getState();
  const s = window.__vellum.getState();
  return JSON.stringify({ ...s.crop, mode: s.cropMode });
}));

await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Export');
  btn?.click();
});
await page.waitForSelector('.dialog input.text-input');
await new Promise((r) => setTimeout(r, 500));
const started = Date.now();
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('.dialog button')].find((b) => /Export|Start/.test(b.textContent ?? ''));
  btn?.click();
});
for (let i = 0; i < 240; i += 1) {
  await new Promise((r) => setTimeout(r, 1000));
  const files = fs.readdirSync(dir).filter((f) => /\.(mp4|webm)$/.test(f));
  if (files.length) {
    const size = fs.statSync(`${dir}/${files[0]}`).size;
    if (size > 20000) {
      console.log('download:', files[0], size, 'bytes after', ((Date.now() - started) / 1000).toFixed(0), 's');
      break;
    }
  }
}
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/export-done.png' });
await browser.close();
