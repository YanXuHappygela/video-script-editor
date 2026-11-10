import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
const t0 = Date.now();
page.on('console', (m) => { if (m.text().includes('[vellum]')) console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${m.text()}`); });
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 160)));
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await page.click('.btn-upload');
await page.waitForSelector('.file-input');
await (await page.$('.file-input')).uploadFile('/home/ubuntu/vellum/media/custom/five-min.mp4');

let maxLag = 0;
let lastDetail = '';
const stopAt = Date.now() + 52000;
let clicked = false;
while (Date.now() < stopAt) {
  const p0 = Date.now();
  const st = await page.evaluate(() => ({
    detail: document.querySelector('.progress-detail')?.textContent ?? '',
    pct: document.querySelector('.progress-meta span:last-child')?.textContent ?? '',
    label: document.querySelector('.progress-meta span:first-child')?.textContent ?? '',
    busy: !!document.querySelector('.progress'),
    toast: document.querySelector('.toast')?.textContent ?? '',
    title: document.querySelector('.doc-name')?.textContent ?? '',
    stopLabel: [...document.querySelectorAll('.dialog-foot .btn')].map((b) => b.textContent.trim()).join('|'),
  }));
  const lag = Date.now() - p0;
  maxLag = Math.max(maxLag, lag);
  if (st.detail !== lastDetail) { lastDetail = st.detail; console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${st.pct} ${st.detail}`); }
  if (!clicked && Date.now() > stopAt - 4000) {
    clicked = true;
    await page.evaluate(() => {
      const btn = [...document.querySelectorAll('.dialog-foot .btn')].find((b) => b.textContent.includes('Stop'));
      btn?.click();
    });
    console.log('clicked Stop import');
  }
  await new Promise((r) => setTimeout(r, 700));
}
await new Promise((r) => setTimeout(r, 3000));
const after = await page.evaluate(() => ({
  busy: !!document.querySelector('.progress'),
  toast: document.querySelector('.toast')?.textContent ?? '',
  title: document.querySelector('.doc-name')?.textContent ?? '',
  buttons: [...document.querySelectorAll('.dialog-foot .btn')].map((b) => b.textContent.trim()).join('|'),
  disabled: [...document.querySelectorAll('.dialog-foot .btn')].map((b) => b.disabled).join('|'),
}));
console.log('max poll lag:', maxLag, 'ms');
console.log('after stop:', JSON.stringify(after));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/cancelled.png' });
await browser.close();
