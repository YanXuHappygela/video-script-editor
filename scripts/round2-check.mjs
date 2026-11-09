import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'],
  defaultViewport: { width: 1600, height: 950 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await new Promise((r) => setTimeout(r, 500));

const meta = () => page.$eval('.doc-meta', (el) => el.textContent.trim());

// 1. drag with the text cursor over several words
const words = await page.$$('.doc-body .word');
const a = await words[4].boundingBox();
const b = await words[16].boundingBox();
await page.mouse.move(a.x + 6, a.y + a.height / 2);
await page.mouse.down();
await page.mouse.move(b.x + b.width - 4, b.y + b.height / 2, { steps: 12 });
await page.mouse.up();
await new Promise((r) => setTimeout(r, 250));
console.log('drag selected:', await page.$$eval('.word.is-selected', (e) => e.length), '(expect 13)');
console.log('cursor style:', await page.$eval('.word', (el) => getComputedStyle(el).cursor));
await page.keyboard.press('Backspace');
await new Promise((r) => setTimeout(r, 300));
console.log('after cut:', await meta());

// 2. keyboard caret + shift extension
await (await page.$$('.doc-body .word'))[30].click();
await page.keyboard.down('Shift');
for (let i = 0; i < 3; i += 1) await page.keyboard.press('ArrowRight');
await page.keyboard.up('Shift');
await new Promise((r) => setTimeout(r, 250));
console.log('shift+arrow selected:', await page.$$eval('.word.is-selected', (e) => e.length), '(expect 4)');
await page.keyboard.press('ArrowRight');
await new Promise((r) => setTimeout(r, 250));
console.log('plain arrow selected:', await page.$$eval('.word.is-selected', (e) => e.length), '(expect 1)');

// 3. crop: enter, drag, apply with the check button
await page.evaluate(() => [...document.querySelectorAll('.tool')].find((b) => b.textContent.includes('Crop'))?.click());
await new Promise((r) => setTimeout(r, 400));
console.log('crop box visible:', await page.$$eval('.crop-box', (e) => e.length));
await page.evaluate(() => [...document.querySelectorAll('.seg button')].length);
await page.evaluate(() => [...document.querySelectorAll('.aspect-btn')].find((b) => b.textContent.includes('9:16'))?.click());
await new Promise((r) => setTimeout(r, 350));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/crop-mode.png' });
const applyLabel = await page.$$eval('.preview-toolbar .tool', (els) => els.map((e) => e.textContent.trim()));
console.log('toolbar:', applyLabel);
await page.evaluate(() => [...document.querySelectorAll('.preview-toolbar .tool.confirm')][0]?.click());
await new Promise((r) => setTimeout(r, 400));
console.log('after apply — cropped stage:', await page.$$eval('.stage.cropped', (e) => e.length), '| badge:', await page.$eval('.stage-badge', (e) => e.textContent.trim()));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/crop-applied.png' });

// 4. cancel restores the previous frame
await page.evaluate(() => [...document.querySelectorAll('.tool')].find((b) => b.textContent.includes('Crop'))?.click());
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => [...document.querySelectorAll('.aspect-btn')].find((b) => b.textContent.includes('1:1'))?.click());
await new Promise((r) => setTimeout(r, 250));
await page.keyboard.press('Escape');
await new Promise((r) => setTimeout(r, 350));
console.log('after cancel badge:', await page.$eval('.stage-badge', (e) => e.textContent.trim()), '(expect 406x720)');

// 5. select a segment in the filmstrip and delete it
const clips = await page.$$('.clip');
const target = clips[clips.length - 1];
const box = await target.boundingBox();
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
await new Promise((r) => setTimeout(r, 350));
console.log('clips selected:', await page.$$eval('.clip.selected', (e) => e.length), '| transport:', await page.$$eval('.transport .chip-btn', (e) => e.map((n) => n.textContent.trim())));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/segment-selected.png' });
await page.keyboard.press('Delete');
await new Promise((r) => setTimeout(r, 450));
console.log('after delete — scenes:', await page.$$eval('.clip', (e) => e.length), '| meta:', await meta());
console.log('errors:', errs.slice(0, 5));
await browser.close();
