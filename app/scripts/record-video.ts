// Records the demo walkthrough with Playwright (user's Chrome, real rendering)
// and emits a timeline JSON of milestone timestamps for overlay/voiceover sync.
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';

const OUT_DIR = process.argv[2] ?? '/tmp/selene-video';
const BASE = 'http://localhost:5173';

interface Milestone {
  t: number;
  name: string;
}

async function main() {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: OUT_DIR, size: { width: 1280, height: 800 } },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const milestones: Milestone[] = [];
  const t0 = Date.now();
  const mark = (name: string) => {
    milestones.push({ t: (Date.now() - t0) / 1000, name });
    console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s  ${name}`);
  };

  await page.goto(`${BASE}/scan`, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Start guided scan', { timeout: 30000 });
  await page.waitForTimeout(2500);
  mark('scan-idle');

  await page.click('text=Start guided scan');
  mark('scan-start');

  // Setup phase: wait for the live view (LT OVARY label appears).
  await page.waitForSelector('text=LT OVARY', { timeout: 60000 });
  mark('scan-live');

  // Captured: the pill appears.
  await page.waitForSelector('text=captured', { timeout: 90000 });
  mark('scan-captured');
  await page.waitForTimeout(2500);

  await page.click('text=Save to my record');
  await page.waitForSelector('text=Saved to your', { timeout: 30000 });
  mark('scan-saved');
  await page.waitForTimeout(3500);

  // Trends: hero cyst chart.
  await page.click('nav >> text=Trends');
  await page.waitForSelector('text=Ovarian cysts', { timeout: 15000 });
  mark('trends-cysts');
  await page.waitForTimeout(9000);

  // Scroll to temperature chart.
  await page.evaluate(() => {
    const els = [...document.querySelectorAll('h3')];
    const t = els.find((e) => e.textContent?.includes('Ovulation'));
    t?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  await page.waitForTimeout(1200);
  mark('trends-temp');
  await page.waitForTimeout(6000);

  // Insights: alert card.
  await page.click('nav >> text=Insights');
  await page.waitForSelector('text=NEEDS ATTENTION', { timeout: 15000 });
  mark('insights');
  await page.waitForTimeout(7000);

  // Report: scroll through slowly.
  await page.click('nav >> text=Report');
  await page.waitForSelector('text=For your doctor', { timeout: 15000 });
  mark('report-top');
  await page.waitForTimeout(4000);
  await page.evaluate(() => {
    const s = document.querySelector('.screen');
    if (s) s.scrollTo({ top: s.scrollHeight * 0.45, behavior: 'smooth' });
  });
  await page.waitForTimeout(3500);
  mark('report-mid');
  await page.evaluate(() => {
    const s = document.querySelector('.screen');
    if (s) s.scrollTo({ top: s.scrollHeight, behavior: 'smooth' });
  });
  await page.waitForTimeout(3500);
  mark('report-bundle');
  await page.waitForTimeout(3000);

  // Close on Today.
  await page.click('nav >> text=Today');
  await page.waitForSelector('text=Good', { timeout: 15000 });
  mark('today-close');
  await page.waitForTimeout(4500);
  mark('end');

  await context.close();
  const video = await page.video();
  const path = video ? await video.path() : null;
  await browser.close();

  writeFileSync(`${OUT_DIR}/timeline.json`, JSON.stringify({ video: path, milestones }, null, 2));
  console.log('VIDEO:', path);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
