import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1600, height: 950 },
});
const page = await browser.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/demo-retimed.png' });
console.log('demo meta:', await page.$eval('.doc-meta', (el) => el.textContent.trim()));

await page.click('.btn-upload');
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/upload-dialog.png' });

await (await page.$('.file-input')).uploadFile('/home/ubuntu/vellum/public/media/demo.mp4');
for (let i = 0; i < 180; i += 1) {
  await new Promise((r) => setTimeout(r, 2000));
  const done = await page.evaluate(() => {
    const st = window.__vellum?.getState();
    return !!st && st.doc.title === 'demo' && st.doc.words.length > 50;
  });
  if (done) break;
}
const summary = await page.evaluate(async () => {
  const st = window.__vellum.getState();
  const res = await fetch(st.doc.media.src);
  const buf = await res.arrayBuffer();
  return {
    title: st.doc.title,
    words: st.doc.words.length,
    scenes: st.doc.scenes.length,
    paras: st.doc.paragraphs.length,
    runtime: st.program.duration.toFixed(1),
    srcBytes: buf.byteLength,
    firstWord: st.doc.words[0].text + ' @' + st.doc.words[0].start.toFixed(2),
    lastWord: st.doc.words[st.doc.words.length - 1].text + ' @' + st.doc.words[st.doc.words.length - 1].start.toFixed(2),
  };
});
console.log('import:', JSON.stringify(summary));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/imported.png' });
await browser.close();
