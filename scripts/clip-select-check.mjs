import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.clip');
const target = await page.evaluate(() => {
  const clips = [...document.querySelectorAll('.clip')];
  const visible = clips.find((c) => {
    const r = c.getBoundingClientRect();
    return r.left > 100 && r.left < window.innerWidth - 200 && r.width > 40;
  });
  if (!visible) return null;
  const r = visible.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
await page.mouse.click(target.x, target.y);
await new Promise((r) => setTimeout(r, 400));
console.log('selected clips:', await page.$$eval('.clip.selected', (e) => e.length), '| sceneSel:', await page.evaluate(() => window.__vellum.getState().sceneSel));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/clip-selected.png' });
await browser.close();
