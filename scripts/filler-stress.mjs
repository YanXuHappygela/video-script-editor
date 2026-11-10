import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--js-flags=--expose-gc'],
  defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message.slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');

const build = await page.evaluate(() => {
  const st = window.__vellum.getState();
  const media = st.doc.media;
  const fillers = ['uh', 'um', 'like', 'so', 'right', 'actually', 'basically'];
  const content = 'memory hierarchy thread warp shared latency coalesced register tensor core matrix tile pipeline throughput bandwidth schedule kernel'.split(' ');
  const words = [];
  const paragraphs = [];
  const scenes = [];
  const totalWords = 13000;
  const perPara = 70;
  const wordDur = 0.4;
  let t = 0;
  let seed = 7;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let p = 0; p < Math.ceil(totalWords / perPara); p += 1) {
    const pid = `p${p}`;
    const sceneId = `sc${Math.floor(p / 12)}`;
    paragraphs.push({ id: pid, speaker: 'speaker-1', sceneId });
    if (p % 12 === 0) scenes.push({ id: sceneId, label: String.fromCharCode(65 + scenes.length) });
    for (let i = 0; i < perPara; i += 1) {
      const isFiller = rand() < 0.12;
      const text = isFiller ? fillers[Math.floor(rand() * fillers.length)] : content[Math.floor(rand() * content.length)];
      words.push({ id: `w${words.length}`, text, start: +t.toFixed(2), end: +(t + wordDur).toFixed(2), para: pid });
      t += wordDur + (rand() < 0.08 ? 1.2 : 0);
    }
  }
  const doc = {
    title: 'stress-47min', media,
    speakers: [{ id: 'speaker-1', name: 'Speaker 1', initial: 'S' }],
    paragraphs, scenes, words,
  };
  const t0 = performance.now();
  window.__vellum.getState().loadDoc(doc);
  return { words: words.length, duration: +t.toFixed(1), loadMs: Math.round(performance.now() - t0) };
});
console.log('synthetic doc:', JSON.stringify(build));
await new Promise((r) => setTimeout(r, 1500));

const before = await page.evaluate(() => {
  const st = window.__vellum.getState();
  return {
    fillers: st.fillers.size,
    segments: st.program.segments.length,
    scenes: st.program.scenes.length,
    chips: document.querySelectorAll('.chip').length,
    clips: document.querySelectorAll('.clip').length,
    heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576),
  };
});
console.log('before:', JSON.stringify(before));

const t0 = Date.now();
const label = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('Remove fillers'));
  if (!btn) return 'missing';
  const t = btn.textContent.trim();
  btn.click();
  return t;
});
console.log('button:', label);
console.log('clicked, waiting…');
await new Promise((r) => setTimeout(r, 4000));
let after = null;
try {
  after = await page.evaluate(() => {
    const st = window.__vellum.getState();
    return {
      deleted: Object.keys(st.deleted).length,
      segments: st.program.segments.length,
      scenes: st.program.scenes.length,
      chips: document.querySelectorAll('.chip').length,
      clips: document.querySelectorAll('.clip').length,
      cuts: document.querySelectorAll('.cut-mark').length,
      heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576),
      alive: !!document.querySelector('.word'),
    };
  });
} catch (e) {
  console.log('page did not answer:', String(e).slice(0, 120));
}
console.log('after', ((Date.now() - t0) / 1000).toFixed(1), 's:', JSON.stringify(after));

// play, then undo and redo while the big programme is live
await page.evaluate(() => window.__vellum.getState().play());
await new Promise((r) => setTimeout(r, 2500));
const playing = await page.evaluate(() => {
  const st = window.__vellum.getState();
  return { playing: st.playing, playhead: +st.playhead.toFixed(2), heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576) };
});
console.log('playing:', JSON.stringify(playing));
await page.evaluate(() => window.__vellum.getState().pause());
const t1 = Date.now();
await page.evaluate(() => { window.__vellum.getState().undo(); window.__vellum.getState().redo(); });
await new Promise((r) => setTimeout(r, 1200));
const undone = await page.evaluate(() => {
  const st = window.__vellum.getState();
  return { deleted: Object.keys(st.deleted).length, segments: st.program.segments.length, alive: !!document.querySelector('.word'), heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576) };
});
console.log('undo/redo in', Date.now() - t1, 'ms:', JSON.stringify(undone));
console.log('errors:', errs.slice(0, 4));
await browser.close();
