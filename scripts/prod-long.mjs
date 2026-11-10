import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
const t0 = Date.now();
page.on('console', (m) => { if (m.text().includes('[vellum]')) console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${m.text()}`); });
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 200)));
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await page.click('.btn-upload');
await page.waitForSelector('.file-input');
await (await page.$('.file-input')).uploadFile('/home/ubuntu/vellum/media/custom/five-min.mp4');
await page.waitForFunction(
  () => (document.querySelector('.progress-detail')?.textContent ?? '').includes('window 2'),
  { timeout: 180000, polling: 500 },
).catch(() => console.log('no window 2 yet'));
console.log('prod detail:', await page.$eval('.progress-detail', (e) => e.textContent).catch(() => 'n/a'));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/prod-progress.png' });
await browser.close();
