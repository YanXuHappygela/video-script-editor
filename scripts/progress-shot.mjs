import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
const t0 = Date.now();
page.on('console', (m) => { if (m.text().includes('[vellum]')) console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${m.text()}`); });
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await page.click('.btn-upload');
await page.waitForSelector('.file-input');
await (await page.$('.file-input')).uploadFile('/home/ubuntu/vellum/media/custom/five-min.mp4');
await page.waitForFunction(
  () => (document.querySelector('.progress-detail')?.textContent ?? '').includes('window 3'),
  { timeout: 180000, polling: 500 },
);
await new Promise((r) => setTimeout(r, 1200));
console.log('detail:', await page.$eval('.progress-detail', (e) => e.textContent));
console.log('meta:', await page.$eval('.progress-meta', (e) => e.textContent));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/progress-long.png' });
await browser.close();
