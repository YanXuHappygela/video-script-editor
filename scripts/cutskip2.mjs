import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 120)));
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');

// delete words 5..18 through the store selection API
const del = await page.evaluate(() => {
  const s = window.__vellum.getState();
  const ids = s.doc.words.slice(5, 19).map((w) => w.id);
  s.select({ wordId: ids[0], offset: 0 }, { wordId: ids[ids.length - 1], offset: 0 });
  return ids.length;
});
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => window.__vellum.getState().removeSelection());
await new Promise((r) => setTimeout(r, 500));
const info = await page.evaluate(() => {
  const s = window.__vellum.getState();
  return { deleted: Object.keys(s.deleted).length, segments: s.program.segments.length, duration: +s.program.duration.toFixed(2) };
});
console.log('delete request', del, '→', JSON.stringify(info));

const res = await page.evaluate(async () => {
  const s = window.__vellum.getState();
  s.seek(0);
  await new Promise((r) => setTimeout(r, 500));
  const v = document.querySelector('video');
  const t0 = { src: v.currentTime, comp: window.__vellum.getState().playhead };
  window.__vellum.getState().play();
  await new Promise((r) => setTimeout(r, 9000));
  const t1 = { src: v.currentTime, comp: window.__vellum.getState().playhead };
  window.__vellum.getState().pause();
  return { t0, t1 };
});
const srcDelta = res.t1.src - res.t0.src;
const compDelta = res.t1.comp - res.t0.comp;
console.log('source +', srcDelta.toFixed(2), 's | composition +', compDelta.toFixed(2), 's | skipped', (srcDelta - compDelta).toFixed(2), 's');
await browser.close();
