import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1600, height: 950 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
page.on('console', (m) => {
  if (m.type() === 'error') errs.push(m.text().slice(0, 200));
});

const started = Date.now();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await page.click('.btn-upload');
await page.waitForSelector('.file-input');
const input = await page.$('.file-input');
await input.uploadFile('/home/ubuntu/vellum/public/media/demo.mp4');

let last = '';
let done = false;
for (let i = 0; i < 300; i += 1) {
  await new Promise((r) => setTimeout(r, 2000));
  const st = await page.evaluate(() => ({
    title: document.querySelector('.doc-name')?.textContent ?? '',
    label: document.querySelector('.dropzone-title')?.textContent ?? '',
    pct: document.querySelector('.progress-meta span:last-child')?.textContent ?? '',
    detail: document.querySelector('.progress-detail')?.textContent ?? '',
    error: document.querySelector('.dialog-error')?.textContent ?? '',
    words: document.querySelectorAll('.doc-body .word').length,
  }));
  const line = `${st.title} | ${st.label} ${st.pct} ${st.detail}`;
  if (line !== last) {
    console.log(`${Math.round((Date.now() - started) / 1000)}s`, line);
    last = line;
  }
  if (st.error) {
    console.log('IMPORT ERROR:', st.error);
    break;
  }
  if (st.title === 'demo' && st.words > 50) {
    console.log(`imported in ${Math.round((Date.now() - started) / 1000)}s with ${st.words} words`);
    done = true;
    break;
  }
}

if (done) {
  const meta = await page.$eval('.doc-meta', (el) => el.textContent.trim());
  console.log('doc meta:', meta);
  const first = await page.$$eval('.doc-body .word', (els) => els.slice(0, 14).map((e) => e.textContent).join(' '));
  console.log('transcript head:', first);

  // sync check: play and compare the highlighted word against the playhead
  await page.click('.play-btn');
  const samples = [];
  for (let i = 0; i < 6; i += 1) {
    await new Promise((r) => setTimeout(r, 2000));
    samples.push(
      await page.evaluate(() => ({
        t: document.querySelector('.readout .now')?.textContent ?? '',
        word: document.querySelector('.word.is-active')?.textContent ?? '',
        src: Number(document.querySelector('video')?.currentTime ?? 0).toFixed(2),
      })),
    );
  }
  console.log('samples:', JSON.stringify(samples));
  await page.screenshot({ path: '/home/ubuntu/vellum/.shots/imported.png' });
}
console.log('errors:', errs.slice(0, 6));
await browser.close();
