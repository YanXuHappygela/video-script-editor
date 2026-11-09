import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await page.click('.btn-upload');
await page.waitForSelector('.file-input');
await (await page.$('.file-input')).uploadFile('/home/ubuntu/vellum/media/custom/custom-release.mp4');
for (let i = 0; i < 120; i += 1) {
  await new Promise((r) => setTimeout(r, 1500));
  const done = await page.evaluate(() => window.__vellum?.getState().doc.title === 'custom-release');
  if (done) break;
}
const info = await page.evaluate(() => {
  const st = window.__vellum.getState();
  return {
    scenes: st.doc.scenes,
    paras: st.doc.paragraphs,
    meta: document.querySelector('.doc-meta')?.textContent,
    rail: [...document.querySelectorAll('.rail-item')].map((e) => e.textContent.trim()),
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
