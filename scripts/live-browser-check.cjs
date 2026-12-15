const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const target = (process.env.TARGET_URL || 'https://jntuacepstudentshub.runs-at.dev/').trim();
const out = path.resolve('artifacts/live-check');
fs.mkdirSync(path.join(out, 'videos'), { recursive: true });
const report = { target, startedAt: new Date().toISOString(), environments: [], summary: { passed: 0, warnings: 0, failures: 0 }, notes: [
  'Automated browser smoke check, not a complete functional audit.',
  'Mobile viewport emulation is not the same as testing an installed PWA or native APK.',
  'No forms are submitted and no account or student data is changed.'
] };
function count(s) { if (s === 'passed') report.summary.passed++; else if (s === 'warning') report.summary.warnings++; else report.summary.failures++; }

async function inspect(name, viewport, mobile) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, recordVideo: { dir: path.join(out, 'videos'), size: { width: 1280, height: 900 } } });
  const page = await context.newPage();
  const env = { name, viewport: viewport.width + 'x' + viewport.height, finalUrl: null, title: '', checks: [], consoleErrors: [], pageErrors: [], failedRequests: [], httpErrors: [], links: [], linkProbes: [] };
  page.on('console', m => { if (m.type() === 'error') env.consoleErrors.push(m.text()); });
  page.on('pageerror', e => env.pageErrors.push(String(e)));
  page.on('requestfailed', r => env.failedRequests.push({ url: r.url(), error: r.failure() ? r.failure().errorText : 'request failed' }));
  page.on('response', r => { if (r.status() >= 400) env.httpErrors.push({ status: r.status(), url: r.url() }); });
  try {
    const response = await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(4000);
    env.finalUrl = page.url();
    env.title = await page.title().catch(() => '');
    const body = await page.locator('body').innerText({ timeout: 10000 }).catch(() => '');
    const visible = await page.locator('body').isVisible().catch(() => false);
    const ok = !!response && response.status() < 400 && visible && body.trim().length > 0;
    env.checks.push({ name: 'Homepage loads with visible content', status: ok ? 'passed' : 'failed', httpStatus: response ? response.status() : null, bodyTextLength: body.trim().length });
    count(ok ? 'passed' : 'failed');
    const manifest = await page.locator('link[rel="manifest"]').count().catch(() => 0);
    env.checks.push({ name: 'PWA manifest link exists', status: manifest ? 'passed' : 'warning' });
    count(manifest ? 'passed' : 'warning');
    const links = await page.locator('a[href]').evaluateAll(as => as.map(a => ({ text: (a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 80), href: a.href })).filter(a => a.href));
    env.links = links.slice(0, 100);
    const screenshot = path.join(out, name + '-home.png');
    await page.screenshot({ path: screenshot, fullPage: true, animations: 'disabled' });
    env.screenshot = path.relative(process.cwd(), screenshot);
    const origin = new URL(target).origin;
    const candidates = Array.from(new Set(links.map(x => x.href).filter(h => {
      try { const u = new URL(h); return u.origin === origin && !u.hash && !['mailto:', 'tel:'].includes(u.protocol); } catch (_) { return false; }
    }))).slice(0, 12);
    for (const href of candidates) {
      try {
        const r = await page.goto(href, { waitUntil: 'domcontentloaded', timeout: 20000 });
        await page.waitForTimeout(500);
        const v = await page.locator('body').isVisible().catch(() => false);
        const n = await page.locator('body').innerText().then(t => t.trim().length).catch(() => 0);
        const good = !!r && r.status() < 400 && v && n > 0;
        env.linkProbes.push({ href, status: r ? r.status() : null, result: good ? 'passed' : 'failed' });
        count(good ? 'passed' : 'failed');
      } catch (e) { env.linkProbes.push({ href, result: 'warning', error: String(e).slice(0, 200) }); count('warning'); }
    }
    const runtimeErrors = env.consoleErrors.length + env.pageErrors.length + env.httpErrors.length;
    env.checks.push({ name: 'Browser console, page and HTTP errors', status: runtimeErrors ? 'warning' : 'passed', consoleErrors: env.consoleErrors.length, pageErrors: env.pageErrors.length, httpErrors: env.httpErrors.length });
    count(runtimeErrors ? 'warning' : 'passed');
  } catch (e) {
    env.checks.push({ name: 'Website reachable in browser', status: 'failed', error: String(e).slice(0, 1000) });
    count('failed');
  }
  await context.close();
  await browser.close();
  report.environments.push(env);
}

(async () => {
  await inspect('desktop', { width: 1365, height: 900 }, false);
  await inspect('mobile', { width: 390, height: 844 }, true);
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  const lines = ['# JNTUA Student Hub live browser check', '', '- Target: ' + target, '- Started: ' + report.startedAt, '- Finished: ' + report.finishedAt, '- Passed: ' + report.summary.passed, '- Warnings: ' + report.summary.warnings, '- Failures: ' + report.summary.failures, ''];
  report.environments.forEach(e => {
    lines.push('## ' + e.name + ' (' + e.viewport + ')', '- Final URL: ' + (e.finalUrl || 'not reached'), '- Title: ' + (e.title || '(empty)'), '- Screenshot: artifacts/live-check/' + e.name + '-home.png', '- Console errors: ' + e.consoleErrors.length, '- Page errors: ' + e.pageErrors.length, '- Failed requests: ' + e.failedRequests.length, '- HTTP errors: ' + e.httpErrors.length);
    e.checks.forEach(c => lines.push('- ' + c.status.toUpperCase() + ': ' + c.name + (c.httpStatus ? ' (HTTP ' + c.httpStatus + ')' : '') + (c.error ? ' — ' + c.error : '')));
    e.linkProbes.forEach(p => lines.push('- ' + p.result.toUpperCase() + ': ' + p.href + (p.status ? ' (HTTP ' + p.status + ')' : '')));
    lines.push('');
  });
  fs.writeFileSync(path.join(out, 'report.md'), lines.join('\n'));
  console.log(lines.join('\n'));
  if (report.environments.every(e => e.checks.some(c => c.name === 'Website reachable in browser' && c.status === 'failed'))) process.exitCode = 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
