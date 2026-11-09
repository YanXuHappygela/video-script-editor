import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1600, height: 950 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.clip');
await new Promise((r) => setTimeout(r, 400));

const boxes = await page.$$eval('.clip', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.width)]; }));
console.log('clips:', JSON.stringify(boxes));
const clips = await page.$$('.clip');
const box = await clips[1].boundingBox();
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
await new Promise((r) => setTimeout(r, 400));
console.log('selected:', await page.$$eval('.clip.selected', (e) => e.length));
console.log('transport:', await page.$$eval('.transport .chip-btn', (e) => e.map((n) => n.textContent.trim())));
console.log('meta before:', await page.$eval('.doc-meta', (el) => el.textContent.trim()));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/segment-selected.png' });
await page.keyboard.press('Delete');
await new Promise((r) => setTimeout(r, 500));
console.log('meta after:', await page.$eval('.doc-meta', (el) => el.textContent.trim()));
console.log('clips after:', await page.$$eval('.clip', (e) => e.length), '| errors:', errs);
await browser.close();
