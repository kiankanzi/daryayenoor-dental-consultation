// The add-to-home-screen prompt: the steps on an iPhone, an install button or menu steps on Android,
// nothing on a computer, and it stays away once dismissed.
const { chromium, devices } = require('playwright');
const data = require('./data');
const out = process.argv[2];
const B = process.env.BASE_URL || 'http://localhost:4173';
const STAFF = '09351962084';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const failed = [];
  const ok = (what, pass) => { console.log(pass ? 'ok  ' : 'FAIL', what); if (!pass) failed.push(what); };
  await data.fresh(B);

  const open = async (device, name) => {
    const ctx = await browser.newContext({ ...device, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
    page.on('pageerror', (e) => errors.push(`${name}: PAGEERROR ${e.message}`));
    await page.goto(B + '/login/');
    await page.fill('#mobile', STAFF);
    await page.click('button[type=submit]');
    await page.waitForSelector('#code');
    await page.click('[role=status] button');
    await page.waitForURL((u) => !/login/.test(u.pathname));
    return { ctx, page };
  };

  // iPhone: the steps through the Share menu
  const iphone = await open(devices['iPhone 13'], 'iphone');
  await iphone.page.waitForSelector('[data-install-prompt="ios"][data-open]', { timeout: 8000 });
  const steps = await iphone.page.textContent('[data-install-steps]');
  ok('an iPhone is shown how to add the app from the Share menu', steps.includes('Add to Home Screen') && steps.includes('Add'));
  await iphone.page.waitForTimeout(600);
  await iphone.page.screenshot({ path: `${out}/iphone-install.png` });
  await iphone.page.click('[data-install-prompt] button:has-text("دیگر نشان نده")');
  await iphone.page.waitForSelector('[data-install-prompt]:not([data-open])');
  await iphone.page.reload();
  await iphone.page.waitForTimeout(4500);
  ok('"do not show again" keeps it away', (await iphone.page.locator('[data-install-prompt][data-open]').count()) === 0);
  await iphone.ctx.close();

  // Android: the browser's own install offer, or the steps through its menu
  const android = await open(devices['Pixel 7'], 'android');
  await android.page.waitForSelector('[data-install-prompt][data-open]', { timeout: 9000 });
  const kind = await android.page.getAttribute('[data-install-prompt]', 'data-install-prompt');
  ok(`an Android phone is offered the app (${kind})`, kind === 'android' || kind === 'menu');
  await android.page.click('[data-install-prompt] button[aria-label="بستن"]');
  await android.page.reload();
  await android.page.waitForTimeout(5000);
  ok('"later" keeps it away for now', (await android.page.locator('[data-install-prompt][data-open]').count()) === 0);
  await android.ctx.close();

  // a computer: nothing
  const desk = await open({ viewport: { width: 1280, height: 860 } }, 'desktop');
  await desk.page.waitForTimeout(5000);
  ok('a computer is not asked', (await desk.page.locator('[data-install-prompt]').count()) === 0);
  await desk.ctx.close();

  await browser.close();
  console.log('errors', JSON.stringify(errors));
  if (failed.length || errors.length) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
