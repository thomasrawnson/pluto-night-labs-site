import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const baseURL = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4324';
const chromePath = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const outputDir = path.resolve(process.env.QA_OUTPUT_DIR ?? 'docs/screenshots/sp-web-02');
const failures = [];
const results = [];

await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: chromePath });

const expected = {
  '/shelfpick/': {
    title: 'ShelfPick — Find the right board game for tonight',
    description: 'Pick a game from your board-game collection based on who’s playing, track your plays and import your BoardGameGeek collection. Free for iPhone and Android.',
    socialImage: 'social-tonights-pick.jpg',
    socialSize: '1200×627',
  },
  '/shelfpick/support/': {
    title: 'ShelfPick Support | Pluto Night Labs',
    description: 'Help with your ShelfPick account, collection, BoardGameGeek import, Picker, play history, ShelfPick Pro purchases and account deletion.',
    socialImage: 'social-profile-1024.png',
    socialSize: '1024×1024',
  },
};

async function auditContrast(page) {
  return page.evaluate(() => {
    const parse = value => {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1].split(/[ ,/]+/).map(Number);
      return { r: parts[0], g: parts[1], b: parts[2], a: Number.isFinite(parts[3]) ? parts[3] : 1 };
    };
    const luminance = color => {
      const channel = value => {
        const normal = value / 255;
        return normal <= .04045 ? normal / 12.92 : ((normal + .055) / 1.055) ** 2.4;
      };
      return .2126 * channel(color.r) + .7152 * channel(color.g) + .0722 * channel(color.b);
    };
    const ratio = (foreground, background) => {
      const first = luminance(foreground);
      const second = luminance(background);
      return (Math.max(first, second) + .05) / (Math.min(first, second) + .05);
    };
    return [...document.querySelectorAll('.shelfpick-page *')].flatMap(element => {
      if (![...element.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim())) return [];
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      if (style.display === 'none' || style.visibility === 'hidden' || rect.width === 0 || rect.height === 0) return [];
      let ancestor = element;
      let background = null;
      while (ancestor && !background) {
        const candidate = parse(getComputedStyle(ancestor).backgroundColor);
        if (candidate?.a > .95) background = candidate;
        ancestor = ancestor.parentElement;
      }
      const foreground = parse(style.color);
      if (!foreground || !background) return [];
      const contrast = ratio(foreground, background);
      const size = Number.parseFloat(style.fontSize);
      const weight = Number.parseInt(style.fontWeight, 10) || 400;
      const minimum = size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5;
      return contrast + .01 < minimum ? [{ text: element.textContent.trim().slice(0, 80), contrast, minimum }] : [];
    });
  });
}

async function inspect({ name, route, viewport, colorScheme = 'light', screenshot = false }) {
  const context = await browser.newContext({ viewport, colorScheme });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', error => consoleErrors.push(error.message));
  const response = await page.goto(`${baseURL}${route}`, { waitUntil: 'networkidle' });
  if (!response?.ok()) failures.push(`${name}: HTTP ${response?.status() ?? 'no response'}`);
  if (route === '/shelfpick/') {
    const shifts = await page.evaluate(async () => {
      const entries = [];
      const observer = new PerformanceObserver(list => entries.push(...list.getEntries()));
      observer.observe({ type: 'layout-shift', buffered: true });
      await document.fonts.ready;
      await Promise.all([...document.querySelectorAll('.shelfpick-page img')].map(async image => {
        image.loading = 'eager';
        await image.decode();
      }));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      entries.push(...observer.takeRecords());
      observer.disconnect();
      return entries.filter(entry => !entry.hadRecentInput).reduce((total, entry) => total + entry.value, 0);
    });
    if (shifts > 0.1) failures.push(`${name}: layout-shift score exceeds 0.1 (${shifts})`);
  }

  const metrics = await page.evaluate(() => {
    const root = document.querySelector('.shelfpick-page');
    const images = [...document.images].map(image => ({ src: image.getAttribute('src'), complete: image.complete, naturalWidth: image.naturalWidth }));
    const canonical = document.querySelector('link[rel="canonical"]')?.href;
    const ogImage = document.querySelector('meta[property="og:image"]')?.content;
    const ogUrl = document.querySelector('meta[property="og:url"]')?.content;
    const ogWidth = document.querySelector('meta[property="og:image:width"]')?.content;
    const ogHeight = document.querySelector('meta[property="og:image:height"]')?.content;
    return {
      viewportWidth: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.content,
      canonical,
      ogUrl,
      ogImage,
      socialSize: [ogWidth, ogHeight].join('×'),
      background: root ? getComputedStyle(root).backgroundColor : '',
      images,
      forms: document.forms.length,
      text: document.body.innerText,
    };
  });
  const width = Math.max(metrics.documentWidth, metrics.bodyWidth);
  if (width > metrics.viewportWidth) failures.push(`${name}: horizontal overflow (${width} > ${metrics.viewportWidth})`);
  if (metrics.title !== expected[route].title) failures.push(`${name}: unexpected title ${JSON.stringify(metrics.title)}`);
  if (metrics.description !== expected[route].description) failures.push(`${name}: unexpected description`);
  const expectedCanonical = `https://plutonightlabs.com${route}`;
  if (metrics.canonical !== expectedCanonical || metrics.ogUrl !== expectedCanonical) failures.push(`${name}: canonical/og:url mismatch`);
  const expectedSocialImage = `https://plutonightlabs.com/images/shelfpick/${expected[route].socialImage}`;
  if (metrics.ogImage !== expectedSocialImage || metrics.socialSize !== expected[route].socialSize) failures.push(`${name}: ShelfPick social image metadata mismatch`);
  if (metrics.images.some(image => !image.complete || image.naturalWidth === 0)) failures.push(`${name}: unloaded image ${JSON.stringify(metrics.images)}`);
  if (consoleErrors.length) failures.push(`${name}: console errors: ${consoleErrors.join(' | ')}`);
  if (/QR voting|£3\.99|Buy Pro|purchase Pro/i.test(metrics.text)) failures.push(`${name}: unavailable feature or purchase copy found`);
  const storeUrl = 'https://apps.apple.com/gb/app/id6833957995';
  const headerStoreLinks = await page.locator(`.site-header a[href="${storeUrl}"]`).count();
  if (headerStoreLinks !== (route === '/shelfpick/' ? 0 : 1)) failures.push(`${name}: unexpected header App Store link count`);
  if (route === '/shelfpick/') {
    const storeLinks = page.locator(`.shelfpick-page a[href="${storeUrl}"]`);
    if (await storeLinks.count() !== 2) failures.push(`${name}: expected two App Store links`);
    if (await page.getByRole('link', { name: 'Download on the App Store' }).count() !== 2) failures.push(`${name}: download links need clear accessible names`);
    if (await page.locator('.shelfpick-page a[href="https://play.google.com/store/apps/details?id=com.plutonightlabs.shelfpick"]').count() !== 2 || await page.getByRole('link', { name: 'Get it on Google Play' }).count() !== 2) failures.push(`${name}: expected two named Google Play links`);
    if (await page.locator('.sp-platform', { hasText: 'Free for iPhone and Android' }).count() !== 2) failures.push(`${name}: Android status missing`);

    const primaryPhone = page.locator('.sp-hero-stage img');
    if (!/^\/images\/shelfpick\/store\/(real|fictional)\/default\/01-pick\.webp$/.test(await primaryPhone.getAttribute('src') ?? '')) failures.push(`${name}: the Picker result must lead the hero`);
    const download = await storeLinks.first().boundingBox();
    const phone = await primaryPhone.boundingBox();
    if (!download || download.y + download.height > viewport.height || !phone || phone.y >= viewport.height) {
      failures.push(`${name}: download button and start of the Picker preview must fit in the first view`);
    }

    if (await page.locator('.sp-shot-grid img[alt]:not([alt=""])').count() !== 5 ||
        await page.locator('.sp-feature-cards img[alt]:not([alt=""])').count() !== 3) failures.push(`${name}: store graphics need five gallery and three feature screens, all described`);
    for (const link of ['support', 'privacy', 'terms']) {
      if (await page.locator(`.sp-resources a[href="/shelfpick/${link}/"]`).count() !== 1) failures.push(`${name}: ShelfPick ${link} link missing`);
    }

    // Instant scrolling, so a smooth scroll from tabbing cannot override the reset to the top below.
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
    await page.keyboard.press('Tab');
    let focusedDownloads = 0;
    for (let tab = 0; tab < 60; tab += 1) {
      const focus = await page.evaluate(url => {
        const element = document.activeElement;
        return element instanceof HTMLAnchorElement && element.href === url
          ? getComputedStyle(element).outlineStyle
          : null;
      }, storeUrl);
      if (focus === 'none') failures.push(`${name}: App Store link focus is not visible`);
      if (focus) focusedDownloads += 1;
      if (focusedDownloads === 2) break;
      await page.keyboard.press('Tab');
    }
    if (focusedDownloads !== 2) failures.push(`${name}: keyboard navigation did not reach both download links`);
    await page.evaluate(() => {
      document.activeElement?.blur();
      window.scrollTo(0, 0);
    });
    await page.waitForFunction(() => window.scrollY === 0);
  }
  if (await page.locator('footer.night-footer a[href="/privacy/"]').count() !== 1) failures.push(`${name}: global studio privacy link missing or duplicated`);
  if (route === '/shelfpick/support/' && metrics.forms !== 0) failures.push(`${name}: support page must not add a form`);
  const contrastIssues = await auditContrast(page);
  if (contrastIssues.length) failures.push(`${name}: contrast failures ${JSON.stringify(contrastIssues)}`);

  const screenshotPath = screenshot ? path.join(outputDir, `${name}.png`) : null;
  if (screenshotPath) await page.screenshot({ path: screenshotPath, fullPage: true });

  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => {
    const element = document.activeElement;
    if (!(element instanceof HTMLElement)) return null;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return { tag: element.tagName, text: element.innerText || element.getAttribute('aria-label'), outline: style.outlineStyle, width: rect.width, height: rect.height };
  });
  if (!focused || focused.outline === 'none' || focused.width <= 0 || focused.height <= 0) failures.push(`${name}: first keyboard focus is not visibly rendered ${JSON.stringify(focused)}`);

  results.push({ name, route, viewport, colorScheme, background: metrics.background, screenshot: screenshotPath });
  await context.close();
}

await inspect({ name: 'landing-mobile-390x844', route: '/shelfpick/', viewport: { width: 390, height: 844 }, screenshot: true });
await inspect({ name: 'landing-mobile-320x568', route: '/shelfpick/', viewport: { width: 320, height: 568 }, screenshot: true });
await inspect({ name: 'landing-mobile-430x932', route: '/shelfpick/', viewport: { width: 430, height: 932 }, screenshot: true });
await inspect({ name: 'landing-tablet-768x1024', route: '/shelfpick/', viewport: { width: 768, height: 1024 }, screenshot: true });
await inspect({ name: 'landing-tablet-1024x900', route: '/shelfpick/', viewport: { width: 1024, height: 900 }, screenshot: true });
await inspect({ name: 'landing-desktop-1440x900', route: '/shelfpick/', viewport: { width: 1440, height: 900 }, screenshot: true });
await inspect({ name: 'support-mobile-390x844', route: '/shelfpick/support/', viewport: { width: 390, height: 844 }, screenshot: true });
await inspect({ name: 'support-mobile-320x568', route: '/shelfpick/support/', viewport: { width: 320, height: 568 } });
await inspect({ name: 'support-desktop-1440x900', route: '/shelfpick/support/', viewport: { width: 1440, height: 900 }, screenshot: true });
await inspect({ name: 'landing-dark-390x844', route: '/shelfpick/', viewport: { width: 390, height: 844 }, colorScheme: 'dark', screenshot: true });
await inspect({ name: 'support-dark-1440x900', route: '/shelfpick/support/', viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });

const linkContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const linkPage = await linkContext.newPage();
for (const route of Object.keys(expected)) {
  await linkPage.goto(`${baseURL}${route}`, { waitUntil: 'networkidle' });
  const hrefs = await linkPage.locator('a[href]').evaluateAll(nodes => [...new Set(nodes.map(node => node.getAttribute('href')).filter(Boolean))]);
  for (const href of hrefs) {
    if (href.startsWith('mailto:')) continue;
    const url = new URL(href, `${baseURL}${route}`);
    if (url.origin !== new URL(baseURL).origin) continue;
    const response = await linkPage.request.get(url.href);
    if (!response.ok()) failures.push(`${route}: internal link ${url.pathname} returned ${response.status()}`);
    if (url.hash && !new RegExp(`id=["']${url.hash.slice(1)}["']`).test(await response.text())) {
      failures.push(`${route}: missing anchor ${href}`);
    }
  }
}
await linkPage.goto(`${baseURL}/products/shelfpick/`, { waitUntil: 'networkidle' });
if (!linkPage.url().endsWith('/shelfpick/')) failures.push('legacy ShelfPick URL does not redirect to /shelfpick/');
await linkPage.goto(`${baseURL}/software/`, { waitUntil: 'networkidle' });
if (!await linkPage.locator('a[href="/shelfpick/"]').count()) failures.push('/software/: ShelfPick does not link to the approved route');

const brokenPage = await linkContext.newPage();
await brokenPage.route('**/images/shelfpick/store/*/default/01-pick.webp', route => route.abort());
await brokenPage.goto(`${baseURL}/shelfpick/`, { waitUntil: 'networkidle' });
const fallback = await brokenPage.locator('.sp-hero-stage img').evaluate(image => {
  const rect = image.getBoundingClientRect();
  return { complete: image.complete, naturalWidth: image.naturalWidth, width: rect.width, height: rect.height, alt: image.alt };
});
if (fallback.naturalWidth !== 0 || fallback.width < 200 || fallback.height < 400 || !fallback.alt) failures.push(`missing-image fallback collapsed: ${JSON.stringify(fallback)}`);

await linkContext.close();
await browser.close();

console.log(JSON.stringify({ baseURL, results, failures }, null, 2));
if (failures.length) process.exitCode = 1;
