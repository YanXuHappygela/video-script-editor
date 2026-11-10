import puppeteer from 'puppeteer-core';
const file = process.argv[2] ?? '/home/ubuntu/vellum/media/custom/thirty-sec.mp4';
const limit = Number(process.argv[3] ?? 120);
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
page.on('console', (m) => { if (m.text().includes('[vellum]')) console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${m.text()}`); });
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 120)));
const t0 = Date.now();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await page.click('.btn-upload');
await page.waitForSelector('.file-input');
await (await page.$('.file-input')).uploadFile(file);
const started = Date.now();
while (Date.now() - started < limit * 1000) {
  await new Promise((r) => setTimeout(r, 2000));
  const done = await page.evaluate(() => document.querySelector('.doc-name')?.textContent === 'thirty-sec' || document.querySelector('.doc-name')?.textContent === 'five-min' || document.querySelector('.doc-name')?.textContent === 'long-40min').catch(() => false);
  if (done) { console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s imported`); break; }
}
await browser.close();
