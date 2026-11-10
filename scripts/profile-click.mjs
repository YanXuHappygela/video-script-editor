import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
const out = await page.evaluate(async () => {
  const st0 = window.__vellum.getState();
  const demo = st0.doc.media;
  const res = await fetch('/zoom-test.mp4');
  const blob = await res.blob();
  const src = URL.createObjectURL(blob);
  const total = 12763;
  const vocab = 'the memory hierarchy thread warp is a of that and so we can see how this works when you look at the hardware side'.split(' ');
  const words = [];
  const paragraphs = [];
  const scenes = [{ id: 'sc0', label: 'A' }];
  for (let i = 0; i < total; i += 1) {
    if (i % 60 === 0) paragraphs.push({ id: `p${i / 60}`, speaker: 'speaker-1', sceneId: 'sc0' });
    words.push({ id: `w${i}`, text: vocab[i % vocab.length], start: +(i / 3).toFixed(2), end: +(i / 3 + 0.28).toFixed(2), para: `p${Math.floor(i / 60)}` });
  }
  window.__vellum.getState().loadDoc({
    title: 'zoom', media: { ...demo, src, width: 1600, height: 720, duration: 4254, fps: 25 },
    speakers: [{ id: 'speaker-1', name: 'Speaker 1', initial: 'S' }], paragraphs, scenes, words,
  });
  await new Promise((r) => setTimeout(r, 2000));

  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const t0 = performance.now();
  window.__vellum.getState().select(6000);
  const t1 = performance.now();
  await frame();
  const t2 = performance.now();
  // second click on an adjacent word, already warm
  const t3 = performance.now();
  window.__vellum.getState().select(6001);
  const t4 = performance.now();
  await frame();
  const t5 = performance.now();
  // pure store cost of a seek (wordAtComp over 12k words)
  const t6 = performance.now();
  window.__vellum.getState().seek(1200);
  const t7 = performance.now();
  await frame();
  const t8 = performance.now();
  return {
    selectSync: Math.round(t1 - t0), selectRender: Math.round(t2 - t1),
    select2Sync: Math.round(t4 - t3), select2Render: Math.round(t5 - t4),
    seekSync: Math.round(t7 - t6), seekRender: Math.round(t8 - t7),
    spans: document.querySelectorAll('.doc-body .word').length,
  };
});
console.log(JSON.stringify(out));
await browser.close();
