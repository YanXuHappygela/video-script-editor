import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1500, height: 950 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await new Promise((r) => setTimeout(r, 600));

// 1. shift-click extends the selection
const words = await page.$$('.doc-body .word');
await words[5].click();
await page.keyboard.down('Shift');
await words[12].click();
await page.keyboard.up('Shift');
await new Promise((r) => setTimeout(r, 250));
console.log('shift-click selected:', await page.$$eval('.word.is-selected', (e) => e.length), '(expect 8)');

// 2. context menu keeps the range it was opened on
await words[3].click();
await words[3].click({ button: 'right' });
await new Promise((r) => setTimeout(r, 300));
const before = await page.$eval('.ctx-menu .menu-label', (el) => el.textContent.trim());
await page.keyboard.down('Control');
await page.keyboard.press('KeyA');
await page.keyboard.up('Control');
await new Promise((r) => setTimeout(r, 250));
const after = await page.$eval('.ctx-menu .menu-label', (el) => el.textContent.trim());
console.log('ctx label before/after select-all:', before, '/', after);
await page.keyboard.press('Escape');
await page.evaluate(() => document.body.click());

// 3. crop survives an undo of a text edit
await page.evaluate(() => {
  [...document.querySelectorAll('.tool')].find((b) => b.textContent.includes('Transform'))?.click();
});
await new Promise((r) => setTimeout(r, 250));
await page.evaluate(() => {
  [...document.querySelectorAll('.aspect-btn')].find((b) => b.textContent.includes('9:16'))?.click();
});
await new Promise((r) => setTimeout(r, 300));
const badgeBefore = await page.$eval('.stage-badge', (el) => el.textContent.trim());
await (await page.$$('.doc-body .word'))[8].click();
await page.keyboard.press('Delete');
await new Promise((r) => setTimeout(r, 300));
await page.keyboard.down('Control');
await page.keyboard.press('KeyZ');
await page.keyboard.up('Control');
await new Promise((r) => setTimeout(r, 300));
console.log('crop badge before/after undo:', badgeBefore, '/', await page.$eval('.stage-badge', (el) => el.textContent.trim()));

// 4. cancel a WebM run: no truncated download, dialog returns to idle
await page.click('.btn-export');
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('.seg button')].find((b) => b.textContent.includes('WebM'))?.click();
  [...document.querySelectorAll('.btn.primary')].find((b) => b.textContent.includes('Export video'))?.click();
});
await new Promise((r) => setTimeout(r, 3000));
await page.evaluate(() => {
  [...document.querySelectorAll('.btn.secondary')].find((b) => b.textContent.includes('Cancel'))?.click();
});
await new Promise((r) => setTimeout(r, 4000));
const cancelledState = await page.evaluate(() => ({
  done: document.body.innerText.includes('rendered with'),
  idle: [...document.querySelectorAll('.btn.primary')].some((b) => b.textContent.includes('Export video')),
  button: [...document.querySelectorAll('.btn.primary')].map((b) => b.textContent.trim()),
}));
console.log('after cancel:', JSON.stringify(cancelledState));

// 5. MP4 export still completes after the terminate changes
await page.evaluate(() => {
  [...document.querySelectorAll('.seg button')].find((b) => b.textContent.includes('MP4'))?.click();
  [...document.querySelectorAll('.seg button')].find((b) => b.textContent === '480p')?.click();
  [...document.querySelectorAll('.btn.primary')].find((b) => b.textContent.includes('Export video'))?.click();
});
let done = null;
for (let i = 0; i < 240; i += 1) {
  await new Promise((r) => setTimeout(r, 1000));
  done = await page.evaluate(() => /rendered with[^\n]*/.exec(document.body.innerText)?.[0] ?? null);
  const bad = await page.evaluate(() => document.querySelector('.dialog [style*="fdf4f2"]')?.textContent ?? null);
  if (bad) { console.log('EXPORT ERROR', bad.slice(0, 200)); break; }
  if (done) break;
}
console.log('mp4 export:', done);
console.log('errors:', errs.slice(0, 5));
await browser.close();
