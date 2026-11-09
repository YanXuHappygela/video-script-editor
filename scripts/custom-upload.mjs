import puppeteer from 'puppeteer-core';

const FILE = '/home/ubuntu/vellum/media/custom/custom-release.mp4';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1600, height: 950 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });

const t0 = Date.now();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/custom-before.png' });
console.log('before:', await page.$eval('.doc-meta', (el) => el.textContent.trim()));

await page.click('.btn-upload');
await page.waitForSelector('.file-input');
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/custom-dialog.png' });
await (await page.$('.file-input')).uploadFile(FILE);

const seen = new Set();
let imported = false;
for (let i = 0; i < 150; i += 1) {
  await new Promise((r) => setTimeout(r, 1500));
  const st = await page.evaluate(() => ({
    err: document.querySelector('.dialog-error')?.textContent ?? '',
    label: document.querySelector('.dropzone-title')?.textContent ?? '',
    pct: document.querySelector('.progress-meta span:last-child')?.textContent ?? '',
    detail: document.querySelector('.progress-detail')?.textContent ?? '',
    title: document.querySelector('.doc-name')?.textContent ?? '',
    words: document.querySelectorAll('.doc-body .word').length,
  }));
  const stage = `${st.label} ${st.pct} ${st.detail}`.trim();
  if (stage && !seen.has(st.label)) {
    seen.add(st.label);
    console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s stage: ${stage}`);
  }
  if (st.err) { console.log('IMPORT ERROR:', st.err); break; }
  if (st.title === 'custom-release' && st.words > 15) {
    console.log(`import finished in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    imported = true;
    break;
  }
}

if (imported) {
  const info = await page.evaluate(() => {
    const st = window.__vellum.getState();
    return {
      meta: document.querySelector('.doc-meta')?.textContent.trim(),
      text: st.doc.words.map((w) => w.text).join(' '),
      words: st.doc.words.length,
      paras: st.doc.paragraphs.length,
      scenes: st.doc.scenes.map((s) => s.label).join(''),
      media: `${st.doc.media.width}x${st.doc.media.height}`,
      sprite: `${st.doc.media.spriteFrames} frames @ ${st.doc.media.spriteFps?.toFixed(2)} fps`,
      runtime: st.program.duration.toFixed(1),
      firstStart: st.doc.words[0].start.toFixed(2),
      lastEnd: st.doc.words[st.doc.words.length - 1].end.toFixed(2),
      fillers: st.fillers.size,
    };
  });
  console.log('doc:', info.meta);
  console.log('media:', info.media, '| sprite:', info.sprite, '| scenes:', info.scenes, '| paragraphs:', info.paras);
  console.log('words:', info.words, '| first word @', info.firstStart, '| last end', info.lastEnd, '| fillers:', info.fillers);
  console.log('transcript:', info.text);

  // playback sync: highlighted word at a few composition times
  for (const t of [2, 5, 8, 11]) {
    const r = await page.evaluate((time) => {
      const st = window.__vellum.getState();
      st.seek(time);
      return new Promise((resolve) => setTimeout(() => {
        const s = window.__vellum.getState();
        const w = s.doc.words.find((x) => x.id === s.activeWord);
        resolve({ word: w?.text ?? null, src: w?.start ?? null, video: document.querySelector('video').currentTime });
      }, 200));
    }, t);
    console.log(`  t=${t}s → highlight "${r.word}" (source ${r.src?.toFixed(2)}s, video at ${r.video.toFixed(2)}s)`);
  }

  await page.screenshot({ path: '/home/ubuntu/vellum/.shots/custom-after.png' });
  // sanity: the imported doc is editable
  const cut = await page.evaluate(() => {
    const st = window.__vellum.getState();
    st.selectRange(4, 12);
    st.removeSelection();
    const s2 = window.__vellum.getState();
    return { runtime: s2.program.duration.toFixed(1), segs: s2.program.segments.length, meta: document.querySelector('.doc-meta')?.textContent.trim() };
  });
  console.log('after cutting words 4-12:', JSON.stringify(cut));
  await page.screenshot({ path: '/home/ubuntu/vellum/.shots/custom-cut.png' });
}

console.log('errors:', errs.slice(0, 5));
await browser.close();
