import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1600, height: 950 },
});
const page = await browser.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await page.click('.btn-upload');
await page.waitForSelector('.file-input');
console.log('dialog copy:', await page.$eval('.dropzone-sub', (e) => e.textContent.trim()));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/dialog-90.png' });

// 91 minutes must be refused before any heavy work
await (await page.$('.file-input')).uploadFile('/home/ubuntu/vellum/media/custom/too-long.mp4');
let err = '';
for (let i = 0; i < 20; i += 1) {
  await new Promise((r) => setTimeout(r, 500));
  err = await page.evaluate(() => document.querySelector('.dialog-error')?.textContent ?? '');
  if (err) break;
}
console.log('91 min file →', err || '(no error yet)');

// a normal file still imports
await (await page.$('.file-input')).uploadFile('/home/ubuntu/vellum/media/custom/custom-release.mp4');
let done = false;
for (let i = 0; i < 120; i += 1) {
  await new Promise((r) => setTimeout(r, 1500));
  done = await page.evaluate(() => window.__vellum?.getState().doc.title === 'custom-release');
  if (done) break;
}
console.log('normal file imported:', done, await page.evaluate(() => {
  const st = window.__vellum.getState();
  return `${st.doc.words.length} words, ${st.program.duration.toFixed(1)}s`;
}));
await browser.close();
