import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const demo = JSON.parse(fs.readFileSync('/home/ubuntu/vellum/src/data/demo.json', 'utf8'));
const norm = (t) => t.toLowerCase().replace(/[^a-z0-9']/g, '');

// exact ground truth: the first word of each demo paragraph sits at the paragraph's
// concatenation start (+60 ms), which build_media.py knows precisely
const demoParagraphs = demo.paragraphs.map((p) => {
  const words = demo.words.filter((w) => w.para === p.id);
  return { text: norm(words[0].text), start: words[0].start, words };
});

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1600, height: 950 },
});
const page = await browser.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await page.click('.btn-upload');
await page.waitForSelector('.file-input');
await (await page.$('.file-input')).uploadFile('/home/ubuntu/vellum/public/media/demo.mp4');

let ready = false;
for (let i = 0; i < 180; i += 1) {
  await new Promise((r) => setTimeout(r, 2000));
  const err = await page.evaluate(() => document.querySelector('.dialog-error')?.textContent ?? '');
  if (err) { console.log('ERROR:', err); break; }
  ready = await page.evaluate(() => {
    const st = window.__vellum?.getState();
    return !!st && st.doc.title === 'demo' && st.doc.words.length > 50;
  });
  if (ready) break;
}
if (!ready) { console.log('import did not finish'); await browser.close(); process.exit(1); }

const info = await page.evaluate(() => {
  const st = window.__vellum.getState();
  return {
    words: st.doc.words.map((w) => ({ t: w.text, s: w.start, e: w.end, p: w.para })),
    paras: st.doc.paragraphs.map((p) => p.id),
    scenes: st.doc.scenes.length,
    duration: st.program.duration,
    media: { w: st.doc.media.width, h: st.doc.media.height },
  };
});
console.log(`imported: ${info.words.length} words, ${info.paras.length} paragraphs, ${info.scenes} scenes, ${info.duration.toFixed(1)}s, ${info.media.w}x${info.media.h}`);

console.log('paragraph onsets (whisper vs exact concatenation):');
for (const id of info.paras) {
  const first = info.words.find((w) => w.p === id);
  const truth = demoParagraphs.find((p) => p.text === norm(first.t));
  if (!truth) {
    console.log(`  "${first.t}" @${first.s.toFixed(2)}s — no exact match in the script`);
    continue;
  }
  console.log(
    `  "${first.t}" @${first.s.toFixed(2)}s vs ${truth.start.toFixed(2)}s → Δ ${(first.s - truth.start).toFixed(2)}s`,
  );
}

// signed drift across the whole transcript
let cursor = 0;
const deltas = [];
for (const w of info.words) {
  const key = norm(w.t);
  if (!key) continue;
  for (let look = cursor; look < Math.min(cursor + 4, demo.words.length); look += 1) {
    if (norm(demo.words[look].text) === key) {
      deltas.push(w.s - demo.words[look].start);
      cursor = look + 1;
      break;
    }
  }
}
const mean = deltas.reduce((a, b) => a + b, 0) / deltas.length;
console.log(`word drift: mean ${mean.toFixed(3)}s over ${deltas.length} matched words (synthetic demo timings drift within paragraphs)`);

await page.screenshot({ path: '/home/ubuntu/vellum/.shots/imported.png' });
await browser.close();
