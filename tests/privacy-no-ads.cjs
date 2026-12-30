// Run with Playwright. Intercept every request before it can leave the browser.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '../frontend');
const origin = 'https://www.wavernrs.com';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    for (const width of [390, 1520]) {
      const page = await browser.newPage({ viewport: { width, height: 800 }, serviceWorkers: 'block' });
      const ads = [];
      await page.addInitScript(() => localStorage.setItem('wv_adsterra', 'on'));
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (/googlesyndication|doubleclick|site-banner\.js|banner-policy|home-banner|bauval\.org|ads\.wavernrs/.test(url.href)) ads.push(url.hostname + url.pathname);
        const file = path.resolve(root, '.' + url.pathname.replace(/^\/privacy\/?$/, '/privacy.html'));
        if (url.origin === origin && file.startsWith(root + '/') && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file });
        return route.fulfill({ json: {} });
      });
      for (const suffix of ['/privacy', '/privacy.html?banner-check=1', '/privacy/']) {
        await page.goto(origin + suffix, { waitUntil: 'networkidle' });
        await page.waitForSelector('.pv h1', { timeout: 4000 });
        assert.deepEqual(ads, []);
        assert.equal(await page.locator('.hm-banner').count(), 0);
      }
      console.log('PASS', width, 'Privacy with ads allowed, no ad requests');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
