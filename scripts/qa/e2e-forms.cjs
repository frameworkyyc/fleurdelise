// End-to-end QA of the booking/contact forms against a LOCAL `wrangler dev` (Worker + built static site).
// Dev-only: needs Playwright (preinstalled in the Claude Code sandbox) and a fresh `npm run build:staging`.
//   node scripts/qa/e2e-forms.cjs            (screenshots: SHOTS=/some/dir)
// Everything external is stubbed: Turnstile script + siteverify (local server), email = the Worker's mock provider.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');

const PORT = 8788, STUB = 9099, B = `http://127.0.0.1:${PORT}`;
const SHOTS = process.env.SHOTS || '';
let ipN = 10;
const results = []; const check = (name, ok, extra = '') => { results.push([ok, name, extra]); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };

// --- stub Turnstile siteverify ---
const stub = http.createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { const t = new URLSearchParams(b).get('response'); res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ success: t === 'good', 'error-codes': t === 'good' ? [] : ['invalid-input-response'] })); }); }).listen(STUB);

// --- start the Worker locally ---
const logs = [];
const wr = spawn('npx', ['wrangler', 'dev', '--local', '--port', String(PORT), '--var', `TURNSTILE_VERIFY_URL:http://127.0.0.1:${STUB}/siteverify`], { stdio: ['ignore', 'pipe', 'pipe'] });
wr.stdout.on('data', (d) => logs.push(String(d))); wr.stderr.on('data', (d) => logs.push(String(d)));
const up = async () => { for (let i = 0; i < 60; i++) { try { const r = await fetch(B + '/'); if (r.ok) return; } catch {} await new Promise((r) => setTimeout(r, 1000)); } throw new Error('wrangler dev did not start:\n' + logs.join('')); };

const TS_STUB = `window.turnstile={render:function(el,o){window.__ts={el:el,o:o};setTimeout(function(){o.callback(window.__tsToken||'good')},40);return 'w1'},reset:function(){setTimeout(function(){window.__ts.o.callback(window.__tsToken||'good')},40)}};`;

(async () => {
  await up();
  const browser = await chromium.launch();
  const mk = async (vp = { width: 1280, height: 900 }, { blockTs = false } = {}) => {
    const ctx = await browser.newContext({ viewport: vp, ...(vp.width < 500 ? { hasTouch: true, isMobile: true } : {}) });
    await ctx.setExtraHTTPHeaders({ 'CF-Connecting-IP': `198.51.100.${++ipN}` }); // each scenario is a different visitor (Cloudflare sets this header at the edge)
    const p = await ctx.newPage();
    const apiCalls = []; p.on('request', (r) => { if (r.url().endsWith('/api/inquiry')) apiCalls.push(r); });
    const mailtos = []; p.on('request', (r) => { if (r.url().startsWith('mailto:')) mailtos.push(r.url()); });
    await p.route('**/challenges.cloudflare.com/**', (r) => (blockTs ? r.abort() : r.fulfill({ contentType: 'application/javascript', body: TS_STUB })));
    return { ctx, p, apiCalls, mailtos };
  };
  const fillBook = async (p, o = {}) => {
    await p.check('input[name=service][value=' + (o.service || 'eft') + ']', { force: true });
    await p.check('input[name=format][value=' + (o.format || 'virtual') + ']', { force: true });
    if (o.type) await p.check('input[name=requestType][value=' + o.type + ']', { force: true });
    await p.fill('#times', 'Weekday mornings'); await p.fill('#name', o.name ?? 'Jane Doe'); await p.fill('#email', o.email ?? 'jane@example.com');
    await p.fill('#phone', o.phone ?? '226-555-0100'); await p.fill('#message', o.message ?? 'Hello & welcome — first time.');
    await p.check('input[name=consent]', { force: true });
  };
  const noticeText = (p) => p.$eval('[data-notice]', (n) => (n.hidden ? '' : n.innerText.replace(/\s+/g, ' ').trim()));
  const shot = async (p, n) => { await p.waitForTimeout(1200); if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: false }); };

  // 1. success path (desktop)
  let { ctx, p, apiCalls, mailtos } = await mk();
  await p.goto(B + '/book', { waitUntil: 'networkidle' });
  await fillBook(p);
  await p.click('[data-submit]'); await p.waitForSelector('.result.is-shown', { timeout: 8000 });
  const heading = await p.$eval('[data-result] h2', (h) => h.innerText); const res = await p.$eval('[data-result]', (r) => r.innerText.replace(/\s+/g, ' '));
  check('book: success panel shown, form hidden', (await p.$eval('form[data-inquiry]', (f) => f.hidden)) === true && /Test submission received — nothing was sent/.test(heading) && !/has been sent/.test(heading));
  check('book (mock): makes no booking/delivery claim — states nothing was sent and offers the real contact route', !/not confirmed yet|Lise has your|Nothing is booked until you hear/i.test(res) && /nothing has been received by Lise/.test(res));
  check('book (mock): test-mode note, reference, and NO claim of delivery (no "emailed", "has been sent", "Lise has your")', /FDL-[A-Z2-9]{6}/.test(res) && /Test mode/.test(res) && /No email was sent/.test(res) && !/emailed an acknowledgement|has been sent|Lise has your|will reply to confirm/i.test(res) && /hello@fleurdelisehealing\.ca/.test(res), res.slice(0, 300));
  check('book: no mailto: navigation any more', mailtos.length === 0);
  check('book: exactly one API call', apiCalls.length === 1);
  const body = JSON.parse(apiCalls[0].postData()); check('book: payload has token and no honeypot content', body.token === 'good' && body.hp === '' && body.service === 'eft' && body.requestType === 'new' && body.format === 'virtual' && body.consent === true);
  check('book: focus moved to result heading', await p.evaluate(() => document.activeElement.tagName === 'H2'));
  await shot(p, 'book-success-desktop');
  // 'send another'
  await p.click('[data-again]'); check('book: "Send another request" restores a clean form', (await p.inputValue('#name')) === '' && !(await p.$eval('form[data-inquiry]', (f) => f.hidden)));
  await ctx.close();

  // 2. client validation never hits the network
  ({ ctx, p, apiCalls } = await mk()); await p.goto(B + '/book', { waitUntil: 'networkidle' });
  await p.click('[data-submit]'); await p.waitForTimeout(300);
  check('book: empty submit shows errors, makes no API call', apiCalls.length === 0 && (await p.$$eval('.error', (e) => e.filter((x) => x.textContent.trim()).length)) >= 3);
  await ctx.close();

  // 3. server-side validation error shown inline (phone is only validated server-side)
  ({ ctx, p } = await mk()); await p.goto(B + '/book', { waitUntil: 'networkidle' });
  await fillBook(p, { phone: 'call me maybe' }); await p.click('[data-submit]'); await p.waitForTimeout(1200);
  check('book: server validation error appears next to the phone field and takes focus', /doesn’t look quite right/.test(await p.$eval('#phone-err', (e) => e.textContent)) && (await p.evaluate(() => document.activeElement.id)) === 'phone');
  await ctx.close();

  // 4. delivery failure -> notice with fallback, data kept, retry works
  ({ ctx, p, mailtos } = await mk()); await p.goto(B + '/book', { waitUntil: 'networkidle' });
  await fillBook(p, { name: '[test-fail]' }); await p.click('[data-submit]'); await p.waitForSelector('[data-notice]:not([hidden])', { timeout: 8000 });
  let nt = await noticeText(p);
  check('failure: clear message + fallback options', /couldn’t send your request/i.test(nt) && /Nothing has been lost/i.test(nt) && /Email Lise instead/i.test(nt) && /Call \(226\) 346-7206/i.test(nt), nt.slice(0, 200));
  const href = await p.$eval('[data-fallback-mail]', (a) => a.getAttribute('href')); const u = new URL(href);
  check('failure: fallback mailto is prefilled for Lise', u.pathname === 'hello@fleurdelisehealing.ca' && /First-conversation request — Emotional Freedom Technique/.test(u.searchParams.get('subject')) && /Request type: I’m new/.test(u.searchParams.get('body')) && /Hello & welcome/.test(u.searchParams.get('body')));
  check('failure: form still visible with values kept and button re-enabled', (await p.inputValue('#message')).includes('Hello') && !(await p.$eval('[data-submit]', (b) => b.disabled)) && !(await p.$eval('form[data-inquiry]', (f) => f.hidden)));
  check('failure: notice is focused (announced to screen readers)', await p.evaluate(() => document.activeElement.hasAttribute('data-notice')));
  await shot(p, 'book-failure-desktop');
  await p.fill('#name', 'Jane Doe'); await p.click('[data-submit]'); await p.waitForSelector('.result.is-shown', { timeout: 8000 });
  check('failure: retry after a failure succeeds (fresh Turnstile token)', true);
  await ctx.close();

  // 5. acknowledgement failure
  ({ ctx, p } = await mk()); await p.goto(B + '/book', { waitUntil: 'networkidle' });
  await fillBook(p, { name: '[test-ack-fail]' }); await p.click('[data-submit]'); await p.waitForSelector('.result.is-shown', { timeout: 8000 });
  check('ack failure (mock): no "emailed" claim and no "Lise has your" claim; test-mode note shown', (await p.$eval('[data-ack-no]', (e) => e.offsetParent === null)) && (await p.$eval('[data-ack-yes]', (e) => e.offsetParent === null)) && (await p.$eval('[data-mock]', (e) => !e.hidden)));
  await ctx.close();

  // 6. Turnstile verification fails, then passes
  ({ ctx, p } = await mk()); await p.goto(B + '/book', { waitUntil: 'networkidle' });
  await fillBook(p); await p.evaluate(() => { window.__tsToken = 'bad'; window.__ts.o.callback('bad'); });
  await p.click('[data-submit]'); await p.waitForSelector('[data-notice]:not([hidden])', { timeout: 8000 });
  const tn = await noticeText(p); check('turnstile: failed verification shows a retry message and sends nothing', /Please try once more/i.test(tn), tn.slice(0, 160));
  await p.evaluate(() => { window.__tsToken = 'good'; window.__ts.o.callback('good'); }); await p.waitForTimeout(200); await p.click('[data-submit]'); await p.waitForSelector('.result.is-shown', { timeout: 8000 });
  check('turnstile: passes on the next attempt', true);
  await ctx.close();

  // 7. Turnstile script blocked
  ({ ctx, p, apiCalls } = await mk(undefined, { blockTs: true })); await p.goto(B + '/book', { waitUntil: 'networkidle' });
  await fillBook(p); await p.click('[data-submit]'); await p.waitForSelector('[data-notice]:not([hidden])', { timeout: 15000 });
  nt = await noticeText(p);
  check('turnstile blocked/unavailable: explains, nothing sent, offers email fallback', /spam-protection check/i.test(nt) && /Email Lise instead/i.test(nt) && apiCalls.length === 0);
  await ctx.close();

  // 8. network failure
  ({ ctx, p } = await mk()); await p.route('**/api/inquiry', (r) => r.abort()); await p.goto(B + '/book', { waitUntil: 'networkidle' });
  await fillBook(p); await p.click('[data-submit]'); await p.waitForSelector('[data-notice]:not([hidden])', { timeout: 8000 });
  check('network failure: same clear failure state with fallbacks', /couldn’t send your request/i.test(await noticeText(p)));
  await ctx.close();

  // 9. double-click only sends once
  ({ ctx, p, apiCalls } = await mk()); await p.goto(B + '/book', { waitUntil: 'networkidle' });
  await fillBook(p); await p.dblclick('[data-submit]'); await p.waitForSelector('.result.is-shown', { timeout: 8000 });
  check('double submit: one request only', apiCalls.length === 1);
  await ctx.close();

  // 10. contact form + SIT preset
  ({ ctx, p } = await mk()); await p.goto(B + '/contact?interest=sit', { waitUntil: 'networkidle' });
  check('contact: SIT preset selects the topic', (await p.inputValue('#topic')) === 'sit');
  await p.fill('#name', 'Sam'); await p.fill('#email', 'sam@example.com'); await p.check('input[name=consent]', { force: true });
  await p.click('[data-submit]'); await p.waitForSelector('.result.is-shown', { timeout: 8000 });
  const cr = await p.$eval('[data-result]', (r) => r.innerText.replace(/\s+/g, ' '));
  check('contact: success panel (message wording, no appointment claims)', /Test submission received/.test(cr) && !/has been sent|appointment/i.test(cr));
  await ctx.close();

  // 11. rate limit via the API (6th request in window)
  ({ ctx, p } = await mk()); await p.goto(B + '/contact', { waitUntil: 'networkidle' });
  const codes = await p.evaluate(async () => { const out = []; for (let i = 0; i < 8; i++) { const r = await fetch('/api/inquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'contact', name: 'x', email: 'x@example.com', message: 'hi', consent: true, token: 'good' }) }); out.push(r.status); } return out; });
  check('rate limit: requests beyond the window cap get 429', codes.includes(429) && codes[0] === 200, codes.join(','));
  await ctx.close();

  // 12. raw API guards on the real runtime
  const g = (path, init) => fetch(B + path, init).then((r) => r.status);
  check('api: GET -> 405, unknown /api path -> 404, cross-origin POST -> 403', (await g('/api/inquiry')) === 405 && (await g('/api/nothing')) === 404 && (await g('/api/inquiry', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: '{}' })) === 403);
  const asset = await fetch(B + '/about'); check('static pages still served directly with noindex header (staging)', asset.status === 200 && /noindex/.test(asset.headers.get('x-robots-tag') || ''));
  const fontRes = await fetch(B + '/_astro/' + fs.readdirSync('dist/_astro').find((f) => f.endsWith('.woff2'))); check('hashed assets keep immutable caching', /immutable/.test(fontRes.headers.get('cache-control') || ''));

  // 13. accessibility + mobile
  const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js', { paths: [process.env.AXE_DIR || process.cwd()] }), 'utf8');
  ({ ctx, p } = await mk()); await p.goto(B + '/book', { waitUntil: 'networkidle' });
  for (let i = 0; i < 8; i++) await p.keyboard.press('Tab');
  const ring = await p.evaluate(() => { const a = document.activeElement; const s = getComputedStyle(a.nextElementSibling); return { name: a.name, w: parseFloat(s.outlineWidth), style: s.outlineStyle, color: s.outlineColor }; });
  check('a11y: keyboard focus on a choice card has a solid 3px plum outline', ring.name === 'requestType' && ring.w >= 3 && ring.style === 'solid' && /76, 31, 49/.test(ring.color), JSON.stringify(ring));
  await p.goto(B + '/book', { waitUntil: 'networkidle' }); await p.keyboard.press('Tab'); await p.keyboard.press('Enter');
  check('a11y: skip link moves focus into <main>', await p.evaluate(() => document.activeElement.id === 'main'));
  const crumb = await p.$eval('.crumbs a', (a) => { const r = a.getBoundingClientRect(); return { h: r.height, w: r.width }; });
  check('a11y: breadcrumb link target is at least 44px tall', crumb.h >= 44, JSON.stringify(crumb));
  await fillBook(p, { name: '[test-fail]' }); await p.click('[data-submit]'); await p.waitForSelector('[data-notice]:not([hidden])');
  await p.evaluate(axe); let ax = await p.evaluate(() => axe.run()); check('a11y: axe — failure-notice state has 0 violations', ax.violations.length === 0, ax.violations.map((v) => v.id).join(','));
  await p.click('[data-copy]'); await p.waitForTimeout(200);
  await p.fill('#name', 'Jane'); await p.click('[data-submit]'); await p.waitForSelector('.result.is-shown');
  ax = await p.evaluate(() => axe.run()); check('a11y: axe — success state has 0 violations', ax.violations.length === 0, ax.violations.map((v) => v.id).join(','));
  await ctx.close();
  for (const [label, vp] of [['phone', { width: 390, height: 844 }], ['ipad', { width: 820, height: 1180 }]]) {
    ({ ctx, p } = await mk(vp)); await p.goto(B + '/book', { waitUntil: 'networkidle' });
    await fillBook(p, { name: '[test-fail]' }); await p.click('[data-submit]'); await p.waitForSelector('[data-notice]:not([hidden])'); await p.waitForTimeout(500);
    const bad = await p.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, small: [...document.querySelectorAll('[data-notice] a, [data-notice] button, [data-submit]')].filter((e) => e.getBoundingClientRect().height < 44 && e.getBoundingClientRect().height > 0).map((e) => e.textContent.trim().slice(0, 20)) }));
    check(`mobile (${label}): failure notice fits, controls ≥44px`, !bad.overflow && bad.small.length === 0, JSON.stringify(bad));
    await shot(p, `book-failure-${label}`);
    await p.fill('#name', 'Jane'); await p.click('[data-submit]'); await p.waitForSelector('.result.is-shown'); await p.waitForTimeout(400);
    check(`mobile (${label}): success panel fits`, !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
    await shot(p, `book-success-${label}`);
    await ctx.close();
  }

  // 13b. Lise's edits: new vs returning, Reiki in person only, presets, availability copy, virtual guide
  ({ ctx, p, apiCalls } = await mk()); await p.goto(B + '/book', { waitUntil: 'networkidle' });
  check('book: "new" is the default path and both choices are offered side by side', (await p.$eval('input[name=requestType]:checked', (i) => i.value)) === 'new' && (await p.$$eval('input[name=requestType]', (i) => i.length)) === 2);
  const typeLabels = await p.$$eval('input[name=requestType]', (is) => is.map((i) => i.closest('label').innerText.trim()));
  check('book: exact labels "I’m new — request a first conversation" / "I’m returning — request a session"', typeLabels[0] === 'I’m new — request a first conversation' && typeLabels[1] === 'I’m returning — request a session', typeLabels.join(' | '));
  const order = await p.evaluate(() => { const note = document.getElementById('times-note'); const lab = document.querySelector('label[for=times]'); return { before: !!(note.compareDocumentPosition(lab) & Node.DOCUMENT_POSITION_FOLLOWING), text: note.textContent.trim(), ph: document.getElementById('times').placeholder }; });
  check('book: "Evenings and weekends only (Windsor local time)" sits above the availability field, with the new placeholder', order.before && order.text === 'Evenings and weekends only (Windsor local time)' && order.ph === 'e.g. Tuesday evening or Saturday afternoon', JSON.stringify(order));
  // returning path end to end
  await p.check('input[name=requestType][value=returning]', { force: true }); await fillBook(p, { service: 'tarot', format: 'in-person' });
  await p.click('[data-submit]'); await p.waitForSelector('.result.is-shown', { timeout: 8000 });
  const sent2 = JSON.parse(apiCalls[0].postData()); const rtxt = await p.$eval('[data-result]', (r) => r.innerText.replace(/\s+/g, ' '));
  check('returning: payload + success state carry the request type, no booking or payment implied', sent2.requestType === 'returning' && sent2.service === 'tarot' && /I’m returning — request a session · Tarot reading · In person/.test(rtxt) && /nothing was sent/i.test(rtxt) && !/payment (received|taken)|\$\d/i.test(rtxt), rtxt.slice(0, 200));
  await ctx.close();
  for (const [url, svc, typ, fmt] of [['/book?service=reiki', 'reiki', 'new', 'in-person'], ['/book?service=eft&type=returning&format=virtual', 'eft', 'returning', 'virtual'], ['/book?type=returning', null, 'returning', 'either'], ['/book?service=reiki&format=virtual', 'reiki', 'new', 'in-person']]) {
    ({ ctx, p } = await mk()); await p.goto(B + url, { waitUntil: 'networkidle' });
    const st = await p.evaluate(() => ({ svc: document.querySelector('input[name=service]:checked')?.value ?? null, typ: document.querySelector('input[name=requestType]:checked')?.value, fmt: document.querySelector('input[name=format]:checked')?.value }));
    check(`preselect ${url}`, st.svc === svc && st.typ === typ && st.fmt === fmt, JSON.stringify(st));
    await ctx.close();
  }
  ({ ctx, p } = await mk()); await p.goto(B + '/book?service=reiki', { waitUntil: 'networkidle' });
  const vis = () => p.$$eval('input[name=format]', (is) => is.filter((i) => !i.closest('label').hidden && !i.disabled).map((i) => i.value));
  check('Reiki: only "In person" is offered; the hint says Reiki is in person only', JSON.stringify(await vis()) === '["in-person"]' && /Reiki is offered in person only/.test(await p.$eval('[data-format-hint]', (h) => h.textContent)));
  await p.check('input[name=service][value=eft]', { force: true }); await p.check('input[name=format][value=virtual]', { force: true });
  check('EFT: in person / virtual / no preference are all available', JSON.stringify(await vis()) === '["in-person","virtual","either"]');
  await p.check('input[name=service][value=reiki]', { force: true });
  check('switching to Reiki locks to in person', JSON.stringify(await vis()) === '["in-person"]' && (await p.$eval('input[name=format]:checked', (i) => i.value)) === 'in-person');
  await p.check('input[name=service][value=tarot]', { force: true });
  check('switching away restores the options and the visitor\'s earlier choice (virtual)', JSON.stringify(await vis()) === '["in-person","virtual","either"]' && (await p.$eval('input[name=format]:checked', (i) => i.value)) === 'virtual');
  await p.check('input[name=service][value=unsure]', { force: true });
  check('"Not sure yet" keeps all options and explains Reiki is in person only', JSON.stringify(await vis()) === '["in-person","virtual","either"]' && /Reiki is offered in person only/.test(await p.$eval('[data-format-hint]', (h) => h.textContent)));
  // a tampered/direct API call must be refused by the Worker as well
  const direct = await p.evaluate(async () => { const r = await fetch('/api/inquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'book', requestType: 'new', name: 'T', email: 't@example.com', service: 'reiki', format: 'virtual', consent: true, token: 'good' }) }); return { s: r.status, j: await r.json() }; });
  check('Worker rejects virtual Reiki sent directly to /api/inquiry (422, format error)', direct.s === 422 && !!direct.j.errors?.format, JSON.stringify(direct.j.errors));
  const noType = await p.evaluate(async () => { const r = await fetch('/api/inquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'book', name: 'T', email: 't@example.com', service: 'eft', format: 'virtual', consent: true, token: 'good' }) }); return r.status; });
  check('Worker requires the request type for bookings (422)', noType === 422);
  // keyboard: radios behave as a group
  await p.goto(B + '/book', { waitUntil: 'networkidle' }); await p.focus('input[name=requestType][value=new]'); await p.keyboard.press('ArrowDown');
  check('keyboard: arrow keys move between "new" and "returning"', (await p.$eval('input[name=requestType]:checked', (i) => i.value)) === 'returning');
  const headings = await p.$$eval('h1', (h) => h.length); check('book: exactly one <h1>', headings === 1);
  await ctx.close();
  // service pages + guide
  ({ ctx, p } = await mk());
  const links = {}; for (const u of ['/services/reiki', '/services/eft', '/services/tarot', '/book', '/services']) { await p.goto(B + u, { waitUntil: 'networkidle' }); links[u] = await p.$$eval('a[href="/virtual-session"]', (a) => a.length); }
  check('virtual guide is linked from EFT, tarot, /book and /services — and NOT from the Reiki page', links['/services/eft'] > 0 && links['/services/tarot'] > 0 && links['/book'] > 0 && links['/services'] > 0 && links['/services/reiki'] === 0, JSON.stringify(links));
  await p.goto(B + '/virtual-session', { waitUntil: 'networkidle' }); const guide = (await p.$eval('main', (m) => m.innerText)).replace(/\s+/g, ' ');
  check('virtual guide covers Zoom link, camera, quiet space, charging, water/tissues/pen & paper, optional crystal; EFT and tarot only', ['Zoom link', 'camera on', 'quiet', 'charge', 'water', 'tissues', 'pen and paper', 'crystal'].every((t) => new RegExp(t, 'i').test(guide)) && /Reiki is offered in person only/.test(guide) && !/\bSIT\b|Subconscious/i.test(guide));
  const priceText = {}; for (const u of ['/services/reiki', '/services/eft', '/services/tarot', '/services']) { await p.goto(B + u, { waitUntil: 'networkidle' }); priceText[u] = (await p.$eval('main', (m) => m.innerText)).replace(/\s+/g, ' '); }
  check('session details: Reiki $80 · 60 minutes · in person only · $16 deposit', /\$80 CAD/.test(priceText['/services/reiki']) && /60 minutes/.test(priceText['/services/reiki']) && /In person only/.test(priceText['/services/reiki']) && /\$16 CAD \(20% of \$80 CAD\)/.test(priceText['/services/reiki']));
  check('session details: EFT $65 · 60 minutes · in person or virtual · $13 deposit', /\$65 CAD/.test(priceText['/services/eft']) && /60 minutes/.test(priceText['/services/eft']) && /In person or virtual/.test(priceText['/services/eft']) && /\$13 CAD \(20% of \$65 CAD\)/.test(priceText['/services/eft']));
  check('session details: Tarot $75 · 40–60 minutes (full hour reserved) · in person or virtual · $15 deposit · "Tarot for the Soul" · no "78 cards"', /\$75 CAD/.test(priceText['/services/tarot']) && /40–60 minutes/.test(priceText['/services/tarot']) && /full hour/i.test(priceText['/services/tarot']) && /\$15 CAD \(20% of \$75 CAD\)/.test(priceText['/services/tarot']) && /Tarot for the Soul/.test(priceText['/services/tarot']) && !/78/.test(priceText['/services/tarot']));
  check('deposit terms staged: 20%, secure link, non-refundable < 48 hours; no payment taken by the request', /secure link/.test(priceText['/services/eft']) && /non-refundable/.test(priceText['/services/eft']) && /48 hours/.test(priceText['/services/eft']) && /doesn’t involve payment/.test(priceText['/services/eft']));
  check('/services: heading, explicit lead, per-service expectation + price line', /Find the support that feels right for you\./.test(priceText['/services']) && /Reiki is offered in person in Windsor, Ontario\. EFT and tarot readings are available in person or virtually\./.test(priceText['/services']) && /60 MIN · \$80 CAD · IN PERSON ONLY/i.test(priceText['/services']));
  await p.goto(B + '/', { waitUntil: 'networkidle' }); const home = (await p.$eval('main', (m) => m.innerText)).replace(/\s+/g, ' ');
  check('home: tagline kept; Meet Lise reads "Certified Master Usui Reiki Practitioner since 2023 · Tarot since 2003"', /Come as you are\./.test(home) && /Bloom at your own pace\./.test(home) && /Certified Master Usui Reiki Practitioner since 2023\s*·\s*Tarot since 2003/.test(home));
  await p.goto(B + '/about', { waitUntil: 'networkidle' }); check('about: LGBTQ+ welcome line present in the welcoming-space section', /LGBTQ\+ clients are welcome and affirmed here\./.test((await p.$eval('#wel-h', (h) => h.closest('section').innerText)).replace(/\s+/g, ' ')));
  await p.goto(B + '/services/eft', { waitUntil: 'networkidle' }); const expEft = (await p.$eval('#ex-h', (h) => h.closest('section').innerText)).replace(/\s+/g, ' ');
  await p.goto(B + '/services/reiki', { waitUntil: 'networkidle' }); const expR = (await p.$eval('#ex-h', (h) => h.closest('section').innerText)).replace(/\s+/g, ' ');
  await p.goto(B + '/services/tarot', { waitUntil: 'networkidle' }); const expT = (await p.$eval('#ex-h', (h) => h.closest('section').innerText)).replace(/\s+/g, ' ');
  check('"what to expect" differs per service (no identical cards) and avoids condition/outcome claims', new Set([expR, expEft, expT]).size === 3 && !/nothing to prepare|phobia|anxiety|cure|treat|heal(s|ing) the|ill\b/i.test(expR + expEft + expT) && /massage table/.test(expR) && /clearing statements/.test(expEft) && /more than one deck/.test(expT));
  await ctx.close();

  // 14. server logs: no PII, mock emails logged as metadata only
  await new Promise((r) => setTimeout(r, 500));
  const all = logs.join('');
  check('worker logs: mock emails recorded, no names/emails/message text', /\[mock-email\]/.test(all) && !/jane@example|Jane Doe|Hello & welcome|sam@example/i.test(all));

  await browser.close(); wr.kill('SIGTERM'); stub.close();
  const failed = results.filter((r) => !r[0]);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); try { wr.kill('SIGTERM'); } catch {} process.exit(1); });
