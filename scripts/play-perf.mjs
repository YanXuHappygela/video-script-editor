import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 120)));
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
const res = await page.evaluate(async () => {
  const st0 = window.__vellum.getState();
  const demo = st0.doc.media;
  const blob = await (await fetch('/zoom-test.mp4')).blob();
  const src = URL.createObjectURL(blob);
  const words = []; const paragraphs = []; const scenes = [{ id: 'sc0', label: 'A' }];
  for (let i = 0; i < 12000; i += 1) {
    if (i % 60 === 0) paragraphs.push({ id: `p${i / 60}`, speaker: 'speaker-1', sceneId: 'sc0' });
    words.push({ id: `w${i}`, text: 'word', start: i * 0.35, end: i * 0.35 + 0.3, para: `p${Math.floor(i / 60)}` });
  }
  window.__vellum.getState().loadDoc({
    title: 'perf', media: { ...demo, src, width: 1600, height: 720, duration: 4200, fps: 25 },
    speakers: [{ id: 'speaker-1', name: 'Speaker 1', initial: 'S' }], paragraphs, scenes, words,
  });
  await new Promise((r) => setTimeout(r, 1500));
  window.__long = [];
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] });

  const heap0 = Math.round(performance.memory.usedJSHeapSize / 1048576);
  let frames = 0;
  const tick = () => { frames += 1; if (window.__vellum.getState().playing) requestAnimationFrame(tick); };
  window.__vellum.getState().play();
  requestAnimationFrame(tick);
  await new Promise((r) => setTimeout(r, 8000));
  window.__vellum.getState().pause();
  await new Promise((r) => setTimeout(r, 500));
  const heap1 = Math.round(performance.memory.usedJSHeapSize / 1048576);
  return {
    frames, fps: Math.round(frames / 8),
    longTasks: window.__long.slice(0, 8),
    heap0, heap1,
    playhead: +window.__vellum.getState().playhead.toFixed(1),
    active: window.__vellum.getState().activeWord,
  };
});
console.log(JSON.stringify(res));
await browser.close();
