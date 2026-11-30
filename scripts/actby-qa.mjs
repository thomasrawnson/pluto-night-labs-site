// QA for /actby/: viewports, tap targets, closed waitlist, links and axe.
// Run against a preview server:  npm run build && npm run preview &  npm run qa:actby
// BROWSER VIEWPORT PASS / AUTOMATED PASS evidence only; not physical-device evidence.
import { chromium } from 'playwright-core';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const baseURL = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4321';
// Uses the headless shell already in the Playwright cache. Override with CHROME_PATH only if you must.
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
const cache = path.join(homedir(), 'Library/Caches/ms-playwright');
const shellDir = readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
const shellBin = shellDir && readdirSync(path.join(cache, shellDir)).map((d) => path.join(cache, shellDir, d, 'chrome-headless-shell')).find((f) => { try { return readdirSync(path.dirname(f)).includes('chrome-headless-shell'); } catch { return false; } });
const chromePath = process.env.CHROME_PATH ?? shellBin;
if (!chromePath) throw new Error('No headless shell found in the Playwright cache; set CHROME_PATH.');
const axePath = process.env.AXE_PATH; // path to an existing axe-core axe.min.js (no install performed)
const outputDir = path.resolve(process.env.QA_OUTPUT_DIR ?? 'docs/screenshots/act-008');
const route = '/actby/';
const failures = [];
const notes = [];
const fail = (msg) => failures.push(msg);

await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: chromePath });

const viewports = [
  { name: 'actby-320x680', width: 320, height: 680 },
  { name: 'actby-390x844', width: 390, height: 844 },
  { name: 'actby-430x932', width: 430, height: 932 },
  { name: 'actby-1440x900', width: 1440, height: 900 },
];

// 1. Viewports: no horizontal scroll, readable text, tap targets >= 44px, no console errors.
for (const vp of viewports) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 600 });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  const res = await page.goto(baseURL + route, { waitUntil: 'networkidle' });
  if (!res?.ok()) fail(`${vp.name}: HTTP ${res?.status()}`);

  const m = await page.evaluate(() => {
    const root = document.querySelector('.actby');
    const vw = window.innerWidth;
    const small = [];
    const targets = root.querySelectorAll('a[href], button, summary, input:not([type=hidden])');
    for (const el of targets) {
      // Checkbox/radio: the clickable area is the wrapping label.
      const box = (el.matches('input[type=checkbox], input[type=radio]') ? el.closest('label') ?? el : el).getBoundingClientRect();
      if (box.width === 0 && box.height === 0) continue;
      if (box.height < 43.5 || box.width < 43.5) small.push(`${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('name') || '').trim().slice(0, 30)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
    }
    let minFont = 99;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (!n.textContent.trim()) continue;
      const fs = parseFloat(getComputedStyle(n.parentElement).fontSize);
      if (fs < minFont) minFont = fs;
    }
    const overflowing = [...root.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > vw + 0.5 && getComputedStyle(e).position !== 'fixed').slice(0, 5).map((e) => e.tagName + '.' + e.className);
    return { vw, docW: document.documentElement.scrollWidth, bodyW: document.body.scrollWidth, small, minFont, overflowing };
  });
  if (Math.max(m.docW, m.bodyW) > m.vw) fail(`${vp.name}: horizontal scroll (${Math.max(m.docW, m.bodyW)} > ${m.vw})`);
  if (m.overflowing.length) fail(`${vp.name}: elements past the viewport edge: ${m.overflowing.join(', ')}`);
  if (m.small.length) fail(`${vp.name}: tap targets under 44px: ${m.small.join('; ')}`);
  if (m.minFont < 12) fail(`${vp.name}: smallest text ${m.minFont}px`);
  if (consoleErrors.length) fail(`${vp.name}: console errors: ${consoleErrors.join(' | ')}`);
  notes.push(`${vp.name}: width ${m.vw}, doc ${m.docW}, min font ${m.minFont}px, small targets ${m.small.length}`);
  // Lazy images are blank in a full-page screenshot unless loaded first; this also catches broken ones.
  const broken = await page.evaluate(async () => {
    const images = [...document.querySelectorAll('.actby img')];
    await Promise.all(images.map((img) => { img.loading = 'eager'; return img.decode().catch(() => {}); }));
    return images.filter((img) => !img.naturalWidth).map((img) => img.getAttribute('src'));
  });
  if (broken.length) fail(`${vp.name}: images did not load: ${broken.join(', ')}`);
  await page.screenshot({ path: path.join(outputDir, `${vp.name}.png`), fullPage: true });
  await context.close();
}

// 2. The waitlist is closed: no form, mailto, price or sign-up wording; the app privacy link stays.
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(baseURL + route, { waitUntil: 'networkidle' });
  const found = await page.evaluate(() => {
    const root = document.querySelector('.actby');
    return {
      controls: root.querySelectorAll('form, input, button').length,
      mailto: root.querySelectorAll('a[href^="mailto:"]').length,
      text: root.textContent + ' ' + document.title + ' ' + (document.querySelector('meta[name="description"]')?.content ?? ''),
      privacy: root.querySelectorAll('a[href="/actby/privacy/"]').length,
      deadAnchors: [...root.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')).filter((h) => !document.querySelector(h)),
    };
  });
  if (found.controls) fail(`waitlist: ${found.controls} form controls still on the page`);
  if (found.mailto) fail('waitlist: a mailto link is still on the page');
  if (/waitlist|£|what would you pay|early design/i.test(found.text)) fail('waitlist: sign-up, price or "early design" wording still on the page');
  if (!/private testing/i.test(found.text)) fail('copy: "private testing" missing');
  if (!found.privacy) fail('links: no link to /actby/privacy/');
  if (found.deadAnchors.length) fail(`links: anchors with no target: ${found.deadAnchors.join(', ')}`);
  for (const other of ['/software/', '/products/']) {
    const res = await page.goto(baseURL + other, { waitUntil: 'networkidle' });
    if (!res?.ok()) fail(`${other}: HTTP ${res?.status()}`);
    if (/waitlist/i.test(await page.locator('body').innerText())) fail(`${other}: still mentions a waitlist`);
    if (!(await page.locator('a[href="/actby/"]').count())) fail(`${other}: Actby link missing`);
  }
  const res = await page.goto(baseURL + '/actby/privacy/', { waitUntil: 'networkidle' });
  if (!res?.ok()) fail(`/actby/privacy/: HTTP ${res?.status()}`);
  notes.push('waitlist closed checks run on /actby/, /software/, /products/, /actby/privacy/');
  await context.close();
}

// 3. axe on /actby/ at mobile and desktop (serious + critical must be zero).
if (!axePath) {
  fail('axe: AXE_PATH not set (point it at an existing axe.min.js)');
} else {
  const axeSource = await readFile(axePath, 'utf8');
  for (const vp of [viewports[1], viewports[3]]) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    await page.goto(baseURL + route, { waitUntil: 'networkidle' });
    await page.evaluate(axeSource);
    const result = await page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } }));
    const bad = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    for (const v of bad) fail(`axe ${vp.name} ${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    const minor = result.violations.filter((v) => !bad.includes(v));
    notes.push(`axe ${vp.name} (${result.testEngine.name} ${result.testEngine.version}): ${result.violations.length} violations, ${bad.length} serious/critical${minor.length ? ' (other: ' + minor.map((v) => `${v.id}/${v.impact}`).join(', ') + ')' : ''}; ${result.passes.length} rules passed`);
    await context.close();
  }
}

await browser.close();
console.log(notes.join('\n'));
if (failures.length) {
  console.error('\nFAIL\n' + failures.map((f) => ' - ' + f).join('\n'));
  process.exit(1);
}
console.log('\nPASS (browser viewport + automated; not physical-device evidence)');
