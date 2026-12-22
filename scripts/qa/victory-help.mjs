// Headless check for DOT-175 (victory dance in every winning pose + results layout)
// and DOT-176 (small "?" Instructions icon). Dev-server only: the test hook below is
// added to the Playwright response, never to client source or the production build.
// Usage: npm run test:victory-help [-- --out <folder>]  (saves PNGs and a JSON report)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { createServer } = await import(pathToFileURL(require.resolve('vite', { paths: [resolve(root, 'client')] })));
const { values } = parseArgs({ options: { out: { type: 'string' } } });
const out = values.out ? resolve(values.out) : null;
if (out) await mkdir(out, { recursive: true });

// Desktop, laptop, phone portrait (two sizes) and phone landscape.
const viewports = [[1920, 1080], [1366, 768], [390, 844], [360, 640], [844, 390]];
const winningPoses = [['breach', 'BREACH'], ['floating', 'FLOATING'], ['held', 'GRABBING'], ['aiming', 'AIMING']];
const rows = [];
let vite;
let browser;

const frames = page => page.evaluate(() => window.__qaApp.sceneMgr.getRenderer().info.render.frame);

async function waitForFrames(page, count = 2, timeout = 20000) {
  const start = await frames(page);
  await page.waitForFunction(([start, count]) => window.__qaApp.sceneMgr.getRenderer().info.render.frame >= start + count,
    [start, count], { polling: 'raf', timeout });
}

async function startSolo(page, timeout = 20000) {
  await page.evaluate(() => {
    const app = window.__qaApp;
    app.input.lockPointer = () => {};
    app.startSoloMatch({ name: 'DUET', teamSize: 1, noBots: true }, true);
    app.round.tick(100); // skip the countdown through the real round state machine
    app.round.getRoundTimeRemaining = () => 118;
    app.player.update = () => {}; // hold the pilot still; HUD and render loop keep running
    app.input.exitPointerLock();
  });
  await page.waitForFunction(() => document.querySelector('#hud-round-timer')?.textContent === '01:58', null, { timeout });
  await waitForFrames(page, 2, timeout);
}

/** The ? icon: size, label, and no overlap with the timer, scores or other top controls. */
async function checkHelpIcon(page) {
  return page.evaluate(() => {
    const help = document.querySelector('#hud-help-toggle');
    const box = help.getBoundingClientRect();
    const failures = [];
    if (box.width < 40 || box.height < 40 || box.width > 56 || box.height > 56) failures.push(`icon size ${box.width}x${box.height}`);
    if (help.textContent.trim() !== '?') failures.push(`icon text "${help.textContent.trim()}"`);
    if (help.getAttribute('aria-label') !== 'Instructions' || !help.title) failures.push('missing accessible label/tooltip');
    if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) failures.push('icon outside viewport');
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    if (!help.contains(hit)) failures.push('icon centre is covered');
    const style = getComputedStyle(help);
    if (style.borderTopColor === 'rgba(0, 0, 0, 0)') failures.push('icon has no team-colored border');
    for (const el of document.querySelectorAll('#hud-round-timer, .ob-score-pill, .ob-session-launcher, #hud-score-wrap')) {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (!r.width || !r.height || s.visibility === 'hidden' || s.display === 'none') continue;
      if (box.left < r.right && box.right > r.left && box.top < r.bottom && box.bottom > r.top) failures.push(`icon overlaps ${el.id || el.className}`);
    }
    return { failures, box: { x: box.x, y: box.y, width: box.width, height: box.height }, color: style.color };
  });
}

async function sampleDance(page) {
  return page.evaluate(() => {
    const stage = window.__qaApp.victoryPresentation;
    const mesh = stage.avatar.getMesh();
    const arm = mesh.getObjectByName('UpperArmR');
    const hand = mesh.getObjectByName('PalmL');
    return {
      arm: arm.quaternion.toArray(),
      hand: hand.getWorldPosition(hand.position.clone()).toArray(),
      origin: stage.origin.toArray(),
      phase: stage.phase,
      sourcePhase: window.__qaApp.player.phase,
    };
  });
}

/** Screen box of the dancer versus the results panel. */
async function dancerArea(page) {
  return page.evaluate(() => {
    const stage = window.__qaApp.victoryPresentation;
    const mesh = stage.avatar.getMesh();
    mesh.updateWorldMatrix(true, true);
    let bounds;
    mesh.traverseVisible(object => {
      if (!object.isMesh) return;
      if (object.isSkinnedMesh) object.computeBoundingBox(); else object.geometry.computeBoundingBox();
      const box = (object.isSkinnedMesh ? object.boundingBox : object.geometry.boundingBox).clone().applyMatrix4(object.matrixWorld);
      if (bounds) bounds.union(box); else bounds = box;
    });
    const points = [];
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
      const p = mesh.position.clone().set(x, y, z).project(stage.camera);
      points.push({ x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2 });
    }
    const dancer = {
      left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)),
      top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y)),
    };
    const wrap = document.querySelector('.ob-debrief-wrap');
    const panel = wrap.getBoundingClientRect();
    const alpha = Number(getComputedStyle(wrap).backgroundColor.match(/[\d.]+/g)?.[3] ?? 1);
    const overlapW = Math.max(0, Math.min(dancer.right, panel.right) - Math.max(dancer.left, panel.left));
    const overlapH = Math.max(0, Math.min(dancer.bottom, panel.bottom) - Math.max(dancer.top, panel.top));
    const dancerSize = (dancer.right - dancer.left) * (dancer.bottom - dancer.top);
    return {
      dancer, panel: { left: panel.left, top: panel.top, right: panel.right, bottom: panel.bottom }, alpha,
      inside: dancer.left >= -1 && dancer.top >= -1 && dancer.right <= innerWidth + 1 && dancer.bottom <= innerHeight + 1,
      coveredShare: dancerSize ? overlapW * overlapH / dancerSize : 1,
    };
  });
}

async function checkResults(page) {
  return page.evaluate(() => {
    const failures = [];
    if (document.documentElement.scrollWidth > innerWidth) failures.push('horizontal overflow');
    for (const button of document.querySelectorAll('.ob-debrief-btn')) {
      const box = button.getBoundingClientRect();
      if (!box.width) continue;
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      if (box.top < 0 || box.bottom > innerHeight || box.left < 0 || box.right > innerWidth || box.height < 40 || !button.contains(hit)) {
        failures.push(`${button.id || button.textContent.trim()} not reachable`);
      }
    }
    const title = document.querySelector('.ob-victory-title')?.getBoundingClientRect();
    if (!title || title.left < 0 || title.right > innerWidth || title.top < 0) failures.push('WINS title outside viewport');
    return failures;
  });
}

async function shot(page, row, name) {
  if (!out) return;
  const file = `${row.viewport}-${name}.png`;
  await page.screenshot({ path: resolve(out, file) });
  row.screenshots.push(file);
}

try {
  vite = await createServer({ configFile: false, root: resolve(root, 'client'), logLevel: 'error', server: { host: '127.0.0.1', port: 0, open: false } });
  await vite.listen();
  const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  browser = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader'] });
  for (const [width, height] of viewports) {
    const mobile = width < 1000;
    const context = await browser.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const row = { viewport: `${width}x${height}`, checks: [], screenshots: [], errors: [], pass: false };
    rows.push(row);
    try {
      await context.addInitScript(() => {
        localStorage.setItem('orbital_fullscreen_enabled', 'false');
        localStorage.setItem('dv-consent', JSON.stringify({ v: 1, analytics: 'denied', at: new Date().toISOString() }));
      });
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin === base && url.pathname === '/src/game/gameApp.ts') {
          const response = await route.fetch();
          return route.fulfill({ response, body: `${await response.text()}\nconst qaStart = App.prototype.start; App.prototype.start = function(...args) { window.__qaApp = this; return qaStart.apply(this, args); };` });
        }
        if (url.pathname === '/analytics.js' || url.pathname.startsWith('/_vercel/')) return route.fulfill({ contentType: 'application/javascript', body: '' });
        if (url.origin === base) return route.continue();
        if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
        return route.fulfill({ contentType: 'application/json', body: '{}' }); // no external services during QA
      });
      const page = await context.newPage();
      page.on('pageerror', error => row.errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') row.errors.push(message.text()); });
      await page.goto(`${base}/?embed=1`);
      await page.waitForFunction(() => window.__qaApp, null, { timeout: 60000 });

      // DOT-176: the ? icon. The page's first match also compiles every shader, which the
      // software renderer on a CI runner can take over 20 s to do. Give it the page-load limit.
      await startSolo(page, 60000);
      const help = await checkHelpIcon(page);
      row.checks.push({ label: 'help icon', ...help });
      assert.deepEqual(help.failures, [], `help icon: ${help.failures.join('; ')}`);
      await shot(page, row, 'help-icon');
      await page.locator('#hud-help-toggle').click();
      assert.equal(await page.locator('#hud-help-toggle').getAttribute('aria-expanded'), 'true', 'icon opens Instructions');
      assert(await page.locator('#hud-help').isVisible(), 'Instructions panel visible');
      await shot(page, row, 'help-open');
      await page.locator('#hud-help-close').click();
      assert.equal(await page.locator('#hud-help-toggle').getAttribute('aria-expanded'), 'false', 'close button closes Instructions');

      // DOT-175: every winning pose keeps dancing, and the dancer stays in view beside/behind the results.
      for (const [state, phase] of winningPoses) {
        await startSolo(page);
        await page.evaluate(phase => {
          const app = window.__qaApp;
          app.player.phase = phase;
          app.player.damage.frozen = false;
          app.player.grabbedBarPos = ['GRABBING', 'AIMING'].includes(phase) ? app.player.phys.pos.clone() : null;
          app.onMatchEnd(0, { team0: 5, team1: 3 });
        }, phase);
        await page.waitForFunction(() => window.__qaApp.victoryPresentation?.framed, null, { polling: 'raf', timeout: 30000 });
        await waitForFrames(page, 3);
        const before = await sampleDance(page);
        await waitForFrames(page, 6);
        const after = await sampleDance(page);
        row.checks.push({ label: `dance ${state}`, before, after });
        assert.equal(after.phase, phase, `${state}: presentation keeps the winning pose`);
        assert.equal(after.sourcePhase, phase, `${state}: presentation does not change gameplay state`);
        assert.notDeepEqual(after.arm, before.arm, `${state}: dance advances`);
        if (phase === 'FLOATING') assert.notDeepEqual(after.origin, before.origin, 'floating winner keeps drifting');
        if (phase === 'GRABBING' || phase === 'AIMING') {
          assert.deepEqual(after.origin, before.origin, `${state}: held winner stays anchored`);
          const drift = Math.hypot(...after.hand.map((v, i) => v - before.hand[i]));
          assert(drift < 0.02, `${state}: left hand stays on the rail (moved ${drift})`);
        }
        await shot(page, row, `dance-${state}`);

        // The real delayed results path (4 s in solo).
        await page.waitForFunction(() => {
          const root = document.querySelector('.ob-debrief-root');
          return root?.classList.contains('ob-debrief-visible') && getComputedStyle(root).opacity === '1';
        }, null, { polling: 'raf', timeout: 20000 });
        const results = await checkResults(page);
        const area = await dancerArea(page);
        row.checks.push({ label: `results ${state}`, results, area });
        assert.deepEqual(results, [], `${state} results: ${results.join('; ')}`);
        assert(area.inside, `${state}: dancer stays on screen ${JSON.stringify(area.dancer)}`);
        // Mostly beside the panel; any overlap is behind a see-through panel.
        assert(area.coveredShare < 0.35 && (area.coveredShare === 0 || area.alpha < 1),
          `${state}: dancer hidden by results ${JSON.stringify(area)}`);
        await shot(page, row, `results-${state}`);
        // A full camera orbit keeps the dancer on screen.
        for (const elapsed of [3, 6, 9, 12, 15]) {
          await page.evaluate(elapsed => { window.__qaApp.victoryPresentation.elapsed = elapsed; }, elapsed);
          await waitForFrames(page);
          const orbit = await dancerArea(page);
          assert(orbit.inside && orbit.coveredShare < 0.35, `${state} orbit ${elapsed}s: ${JSON.stringify(orbit)}`);
        }
      }

      await page.locator('#debrief-play-again').click();
      await page.waitForFunction(() => !window.__qaApp.victoryPresentation && !document.querySelector('.ob-victory-title'), null, { timeout: 20000 });
      assert.deepEqual(row.errors, [], 'no browser errors');
      row.pass = true;
    } catch (error) {
      row.errors.push(error.stack || error.message);
    } finally {
      console.log(`${row.viewport}: ${row.pass ? 'PASS' : 'FAIL'} (${row.checks.length} checks)${row.errors.length ? `\n${row.errors.join('\n')}` : ''}`);
      await context.close();
    }
  }
} finally {
  try { await browser?.close(); } finally { await vite?.close(); }
  if (out) await writeFile(resolve(out, 'victory-help-report.json'), JSON.stringify(rows, null, 2) + '\n');
}
assert.equal(rows.length, viewports.length, 'all viewports ran');
assert(rows.every(row => row.pass), 'victory/help QA failed');
