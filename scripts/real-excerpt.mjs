import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message.slice(0, 160)));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); });
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
const started = Date.now();
await page.click('.btn-upload');
await page.waitForSelector('.file-input');
await (await page.$('.file-input')).uploadFile('/home/ubuntu/vellum/media/custom/zoom-90s.mp4');
for (let i = 0; i < 120; i += 1) {
  await new Promise((r) => setTimeout(r, 1000));
  const st = await page.evaluate(() => {
    const s = window.__vellum.getState();
    return { title: s.doc.title, words: s.doc.words.length, busy: !!document.querySelector('.progress'), paras: s.doc.paragraphs.length };
  });
  if (!st.busy && st.title === 'zoom-90s' && st.words > 0) { console.log('imported:', JSON.stringify(st), 'in', ((Date.now() - started) / 1000).toFixed(0), 's'); break; }
}
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/real-import.png' });

// click a word, then drag across a sentence and delete it
const boxes = await page.evaluate(() => {
  const spans = [...document.querySelectorAll('.doc-body .word')].filter((s) => {
    const r = s.getBoundingClientRect();
    return r.top > 150 && r.bottom < 800;
  });
  const a = spans[2], b = spans[12];
  const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
  return { ax: ra.x + 2, ay: ra.y + ra.height / 2, bx: rb.x + rb.width - 2, by: rb.y + rb.height / 2 };
});
const t0 = Date.now();
await page.mouse.move(boxes.ax, boxes.ay);
await page.mouse.down();
await page.mouse.move(boxes.bx, boxes.by, { steps: 12 });
await page.mouse.up();
console.log('drag took', Date.now() - t0, 'ms, selected:', await page.$$eval('.word.is-selected', (e) => e.length));
await page.keyboard.press('Backspace');
await new Promise((r) => setTimeout(r, 600));
console.log('after delete:', await page.$eval('.doc-meta', (e) => e.textContent.replace(/\s+/g, ' ').trim()));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/real-deleted.png' });
console.log('errors:', errs.slice(0, 3));
await browser.close();
