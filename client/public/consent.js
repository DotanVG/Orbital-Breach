/*! dv-consent v1.0.1 | Shared cookie consent for Dotan Veretzky's sites.
 * Keep this file byte-identical in every repo; per-site settings live in
 * window.dvConsentConfig (set before this script) or data-* on this <script>.
 * Google Consent Mode v2: everything starts "denied" and gtag.js is not
 * requested until the visitor presses Accept. No dependencies. */
(function () {
  'use strict';
  var VERSION = '1.0.1';
  var KEY = 'dv-consent';
  var w = window;
  var d = document;
  if (w.dvConsent) return;

  var script = d.currentScript;
  var data = (script && script.dataset) || {};
  var cfg = w.dvConsentConfig || {};
  var gaId = cfg.gaId || data.gaId || '';
  var hostsRaw = cfg.hosts || (data.gaHosts ? data.gaHosts.split(',') : null);
  var hosts = hostsRaw && hostsRaw.length ? hostsRaw : null;
  var privacyUrl = cfg.privacyUrl || data.privacyUrl || 'https://dotanv.vercel.app/privacy';
  // false: the page queues gtag('js') / gtag('config') itself (personal site).
  var manageConfig = cfg.manageConfig !== undefined ? cfg.manageConfig !== false : data.manageConfig !== 'false';
  var gaAllowedHere = !!gaId && (!hosts || hosts.indexOf(location.hostname) !== -1);

  w.dataLayer = w.dataLayer || [];
  // Local queue helper: never defines window.gtag, so page code that checks
  // for window.gtag keeps working unchanged.
  function gtag() { w.dataLayer.push(arguments); }
  if (!w.__dvConsentDefault) {
    w.__dvConsentDefault = true;
    gtag('consent', 'default', {
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  }

  function read() {
    try {
      var v = JSON.parse(w.localStorage.getItem(KEY) || 'null');
      return v && (v.analytics === 'granted' || v.analytics === 'denied') ? v.analytics : null;
    } catch { return null; }
  }
  function write(state) {
    try {
      w.localStorage.setItem(KEY, JSON.stringify({ v: 1, analytics: state, at: new Date().toISOString() }));
    } catch { /* private mode: choice lasts for this page only */ }
  }

  var state = read();
  var configured = false;
  var requested = false;
  var listeners = [];

  function whenIdle(fn) {
    var run = function () {
      if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 4000 });
      else setTimeout(fn, 1);
    };
    if (d.readyState === 'complete') run();
    else w.addEventListener('load', run, { once: true });
  }

  function startGa() {
    if (!gaAllowedHere) return;
    w['ga-disable-' + gaId] = false;
    if (manageConfig && !configured) {
      configured = true;
      var extra = cfg.gaConfig || {};
      var conf = { allow_google_signals: false, allow_ad_personalization_signals: false };
      for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) conf[k] = extra[k];
      gtag('js', new Date());
      gtag('config', gaId, conf);
    }
    if (requested) return;
    requested = true;
    whenIdle(function () {
      if (state !== 'granted') {
        requested = false;
        return;
      }
      var s = d.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(gaId);
      d.head.appendChild(s);
    });
  }

  function clearGaCookies() {
    var parts = location.hostname.split('.');
    var domains = [''];
    for (var i = 0; i < parts.length - 1; i++) domains.push('; domain=.' + parts.slice(i).join('.'));
    d.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (!/^_ga(_|$)|^_gid$|^_gat/.test(name)) return;
      domains.forEach(function (dom) {
        d.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + dom;
      });
    });
  }

  function apply(next) {
    state = next;
    if (next === 'granted') {
      gtag('consent', 'update', { analytics_storage: 'granted' });
      startGa();
    } else {
      gtag('consent', 'update', { analytics_storage: 'denied' });
      if (gaId) w['ga-disable-' + gaId] = true;
      clearGaCookies();
    }
    listeners.forEach(function (fn) { try { fn(next); } catch { /* ignore */ } });
  }

  // ---------- UI ----------
  var lang = String(cfg.lang || data.lang || d.documentElement.lang || navigator.language || 'en').toLowerCase();
  var he = lang.indexOf('he') === 0 || lang.indexOf('iw') === 0;
  var T = he ? {
    text: 'האתר משתמש ב-Google Analytics (עוגיות ניתוח) רק אם מאשרים. בלי אישור, הוא לא נטען.',
    accept: 'אישור', decline: 'דחייה', privacy: 'מדיניות פרטיות', settings: 'הגדרות עוגיות',
    cookies: 'עוגיות', label: 'הסכמה לעוגיות', now: { granted: 'כרגע: מאושר.', denied: 'כרגע: נדחה.' },
  } : {
    text: 'This site uses Google Analytics (analytics cookies) only if you accept. Without it, nothing is loaded.',
    accept: 'Accept', decline: 'Decline', privacy: 'Privacy policy', settings: 'Cookie settings',
    cookies: 'Cookies', label: 'Cookie consent', now: { granted: 'Currently: accepted.', denied: 'Currently: declined.' },
  };

  var CSS = '' +
    '.dvc-bar,.dvc-links{position:fixed;z-index:2147483000;box-sizing:border-box;font:13px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#f3f4f8;background:rgba(14,16,28,.94);border:1px solid rgba(255,255,255,.14);border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.35);letter-spacing:normal;text-transform:none;text-align:start}' +
    '.dvc-bar{left:50%;bottom:max(8px,env(safe-area-inset-bottom));transform:translateX(-50%);width:max-content;max-width:min(560px,calc(100vw - 16px));display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;padding:8px 10px;animation:dvc-in .18s ease-out}' +
    '.dvc-bar p{margin:0;flex:1 1 260px;min-width:0}' +
    '.dvc-bar a,.dvc-links a,.dvc-links button{color:#b9d3ff;text-decoration:underline;background:none;border:0;padding:0;font:inherit;cursor:pointer}' +
    '.dvc-actions{display:flex;gap:8px;flex:0 0 auto}' +
    '.dvc-btn{min-width:84px;min-height:32px;padding:5px 12px;border-radius:7px;border:1px solid rgba(255,255,255,.55);background:rgba(255,255,255,.08);color:#fff;font-family:inherit;font-size:13px;font-weight:600;line-height:1.2;cursor:pointer}' +
    '.dvc-btn:hover{background:rgba(255,255,255,.18)}' +
    '.dvc-btn:focus-visible,.dvc-bar a:focus-visible,.dvc-links a:focus-visible,.dvc-links button:focus-visible,.dvc-pill:focus-visible{outline:2px solid #8fb8ff;outline-offset:2px}' +
    '.dvc-links{left:max(8px,env(safe-area-inset-left));bottom:max(8px,env(safe-area-inset-bottom));padding:3px 8px;font-size:11px;opacity:.8;display:flex;gap:8px}' +
    '.dvc-links:hover,.dvc-links:focus-within{opacity:1}' +
    // Short / landscape-phone viewports: compact box in the bottom-left, never at the top.
    '@media (max-height:600px),(orientation:landscape) and (max-height:500px){.dvc-bar{left:max(8px,env(safe-area-inset-left));right:auto;top:auto;bottom:max(8px,env(safe-area-inset-bottom));transform:none;width:max-content;max-width:min(300px,calc(100vw - 16px));font-size:12px;padding:6px 8px;flex-direction:column;align-items:stretch;gap:6px;animation-name:dvc-in-compact}.dvc-bar p{flex:0 1 auto;flex-basis:auto}.dvc-actions{align-self:stretch}.dvc-btn{min-height:32px;min-width:0;flex:1 1 0;padding:4px 8px;font-size:12px}}' +
    '.dvc-pill{position:fixed;z-index:2147483000;box-sizing:border-box;left:max(8px,env(safe-area-inset-left));bottom:max(8px,env(safe-area-inset-bottom));height:28px;min-height:28px;padding:0 10px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(14,16,28,.94);color:#f3f4f8;font:11px/28px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;letter-spacing:normal;text-transform:none;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.35)}' +
    '.dvc-pill:hover{background:rgba(20,22,36,.98)}' +
    '@keyframes dvc-in{from{opacity:0;transform:translate(-50%,8px)}to{opacity:1;transform:translate(-50%,0)}}' +
    '@keyframes dvc-in-compact{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}' +
    '@media (prefers-reduced-motion:reduce){.dvc-bar{animation:none}}';

  var bar = null;
  var pill = null;
  var links = null;
  var linksWanted = false;
  var lastFocus = null;

  function ensureStyle() {
    if (d.getElementById('dvc-style')) return;
    var st = d.createElement('style');
    st.id = 'dvc-style';
    st.textContent = CSS;
    (d.head || d.documentElement).appendChild(st);
  }
  function el(tag, cls, text) {
    var e = d.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  // Keep taps and keys on our controls away from game input handlers.
  function isolate(node) {
    ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'keydown', 'keyup', 'wheel']
      .forEach(function (t) { node.addEventListener(t, function (e) { e.stopPropagation(); }); });
    node.addEventListener('pointerdown', function () {
      var a = d.activeElement;
      if (a && !node.contains(a) && a !== d.body) lastFocus = a;
    }, true);
  }
  function restoreFocus(node) {
    if (!node.contains(d.activeElement)) return;
    var f = lastFocus;
    lastFocus = null;
    if (f && f.isConnected && f.focus) { try { f.focus({ preventScroll: true }); } catch { f.focus(); } }
    else if (d.activeElement && d.activeElement.blur) d.activeElement.blur();
  }
  function privacyLink() {
    var a = el('a', '', T.privacy);
    a.href = privacyUrl;
    if (/^https?:/.test(privacyUrl) && privacyUrl.indexOf(location.origin) !== 0) { a.target = '_blank'; a.rel = 'noopener'; }
    return a;
  }

  function hidePill() {
    if (!pill) return;
    restoreFocus(pill);
    pill.remove();
    pill = null;
  }
  function showPill() {
    if (pill || !d.body) return;
    ensureStyle();
    pill = el('button', 'dvc-pill', T.cookies);
    pill.type = 'button';
    pill.setAttribute('data-dvc', 'pill');
    pill.setAttribute('aria-label', T.settings);
    pill.setAttribute('lang', he ? 'he' : 'en');
    pill.dir = he ? 'rtl' : 'ltr';
    pill.addEventListener('click', function () { hidePill(); open(); });
    isolate(pill);
    d.body.appendChild(pill);
  }
  function closeBar() {
    if (!bar) return;
    restoreFocus(bar);
    bar.remove();
    bar = null;
    hidePill();
    renderLinks();
  }
  function collapseBar() {
    if (!bar) return;
    restoreFocus(bar);
    bar.remove();
    bar = null;
    if (links) { restoreFocus(links); links.remove(); links = null; }
    showPill();
  }
  function isFocusNavKey(e) {
    var k = e.key;
    return k === 'Tab' || k === 'Shift' || k === 'Control' || k === 'Alt' || k === 'Meta';
  }
  function onOutside(e) {
    if (!bar) return;
    var t = e.target;
    if (t && bar.contains(t)) return;
    if (e.type === 'keydown' && isFocusNavKey(e)) return;
    collapseBar();
  }
  function choose(next) {
    write(next);
    apply(next);
    closeBar();
  }
  function open() {
    if (!d.body) { d.addEventListener('DOMContentLoaded', open, { once: true }); return; }
    ensureStyle();
    hidePill();
    if (bar) return;
    bar = el('div', 'dvc-bar');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', T.label);
    bar.setAttribute('lang', he ? 'he' : 'en');
    bar.dir = he ? 'rtl' : 'ltr';
    bar.setAttribute('data-dv-consent', VERSION);
    var disclosure = cfg.disclosure && cfg.disclosure[he ? 'he' : 'en'];
    var p = el('p', '', (state ? T.now[state] + ' ' : '') + (disclosure || T.text) + ' ');
    p.appendChild(privacyLink());
    var actions = el('div', 'dvc-actions');
    var acc = el('button', 'dvc-btn', T.accept);
    var dec = el('button', 'dvc-btn', T.decline);
    acc.type = dec.type = 'button';
    acc.setAttribute('data-dvc', 'accept');
    dec.setAttribute('data-dvc', 'decline');
    acc.addEventListener('click', function () { choose('granted'); });
    dec.addEventListener('click', function () { choose('denied'); });
    actions.appendChild(acc);
    actions.appendChild(dec);
    bar.appendChild(p);
    bar.appendChild(actions);
    isolate(bar);
    d.body.appendChild(bar);
    renderLinks();
  }

  function renderLinks() {
    var show = linksWanted && !bar && !pill && !!d.body;
    if (!show) { if (links) { restoreFocus(links); links.remove(); links = null; } return; }
    if (links) return;
    ensureStyle();
    links = el('div', 'dvc-links');
    links.dir = he ? 'rtl' : 'ltr';
    links.setAttribute('lang', he ? 'he' : 'en');
    var btn = el('button', '', T.settings);
    btn.type = 'button';
    btn.addEventListener('click', open);
    links.appendChild(privacyLink());
    links.appendChild(btn);
    isolate(links);
    d.body.appendChild(links);
  }

  // Any element with data-dv-consent-open (footer link, menu item) reopens the bar.
  d.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-dv-consent-open]') : null;
    if (!t) return;
    e.preventDefault();
    open();
  });
  d.addEventListener('pointerdown', onOutside);
  d.addEventListener('keydown', onOutside);

  w.dvConsent = {
    version: VERSION,
    get: function () { return state; },
    open: open,
    accept: function () { choose('granted'); },
    decline: function () { choose('denied'); },
    // Games call menuLinks(true) on their menu screen and false when play starts.
    menuLinks: function (on) { linksWanted = !!on; renderLinks(); },
    onChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); },
  };

  if (state) apply(state);
  else open();
}());
