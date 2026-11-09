import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
const words = await page.$$('.doc-body .word');
await words[2].click();
await page.keyboard.press('Delete');
await new Promise((r) => setTimeout(r, 300));
console.log('removed count (on):', await page.$$eval('.word.is-removed', (e) => e.length));
await page.evaluate(() => [...document.querySelectorAll('.doc-actions .text-btn')].find((b) => b.textContent.includes('Removed words'))?.click());
await new Promise((r) => setTimeout(r, 300));
console.log('removed count (off):', await page.$$eval('.word.is-removed', (e) => e.length), '| meta:', await page.$eval('.doc-meta', (el) => el.textContent.trim()));
await page.evaluate(() => [...document.querySelectorAll('.doc-actions .text-btn')].find((b) => b.textContent.includes('Removed words'))?.click());
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => [...document.querySelectorAll('.chip-btn')].find((b) => b.textContent.trim().startsWith('View'))?.click());
await new Promise((r) => setTimeout(r, 400));
console.log('view menu:', await page.$$eval('.popover .menu-item', (els) => els.map((e) => e.textContent.trim())));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/view-menu.png' });
await page.keyboard.press('Escape');
console.log('errors:', errs);
await browser.close();
