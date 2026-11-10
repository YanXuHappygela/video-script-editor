import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const dir = '/tmp/demo-export';
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1600, height: 950 },
});
const page = await browser.newPage();
const client = await page.createCDPSession();
await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');

const clickText = async (text) => {
  await page.evaluate((t) => {
    const el = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === t);
    el?.click();
  }, text);
  await new Promise((r) => setTimeout(r, 350));
};
await clickText('Crop');
await clickText('9:16');
await clickText('Apply crop');

const before = await page.evaluate(() => {
  const st = window.__vellum.getState();
  return { duration: +st.program.duration.toFixed(2), segments: st.program.segments.length, crop: st.crop };
});
console.log('programme:', JSON.stringify(before));

await clickText('Export');
await page.waitForSelector('.dialog input.text-input');
await new Promise((r) => setTimeout(r, 400));
const started = Date.now();
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('.dialog button')].find((b) => /^Export|^Start/.test(b.textContent?.trim() ?? ''));
  btn?.click();
});
for (let i = 0; i < 400; i += 1) {
  await new Promise((r) => setTimeout(r, 1000));
  const files = fs.readdirSync(dir).filter((f) => /\.(mp4|webm)$/.test(f));
  if (files.length) {
    const size = fs.statSync(`${dir}/${files[0]}`).size;
    if (size > 50000) { console.log('download:', files[0], size, 'bytes in', ((Date.now() - started) / 1000).toFixed(0), 's'); break; }
  }
}
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/export-demo.png' });
await browser.close();
