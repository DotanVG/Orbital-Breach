// Headless check for DOT-177 / DOT-126: no tutorial card, hint or gate/rail marker may
// cover a touch control or menu button at any screen size.
// Dev-server only: the test hook is added to the Playwright response, never to client source.
// Usage: npm run test:touch-overlap [-- --out <folder>]  (saves PNGs and a JSON report)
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

// Ticket sizes first, then the smallest phones both ways, a tablet and a desktop.
const viewports = [[360, 640], [320, 568], [390, 500], [390, 844], [844, 390], [740, 360], [568, 320], [768, 1024], [1366, 768]];
const HURT = { frozen: false, leftArm: false, rightArm: true, leftLeg: true, rightLeg: true };
const FINE = { frozen: false, leftArm: false, rightArm: false, leftLeg: false, rightLeg: false };
// Aiming and hurt show the same controls as launch-hint, so the marker sweep runs once for the three.
const scenes = [
  { name: 'breach-room', phase: 'BREACH', completed: [false, false, false, false], intro: 5 },
  { name: 'near-rail', phase: 'FLOATING', completed: [false, false, false, false], intro: 5 },
  { name: 'launch-hint', phase: 'GRABBING', completed: [true, false, false, false], intro: 0, required: ['hud-grab', 'hud-tutorial'] },
  { name: 'aiming', phase: 'AIMING', completed: [true, false, false, false], intro: 0, sweep: false, required: ['hud-tutorial'] },
  { name: 'hurt-launch', phase: 'GRABBING', completed: [true, false, false, false], intro: 0, damage: HURT, sweep: false, required: ['hud-grab', 'hud-damage'] },
];
const rows = [];
let vite;
let browser;

async function waitForFrames(page, count = 2) {
  const frame = () => window.__qaApp.sceneMgr.getRenderer().info.render.frame;
  const start = await page.evaluate(frame);
  await page.waitForFunction(([start, count]) => window.__qaApp.sceneMgr.getRenderer().info.render.frame >= start + count,
    [start, count], { polling: 'raf', timeout: 20000 });
}

/** Installs window.__qaOverlaps(): every visible hint box that intersects a visible control box. */
function installOverlapCheck() {
  const visible = el => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0';
  };
  // Edge arrows rotate; the corners of a rotated box are empty, so compare the unrotated 46px box.
  const box = el => {
    const r = el.getBoundingClientRect();
    if (!el.matches('.ob-marker__reticle')) return r;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    return { left: x - 23, right: x + 23, top: y - 23, bottom: y + 23 };
  };
  const name = el => el.id || `${el.closest('.ob-marker')?.id ?? ''} ${el.className}`.trim();
  window.__qaVisible = id => visible(document.getElementById(id));
  /** Where each shown hint ended up, for the log: "hud-grab 118,372 150x54", or "(no room)" when hidden. */
  window.__qaPlaces = () => ['hud-grab', 'hud-tutorial', 'hud-damage', 'hud-intro'].map(id => document.getElementById(id))
    .filter(el => el.getBoundingClientRect().width > 0)
    .map(el => {
      const r = el.getBoundingClientRect();
      return `${el.id} ${visible(el) ? `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}` : '(no room)'}`;
    }).join(' | ');
  window.__qaOverlaps = (hintSelector) => {
    const failures = [];
    const controls = [...document.querySelectorAll('.mob-btn, .mob-joystick-zone, .mob-power-track, .ob-session-launcher, #hud-help-toggle')].filter(visible);
    for (const hint of [...document.querySelectorAll(hintSelector)].filter(visible)) {
      const a = box(hint);
      if (a.left < -0.5 || a.top < -0.5 || a.right > innerWidth + 0.5 || a.bottom > innerHeight + 0.5) failures.push(`${name(hint)} leaves the screen`);
      for (const control of controls) {
        const b = control.getBoundingClientRect();
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 0.5 && h > 0.5) failures.push(`${name(hint)} covers ${control.textContent.trim() || name(control)} by ${w.toFixed(1)}x${h.toFixed(1)}`);
      }
    }
    return failures;
  };
}

/** Aim the real camera all the way round so the gate/rail markers visit every screen position. */
function sweepMarkers() {
  const app = window.__qaApp;
  const camera = app.sceneMgr.getCamera().clone();
  const from = app.player.getPosition().clone();
  const gate = from.clone().add({ x: 0, y: 0, z: -23 });
  const rail = from.clone().add({ x: 1.5, y: 1, z: -6 });
  const worst = new Map();
  let samples = 0;
  for (let pitch = -80; pitch <= 80; pitch += 8) for (let yaw = 0; yaw < 360; yaw += 6) {
    camera.position.copy(from);
    camera.rotation.set(pitch * Math.PI / 180, yaw * Math.PI / 180, 0, 'YXZ');
    camera.updateMatrixWorld();
    app.hud.updateNavigation(camera, from, gate, 'MAGENTA GATE · LOCKED', rail, 'RAIL · GRAB', false, 1);
    samples++;
    for (const failure of window.__qaOverlaps('.ob-marker__reticle, .ob-marker__label')) {
      const key = failure.replace(/ by .*/, '');
      if (!worst.has(key)) worst.set(key, `${failure} (yaw ${yaw}, pitch ${pitch})`);
    }
  }
  return { samples, failures: [...worst.values()] };
}

try {
  vite = await createServer({ configFile: false, root: resolve(root, 'client'), logLevel: 'error', server: { host: '127.0.0.1', port: 0, open: false } });
  await vite.listen();
  const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  browser = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader'] });
  for (const [width, height] of viewports) {
    const mobile = width < 1000;
    const context = await browser.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const row = { viewport: `${width}x${height}`, checks: [], failures: [], errors: [] };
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
      await page.evaluate(installOverlapCheck);
      await page.evaluate(() => {
        const app = window.__qaApp;
        app.input.lockPointer = () => {};
        app.startSoloMatch({ name: 'DUET', teamSize: 1, noBots: true }, true);
        app.round.tick(100); // skip the countdown through the real round state machine
        app.player.update = () => {}; // hold the pilot still; HUD and render loop keep running
        app.input.exitPointerLock();
      });
      await waitForFrames(page);
      for (const scene of scenes) {
        await page.evaluate(({ phase, completed, intro, damage }) => {
          const app = window.__qaApp;
          const rail = app.arena.getAllBarGrabPoints()[0];
          app.player.phase = phase;
          Object.assign(app.player.damage, damage);
          app.player.grabbedBarPos = ['GRABBING', 'AIMING'].includes(phase) ? rail.clone() : null;
          if (phase !== 'BREACH') app.player.phys.pos.copy(rail);
          app.tutorial.active = true;
          app.tutorial.completed = [...completed];
          app.tutorial.introRemaining = intro;
        }, { ...scene, damage: scene.damage ?? FINE });
        await waitForFrames(page, 3);
        const missing = await page.evaluate(ids => ids.filter(id => !window.__qaVisible(id)), scene.required ?? []);
        const fixed = await page.evaluate(() => window.__qaOverlaps('#hud-tutorial, #hud-intro, #hud-grab, #hud-power-wrap, #hud-damage'));
        const sweep = scene.sweep === false ? { samples: 0, failures: [] } : await page.evaluate(sweepMarkers);
        await waitForFrames(page, 2);
        const places = await page.evaluate(() => window.__qaPlaces());
        row.checks.push({ scene: scene.name, places, missing, fixed, sweep });
        row.failures.push(...[...missing.map(id => `${id} is not visible`), ...fixed, ...sweep.failures].map(text => `${scene.name}: ${text}`));
        if (out) await page.screenshot({ path: resolve(out, `${row.viewport}-${scene.name}.png`) });
      }
    } catch (error) {
      row.errors.push(error.stack || error.message);
    } finally {
      const problems = [...row.failures, ...row.errors];
      console.log(`${row.viewport}: ${problems.length ? 'FAIL' : 'PASS'}${problems.map(text => `\n  ${text}`).join('')}${row.checks.map(check => `\n    ${check.scene}: ${check.places}`).join('')}`);
      await context.close();
    }
  }
} finally {
  try { await browser?.close(); } finally { await vite?.close(); }
  if (out) await writeFile(resolve(out, 'touch-overlap-report.json'), JSON.stringify(rows, null, 2) + '\n');
}
assert.equal(rows.length, viewports.length, 'all viewports ran');
assert(rows.every(row => row.checks.length === scenes.length && !row.failures.length && !row.errors.length), 'a hint covers a control');
