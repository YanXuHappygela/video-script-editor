import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 120)));
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
const st0 = await page.evaluate(() => {
  const s = window.__vellum.getState();
  return { segments: s.program.segments.length, duration: +s.program.duration.toFixed(1) };
});
console.log('fresh:', JSON.stringify(st0));

// click the first clip
const box = await page.evaluate(() => {
  const clip = document.querySelector('.clip');
  if (!clip) return null;
  const r = clip.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width };
});
console.log('clip box:', JSON.stringify(box));
if (box) {
  await page.mouse.click(box.x, box.y);
  await new Promise((r) => setTimeout(r, 300));
}
console.log('sceneSel after click:', await page.evaluate(() => window.__vellum.getState().sceneSel));

// delete words in the middle of paragraph 1 and inspect segments
await page.evaluate(() => {
  const s = window.__vellum.getState();
  const ids = s.doc.words.slice(6, 16).map((w) => w.id);
  s.select({ wordId: ids[0], offset: 0 }, { wordId: ids[ids.length - 1], offset: 0 });
});
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => window.__vellum.getState().removeSelection());
await new Promise((r) => setTimeout(r, 400));
const st1 = await page.evaluate(() => {
  const s = window.__vellum.getState();
  return {
    deleted: Object.keys(s.deleted).length,
    segments: s.program.segments.length,
    duration: +s.program.duration.toFixed(2),
    firstSegments: s.program.segments.slice(0, 4).map((g) => [+g.start.toFixed(2), +g.end.toFixed(2), +g.compStart.toFixed(2)]),
  };
});
console.log('after delete:', JSON.stringify(st1));

// play across the cut and watch source vs composition
const sample = await page.evaluate(async () => {
  const s = window.__vellum.getState();
  s.seek(Math.max(0, s.program.segments[0].compEnd - 1.5));
  await new Promise((r) => setTimeout(r, 400));
  const v = document.querySelector('video');
  const before = { src: v.currentTime, comp: window.__vellum.getState().playhead };
  window.__vellum.getState().play();
  await new Promise((r) => setTimeout(r, 3500));
  const after = { src: v.currentTime, comp: window.__vellum.getState().playhead };
  window.__vellum.getState().pause();
  return { before, after };
});
console.log('playback sample:', JSON.stringify(sample));
await browser.close();
