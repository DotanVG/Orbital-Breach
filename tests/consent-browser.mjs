import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const origin = 'http://127.0.0.1:4173';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--disable-background-networking'],
});
try {
  for (const [width, height] of [[390,844], [844,390], [1440,900]]) {
    for (const choice of ['dismiss', 'decline', 'accept']) {
      const mobile = width < 1000;
      const context = await browser.newContext({
        viewport: { width, height }, isMobile: mobile, hasTouch: mobile,
        serviceWorkers: 'block',
      });
      const attempts = [];
      await context.routeWebSocket('**/*', socket => socket.close());
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        // Exercise the production GA branch without contacting the production host.
        if (url.href === origin + '/analytics.js') {
          const response = await route.fetch({ maxRedirects: 0 });
          const lang = width === 844 ? 'he' : 'en';
          return route.fulfill({ response, body: await response.text() +
            '\nObject.assign(window.dvConsentConfig, {hosts:[location.hostname], lang:"' + lang + '"});' });
        }
        if (/^\/(_vercel|_scripts)\//.test(url.pathname) ||
            /google-analytics|googletagmanager|vercel-scripts|vercel-insights/.test(url.hostname)) {
          attempts.push(url.pathname);
          return route.fulfill({ contentType: 'application/javascript', body: '' });
        }
        if (url.origin !== origin) return route.abort();
        return route.continue();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      assert.equal((await page.goto(origin)).status(), 200);
      await page.waitForTimeout(700);
      const before = attempts.length;
      const press = selector => mobile ? page.tap(selector) : page.click(selector);
      await page.locator('.dvc-bar').waitFor();
      const copy = await page.innerText('.dvc-bar');
      for (const provider of ['Google Analytics', 'Vercel Web Analytics', 'Vercel Speed Insights']) {
        assert.ok(copy.includes(provider));
      }
      assert.ok(copy.includes(width === 844 ? 'רק בהסכמתך' : 'Only if you accept'));
      if (choice !== 'dismiss') await press('[data-dvc=' + choice + ']');
      await press('#wc-btn');
      await press('#menu-name');
      await page.fill('#menu-name', 'Pilot');
      await page.click('#btn-play-solo', { trial: true });
      await page.waitForTimeout(1000);
      const state = await page.evaluate(() => window.dvConsent.get());
      console.log(width, height, choice, before, state, attempts);
      assert.equal(state, { dismiss: null, decline: 'denied', accept: 'granted' }[choice]);
      assert.equal(before, 0);
      const scripts = ['/_vercel/insights/script.js', '/_vercel/speed-insights/script.js', '/gtag/js'];
      assert.deepEqual(attempts.sort(), choice === 'accept' ? scripts : []);
      if (choice === 'accept') {
        for (const action of ['decline', 'accept']) {
          await press('[data-dv-consent-open]');
          await press('[data-dvc=' + action + ']');
          const enabled = action === 'accept';
          const gates = await page.evaluate(() => {
            const permits = queue => queue.find(([name]) => name === 'beforeSend')[1]({}) !== null;
            return [permits(window.vaq), permits(window.siq),
              window['ga-disable-' + window.dvConsentConfig.gaId] === false];
          });
          assert.deepEqual(gates, [enabled, enabled, enabled]);
          await page.waitForTimeout(500);
          assert.deepEqual(attempts.sort(), scripts);
          console.log(width, action, gates, 'no additional attempts');
        }
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}
