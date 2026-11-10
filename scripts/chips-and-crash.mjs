import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1500, height: 900 },
});
const page = await browser.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle2' });
await page.waitForSelector('.chip');
const first = await page.evaluate(() => document.querySelectorAll('.chip').length);
await page.evaluate(() => {
  const el = document.querySelector('.tl-scroll');
  el.scrollLeft = el.scrollWidth * 0.45;
});
await new Promise((r) => setTimeout(r, 600));
const scrolled = await page.evaluate(() => {
  const chips = [...document.querySelectorAll('.chip')];
  const lefts = chips.map((c) => parseFloat(c.style.left)).filter((n) => Number.isFinite(n));
  return { count: chips.length, minLeft: Math.min(...lefts), maxLeft: Math.max(...lefts), scroll: document.querySelector('.tl-scroll').scrollLeft };
});
console.log('chips at start:', first, '| after scroll:', JSON.stringify(scrolled));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/chips-scrolled.png' });

// force a render error and check the recovery card
await page.evaluate(() => {
  const st = window.__vellum.getState();
  window.__vellum.setState({ doc: { ...st.doc, paragraphs: null } });
});
await new Promise((r) => setTimeout(r, 800));
const crash = await page.evaluate(() => ({
  card: !!document.querySelector('.crash-card'),
  title: document.querySelector('.crash-title')?.textContent ?? '',
  detail: (document.querySelector('.crash-detail')?.textContent ?? '').slice(0, 90),
}));
console.log('crash card:', JSON.stringify(crash));
await page.screenshot({ path: '/home/ubuntu/vellum/.shots/crash-card.png' });
await browser.close();
