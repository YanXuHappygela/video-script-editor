import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const DL = '/home/ubuntu/vellum/.shots/cropexp';
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
const client = await page.createCDPSession();
await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
// crop to 1:1 and confirm
await page.evaluate(() => [...document.querySelectorAll('.tool')].find((b) => b.textContent.trim() === 'Crop')?.click());
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => [...document.querySelectorAll('.aspect-btn')].find((b) => b.textContent.includes('1:1'))?.click());
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => [...document.querySelectorAll('.btn.primary, button')].find((b) => b.textContent.includes('Apply crop'))?.click());
await new Promise((r) => setTimeout(r, 400));
console.log('badge:', await page.$eval('.stage-badge', (e) => e.textContent.trim()));
// shorten the programme to a few seconds so the encode is quick
await page.evaluate(() => {
  const s = window.__vellum.getState();
  const n = s.doc.words.length;
  s.selectRange(18, n - 1);
  s.removeSelection();
});
await new Promise((r) => setTimeout(r, 600));
const prog = await page.evaluate(() => ({ duration: +window.__vellum.getState().program.duration.toFixed(2) }));
console.log('programme:', JSON.stringify(prog));
await page.click('.btn-export');
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => [...document.querySelectorAll('.btn.primary')].find((b) => b.textContent.includes('Export video'))?.click());
for (let i = 0; i < 180; i += 1) {
  await new Promise((r) => setTimeout(r, 1000));
  const done = await page.evaluate(() => /rendered with[^\n]*/.exec(document.body.innerText)?.[0] ?? null);
  if (done) { console.log(done); break; }
}
await new Promise((r) => setTimeout(r, 4000));
for (const f of fs.readdirSync(DL)) {
  const full = path.join(DL, f);
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height', '-show_entries', 'format=duration', '-of', 'compact', full]).toString().trim();
  console.log(f, '→', out.replace(/\n/g, ' '));
}
await browser.close();
