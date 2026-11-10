import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message.slice(0, 160)));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); });
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');

await page.evaluate(async () => {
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
    title: 'GMT20261106-195021_Recording_1600x720',
    media: { ...demo, src, width: 1600, height: 720, duration: 4254, fps: 25 },
    speakers: [{ id: 'speaker-1', name: 'Speaker 1', initial: 'S' }], paragraphs, scenes, words,
  });
});
await new Promise((r) => setTimeout(r, 2500));

// scroll to the middle of the document and drag across ~25 words
await page.evaluate(() => { document.querySelector('.doc-scroll, .pane-doc').scrollTop = 8000; });
await new Promise((r) => setTimeout(r, 500));
const boxes = await page.evaluate(() => {
  const spans = [...document.querySelectorAll('.doc-body .word')];
  const visible = spans.filter((s) => {
    const r = s.getBoundingClientRect();
    return r.top > 120 && r.bottom < 860 && r.left > 20;
  });
  const a = visible[3];
  const b = visible[28];
  const ra = a.getBoundingClientRect();
  const rb = b.getBoundingClientRect();
  return { ax: ra.x + 2, ay: ra.y + ra.height / 2, bx: rb.x + rb.width - 2, by: rb.y + rb.height / 2, visible: visible.length };
});
const t0 = Date.now();
await page.mouse.move(boxes.ax, boxes.ay);
await page.mouse.down();
await page.mouse.move(boxes.bx, boxes.by, { steps: 25 });
await page.mouse.up();
const elapsed = Date.now() - t0;
const after = await page.evaluate(() => ({
  selected: document.querySelectorAll('.word.is-selected').length,
  spans: document.querySelectorAll('.doc-body .word').length,
  heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576),
  selection: window.__vellum.getState().selection,
}));
console.log('drag of', boxes.visible, 'visible words took', elapsed, 'ms →', JSON.stringify(after));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/drag-real.png' });

// delete the selection and check the programme updates
await page.keyboard.press('Backspace');
await new Promise((r) => setTimeout(r, 700));
console.log('after delete:', JSON.stringify(await page.evaluate(() => {
  const s = window.__vellum.getState();
  return { deleted: Object.keys(s.deleted).length, segments: s.program.segments.length, duration: +s.program.duration.toFixed(1) };
})));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/drag-deleted.png' });
console.log('errors:', errs.slice(0, 3));
await browser.close();
