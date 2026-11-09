import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text().slice(0, 400)}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('requestfailed', (r) => logs.push(`[reqfail] ${r.url()} ${r.failure()?.errorText}`));

await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.word');

await page.evaluate(() => {
  const s = window.__store;
  return Boolean(s);
});

// call the exported module directly to see the raw ffmpeg error
const result = await page.evaluate(async () => {
  try {
    const mod = await import('/node_modules/@ffmpeg/ffmpeg/dist/esm/index.js');
    const ff = new mod.FFmpeg();
    ff.on('log', ({ message }) => console.log('FFLOG', message));
    await ff.load({
      coreURL: `${location.origin}/ffmpeg/ffmpeg-core.js`,
      wasmURL: `${location.origin}/ffmpeg/ffmpeg-core.wasm`,
    });
    return 'loaded ok';
  } catch (e) {
    return `error: ${e && e.message}`;
  }
});
console.log('RESULT:', result);
console.log(logs.slice(-25).join('\n'));
await browser.close();
