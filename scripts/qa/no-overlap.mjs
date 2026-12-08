// Headless, dev-server-only instrumentation. No test hook is included in the production bundle.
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
const viewports = [[1920, 1080], [1366, 768], [390, 844], [360, 640], [844, 390], [740, 360]];
const rows = [];
let vite;
let browser;

async function checkLayout(page, label, row) {
  const result = await page.evaluate(() => {
    const clippedRect = el => {
      const rect = el.getBoundingClientRect();
      const wrap = el.closest('.ob-debrief-wrap');
      if (!wrap || wrap === el) return rect;
      const clip = wrap.getBoundingClientRect();
      return { left: Math.max(rect.left, clip.left), top: Math.max(rect.top, clip.top), right: Math.min(rect.right, clip.right), bottom: Math.min(rect.bottom, clip.bottom) };
    };
    const visible = el => {
      const rect = el.getBoundingClientRect();
      const clip = clippedRect(el);
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && clip.right > clip.left && clip.bottom > clip.top && style.visibility !== 'hidden' && style.opacity !== '0';
    };
    const name = el => el.id || el.className;
    const rect = el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    };
    const controls = [...document.querySelectorAll('.mob-btn, .mob-joystick-zone, .mob-power-track, .ob-session-launcher, #hud-round-timer, .ob-score-pill, .ob-debrief-btn')].filter(visible);
    // Backdrops and the transparent full-screen look surface deliberately surround their contents.
    // Check their visible panels/labels against the actual action buttons, timer and joystick.
    const overlays = [...document.querySelectorAll('#hud-help-toggle, #hud-tutorial, #hud-intro, #hud-grab, #hud-power-wrap, #hud-damage, #hud-countdown, .ob-marker__reticle, .ob-marker__label, .ob-round-end__line, .ob-help-panel, .ob-debrief-wrap, .ob-debrief-head, .ob-debrief-panel, .ob-victory-title')].filter(visible);
    const failures = [];
    const intersects = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
    for (const overlay of overlays) {
      const a = clippedRect(overlay);
      if (a.left < -0.5 || a.top < -0.5 || a.right > innerWidth + 0.5 || a.bottom > innerHeight + 0.5) failures.push(`${name(overlay)} outside viewport`);
      for (const control of controls) {
        if (overlay.contains(control) || control.contains(overlay)) continue;
        if (intersects(a, control.getBoundingClientRect())) failures.push(`${name(overlay)} overlaps ${name(control)}`);
      }
    }
    const help = document.querySelector('#hud-help-toggle');
    if (visible(help)) {
      const box = help.getBoundingClientRect();
      if (box.width < 40 || box.height < 40) failures.push('Help hit area is smaller than 40px');
      if (help.textContent.trim() !== '?' || help.getAttribute('aria-label') !== 'Instructions' || !help.title) failures.push('Help icon or accessible label missing');
    }
    for (const button of controls.filter(el => el.matches('.ob-debrief-btn'))) {
      const box = button.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      if (box.top < 0 || box.bottom > innerHeight || box.left < 0 || box.right > innerWidth || box.height < 40 || !hit || !button.contains(hit)) failures.push(`${button.id} is not reachable`);
    }
    if (document.documentElement.scrollWidth > innerWidth) failures.push('Horizontal document overflow');
    return { failures, controls: controls.map(el => ({ name: name(el), ...rect(el) })), overlays: overlays.map(el => ({ name: name(el), ...rect(el) })) };
  });
  row.checks.push({ label, ...result });
  assert.deepEqual(result.failures, [], `${row.viewport} / ${label}: ${result.failures.join('; ')}`);
}

async function capture(page, row, name) {
  if (out && ['1920x1080', '390x844'].includes(row.viewport)) {
    const file = `after-${name}-${row.viewport}.png`;
    await page.screenshot({ path: resolve(out, file) });
    row.screenshots.push(file);
  }
}

async function startSolo(page) {
  await page.evaluate(() => {
    const app = window.__qaApp;
    // Layout QA does not need pointer lock. Avoid racing its asynchronous acquisition on desktop.
    app.input.lockPointer = () => {};
    app.startSoloMatch({ name: 'MARIO', teamSize: 1, noBots: true }, true);
    app.round.tick(100); // Existing countdown/door transition, with no wall-clock countdown wait.
    app.round.getRoundTimeRemaining = () => 118;
    // Freeze only test simulation, keeping the real HUD, tutorial and render loop running.
    app.player.update = () => {};
    app.input.exitPointerLock();
  });
  await page.waitForFunction(() => !document.pointerLockElement);
  await page.waitForFunction(() => document.querySelector('#hud-round-timer')?.textContent === '01:58');
}

async function sampleDance(page) {
  return page.evaluate(() => {
    const stage = window.__qaApp.victoryPresentation;
    const mesh = stage.avatar.getMesh();
    const bone = mesh.getObjectByName('UpperArmR');
    const hand = mesh.getObjectByName('PalmL');
    return { arm: bone.quaternion.toArray(), hand: hand.getWorldPosition(hand.position.clone()).toArray(), origin: stage.origin.toArray(), phase: stage.phase, sourcePhase: window.__qaApp.player.phase };
  });
}

async function waitForRenderedFrames(page) {
  const frame = await page.evaluate(() => window.__qaApp.sceneMgr.getRenderer().info.render.frame);
  // Count real renders, not just rAF callbacks that might run before the app loop.
  await page.waitForFunction(frame => window.__qaApp.sceneMgr.getRenderer().info.render.frame >= frame + 2,
    frame, { polling: 'raf', timeout: 10000 });
}

async function waitForHeldPose(page) {
  const state = await page.evaluateHandle(() => ({ frame: -1, hand: null, stable: 0 }));
  try {
    await page.waitForFunction(state => {
      const app = window.__qaApp;
      const stage = app.victoryPresentation;
      const frame = app.sceneMgr.getRenderer().info.render.frame;
      if (!stage.framed || frame === state.frame) return false;
      state.frame = frame;
      const hand = stage.avatar.getMesh().getObjectByName('PalmL');
      if (!hand) return false;
      const position = hand.getWorldPosition(hand.position.clone()).toArray();
      state.stable = state.hand && position.every((value, i) => value === state.hand[i]) ? state.stable + 1 : 0;
      state.hand = position;
      // Three rendered samples, with two exactly equal successive positions. No tolerance.
      return state.stable >= 2;
    }, state, { polling: 'raf', timeout: 10000 });
  } finally {
    await state.dispose();
  }
}

async function waitForDebrief(page, visible) {
  // The visible class changes immediately; computed visibility/opacity reach these
  // endpoints only once the real CSS transition finishes (also works with reduced motion).
  await page.waitForFunction(visible => {
    const root = document.querySelector('.ob-debrief-root');
    if (!root || root.classList.contains('ob-debrief-visible') !== visible) return false;
    const style = getComputedStyle(root);
    return style.opacity === (visible ? '1' : '0')
      && style.visibility === (visible ? 'visible' : 'hidden')
      // Celebration keeps the root non-interactive; its visible panel receives input.
      && (visible ? getComputedStyle(root.querySelector('.ob-debrief-wrap')).pointerEvents === 'auto'
        : style.pointerEvents === 'none');
  }, visible, { polling: 'raf', timeout: 10000 });
}

async function checkDancerArea(page) {
  return page.evaluate(() => {
    const stage = window.__qaApp.victoryPresentation;
    const mesh = stage.avatar.getMesh();
    mesh.updateWorldMatrix(true, true);
    let bounds;
    mesh.traverseVisible(object => {
      if (!object.isMesh) return;
      if (object.isSkinnedMesh) object.computeBoundingBox();
      else object.geometry.computeBoundingBox();
      const box = (object.isSkinnedMesh ? object.boundingBox : object.geometry.boundingBox).clone().applyMatrix4(object.matrixWorld);
      if (bounds) bounds.union(box); else bounds = box;
    });
    const points = [];
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
      const p = mesh.position.clone().set(x, y, z).project(stage.camera);
      points.push({ x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2 });
    }
    const dancer = { left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)), top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y)) };
    const panel = document.querySelector('.ob-debrief-wrap').getBoundingClientRect();
    return { dancer, inside: dancer.left >= 0 && dancer.top >= 0 && dancer.right <= innerWidth && dancer.bottom <= innerHeight,
      portrait: innerWidth < innerHeight,
      panelAlpha: Number(getComputedStyle(document.querySelector('.ob-debrief-wrap')).backgroundColor.match(/[\d.]+/g)?.[3] ?? 1),
      separated: dancer.right <= panel.left || dancer.left >= panel.right || dancer.bottom <= panel.top || dancer.top >= panel.bottom };
  });
}

try {
  vite = await createServer({ configFile: false, root: resolve(root, 'client'), server: { host: '127.0.0.1', port: 0, open: false } });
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
          // This code exists only in this Playwright response, never in client source or dist.
          return route.fulfill({ response, body: `${await response.text()}\nconst qaStart = App.prototype.start; App.prototype.start = function(...args) { window.__qaApp = this; return qaStart.apply(this, args); };` });
        }
        if (url.pathname === '/analytics.js' || url.pathname.startsWith('/_vercel/')) return route.fulfill({ contentType: 'application/javascript', body: '' });
        if (url.origin === base) return route.continue();
        if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
        // Never contact the hosted backend, analytics or any external service during QA.
        return route.fulfill({ contentType: 'application/json', body: '{}' });
      });
      const page = await context.newPage();
      page.on('pageerror', error => row.errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') row.errors.push(message.text()); });
      await page.goto(`${base}/?embed=1`);
      await page.waitForFunction(() => window.__qaApp);
      await startSolo(page);
      await waitForRenderedFrames(page);
      await checkLayout(page, 'help icon + timer + intro', row);
      await capture(page, row, 'help-timer');
      // Use the actual launcher action and modal, including its scrollable close button.
      await page.locator('#hud-help-toggle').click();
      assert.equal(await page.locator('#hud-help-toggle').getAttribute('aria-expanded'), 'true');
      await checkLayout(page, 'instructions modal', row);
      await page.locator('#hud-help-close').click();
      for (const phase of ['BREACH', 'FLOATING', 'GRABBING', 'AIMING', 'FROZEN']) {
        await page.evaluate(phase => {
          const app = window.__qaApp;
          app.player.phase = phase;
          app.player.damage.frozen = phase === 'FROZEN';
          app.player.grabbedBarPos = ['GRABBING', 'AIMING'].includes(phase) ? app.player.phys.pos.clone() : null;
          app.tutorial.completed = phase === 'BREACH' ? [false, false, false, false]
            : phase === 'FLOATING' ? [true, true, false, false] : [true, false, false, false];
        }, phase);
        await waitForRenderedFrames(page);
        await checkLayout(page, `tutorial ${phase}`, row);
        if (phase === 'GRABBING') {
          assert(await page.locator('#hud-grab').isVisible(), 'Real launch guidance must remain visible');
          await capture(page, row, 'launch-hint');
        }
      }
      for (const [state, phase] of [['breach', 'BREACH'], ['floating', 'FLOATING'], ['held', 'GRABBING'], ['aiming', 'AIMING']]) {
        await startSolo(page);
        await page.evaluate(phase => {
          const app = window.__qaApp;
          app.player.phase = phase;
          app.player.damage.frozen = false;
          app.player.grabbedBarPos = ['GRABBING', 'AIMING'].includes(phase) ? app.player.phys.pos.clone() : null;
          app.onMatchEnd(0, { team0: 5, team1: 3 });
        }, phase);
        await page.waitForFunction(() => window.__qaApp.victoryPresentation?.avatar.getMesh().getObjectByName('UpperArmR'));
        await waitForRenderedFrames(page);
        if (['GRABBING', 'AIMING'].includes(phase)) await waitForHeldPose(page);
        const before = await sampleDance(page);
        await page.waitForFunction(arm => {
          const bone = window.__qaApp.victoryPresentation.avatar.getMesh().getObjectByName('UpperArmR');
          return bone.quaternion.toArray().some((value, i) => value !== arm[i]);
        }, before.arm, { polling: 'raf', timeout: 10000 });
        const after = await sampleDance(page);
        assert.equal(after.phase, phase, 'Victory must preserve the source phase');
        assert.equal(after.sourcePhase, phase, 'Presentation must not mutate gameplay phase');
        assert.notDeepEqual(after.arm, before.arm, `${state}: dance must advance`);
        if (phase === 'FLOATING') assert.notDeepEqual(after.origin, before.origin, 'Flying winner must keep drifting');
        if (['GRABBING', 'AIMING'].includes(phase)) {
          assert.deepEqual(after.origin, before.origin, 'Held winner must stay anchored');
          assert.deepEqual(after.hand, before.hand, 'Held left hand must stay on the rail while dancing');
        }
        await capture(page, row, `dance-${state}`);
        // Drive the real delayed solo results path, not a parallel test-only results screen.
        await page.locator('.ob-debrief-visible').waitFor({ timeout: 10000 });
        await waitForDebrief(page, true);
        await checkLayout(page, `results ${state}`, row);
        const area = await checkDancerArea(page);
        row.checks.push({ label: `dancer ${state}`, ...area, before, after });
        assert(area.inside && (area.portrait ? area.separated : area.panelAlpha < 1), `${state}: dancer must stay visible above portrait results or behind transparent wide results: ${JSON.stringify(area)}`);
        await capture(page, row, `victory-${state}`);
        // Sample a complete camera orbit, including the widest side-on and held silhouettes.
        for (const elapsed of [0, 3, 6, 9, 12, 15, 18]) {
          await page.evaluate(elapsed => { window.__qaApp.victoryPresentation.elapsed = elapsed; }, elapsed);
          await waitForRenderedFrames(page);
          const orbitArea = await checkDancerArea(page);
          assert(orbitArea.inside && (!orbitArea.portrait || orbitArea.separated), `${state} / ${elapsed}s: dancer leaves its area: ${JSON.stringify(orbitArea)}`);
        }
        await page.locator('.ob-debrief-wrap').evaluate(el => { el.scrollTop = el.scrollHeight; });
        // Sticky results actions remain clickable even after scrolling the entire roster.
        for (const button of await page.locator('.ob-debrief-btn').all()) {
          const reachable = await button.evaluate(el => {
            const box = el.getBoundingClientRect();
            return box.top >= 0 && box.bottom <= innerHeight && el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
          });
          assert(reachable, `${state}: results action unreachable after roster scroll`);
        }
      }
      // Results actions must really exit/restart and dispose the presentation, not just look clickable.
      await page.locator('#debrief-play-again').click();
      await page.waitForFunction(() => !window.__qaApp.victoryPresentation && !window.__qaApp.debrief.isVisible());
      await waitForDebrief(page, false);
      await checkLayout(page, 'play again cleanup', row);
      assert.deepEqual(row.errors, [], 'No browser errors');
      row.pass = true;
    } catch (error) {
      row.errors.push(error.stack || error.message);
    } finally {
      console.log(`${row.viewport}: ${row.pass ? 'PASS' : 'FAIL'} (${row.checks.length} checks)${row.errors.length ? `\n${row.errors.join('\n')}` : ''}`);
      await context.close();
    }
  }
} finally {
  try { await browser?.close(); }
  finally { await vite?.close(); }
  if (out) {
    await writeFile(resolve(out, 'no-overlap-report.json'), JSON.stringify(rows, null, 2) + '\n');
    await writeFile(resolve(out, 'no-overlap-report.txt'), rows.map(row => `${row.viewport}: ${row.pass ? 'PASS' : 'FAIL'} (${row.checks.length} checks)${row.errors.length ? `\n${row.errors.join('\n')}` : ''}`).join('\n') + '\n');
  }
}
assert.equal(rows.length, viewports.length, 'All viewports must run');
assert(rows.every(row => row.pass), 'No-overlap QA failed');
