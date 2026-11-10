import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
const t0 = Date.now();
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 160)));
page.on('console', (m) => {
  const t = m.text();
  if (t.includes('[vellum]')) console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${t}`);
});
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');

for (const round of [1, 2]) {
  const started = Date.now();
  await page.click('.btn-upload');
  await page.waitForSelector('.file-input');
  await (await page.$('.file-input')).uploadFile('/home/ubuntu/vellum/media/custom/custom-release.mp4');
  for (let i = 0; i < 90; i += 1) {
    await new Promise((r) => setTimeout(r, 1000));
    const state = await page.evaluate(() => {
      const s = window.__vellum.getState();
      return { title: s.doc.title, words: s.doc.words.length, busy: !!document.querySelector('.progress'), heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576) };
    });
    if (!state.busy && state.title === 'custom-release') {
      console.log(`import ${round}: ${state.words} words in ${((Date.now() - started) / 1000).toFixed(0)}s, heap ${state.heap}MB`);
      break;
    }
  }
}
await browser.close();
