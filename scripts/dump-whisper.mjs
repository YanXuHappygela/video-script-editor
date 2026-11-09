import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await page.click('.btn-upload');
await page.waitForSelector('.file-input');
await (await page.$('.file-input')).uploadFile('/home/ubuntu/vellum/public/media/demo.mp4');
for (let i = 0; i < 180; i += 1) {
  await new Promise((r) => setTimeout(r, 2000));
  const done = await page.evaluate(() => {
    const st = window.__vellum?.getState();
    return !!st && st.doc.title === 'demo' && st.doc.words.length > 50;
  });
  if (done) break;
}
const words = await page.evaluate(() => window.__vellum.getState().doc.words.map((w) => ({ text: w.text, start: w.start, end: w.end })));
fs.writeFileSync('/tmp/whisper-demo.json', JSON.stringify(words, null, 1));
console.log('words:', words.length, 'first:', JSON.stringify(words.slice(0, 3)));
await browser.close();
