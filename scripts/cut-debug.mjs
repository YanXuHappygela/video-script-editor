import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await new Promise((r) => setTimeout(r, 400));

const before = await page.evaluate(() => {
  const st = window.__vellum.getState();
  return { segs: st.program.segments.map((s) => [+s.start.toFixed(2), +s.end.toFixed(2), +s.compStart.toFixed(2)]), dur: +st.program.duration.toFixed(2) };
});
console.log('before:', JSON.stringify(before));

const after = await page.evaluate(() => {
  const st = window.__vellum.getState();
  st.selectRange(10, 35);
  st.removeSelection();
  const s2 = window.__vellum.getState();
  return {
    segs: s2.program.segments.map((s) => [+s.start.toFixed(2), +s.end.toFixed(2), +s.compStart.toFixed(2)]),
    dur: +s2.program.duration.toFixed(2),
    playhead: +s2.playhead.toFixed(2),
  };
});
console.log('after:', JSON.stringify(after));

await page.evaluate(() => window.__vellum.getState().play());
const samples = [];
for (let i = 0; i < 9; i += 1) {
  await new Promise((r) => setTimeout(r, 1000));
  samples.push(await page.evaluate(() => [
    +document.querySelector('video').currentTime.toFixed(2),
    +window.__vellum.getState().playhead.toFixed(2),
  ]));
}
console.log('samples [src, comp]:', JSON.stringify(samples));
await browser.close();
