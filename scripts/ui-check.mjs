import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await new Promise((r) => setTimeout(r, 500));

const meta = () => page.$eval('.doc-meta', (el) => el.textContent.trim());

// 1. delete a word via click + Delete key
const words = await page.$$('.doc-body .word');
await words[2].click();
await page.keyboard.press('Delete');
await new Promise((r) => setTimeout(r, 300));
console.log('after delete:', await meta());

// 2. toggle removed words off -> struck words disappear from flow
await page.evaluate(() => [...document.querySelectorAll('.chip-toggle')].find((b) => b.textContent.includes('Removed words'))?.click());
await new Promise((r) => setTimeout(r, 300));
console.log('removed shown while off:', await page.$$eval('.word.is-removed', (e) => e.length));
await page.evaluate(() => [...document.querySelectorAll('.chip-toggle')].find((b) => b.textContent.includes('Removed words'))?.click());
await new Promise((r) => setTimeout(r, 300));
console.log('removed shown while on:', await page.$$eval('.word.is-removed', (e) => e.length));

// 3. restore all
await page.evaluate(() => [...document.querySelectorAll('.doc-actions .text-btn')].find((b) => b.textContent.includes('Restore all'))?.click());
await new Promise((r) => setTimeout(r, 300));
console.log('after restore all:', await meta());

// 4. inline edit one word
const w = (await page.$$('.doc-body .word'))[5];
await w.click({ clickCount: 2 });
await new Promise((r) => setTimeout(r, 300));
const editing = await page.$$eval('.word-input', (els) => els.length);
if (editing) {
  await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control');
  await page.keyboard.type('DEMO');
  await page.keyboard.press('Enter');
}
await new Promise((r) => setTimeout(r, 300));
console.log('inline editor opened:', editing, '| word replaced:', (await page.$$eval('.doc-body .word', (els) => els.slice(4, 7).map((e) => e.textContent.trim()))).join(' '));

// 5. context menu cut
const w2 = (await page.$$('.doc-body .word'))[9];
await w2.click({ button: 'right' });
await new Promise((r) => setTimeout(r, 400));
const menuItems = await page.$$eval('.ctx-menu button', (els) => els.map((e) => e.textContent.trim()));
console.log('context menu:', menuItems);
await page.keyboard.press('Escape');

// 6. View menu
await page.evaluate(() => [...document.querySelectorAll('.top-left button')].find((b) => b.textContent.includes('View'))?.click());
await new Promise((r) => setTimeout(r, 300));
console.log('view menu:', await page.$$eval('.popover .menu-item', (els) => els.map((e) => e.textContent.trim())));
await page.keyboard.press('Escape');

console.log('errors:', errs.slice(0, 5));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/ui-check.png' });
await browser.close();
