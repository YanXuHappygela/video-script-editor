import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1500, height: 950 },
});
const page = await browser.newPage();
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text().slice(0, 300)}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));

await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');

// remove some words so the export has real cuts
const words = await page.$$('.doc-body .word');
const a = await words[4].boundingBox();
const b = await words[7].boundingBox();
await page.mouse.move(a.x + 2, a.y + a.height / 2);
await page.mouse.down();
await page.mouse.move(b.x + b.width - 2, b.y + b.height / 2, { steps: 6 });
await page.mouse.up();
await page.keyboard.press('Backspace');
await new Promise((r) => setTimeout(r, 300));

await page.click('.btn-export');
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('.btn.primary')]
    .find((b) => b.textContent.includes('Export video'))
    ?.click();
});

const started = Date.now();
let done = null;
for (let i = 0; i < 300; i += 1) {
  await new Promise((r) => setTimeout(r, 1000));
  const state = await page.evaluate(() => {
    const text = document.body.innerText;
    return {
      done: /rendered with[^\n]*/.exec(text)?.[0] ?? null,
      err: document.querySelector('.dialog [style*="fdf4f2"]')?.textContent ?? null,
      log: [...document.querySelectorAll('.log')].map((n) => n.textContent).join('\n'),
      progress: document.querySelector('.progress > div')?.style.width ?? null,
    };
  });
  if (state.done) {
    done = state.done;
    console.log('OK', done, 'in', ((Date.now() - started) / 1000).toFixed(1), 's');
    console.log('LOG TAIL:\n' + state.log.split('\n').slice(-18).join('\n'));
    break;
  }
  if (state.err) {
    console.log('ERROR', state.err.slice(0, 400));
    console.log('LOG TAIL:\n' + state.log.split('\n').slice(-25).join('\n'));
    break;
  }
  if (i % 15 === 0) console.log('progress', state.progress, ((Date.now() - started) / 1000).toFixed(0) + 's');
}
if (!done) console.log('no completion within timeout');
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/export-final.png' });
console.log('console:', logs.filter((l) => l.includes('error')).slice(0, 5));
await browser.close();
