import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await page.click('.btn-upload');
await page.waitForSelector('.file-input');
await (await page.$('.file-input')).uploadFile('/home/ubuntu/vellum/public/media/demo.mp4');
let ok = false;
for (let i = 0; i < 150; i += 1) {
  await new Promise((r) => setTimeout(r, 2000));
  const st = await page.evaluate(() => ({
    err: document.querySelector('.dialog-error')?.textContent ?? '',
    words: document.querySelectorAll('.doc-body .word').length,
    title: document.querySelector('.doc-name')?.textContent ?? '',
  }));
  if (st.err) { console.log('ERROR:', st.err); break; }
  if (st.title === 'demo' && st.words > 50) { console.log('prod import ok:', st.words, 'words'); ok = true; break; }
}
console.log('errors:', errs.slice(0, 4));
await browser.close();
process.exit(ok ? 0 : 1);
