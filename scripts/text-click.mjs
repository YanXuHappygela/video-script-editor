import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--js-flags=--expose-gc'],
  defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message.slice(0, 200)));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });

await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');

const built = await page.evaluate(async () => {
  const st = window.__vellum.getState();
  const demo = st.doc.media;
  const res = await fetch('/zoom-test.mp4');
  const blob = await res.blob();
  const src = URL.createObjectURL(blob);
  const duration = 4254.528;
  const perSec = 3;
  const total = Math.floor(duration * perSec);
  const words = [];
  const paragraphs = [];
  const scenes = [];
  const vocab = 'the memory hierarchy thread warp is a of that and so we can see how this works when you look at the hardware side programming model kernel launch block grid shared load store'.split(' ');
  let seed = 11;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const perPara = 60;
  for (let i = 0; i < total; i += 1) {
    if (i % perPara === 0) {
      const pid = `p${i / perPara}`;
      paragraphs.push({ id: pid, speaker: 'speaker-1', sceneId: `sc${Math.floor(i / (perPara * 20))}` });
      if (i % (perPara * 20) === 0) scenes.push({ id: `sc${scenes.length}`, label: String.fromCharCode(65 + scenes.length) });
    }
    const start = i / perSec;
    words.push({
      id: `w${i}`,
      text: vocab[Math.floor(rand() * vocab.length)],
      start: +start.toFixed(2),
      end: +(start + 0.28).toFixed(2),
      para: `p${Math.floor(i / perPara)}`,
    });
  }
  const doc = {
    title: 'GMT20261106-195021_Recording_1600x720',
    media: { ...demo, src, width: 1600, height: 720, duration, fps: 25 },
    speakers: [{ id: 'speaker-1', name: 'Speaker 1', initial: 'S' }],
    paragraphs, scenes, words,
  };
  const t0 = performance.now();
  window.__vellum.getState().loadDoc(doc);
  return { words: words.length, loadMs: Math.round(performance.now() - t0) };
});
console.log('doc:', JSON.stringify(built));
await new Promise((r) => setTimeout(r, 2500));

const before = await page.evaluate(() => ({
  spans: document.querySelectorAll('.doc-body .word').length,
  heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576),
}));
console.log('before click:', JSON.stringify(before));

// instrument long tasks
await page.evaluate(() => {
  window.__long = [];
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) window.__long.push(Math.round(e.duration));
  }).observe({ entryTypes: ['longtask'] });
});

// click a word deep in the document
const clickTime = await page.evaluate(async () => {
  const spans = document.querySelectorAll('.doc-body .word');
  const target = spans[Math.floor(spans.length * 0.6)];
  const t0 = performance.now();
  target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, isPrimary: true }));
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return Math.round(performance.now() - t0);
});
console.log('click → paint:', clickTime, 'ms');
await new Promise((r) => setTimeout(r, 800));
console.log('long tasks after click:', await page.evaluate(() => window.__long.slice(0, 6)));

// drag across 15 words
const drag = await page.evaluate(async () => {
  const spans = document.querySelectorAll('.doc-body .word');
  const a = spans[Math.floor(spans.length * 0.6)];
  const t0 = performance.now();
  a.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, isPrimary: true }));
  for (let k = 1; k <= 15; k += 1) {
    const el = spans[Math.floor(spans.length * 0.6) + k];
    el?.dispatchEvent(new PointerEvent('pointerenter', { bubbles: true }));
  }
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return {
    ms: Math.round(performance.now() - t0),
    selected: document.querySelectorAll('.word.is-selected').length,
    long: window.__long.slice(-4),
    heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576),
  };
});
console.log('drag:', JSON.stringify(drag));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/zoom-click.png' });
console.log('errors:', errs.slice(0, 4));
await browser.close();
