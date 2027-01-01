const { test, expect } = require('@playwright/test');

const baseURL = process.env.BASE_URL || 'https://jntuacepstudentshub.runs-at.dev/';
const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];

test('live site loads and primary navigation works', async ({ page }, testInfo) => {
  page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push({ text: msg.text(), url: page.url() }); });
  page.on('pageerror', error => pageErrors.push({ message: error.message, url: page.url() }));
  page.on('requestfailed', request => failedRequests.push({ url: request.url(), error: request.failure()?.errorText || 'request failed', resourceType: request.resourceType() }));

  const response = await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  expect(response, 'No HTTP response from deployed website').not.toBeNull();
  expect(response.status(), 'Website returned an HTTP error').toBeLessThan(400);
  await expect(page).toHaveTitle(/JNTUA|Student Hub/i);
  await expect(page.locator('#page-home')).toBeVisible({ timeout: 20000 });
  const customCssLoaded = await page.evaluate(() => [...document.styleSheets].some(sheet => sheet.href && sheet.href.includes('custom-overrides.css')));
  expect(customCssLoaded, 'The user customization stylesheet must load successfully').toBe(true);
  await page.screenshot({ path: 'test-results/live-home.png', fullPage: true });

  const navButtons = page.locator('.nav-dock button:visible');
  const navCount = await navButtons.count();
  expect(navCount, 'Bottom navigation must contain exactly five tools').toBe(5);
  const expectedTools = ['Results', 'PQP', 'Home', 'CGPA', 'SGPA'];
  const actualTools = [];
  for (let i = 0; i < navCount; i++) actualTools.push((await navButtons.nth(i).locator('span').last().innerText()).trim().replace(/\s+/g, ' '));
  expect(actualTools).toEqual(expectedTools);
  const navigation = [];
  for (let i = 0; i < navCount; i++) {
    const button = navButtons.nth(i);
    const label = (await button.locator('span').last().innerText()).trim().replace(/\s+/g, ' ') || `navigation-${i + 1}`;
    await button.click();
    await page.waitForTimeout(250);
    const activePages = await page.locator('.page.active').count();
    navigation.push({ label, activePages });
    expect(activePages, `Navigation "${label}" must activate exactly one page`).toBe(1);
  }

  expect(failedRequests.some(item => item.url.includes('robot-settings.css')), 'Missing robot-settings.css request must be removed').toBe(false);
  const dimensions = await page.evaluate(() => ({ viewportWidth: document.documentElement.clientWidth, documentWidth: document.documentElement.scrollWidth }));
  expect(dimensions.documentWidth, 'Desktop page has horizontal overflow').toBeLessThanOrEqual(dimensions.viewportWidth + 1);
  expect(pageErrors, 'Uncaught JavaScript errors were detected').toEqual([]);

  await testInfo.attach('live-site-report.json', {
    body: Buffer.from(JSON.stringify({ baseURL, checkedAt: new Date().toISOString(), httpStatus: response.status(), title: await page.title(), navigation, dimensions, consoleErrors, pageErrors, failedRequests }, null, 2)),
    contentType: 'application/json'
  });
});

test('mobile PWA viewport loads and bottom navigation fits', async ({ browser }, testInfo) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  expect(response).not.toBeNull();
  expect(response.status()).toBeLessThan(400);
  await expect(page.locator('#page-home')).toBeVisible({ timeout: 20000 });
  const robot = page.locator('#page-home .home-dance-robot');
  await expect(robot).toBeVisible();
  const homeMotion = await page.locator('#page-home .page.active, #page-home').first().evaluate(el => getComputedStyle(el).animationName);
  expect(homeMotion).toBe('none');
  const nav = page.locator('.nav-dock');
  await expect(nav).toBeVisible();
  const navBox = await nav.boundingBox();
  expect(navBox).not.toBeNull();
  expect(navBox.x).toBeGreaterThanOrEqual(0);
  expect(navBox.x + navBox.width).toBeLessThanOrEqual(391);
  const dimensions = await page.evaluate(() => ({ viewportWidth: document.documentElement.clientWidth, documentWidth: document.documentElement.scrollWidth }));
  expect(dimensions.documentWidth, 'Mobile page has horizontal overflow').toBeLessThanOrEqual(dimensions.viewportWidth + 1);
  expect(errors, 'Mobile viewport produced uncaught JavaScript errors').toEqual([]);
  await page.screenshot({ path: 'test-results/live-mobile-home.png', fullPage: true });
  await testInfo.attach('mobile-report.json', { body: Buffer.from(JSON.stringify({ baseURL, dimensions, navBox, pageErrors: errors }, null, 2)), contentType: 'application/json' });
  await context.close();
});

test('results archive filters R20 1-2 and opens individual official links', async ({ page }) => {
  const response = await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  expect(response).not.toBeNull();
  await expect(page.locator('#page-home')).toBeVisible({ timeout: 20000 });
  await page.locator('.nav-dock button[data-page="results"]').click();
  await expect.poll(async () => page.locator('#resultsRegulations .reg-chip').count(), { timeout: 45000 }).toBeGreaterThan(0);
  await page.locator('#resultsRegulations .reg-chip').filter({ hasText: /^R20$/ }).click();
  await expect.poll(async () => page.locator('#resultsSemesters .result-semester').count(), { timeout: 15000 }).toBeGreaterThan(0);
  const semester = page.locator('#resultsSemesters .result-semester').filter({ hasText: /^1-2$/ });
  await expect(semester, 'R20 1-2 should have its own result links').toBeVisible();
  await semester.click();
  await expect.poll(async () => page.locator('#resultsList .result-card').count(), { timeout: 15000 }).toBeGreaterThan(0);
  const links = await page.locator('#resultsList .result-open').evaluateAll(nodes => nodes.map(node => node.href));
  expect(links.length).toBeGreaterThan(0);
  for (const href of links) {
    expect(href).toMatch(/^https:\/\/(www\.)?jntuacep\.ac\.in\/results\/get-results\?rid=r[\w-]+$/i);
    expect(href).not.toBe('https://jntuacep.ac.in/results/');
  }
});

test('visible form fields have labels and stable identifiers', async ({ page }) => {
  await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.locator('.nav-dock button[data-page="sgpa"]').click();
  await page.locator('#sgpaSubjectsStep').evaluate(el => { el.hidden = false; });
  await page.locator('#addSubject').click();
  await page.locator('.nav-dock button[data-page="cgpa"]').click();
  await page.locator('#addCgpaRow').click();
  const problems = await page.locator('input, select, textarea').evaluateAll(nodes => nodes
    .filter(node => node.getClientRects().length > 0)
    .map(node => ({
      tag: node.tagName.toLowerCase(),
      id: node.id,
      name: node.getAttribute('name'),
      labels: node.labels ? node.labels.length : 0,
      ariaLabel: node.getAttribute('aria-label'),
      ariaLabelledby: node.getAttribute('aria-labelledby')
    }))
    .filter(field => (!field.id && !field.name) ||
      (!field.labels && !field.ariaLabel && !field.ariaLabelledby)));
  expect(problems, 'Every visible form field must have a label and a stable id or name').toEqual([]);
});
