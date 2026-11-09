import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
console.log('rendered words:', (await page.$$('.doc-body .word')).length);
await page.click('.btn-export');
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('.seg button')].find((b) => b.textContent === '480p')?.click();
  [...document.querySelectorAll('.btn.primary')].find((b) => b.textContent.includes('Export video'))?.click();
});
for (let i = 0; i < 240; i += 1) {
  await new Promise((r) => setTimeout(r, 1000));
  const s = await page.evaluate(() => ({
    done: /rendered with[^\n]*/.exec(document.body.innerText)?.[0] ?? null,
    err: document.querySelector('.dialog [style*="fdf4f2"]')?.textContent ?? null,
  }));
  if (s.done) { console.log('OK', s.done); break; }
  if (s.err) { console.log('ERR', s.err.slice(0, 200)); break; }
}
console.log('errors:', errs.slice(0, 4));
await browser.close();
