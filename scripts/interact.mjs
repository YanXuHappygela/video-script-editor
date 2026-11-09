import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const OUT = '/home/ubuntu/vellum/.shots';
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'shell',
  args: [
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    '--autoplay-policy=no-user-gesture-required',
    '--window-size=1723,945',
  ],
  defaultViewport: { width: 1723, height: 945 },
});

const page = await browser.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 300));
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word', { timeout: 20000 });
await new Promise((r) => setTimeout(r, 1200));

const readout = () => page.$eval('.readout', (el) => el.textContent.trim());
const meta = () => page.$eval('.doc-meta', (el) => el.textContent.trim());
const rayCount = () => page.$$eval('.rail-item', (els) => els.length);

console.log('initial readout:', await readout());
console.log('initial meta:', await meta());
console.log('scenes:', await rayCount());

// --- 1. click a word: playhead should jump
const words = await page.$$('.doc-body .word');
console.log('rendered words:', words.length);
await words[12].click();
await new Promise((r) => setTimeout(r, 500));
console.log('after word click:', await readout());

// --- 2. drag-select words 20..28 and delete
const box = await words[20].boundingBox();
const box2 = await words[28].boundingBox();
await page.mouse.move(box.x + 2, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box2.x + box2.width - 2, box2.y + box2.height / 2, { steps: 8 });
await page.mouse.up();
await new Promise((r) => setTimeout(r, 250));
const selected = await page.$$eval('.word.is-selected', (els) => els.length);
console.log('selected words:', selected);
await page.keyboard.press('Backspace');
await new Promise((r) => setTimeout(r, 500));
console.log('after delete, meta:', await meta());
console.log('after delete readout:', await readout());

// --- 3. undo restores
await page.keyboard.down('Control');
await page.keyboard.press('KeyZ');
await page.keyboard.up('Control');
await new Promise((r) => setTimeout(r, 400));
console.log('after undo, meta:', await meta());

// --- 4. playback
await page.click('.play-btn');
await new Promise((r) => setTimeout(r, 2600));
const playingState = await page.$eval('video', (v) => ({
  currentTime: v.currentTime,
  paused: v.paused,
}));
console.log('playback:', await readout(), playingState);
await page.keyboard.press('Space');
await new Promise((r) => setTimeout(r, 300));

// --- 5. delete a chunk while paused, then check duration shrank + jump over cut
await page.keyboard.press('Home');
const beforeCut = await readout();
const allWords = await page.$$('.doc-body .word');
await allWords[40].click();
await page.keyboard.down('Shift');
await page.keyboard.press('ArrowRight');
await page.keyboard.up('Shift');
console.log('before cut:', beforeCut);

// --- 6. split at playhead via toolbar
const beforeScenes = await rayCount();
await page.click('.chip-btn[title^="Split"]');
await new Promise((r) => setTimeout(r, 400));
console.log('scenes before/after split:', beforeScenes, await rayCount());

// --- 7. crop to 9:16
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('.tool')].find((b) => b.textContent.includes('Transform'));
  btn?.click();
});
await new Promise((r) => setTimeout(r, 400));
const ratioBtn = await page.evaluateHandle(() =>
  [...document.querySelectorAll('.aspect-btn')].find((b) => b.textContent.includes('9:16')),
);
await ratioBtn.asElement().click();
await new Promise((r) => setTimeout(r, 700));
console.log('after crop:', await page.$eval('.stage-badge', (el) => el.textContent.trim()));
await page.screenshot({ path: `${OUT}/crop-916.png` });

// back to original frame for the hero shot
const origBtn = await page.evaluateHandle(() =>
  [...document.querySelectorAll('.aspect-btn')].find((b) => b.textContent.includes('Original')),
);
await origBtn.asElement().click();
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('.tool')].find((b) => b.textContent.includes('Transform'));
  btn?.click();
});

// --- 8. export
await page.click('.btn-export');
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: `${OUT}/export-dialog.png` });
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('.btn.primary')].find((b) =>
    b.textContent.includes('Export video'),
  );
  btn?.click();
});
const started = Date.now();
let status = 'timeout';
for (let i = 0; i < 180; i += 1) {
  await new Promise((r) => setTimeout(r, 1000));
  const s = await page.evaluate(() => {
    const done = document.body.innerText.includes('rendered with');
    const err = document.querySelector('.dialog [style*="fdf4f2"]');
    return { done, err: err ? err.textContent.slice(0, 160) : null };
  });
  if (s.done) {
    status = 'done';
    break;
  }
  if (s.err) {
    status = `error: ${s.err}`;
    break;
  }
}
console.log('export status:', status, 'in', ((Date.now() - started) / 1000).toFixed(1), 's');
console.log(
  'export detail:',
  await page.evaluate(() => {
    const t = document.body.innerText;
    const m = t.match(/rendered with[^\n]*/);
    return m ? m[0] : t.slice(-300);
  }),
);
await page.screenshot({ path: `${OUT}/export-done.png` });

console.log('console errors:', errors.slice(0, 8));
await browser.close();
