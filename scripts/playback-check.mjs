import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
await new Promise((r) => setTimeout(r, 600));

// delete a whole sentence in the middle ("Mostly is that, ... this field.")
const indices = await page.evaluate(() => {
  const els = [...document.querySelectorAll('.doc-body .word')];
  const start = els.findIndex((e) => e.textContent.trim() === 'Mostly');
  const end = els.findIndex((e, i) => i > start && e.textContent.trim() === 'field.');
  return [start, end];
});
const words = await page.$$('.doc-body .word');
const a = await words[indices[0]].boundingBox();
const b = await words[indices[1]].boundingBox();
await page.mouse.move(a.x + 2, a.y + a.height / 2);
await page.mouse.down();
await page.mouse.move(b.x + b.width - 2, b.y + b.height / 2, { steps: 10 });
await page.mouse.up();
const selected = await page.$$eval('.word.is-selected', (els) => els.length);
await page.keyboard.press('Backspace');
await new Promise((r) => setTimeout(r, 400));
const meta = await page.$eval('.doc-meta', (el) => el.textContent.trim());

// play across the cut from the very start
await page.evaluate(() => window.__vellum.getState().seek(0));
await new Promise((r) => setTimeout(r, 500));
await page.click('.play-btn');
await new Promise((r) => setTimeout(r, 400));
const t0 = await page.evaluate(() => {
  const v = document.querySelector('video');
  return { src: v.currentTime, comp: document.querySelector('.readout .now').textContent };
});
await new Promise((r) => setTimeout(r, 12000));
const t1 = await page.evaluate(() => {
  const v = document.querySelector('video');
  return { src: v.currentTime, comp: document.querySelector('.readout .now').textContent };
});
await page.click('.play-btn');

const toSec = (s) => {
  const [m, rest] = s.split(':');
  return Number(m) * 60 + Number(rest);
};
const srcDelta = t1.src - t0.src;
const compDelta = toSec(t1.comp) - toSec(t0.comp);
console.log('selected words removed:', selected);
console.log('meta:', meta);
console.log('source advanced', srcDelta.toFixed(2), 's; composition advanced', compDelta.toFixed(2), 's');
console.log('cut is being skipped:', srcDelta > compDelta + 0.5);
console.log('errors:', errors);
await browser.close();
