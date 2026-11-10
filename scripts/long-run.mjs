import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--js-flags=--expose-gc'],
  defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await page.click('.btn-upload');
await page.waitForSelector('.file-input');

const t0 = Date.now();
const stamp = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(6);
await (await page.$('.file-input')).uploadFile('/home/ubuntu/vellum/media/custom/five-min.mp4');

let last = '';
const started = Date.now();
while (Date.now() - started < 110000) {
  const pollStart = Date.now();
  let st = null;
  try {
    st = await page.evaluate(() => ({
      label: document.querySelector('.dropzone-title')?.textContent ?? '',
      pct: document.querySelector('.progress-meta span:last-child')?.textContent ?? '',
      detail: document.querySelector('.progress-detail')?.textContent ?? '',
      err: document.querySelector('.dialog-error')?.textContent ?? '',
      heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576),
      title: document.querySelector('.doc-name')?.textContent ?? '',
    }));
  } catch (e) {
    console.log(`${stamp()} poll failed: ${String(e).slice(0, 80)}`);
    await new Promise((r) => setTimeout(r, 2000));
    continue;
  }
  const lag = Date.now() - pollStart;
  const line = `${st.label} | ${st.pct} | ${st.detail} | heap ${st.heap}MB | poll ${lag}ms`;
  if (line !== last) {
    console.log(`${stamp()} ${line}`);
    last = line;
  }
  if (st.err) { console.log('ERROR:', st.err); break; }
  if (st.title === 'five-min') { console.log(`${stamp()} import finished`); break; }
  await new Promise((r) => setTimeout(r, 1000));
}
console.log('errors:', errs.slice(0, 3));
await browser.close();
