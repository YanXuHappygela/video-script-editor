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
  const words = []; const paragraphs = []; const scenes = [{ id: 'sc0', label: 'A' }];
  for (let i = 0; i < total; i += 1) {
    if (i % 60 === 0) paragraphs.push({ id: `p${i / 60}`, speaker: 'speaker-1', sceneId: 'sc0' });
    words.push({ id: `w${i}`, text: vocab[i % vocab.length], start: +(i / 3).toFixed(2), end: +(i / 3 + 0.28).toFixed(2), para: `p${Math.floor(i / 60)}` });
  }
  window.__vellum.getState().loadDoc({
    title: 'zoom', media: { ...demo, src, width: 1600, height: 720, duration: 4254, fps: 25 },
    speakers: [{ id: 'speaker-1', name: 'Speaker 1', initial: 'S' }], paragraphs, scenes, words,
  });
  await new Promise((r) => setTimeout(r, 2000));

  const spans = document.querySelectorAll('.doc-body .word');
  // 1. plain class toggle + forced layout, no React
  let t = performance.now();
  spans[6000].classList.add('is-selected');
  void document.body.offsetHeight;
  const classToggle = performance.now() - t;

  // 2. same toggle but with content-visibility on paragraphs
  document.querySelectorAll('.para').forEach((p) => { p.style.contentVisibility = 'auto'; p.style.containIntrinsicSize = 'auto 140px'; });
  void document.body.offsetHeight;
  t = performance.now();
  spans[6002].classList.add('is-selected');
  void document.body.offsetHeight;
  const withCV = performance.now() - t;
  return { classToggle: Math.round(classToggle), withCV: Math.round(withCV), paras: document.querySelectorAll('.para').length };
});
console.log(JSON.stringify(out));
await browser.close();
