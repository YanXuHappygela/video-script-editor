import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const DL = '/home/ubuntu/vellum/.shots/tail2';
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
const client = await page.createCDPSession();
await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
page.on('console', (m) => { const t = m.text(); if (t.includes('[vellum]')) console.log('  ', t.slice(0, 120)); });
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');
// load the excerpt as an imported doc, with a synthetic transcript (no transcription needed)
const info = await page.evaluate(async () => {
  const st = window.__vellum.getState();
  const demo = st.doc.media;
  const blob = await (await fetch('/__tail.mp4')).blob();
  const src = URL.createObjectURL(blob);
  const words = []; const paragraphs = []; const scenes = [];
  for (let i = 0; i < 192; i += 1) {
    if (i % 48 === 0) { paragraphs.push({ id: `p${i / 48}`, speaker: 'speaker-1', sceneId: `sc${i / 48}` }); scenes.push({ id: `sc${i / 48}`, label: String.fromCharCode(65 + i / 48) }); }
    words.push({ id: `w${i}`, text: 'word', start: i * 0.93 + 0.4, end: i * 0.93 + 0.9, para: `p${Math.floor(i / 48)}` });
  }
  window.__vellum.getState().loadDoc({
    title: 'tail-test', media: { ...demo, src, width: 1600, height: 720, duration: 180, fps: 25 },
    speakers: [{ id: 'speaker-1', name: 'Speaker 1', initial: 'S' }], paragraphs, scenes, words,
  });
  return { words: words.length };
});
console.log('loaded', JSON.stringify(info));
await new Promise((r) => setTimeout(r, 1200));
// delete words 75..125 (roughly 40..80 s of the programme)
const prog = await page.evaluate(() => {
  const s = window.__vellum.getState();
  s.selectRange(75, 125);
  s.removeSelection();
  return null;
});
await new Promise((r) => setTimeout(r, 600));
const p = await page.evaluate(() => {
  const s = window.__vellum.getState();
  return { duration: +s.program.duration.toFixed(3), segments: s.program.segments.length, deleted: Object.keys(s.deleted).length };
});
console.log('programme:', JSON.stringify(p));
await page.click('.btn-export');
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => [...document.querySelectorAll('.btn.primary')].find((b) => b.textContent.includes('Export video'))?.click());
const started = Date.now();
for (let i = 0; i < 420; i += 1) {
  await new Promise((r) => setTimeout(r, 1000));
  const done = await page.evaluate(() => /rendered with[^\n]*/.exec(document.body.innerText)?.[0] ?? null);
  if (done) { console.log('render:', done, ((Date.now() - started) / 1000).toFixed(0) + 's'); break; }
}
await new Promise((r) => setTimeout(r, 5000));
const files = fs.readdirSync(DL).filter((f) => !f.endsWith('.crdownload'));
for (const f of files) {
  const full = path.join(DL, f);
  const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', full]).toString().trim());
  const streams = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,duration,nb_frames', '-of', 'csv=p=0', full]).toString().trim().replace(/\n/g, ' | ');
  console.log(`FILE ${f}: ${dur.toFixed(3)} s (programme ${p.duration}) → drift ${(dur - p.duration).toFixed(3)} | streams ${streams}`);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-sseof', '-1', '-i', full, '-frames:v', '1', '/home/ubuntu/vellum/.shots/tail-last-frame.png']);
}
await browser.close();
