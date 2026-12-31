// A player in the QA browser: their own browser context (own localStorage), one page, the game opened as a DEV user.
// Taps are real mouse clicks at the middle of the element, after checking nothing covers it. Every page error, console
// error, failed request and API error is collected; audit() looks over what is on the screen.
import fs from 'node:fs';
import path from 'node:path';
import { sleep } from './cdp.mjs';
import { wrongGender } from './gender.mjs';

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

// Runs in the page before the game's code: records toasts, window.open, the clipboard, and optionally plays Telegram.
const INIT = ({ telegram, clockShift }) => `(() => {
  const qa = window.__qa = { toasts: [], opened: [], clip: [], tg: [] };
  ${clockShift ? `{ const R = Date, s = ${clockShift}; class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + s); } static now() { return R.now() + s; } } window.Date = D; }` : ''}
  window.open = (u) => { qa.opened.push(String(u)); return null; };
  try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { qa.clip.push(String(t)); } } }); } catch {}
  window.prompt = (msg, val) => { qa.opened.push('prompt:' + val); return null; };
  window.confirm = () => true;
  ${telegram ? `
  const rec = (name) => (...a) => { qa.tg.push({ name, args: a.filter((x) => typeof x !== 'function').map(String) }); };
  window.Telegram = { WebApp: {
    initData: '', initDataUnsafe: {}, version: '8.0', platform: 'ios', colorScheme: 'light', themeParams: {},
    isVersionAtLeast: () => true, ready: rec('ready'), expand: rec('expand'), close: rec('close'),
    setHeaderColor: rec('setHeaderColor'), setBackgroundColor: rec('setBackgroundColor'), disableVerticalSwipes: rec('disableVerticalSwipes'),
    HapticFeedback: { impactOccurred: rec('haptic'), notificationOccurred: rec('hapticN'), selectionChanged: rec('haptic') },
    openTelegramLink: rec('openTelegramLink'), openLink: rec('openLink'),
    shareMessage: (id, cb) => { qa.tg.push({ name: 'shareMessage', args: [String(id)] }); setTimeout(() => cb && cb(true), 50); },
    openInvoice: (link, cb) => { qa.tg.push({ name: 'openInvoice', args: [String(link)] }); setTimeout(() => cb && cb('cancelled'), 50); },
    requestWriteAccess: (cb) => { qa.tg.push({ name: 'requestWriteAccess', args: [] }); cb && cb(true); },
    BackButton: { show: rec('BackButton.show'), hide: rec('BackButton.hide'), onClick: rec('BackButton.onClick'), offClick: rec('BackButton.offClick') },
    MainButton: { show: rec('MainButton.show'), hide: rec('MainButton.hide'), setText: rec('MainButton.setText'), onClick: rec('MainButton.onClick'), offClick: rec('MainButton.offClick') },
    onEvent: rec('onEvent'), offEvent: rec('offEvent'),
  } };` : ''}
  const watch = () => {
    const t = document.getElementById('toast');
    if (!t) return void setTimeout(watch, 30);
    new MutationObserver((ms) => { if (ms.some((m) => m.type === 'childList') && t.textContent) qa.toasts.push({ text: t.textContent, at: Date.now() }); })
      .observe(t, { childList: true, characterData: true, subtree: true });
  };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', watch) : watch();
})();`;

// In the page: the clickable element with this selector and/or text, the middle of it, and what covers it there.
const FIND = `(sel, text, within, nth) => {
  const norm = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
  // open shadow roots too (the fitting room lives in one)
  const deep = (root, q) => { const out = [...root.querySelectorAll(q)]; if (root.shadowRoot) out.push(...deep(root.shadowRoot, q)); for (const h of root.querySelectorAll('*')) if (h.shadowRoot) out.push(...deep(h.shadowRoot, q)); return out; };
  const root = within ? deep(document, within)[0] : document;
  if (!root) return { found: false, why: 'нет ' + within };
  const pool = deep(root, sel || 'button, select, [data-a], [data-x], [data-y], [data-d], [data-it], [data-to], [data-mode], [data-go], a, [role=button], [role=tab], .vote-card, .home-row, label');
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  let list = pool.filter(visible);
  if (text) {
    const want = norm(text).toLowerCase();
    list = list.filter((el) => norm(el.innerText || el.textContent || el.getAttribute('aria-label')).toLowerCase().includes(want) || norm(el.getAttribute('aria-label')).toLowerCase().includes(want));
    // the innermost match: a button inside a card that also contains the words
    list = list.filter((el) => !list.some((o) => o !== el && el.contains(o)));
  }
  const el = list[nth || 0];
  if (!el) return { found: false, count: list.length };
  el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  let top = document.elementFromPoint(x, y);
  while (top && top.shadowRoot) { const inner = top.shadowRoot.elementFromPoint(x, y); if (!inner || inner === top) break; top = inner; }
  const name = (e) => e ? (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.classList.length ? '.' + [...e.classList].join('.') : '') + (e.dataset && e.dataset.a ? '[data-a=' + e.dataset.a + ']' : '')) : 'ничего';
  return { found: true, x, y, w: r.width, h: r.height, covered: top && !el.contains(top) && !top.contains(el) ? name(top) : null,
    disabled: !!el.disabled || el.getAttribute('aria-disabled') === 'true', text: norm(el.innerText).slice(0, 80), el: name(el), count: list.length };
}`;

// In the page: what is wrong on the screen right now.
const AUDIT = `() => {
  const W = document.documentElement.clientWidth;
  const out = { raw: [], overflow: [], cut: [], small: [], broken: [], text: '' };
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05; };
  const name = (e) => e.tagName.toLowerCase() + (e.classList.length ? '.' + [...e.classList].slice(0, 3).join('.') : '') + (e.dataset && e.dataset.a ? '[data-a=' + e.dataset.a + ']' : '');
  const hosts = [...document.querySelectorAll('*')].filter((h) => h.shadowRoot);
  const shadowText = hosts.map((h) => [...h.shadowRoot.children].filter((e) => e.tagName !== 'STYLE').map((e) => e.innerText || '').join('\\n')).join('\\n');
  const text = out.text = document.body.innerText + '\\n' + shadowText;
  const attrs = [...document.querySelectorAll('[aria-label], [title], [placeholder]')].map((e) => [e.getAttribute('aria-label'), e.getAttribute('title'), e.getAttribute('placeholder')].filter(Boolean).join(' ')).join(' ');
  for (const [re, what] of [[/\\{[^{}\\n]{0,40}\\|[^{}\\n]{0,40}\\}/g, 'нераскрытая форма рода'], [/\\bundefined\\b/g, 'undefined'], [/\\bNaN\\b/g, 'NaN'], [/\\[object [A-Za-z]+\\]/g, '[object …]'], [/(^|[^A-Za-z])null([^A-Za-z]|$)/g, 'null']]) {
    for (const m of (text + ' ' + attrs).matchAll(re)) out.raw.push(what + ': «' + (text + ' ' + attrs).slice(Math.max(0, m.index - 30), m.index + m[0].length + 30).replace(/\\s+/g, ' ') + '»');
  }
  if (document.documentElement.scrollWidth > W + 1) out.overflow.push('страница шире экрана: ' + document.documentElement.scrollWidth + ' > ' + W);
  const up = (e) => e.parentElement || e.getRootNode().host || null;
  const clippedBy = (el) => { for (let p = up(el); p && p !== document.body; p = up(p)) { const s = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(s.overflowX) || s.position === 'fixed') { const r = p.getBoundingClientRect(); if (r.left >= -1 && r.right <= W + 1) return true; } } return false; };
  const all = [...document.querySelectorAll('body *')];
  for (const h of hosts) all.push(...h.shadowRoot.querySelectorAll('*'));
  for (const el of all) {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    if (!visible(el)) continue;
    const r = el.getBoundingClientRect();
    const leaf = ['button', 'img', 'svg', 'input', 'textarea', 'canvas'].includes(el.tagName.toLowerCase()) || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (leaf && (r.right > W + 1 || r.left < -1) && !clippedBy(el)) out.overflow.push(name(el) + ' [' + Math.round(r.left) + '…' + Math.round(r.right) + ' из ' + W + '] «' + (el.innerText || '').trim().slice(0, 30) + '»');
    if (el.matches('button, .btn, .chip, .tab, .badge, .home-pill, .shop-tab, .league-tab')) {
      const s = getComputedStyle(el);
      if (el.scrollWidth > el.clientWidth + 2 && /(hidden|clip)/.test(s.overflowX) && s.textOverflow !== 'ellipsis') out.cut.push(name(el) + ' «' + (el.innerText || '').trim().slice(0, 40) + '»');
      if (el.matches('button, .btn') && !el.closest('.game-overlay') && (r.width < 30 || r.height < 30) && !el.matches('.link')) out.small.push(name(el) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    }
  }
  for (const im of document.querySelectorAll('img')) if (im.complete && im.getAttribute('src') && im.naturalWidth === 0 && visible(im)) out.broken.push((im.getAttribute('src') || '').slice(0, 80));
  return out;
}`;

const TECH = /(Failed|fetch|Error|undefined|Cannot|NaN|Unexpected|NetworkError|Load failed|is not a|JSON|Ошибка сервера|Not found|Не найдено|\[object)/;

export class Player {
  constructor(run, opts) {
    this.run = run;
    this.opts = { width: 393, height: 820, dpr: 2, telegram: false, ...opts };
    this.uid = opts.uid;
    this.name = opts.name || `Игрок ${opts.uid}`;
    this.chat = opts.chat ?? null;
    this.label = opts.label || `${this.name}#${this.uid}@${this.opts.width}`;
    this.events = []; // { kind, text, at }
    this.failNext = new Map(); // path -> how many requests to fail («the deploy restarted»)
    this.patch = new Map(); // path -> (source) => patched source
    this.offline = false;
  }

  async start() {
    const b = this.run.browser;
    ({ browserContextId: this.ctx } = await b.send('Target.createBrowserContext', { disposeOnDetach: true }));
    ({ targetId: this.target } = await b.send('Target.createTarget', { url: 'about:blank', browserContextId: this.ctx }));
    ({ sessionId: this.session } = await b.send('Target.attachToTarget', { targetId: this.target, flatten: true }));
    this.off = b.on((m) => { if (m.sessionId === this.session) this.onEvent(m).catch((e) => this.log('qa', `обработчик: ${e.message}`)); });
    const s = (m, p) => this.send(m, p);
    await Promise.all([s('Page.enable'), s('Runtime.enable'), s('Log.enable'), s('Network.enable')]);
    await s('Page.addScriptToEvaluateOnNewDocument', { source: INIT({ telegram: this.opts.telegram, clockShift: this.opts.clockShift || 0 }) });
    await s('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] });
    await this.viewport(this.opts.width, this.opts.height);
    return this;
  }

  send(method, params) { return this.run.browser.send(method, params, this.session); }
  log(kind, text) {
    // expected right now (a server stopped on purpose): t.allow(...) of the scenario, judged when it happens
    if ((this.run.current?.allowed || []).some((re) => re.test(text) || re.test(kind))) return;
    this.events.push({ kind, text, at: Date.now() });
  }

  async onEvent({ method, params }) {
    if (method === 'Fetch.requestPaused') return this.onRequest(params);
    if (method === 'Runtime.exceptionThrown') {
      const d = params.exceptionDetails;
      const where = d.url ? ` (${d.url.replace(/^.*\//, '')}:${d.lineNumber + 1})` : '';
      this.log('exception', `${d.exception?.description?.split('\n')[0] || d.text}${where}`);
    } else if (method === 'Runtime.consoleAPICalled') {
      if (!['error', 'warning', 'assert'].includes(params.type)) return;
      const text = params.args.map((a) => a.value ?? a.description ?? a.type).join(' ');
      this.log(params.type === 'warning' ? 'warn' : 'console', text.slice(0, 300));
    } else if (method === 'Log.entryAdded') {
      const e = params.entry;
      if (e.level !== 'error' || e.source === 'network') return; // requests are judged by the Network events above
      if (/net::ERR_BLOCKED_BY_CLIENT|ERR_FAILED/.test(e.text) && e.url && !LOCAL.has(new URL(e.url).hostname)) return;
      if (e.url && new URL(e.url).pathname === '/favicon.ico') return;
      this.log('log', `${e.text}${e.url ? ` ${e.url.replace(this.run.server.base, '')}` : ''}`.slice(0, 300));
    } else if (method === 'Network.responseReceived') {
      const { response, requestId, type } = params;
      if (response.status < 400) return;
      const p = response.url.replace(this.run.server.base, '');
      if (p === '/favicon.ico') return; // the browser asks for it, Telegram does not
      let body = '';
      if (p.startsWith('/api/')) { try { body = (await this.send('Network.getResponseBody', { requestId })).body; } catch {} }
      let msg = '';
      try { msg = JSON.parse(body).error || ''; } catch {}
      this.log(response.status >= 500 ? 'http5xx' : p.startsWith('/api/') ? 'api4xx' : 'http4xx', `${response.status} ${p.split('?')[0]}${msg ? ` «${msg}»` : ''}${type && !p.startsWith('/api/') ? ` [${type}]` : ''}`);
    } else if (method === 'Network.loadingFailed') {
      if (/ERR_BLOCKED_BY_CLIENT/.test(params.errorText) || params.canceled) return;
      this.log('netfail', `${params.errorText} ${params.type || ''}`);
    } else if (method === 'Page.javascriptDialogOpening') {
      this.log('dialog', `${params.type}: ${params.message}`);
      await this.send('Page.handleJavaScriptDialog', { accept: true });
    }
  }

  async onRequest({ requestId, request }) {
    const url = new URL(request.url);
    try {
      if (!LOCAL.has(url.hostname) && url.protocol.startsWith('http')) {
        // Telegram's script is not fetched: an empty one keeps the page as in a plain browser (or the stub of INIT)
        if (/telegram\.org\/js\/telegram-web-app\.js/.test(request.url)) {
          return await this.send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'text/javascript' }], body: '' });
        }
        this.log('external', request.url.slice(0, 120));
        return await this.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
      }
      const left = this.failNext.get(url.pathname);
      if (this.offline || left > 0) {
        if (left > 0) this.failNext.set(url.pathname, left - 1);
        this.log('qa', `запрос сорван нарочно: ${url.pathname}`);
        return await this.send('Fetch.failRequest', { requestId, errorReason: 'ConnectionRefused' });
      }
      const patch = this.patch.get(url.pathname);
      if (patch) {
        const r = await fetch(request.url);
        const src = await r.text();
        const body = patch(src);
        return await this.send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: r.headers.get('content-type') || 'text/javascript' }, { name: 'cache-control', value: 'no-store' }], body: Buffer.from(body).toString('base64') });
      }
      await this.send('Fetch.continueRequest', { requestId });
    } catch (e) {
      if (!/Invalid InterceptionId|No such|closed/.test(e.message)) this.log('qa', `перехват ${url.pathname}: ${e.message}`);
    }
  }

  async viewport(width, height = this.opts.height) {
    this.opts.width = width; this.opts.height = height;
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: this.opts.dpr, mobile: true });
  }

  url(extra = {}) {
    const q = new URLSearchParams({ dev: '1', uid: String(this.uid), name: this.name });
    if (this.chat != null) q.set('chat', String(this.chat));
    for (const [k, v] of Object.entries(extra)) if (v != null) q.set(k, String(v));
    return `${this.run.server.base}/?${q}`;
  }

  /** Open the game (or any path) and wait until a screen is drawn. */
  async open(extra = {}, { path: p = null, ready = '#app .screen, .boot-text, .boot button', settle = 600 } = {}) {
    const url = p ? this.run.server.base + p : this.url(extra);
    this.visited = true;
    const loaded = this.waitEvent('Page.loadEventFired', 20e3);
    await this.send('Page.navigate', { url });
    await loaded.catch(() => this.log('qa', `страница не загрузилась за 20 с: ${url}`));
    if (ready) await this.waitFor(ready, { timeout: 15e3 });
    await sleep(settle);
  }

  waitEvent(name, timeout = 10e3) {
    return new Promise((r, j) => {
      const t = setTimeout(() => { off(); j(new Error(`нет события ${name} за ${timeout / 1000} с`)); }, timeout);
      const off = this.run.browser.on((m) => { if (m.sessionId === this.session && m.method === name) { clearTimeout(t); off(); r(m.params); } });
    });
  }

  /** Evaluate a function in the page with JSON arguments. */
  async ev(fn, ...args) {
    const expression = typeof fn === 'function' || /^\s*(\(|async|function)/.test(fn) ? `(${fn})(...${JSON.stringify(args)})` : fn;
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`в странице: ${r.exceptionDetails.exception?.description?.split('\n')[0] || r.exceptionDetails.text}`);
    return r.result.value;
  }

  /** Wait for a selector (optionally containing text) or a predicate source returning truthy. */
  async waitFor(what, { text = null, timeout = 8e3, gone = false } = {}) {
    const until = Date.now() + timeout;
    let last;
    while (Date.now() < until) {
      last = typeof what === 'function'
        ? await this.ev(what).catch(() => false)
        : await this.ev((sel, text) => {
          const els = [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
          return text ? els.some((e) => (e.innerText || '').replace(/\s+/g, ' ').toLowerCase().includes(text.toLowerCase())) : els.length > 0;
        }, what, text).catch(() => false);
      if (gone ? !last : last) return last || true;
      await sleep(100);
    }
    throw new Error(`не дождались ${gone ? 'исчезновения ' : ''}${typeof what === 'function' ? 'условия' : what}${text ? ` с текстом «${text}»` : ''} за ${timeout / 1000} с`);
  }

  async has(sel, text = null) { return this.waitFor(sel, { text, timeout: 1 }).then(() => true, () => false); }

  async find(sel, text = null, { within = null, nth = 0 } = {}) { return this.ev(FIND, sel, text, within, nth); }

  /**
   * A real click in the middle of the element (selector and/or text). A cover over it is a failure of the scenario
   * (the player could not press it) unless { force: true }.
   */
  async tap(sel, text = null, { timeout = 6e3, within = null, nth = 0, force = false, allowDisabled = false } = {}) {
    const until = Date.now() + timeout;
    let f, prev = null;
    while (Date.now() < until) {
      f = await this.find(sel, text, { within, nth });
      // still in place since the last look: a sheet that slides in or a card that grows is not pressed mid-way
      const still = prev && f.found && Math.abs(prev.x - f.x) < 1 && Math.abs(prev.y - f.y) < 1;
      if (still && (!f.covered || force)) break;
      prev = f.found ? f : null;
      await sleep(80);
    }
    const what = `${sel || ''}${text ? ` «${text}»` : ''}`;
    if (!f?.found) throw new Error(`не нашли кнопку ${what}`);
    if (f.covered && !force) throw new Error(`кнопку ${what} закрывает ${f.covered}`);
    if (f.disabled && !allowDisabled) throw new Error(`кнопка ${what} неактивна`);
    await this.clickAt(f.x, f.y);
    return f;
  }

  async tapText(text, opts = {}) { return this.tap(null, text, opts); }

  async clickAt(x, y) {
    await this.run.idle?.(); // a picture of a failure being taken must not swallow the click
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }

  /** Two clicks as fast as the protocol allows: a double tap on a button that spends coins. */
  async doubleTap(sel, text = null) {
    const f = await this.find(sel, text);
    if (!f.found) throw new Error(`не нашли кнопку ${sel || ''} «${text || ''}»`);
    await Promise.all([this.clickAt(f.x, f.y), this.clickAt(f.x, f.y)]);
    return f;
  }

  async type(sel, value) {
    await this.ev((sel, value) => { const el = document.querySelector(sel); el.focus(); el.value = ''; }, sel, value);
    await this.send('Input.insertText', { text: value });
  }

  async text(sel = 'body') { return this.ev((sel) => [...document.querySelectorAll(sel)].map((e) => e.innerText).join('\n'), sel); }
  async sheetOpen() { return this.ev(() => !document.getElementById('sheet')?.classList.contains('hidden')); }
  async sheetClosed(timeout = 5e3) { return this.waitFor(() => document.getElementById('sheet')?.classList.contains('hidden'), { timeout }); }
  async sheetText() { return this.ev(() => { const s = document.getElementById('sheet'); return s && !s.classList.contains('hidden') ? s.querySelector('.sheet-body').innerText : ''; }); }
  async closeSheet() {
    if (!(await this.sheetOpen())) return;
    await this.clickAt(this.opts.width / 2, 12); // the dim strip over the sheet
    await this.waitFor(() => document.getElementById('sheet').classList.contains('hidden'), { timeout: 3e3 }).catch(() => this.ev(() => document.querySelector('#sheet .sheet-bg').click()));
    await sleep(150);
  }

  /** Toasts since the last call: [{ text, at }]. A toast with words of a JS error is a failure of its own. */
  async toasts() {
    const all = await this.ev(() => { const t = window.__qa?.toasts || []; window.__qa.toasts = []; return t; }).catch(() => []);
    for (const t of all) if (TECH.test(t.text)) this.run.fail(`тост с технической ошибкой: «${t.text}»`, this);
    this.seenToasts = [...(this.seenToasts || []), ...all].slice(-50);
    return all.map((t) => t.text);
  }
  async waitToast(re, timeout = 5e3) {
    const until = Date.now() + timeout;
    const seen = [];
    while (Date.now() < until) {
      seen.push(...await this.toasts());
      const hit = seen.find((t) => (re instanceof RegExp ? re.test(t) : t.includes(re)));
      if (hit) return hit;
      await sleep(100);
    }
    throw new Error(`не было тоста ${re}${seen.length ? ` (были: ${seen.map((s) => `«${s}»`).join(', ')})` : ''}`);
  }
  async opened() { return this.ev(() => { const o = window.__qa.opened; window.__qa.opened = []; return o; }); }
  async clipboard() { return this.ev(() => { const o = window.__qa.clip; window.__qa.clip = []; return o; }); }
  async tgCalls() { return this.ev(() => { const o = window.__qa.tg; window.__qa.tg = []; return o; }); }

  async network({ offline = false, latency = 0, kbps = 0 } = {}) {
    await this.send('Network.emulateNetworkConditions', { offline, latency, downloadThroughput: kbps ? (kbps * 1000) / 8 : -1, uploadThroughput: kbps ? (kbps * 1000) / 8 : -1 });
  }

  async shot(label) {
    const file = path.join(this.run.dir, `${String(++this.run.shots).padStart(3, '0')}-${this.run.current?.name || 'run'}-${label}`.replace(/[^\p{L}\p{N}.-]+/gu, '_').slice(0, 120) + '.png');
    try {
      const r = await this.run.browser.send('Page.captureScreenshot', { format: 'png' }, this.session, 10e3);
      fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
      return file;
    } catch (e) { return `(снимок не вышел: ${e.message})`; }
  }

  /**
   * What is wrong on the screen: raw forms {…|…}, undefined / NaN / null, words of the other gender (gender 'm' | 'f'),
   * something wider than the screen, cut text on buttons, broken pictures. Failures go to the run, small things to warnings.
   */
  async audit(label, { gender = null, allowOverflow = false } = {}) {
    let a;
    try { a = await this.ev(AUDIT); } catch (e) { this.run.fail(`${label}: проверка экрана не прошла: ${e.message}`, this); return; }
    const where = `${label} (${this.opts.width}px)`;
    if (this.run.allShots) await this.shot(`${label}-${this.opts.width}`); // --shots: every screen looked at, for the eyes
    for (const r of a.raw) this.run.fail(`${where}: ${r}`, this);
    if (!allowOverflow) for (const o of a.overflow.slice(0, 6)) this.run.fail(`${where}: вылезает за экран: ${o}`, this);
    for (const c of a.cut.slice(0, 4)) this.run.warn(`${where}: текст на кнопке обрезан: ${c}`);
    for (const b of a.broken) this.run.fail(`${where}: картинка не загрузилась: ${b}`, this);
    for (const sm of new Set(a.small)) this.run.small?.(sm.replace(/ \d+×\d+$/, ''), `${sm} (${this.opts.width}px)`);
    if (gender) {
      for (const w of wrongGender(a.text, gender, this.run.dict)) {
        const msg = `${where}: ${gender === 'm' ? 'у кота женское' : 'у кошки мужское'} слово «${w.word}»: …${w.around}…`;
        if (w.strong) this.run.fail(msg, this); else this.run.weak(msg);
      }
    }
    return a;
  }

  /** Problems collected on this page since the last call (and they are cleared). */
  takeEvents() { const e = this.events; this.events = []; return e; }

  async close() {
    await this.run.idle?.(); // its pictures first
    this.off?.();
    try { await this.run.browser.send('Target.closeTarget', { targetId: this.target }); } catch {}
    try { await this.run.browser.send('Target.disposeBrowserContext', { browserContextId: this.ctx }); } catch {}
  }
}
