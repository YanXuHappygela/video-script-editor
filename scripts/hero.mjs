import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1723, height: 945 },
});
const page = await browser.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await new Promise((r) => setTimeout(r, 800));

// remove fillers
await page.evaluate(() => {
  [...document.querySelectorAll('.text-btn')].find((b) => b.textContent.includes('Remove fillers'))?.click();
});
await new Promise((r) => setTimeout(r, 600));

// seek to 12s and select a phrase
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowRight');
const words = await page.$$('.doc-body .word');
const a = await words[6].boundingBox();
const b = await words[9].boundingBox();
await page.mouse.move(a.x + 2, a.y + a.height / 2);
await page.mouse.down();
await page.mouse.move(b.x + b.width - 2, b.y + b.height / 2, { steps: 6 });
await page.mouse.up();
await new Promise((r) => setTimeout(r, 300));

// show the crop frame
await page.evaluate(() => {
  const btn = document.querySelector('.tool.icon-only[title="Crop frame"]');
  btn?.click();
});
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/hero.png' });
console.log('meta:', await page.$eval('.doc-meta', (el) => el.textContent.trim()));
console.log('readout:', await page.$eval('.readout', (el) => el.textContent.trim()));
await browser.close();
