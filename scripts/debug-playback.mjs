import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await new Promise((r) => setTimeout(r, 500));
const info = await page.evaluate(() => {
  const s = window.__editor.getState();
  return { segs: s.program.segments.length, dur: s.program.duration, first: s.program.segments.slice(0, 3) };
});
console.log(JSON.stringify(info, null, 1).slice(0, 900));

// delete words 20..45 programmatically, then inspect segments
await page.evaluate(() => {
  const s = window.__editor.getState();
  s.selectRange(20, 45);
  s.removeSelection();
});
await new Promise((r) => setTimeout(r, 300));
const after = await page.evaluate(() => {
  const s = window.__editor.getState();
  return { segs: s.program.segments.map((x) => [x.start.toFixed(2), x.end.toFixed(2), x.compStart.toFixed(2)]), playhead: s.playhead };
});
console.log('segments:', JSON.stringify(after.segs));
console.log('playhead after edit:', after.playhead.toFixed(2));

await page.evaluate(() => window.__editor.getState().play());
const samples = [];
for (let i = 0; i < 8; i += 1) {
  await new Promise((r) => setTimeout(r, 1000));
  samples.push(await page.evaluate(() => {
    const s = window.__editor.getState();
    return [document.querySelector('video').currentTime.toFixed(2), s.playhead.toFixed(2)];
  }));
}
console.log('samples [src, comp]:', JSON.stringify(samples));
await browser.close();
