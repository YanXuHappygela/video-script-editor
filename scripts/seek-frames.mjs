import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await page.evaluate(async () => {
  const st0 = window.__vellum.getState();
  const demo = st0.doc.media;
  const res = await fetch('/zoom-test.mp4');
  const blob = await res.blob();
  const src = URL.createObjectURL(blob);
  const words = []; const paragraphs = []; const scenes = [{ id: 'sc0', label: 'A' }];
  for (let i = 0; i < 3000; i += 1) {
    if (i % 60 === 0) paragraphs.push({ id: `p${i / 60}`, speaker: 'speaker-1', sceneId: 'sc0' });
    words.push({ id: `w${i}`, text: 'word', start: i * 0.8, end: i * 0.8 + 0.3, para: `p${Math.floor(i / 60)}` });
  }
  window.__vellum.getState().loadDoc({
    title: 'seek test', media: { ...demo, src, width: 1600, height: 720, duration: 2400, fps: 25 },
    speakers: [{ id: 'speaker-1', name: 'Speaker 1', initial: 'S' }], paragraphs, scenes, words,
  });
});
await new Promise((r) => setTimeout(r, 1500));
for (const t of [120, 900, 1800, 2300]) {
  const timing = await page.evaluate(async (target) => {
    const v = document.querySelector('video');
    const t0 = performance.now();
    window.__vellum.getState().seek(target);
    await new Promise((resolve) => {
      if (Math.abs(v.currentTime - target) < 0.6 && v.readyState >= 2) resolve(undefined);
      else v.addEventListener('seeked', () => resolve(undefined), { once: true });
      setTimeout(() => resolve(undefined), 4000);
    });
    return { ms: Math.round(performance.now() - t0), at: +v.currentTime.toFixed(2), ready: v.readyState };
  }, t);
  console.log(`seek ${t}s →`, JSON.stringify(timing));
  await page.screenshot({ path: `/home/ubuntu/vellum/.shots/seek-${t}.png`, clip: { x: 780, y: 60, width: 660, height: 640 } });
}
console.log('errors:', errs.slice(0, 2));
await browser.close();
