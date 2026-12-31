// Tests for the shared consent snippet (public/consent.js). Runs it in a tiny fake DOM.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import process from 'node:process';
import { setTimeout } from 'node:timers';
import { URL } from 'node:url';

const SOURCE = readFileSync(new URL(process.env.CONSENT_JS || '../public/consent.js', import.meta.url), 'utf8');

function makeEl(tag, doc) {
  const el = {
    tagName: tag.toUpperCase(), children: [], attrs: {}, listeners: {}, parent: null, isConnected: false,
    className: '', textContent: '', dir: '', type: '', href: '', src: '', id: '',
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
    appendChild(c) { c.parent = this; c.isConnected = true; this.children.push(c); return c; },
    remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; this.isConnected = false; },
    contains(o) { for (let n = o; n; n = n.parent) if (n === this) return true; return false; },
    addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); },
    click() { for (const fn of this.listeners.click || []) fn({ stopPropagation() {}, preventDefault() {} }); },
    focus() { doc.activeElement = this; }, blur() { doc.activeElement = doc.body; },
  };
  return el;
}
function all(root, pred, out = []) { for (const c of root.children) { if (pred(c)) out.push(c); all(c, pred, out); } return out; }

function fire(doc, type, target, extra = {}) {
  const event = { type, target, stopPropagation() {}, preventDefault() {}, ...extra };
  for (const fn of doc.listeners[type] || []) fn(event);
  return event;
}

function load({ host = 'game.example', lang = 'en', stored = null, config = { gaId: 'G-TEST123456', hosts: ['game.example'] }, cookies = '' } = {}) {
  const store = new Map(stored ? [['dv-consent', JSON.stringify(stored)]] : []);
  const jar = new Map(cookies.split(';').filter(Boolean).map((c) => c.trim().split('=')));
  const doc = {
    readyState: 'complete', currentScript: null, listeners: {},
    documentElement: { lang },
    addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); },
    createElement(tag) { return makeEl(tag, doc); },
    getElementById(id) { return all(doc.head, (n) => n.id === id)[0] || null; },
    get cookie() { return [...jar].map(([k, v]) => `${k}=${v}`).join('; '); },
    set cookie(v) { const [pair] = v.split(';'); const [k, val] = pair.split('='); if (/expires=Thu, 01 Jan 1970/.test(v)) jar.delete(k.trim()); else jar.set(k.trim(), val); },
  };
  doc.head = makeEl('head', doc); doc.body = makeEl('body', doc); doc.activeElement = doc.body;
  const win = {
    document: doc, dataLayer: undefined, dvConsentConfig: config,
    location: { hostname: host, origin: `https://${host}` }, navigator: { language: 'en' },
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    requestIdleCallback: (fn) => fn(), addEventListener() {},
  };
  win.window = win;
  vm.runInNewContext(SOURCE, { window: win, document: doc, navigator: win.navigator, location: win.location, setTimeout, JSON, Date, Object, String, encodeURIComponent });
  const cmds = () => JSON.parse(JSON.stringify(win.dataLayer.map((a) => Array.from(a))));
  const gaScripts = () => all(doc.head, (n) => n.tagName === 'SCRIPT' && /googletagmanager/.test(n.src));
  const bar = () => all(doc.body, (n) => n.className === 'dvc-bar')[0];
  const pill = () => all(doc.body, (n) => n.className === 'dvc-pill' || n.attrs['data-dvc'] === 'pill')[0];
  const button = (which) => all(bar(), (n) => n.attrs['data-dvc'] === which)[0];
  return { win, doc, store, jar, cmds, gaScripts, bar, pill, button };
}

test('consent defaults to denied for all four Consent Mode v2 signals, before any config', () => {
  const t = load();
  const [first] = t.cmds();
  assert.deepEqual(first, ['consent', 'default', {
    analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
  }]);
  assert.equal(t.cmds().filter(([c]) => c === 'config').length, 0, 'no gtag config before Accept');
  assert.equal(t.gaScripts().length, 0, 'gtag.js is not requested before Accept');
  assert.equal(typeof t.win.gtag, 'undefined', 'does not define window.gtag');
});

test('first visit shows a non-modal bar with equal Accept / Decline buttons and a privacy link', () => {
  const t = load();
  const bar = t.bar();
  assert.ok(bar, 'bar shown');
  assert.equal(bar.attrs.role, 'region');
  assert.notEqual(bar.attrs['aria-modal'], 'true');
  assert.equal(t.button('accept').className, t.button('decline').className, 'equal prominence');
  const link = all(bar, (n) => n.tagName === 'A')[0];
  assert.equal(link.href, 'https://dotanv.vercel.app/privacy');
  assert.equal(t.doc.activeElement, t.doc.body, 'bar does not steal focus from the game');
});

test('Accept grants analytics only, then queues config and loads gtag.js once', () => {
  const t = load();
  t.button('accept').click();
  const cmds = t.cmds();
  const update = cmds.findIndex(([c, a]) => c === 'consent' && a === 'update');
  const config = cmds.findIndex(([c]) => c === 'config');
  assert.deepEqual(cmds[update][2], { analytics_storage: 'granted' });
  assert.ok(update > 0 && config > update, 'default -> update -> config');
  assert.equal(cmds[config][1], 'G-TEST123456');
  assert.equal(cmds[config][2].allow_google_signals, false);
  assert.equal(t.gaScripts().length, 1);
  assert.match(t.gaScripts()[0].src, /id=G-TEST123456$/);
  assert.equal(JSON.parse(t.store.get('dv-consent')).analytics, 'granted');
  assert.equal(t.bar(), undefined, 'bar closes');
  t.win.dvConsent.accept();
  assert.equal(t.gaScripts().length, 1, 'never loads twice');
});

test('Decline keeps GA off, stores the choice and removes GA cookies', () => {
  const t = load({ cookies: '_ga=1; _ga_TEST=2; keep=3' });
  t.button('decline').click();
  assert.equal(t.gaScripts().length, 0);
  assert.equal(t.cmds().filter(([c]) => c === 'config').length, 0);
  assert.equal(JSON.parse(t.store.get('dv-consent')).analytics, 'denied');
  assert.equal(t.win['ga-disable-G-TEST123456'], true);
  assert.equal(t.doc.cookie, 'keep=3');
});

test('a stored choice is respected without showing the bar', () => {
  const granted = load({ stored: { v: 1, analytics: 'granted' } });
  assert.equal(granted.bar(), undefined);
  assert.equal(granted.gaScripts().length, 1);
  const denied = load({ stored: { v: 1, analytics: 'denied' } });
  assert.equal(denied.bar(), undefined);
  assert.equal(denied.gaScripts().length, 0);
});

test('settings can be reopened and the choice changed', () => {
  const t = load({ stored: { v: 1, analytics: 'granted' } });
  t.win.dvConsent.open();
  assert.ok(t.bar());
  t.button('decline').click();
  assert.equal(t.win.dvConsent.get(), 'denied');
  const last = t.cmds().at(-1);
  assert.deepEqual(last, ['consent', 'update', { analytics_storage: 'denied' }]);
});

test('GA never loads on hosts other than production (staging / previews / local)', () => {
  const t = load({ host: 'staging.example' });
  assert.ok(t.bar(), 'bar still shows so it can be reviewed on staging');
  t.button('accept').click();
  assert.equal(t.gaScripts().length, 0);
});

test('menu links show only on request and hide while the bar is open', () => {
  const t = load({ stored: { v: 1, analytics: 'denied' } });
  const links = () => all(t.doc.body, (n) => n.className === 'dvc-links');
  assert.equal(links().length, 0);
  t.win.dvConsent.menuLinks(true);
  assert.equal(links().length, 1);
  t.win.dvConsent.open();
  assert.equal(links().length, 0);
  t.button('accept').click();
  assert.equal(links().length, 1);
  t.win.dvConsent.menuLinks(false);
  assert.equal(links().length, 0);
});

test('Hebrew pages get Hebrew right-to-left text', () => {
  const t = load({ lang: 'he' });
  assert.equal(t.bar().dir, 'rtl');
  assert.equal(t.button('accept').textContent, 'אישור');
  assert.equal(t.button('decline').textContent, 'דחייה');
});

test('reduced motion disables the bar animation', () => {
  const t = load();
  const style = t.doc.getElementById('dvc-style');
  assert.match(style.textContent, /@media \(prefers-reduced-motion:reduce\)\{\.dvc-bar\{animation:none\}\}/);
});

test('short and landscape-phone viewports use a compact bottom-left bar, never the top', () => {
  const t = load();
  const css = t.doc.getElementById('dvc-style').textContent;
  assert.match(css, /@media \(max-height:600px\),\(orientation:landscape\) and \(max-height:500px\)/);
  assert.match(css, /max-width:min\(300px/);
  assert.match(css, /left:max\(8px,env\(safe-area-inset-left\)\)/);
  assert.match(css, /\.dvc-btn\{min-height:32px/);
  assert.doesNotMatch(css, /bottom:auto/);
  assert.doesNotMatch(css, /\.dvc-bar\{[^}]*top:max\(6px/);
  assert.equal(t.win.dvConsent.version, '1.0.1');
});

test('the first pointerdown outside the bar collapses it to a Cookies pill and leaves GA off', () => {
  const t = load();
  fire(t.doc, 'pointerdown', t.doc.body);
  assert.equal(t.bar(), undefined, 'bar collapses');
  const pill = t.pill();
  assert.ok(pill, 'pill shown');
  assert.equal(pill.textContent, 'Cookies');
  assert.equal(pill.attrs['aria-label'], 'Cookie settings');
  assert.equal(t.gaScripts().length, 0);
  assert.equal(t.win.dvConsent.get(), null);
  assert.equal(t.store.get('dv-consent'), undefined, 'choice is not stored on collapse');
});

test('a keydown outside the bar also collapses, but Tab and modifier keys do not', () => {
  const t = load();
  fire(t.doc, 'keydown', t.doc.body, { key: 'Tab' });
  assert.ok(t.bar(), 'Tab does not collapse, so the bar stays keyboard-reachable');
  fire(t.doc, 'keydown', t.doc.body, { key: 'Shift' });
  assert.ok(t.bar());
  fire(t.doc, 'keydown', t.doc.body, { key: 'Enter' });
  // Enter on the page (not on a bar button) collapses.
  assert.equal(t.bar(), undefined);
  assert.ok(t.pill());
});

test('pointerdown on the bar itself does not collapse it', () => {
  const t = load();
  fire(t.doc, 'pointerdown', t.button('accept'));
  assert.ok(t.bar());
  assert.equal(t.pill(), undefined);
});

test('the collapsed pill reopens the full bar; Accept still grants GA after that', () => {
  const t = load();
  fire(t.doc, 'pointerdown', t.doc.body);
  t.pill().click();
  assert.ok(t.bar(), 'bar reopens');
  assert.equal(t.pill(), undefined);
  t.button('accept').click();
  assert.equal(t.win.dvConsent.get(), 'granted');
  assert.equal(t.gaScripts().length, 1);
  assert.equal(t.bar(), undefined);
  assert.equal(t.pill(), undefined, 'choice closes the pill too');
});

test('Accept or Decline from the bar does not leave a pill behind', () => {
  const declined = load();
  declined.button('decline').click();
  assert.equal(declined.pill(), undefined);
  const granted = load();
  granted.button('accept').click();
  assert.equal(granted.pill(), undefined);
});

test('menu links stay hidden while the collapsed pill is showing', () => {
  const t = load();
  t.win.dvConsent.menuLinks(true);
  fire(t.doc, 'pointerdown', t.doc.body);
  assert.ok(t.pill());
  assert.equal(all(t.doc.body, (n) => n.className === 'dvc-links').length, 0);
});

test('Hebrew collapse pill is RTL with Hebrew label', () => {
  const t = load({ lang: 'he' });
  fire(t.doc, 'pointerdown', t.doc.body);
  const pill = t.pill();
  assert.equal(pill.dir, 'rtl');
  assert.equal(pill.textContent, 'עוגיות');
});

test('compact CSS positions the pill at the bottom-left, 28px tall', () => {
  const t = load();
  const css = t.doc.getElementById('dvc-style').textContent;
  assert.match(css, /\.dvc-pill\{[^}]*left:max\(8px,env\(safe-area-inset-left\)\)/);
  assert.match(css, /\.dvc-pill\{[^}]*bottom:max\(8px,env\(safe-area-inset-bottom\)\)/);
  assert.match(css, /\.dvc-pill\{[^}]*height:28px/);
});

test('revoking before idle cancels GA and allows a later grant', () => {
  const t = load();
  let idle;
  t.win.requestIdleCallback = fn => { idle = fn; };
  t.win.dvConsent.accept();
  t.win.dvConsent.decline();
  idle();
  assert.equal(t.gaScripts().length, 0);
  t.win.dvConsent.accept();
  idle();
  assert.equal(t.gaScripts().length, 1);
});
