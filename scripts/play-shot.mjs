import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.chip');
await page.evaluate(() => window.__vellum.getState().play());
await new Promise((r) => setTimeout(r, 3000));
const state = await page.evaluate(() => ({
  active: window.__vellum.getState().activeWord,
  cursor: !!document.querySelector('.chip-cursor'),
  left: document.querySelector('.chip-cursor')?.style.left,
}));
console.log(JSON.stringify(state));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/play-cursor.png' });
await browser.close();
