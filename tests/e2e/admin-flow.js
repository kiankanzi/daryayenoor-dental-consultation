// The admin area: queue, patients, staff, price list, clinic details, activity, and who is kept out.
const { chromium } = require('playwright');
const data = require('./data');
const out = process.argv[2];
const B = process.env.BASE_URL || 'http://localhost:4173';
const P = '09125014873', C1 = '09351962084', C2 = '09197305428', D2 = '09382751946', ADMIN = '09124873561', NEWDOC = '09121112233';
(async () => {
  const browser = await chromium.launch();
  for (const [name, vp] of [['desktop', { width: 1280, height: 860 }], ['mobile', { width: 390, height: 800 }]]) {
    await data.fresh(B);
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await data.dismissTours(page);
    const errors = [];
    page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
    page.on('dialog', d => d.accept());
    const shot = async (n, wait = 900, full = true) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${name}-${n}.png`, fullPage: full }); };
    const nav = (frag) => page.click(`nav:visible a[href$="${frag}/"]`);
    const tab = (t) => page.click(`[role=group][aria-label="بخش‌های پروندهٔ بیمار"] button:has-text("${t}")`);
    const login = async (mobile) => {
      await page.goto(B + '/login/');
      await page.waitForSelector('#mobile');
      await page.fill('#mobile', mobile);
      await page.click('button[type=submit]');
      await page.waitForSelector('#code');
      await page.click('[role=status] button');
    };
    const logout = async () => { await page.click(name === 'desktop' ? 'aside button:has-text("خروج")' : 'header button[aria-label="خروج"]'); await page.waitForURL(/\/login/); };
    const say = (...a) => console.log(name, ...a);

    // a patient signs up and waits in the queue
    await login(P);
    await page.waitForURL(/\/onboarding/);
    await page.waitForFunction(() => document.querySelector('#firstName').value === 'کیان');
    await page.selectOption('#birthYear', '1372'); await page.selectOption('#gender', 'male'); await page.click('button[type=submit]');
    await page.click('button:has-text("مطمئن نیستم")');
    await page.waitForURL(/\/welcome/);
    await page.click('text=رفتن به صفحهٔ من'); await page.waitForURL(/\/home/);
    await page.goto(B + '/admin/'); await page.waitForURL(/\/home/);
    say('patient blocked from admin area: ok');
    await logout();

    await login(C1); await page.waitForURL(/\/consultant/);
    await page.goto(B + '/admin/users/'); await page.waitForURL(/\/consultant\/$/);
    say('account manager blocked from admin area: ok');
    await logout();

    // admin overview, queue assignment
    await login(ADMIN);
    await page.waitForURL(/\/admin\/$/);
    await page.waitForSelector('select[aria-label^="واگذاری"]');
    await shot('01-overview-queue');
    await page.goto(B + '/consultant/'); await page.waitForURL(/\/admin\/$/);
    say('admin kept out of account manager screens (own area): ok');
    await page.waitForSelector('select[aria-label^="واگذاری"]');
    await page.selectOption('select[aria-label^="واگذاری"]', { label: 'رها ترنجی' });
    await page.waitForFunction(() => !document.querySelector('select[aria-label^="واگذاری"]'));
    say('queue assignment empties queue: ok');

    // patients
    await nav('patients'); await page.waitForSelector('text=کیان کنزی');
    const row = page.locator('li:has-text("کیان کنزی")');
    say('patient account manager after assignment:', await row.locator('select').evaluate(s => s.selectedOptions[0].textContent));
    await row.locator('select').selectOption({ label: 'اکانت منیجر: یگانه رحمانی' });
    await page.waitForTimeout(400);
    say('reassigned to:', await page.locator('li:has-text("کیان کنزی") select').evaluate(s => s.selectedOptions[0].textContent));
    await page.click('button:has-text("افزودن بیمار")');
    await page.fill('input[name=firstName]', 'مریم'); await page.fill('input[name=lastName]', 'صادقی'); await page.fill('input[name=mobile]', P);
    await page.click('form button[type=submit]');
    await page.waitForSelector('form p[role=alert]');
    say('duplicate mobile rejected:', (await page.textContent('form p[role=alert]')).trim());
    await page.fill('input[name=mobile]', '0912');
    await page.click('form button[type=submit]'); await page.waitForTimeout(300);
    say('bad mobile rejected:', (await page.textContent('form p[role=alert]')).trim());
    await page.fill('input[name=mobile]', '۰۹۳۵۵۵۵۱۲۱۲');
    await page.click('form button[type=submit]');
    await page.waitForSelector('li:has-text("مریم صادقی")');
    await shot('02-patients');
    const patientId = await page.locator('li:has-text("کیان کنزی")').getAttribute('data-patient');

    // admin opens the file and creates a case
    await page.click('li:has-text("کیان کنزی") a:has-text("مشاوره")');
    await page.waitForURL(/admin\/patient/);
    // the admin can record the call and open a case, as an account manager would
    say('no case before the call is recorded:', await page.locator('button:has-text("مشاورهٔ جدید")').isDisabled());
    await page.click('button:has-text("تماس گرفته شد")');
    await page.waitForSelector('[data-contact-gate]', { state: 'detached' });
    await page.click('button:has-text("مشاورهٔ جدید")');
    await page.fill('#problem-text-0', 'دندان عقب سمت راست بالا هنگام جویدن درد می‌گیرد.');
    await page.click('[data-problem-open] button:has-text("درد")');
    await page.click('[data-problem-open] [data-area="q1"]');
    await page.click('button:has-text("ادامه")');
    await page.click('button:has-text("نگه داشتن دندان تا حد امکان")');
    await page.click('button:has-text("ادامه")');
    say('no doctor chosen yet when the patient was not sure:', await page.locator('[role=radio][aria-checked=true]').count() === 0, '| create disabled:', await page.locator('button:has-text("ایجاد مشاوره و رزرو نوبت")').isDisabled());
    await page.click('[role=radio]:has-text("رزا")');
    await page.click('text=ایجاد مشاوره و رزرو نوبت');
    await page.waitForSelector('text=اکنون می‌توانید نوبت');
    await page.locator('[data-day]:not([disabled])').nth(1).click();
    await page.click('[data-slot="10:30"]');
    await page.click('button:has-text("رزرو نوبت")');
    await page.waitForSelector('text=نوبت رزرو شده');
    await shot('03-admin-patient-file', 700, false);
    say('nav highlight in patient file:', await page.locator('nav:visible a[aria-current=page]').first().textContent());

    // staff
    await nav('users'); await page.waitForSelector('text=رزا رضایی');
    await page.click('section[data-role=doctor] button:has-text("افزودن پزشک")');
    await page.fill('input[name=firstName]', 'سارا'); await page.fill('input[name=lastName]', 'امینی'); await page.fill('input[name=mobile]', NEWDOC);
    await page.fill('input[name=specialty]', 'متخصص ارتودنسی'); await page.fill('input[name=fee]', '500000');
    await shot('04-add-doctor', 400);
    await page.click('form button[type=submit]');
    await page.waitForSelector('li:has-text("سارا امینی")');
    await page.click('li:has-text("رزا رضایی") button:has-text("ویرایش")');
    await page.fill('input[name=fee]', '350000');
    await page.click('form button[type=submit]');
    await page.waitForSelector('li:has-text("رزا رضایی") >> text=۳۵۰٬۰۰۰');
    say('fee edited: ok');
    await page.click('li:has-text("رها ترنجی") button:has-text("غیرفعال کردن")');
    await page.waitForSelector('li:has-text("رها ترنجی") >> text=غیرفعال');
    say('own row has no disable button:', await page.locator('li:has-text("نسیم چرکس") button:has-text("غیرفعال کردن")').count() === 0);
    await shot('05-staff');

    // prices
    await nav('prices'); await page.waitForSelector('[data-treatment=root_canal]');
    await page.fill('[data-treatment=root_canal] input', '4500000');
    await page.click('[data-treatment=root_canal] button:has-text("ذخیره")');
    await page.fill('[data-treatment=crown] input', '6000000');
    await page.click('[data-treatment=crown] button:has-text("ذخیره")');
    await page.click('[data-treatment=bleaching] [role=switch]');
    await page.fill('section:has-text("افزودن درمان به فهرست") input >> nth=0', 'نایت‌گارد');
    await page.fill('section:has-text("افزودن درمان به فهرست") input >> nth=1', '1800000');
    await page.click('section:has-text("افزودن درمان به فهرست") button[type=submit]');
    await page.waitForSelector('li:has-text("نایت‌گارد")');
    await page.fill('section:has-text("افزودن درمان به فهرست") input >> nth=0', 'موقت');
    await page.click('section:has-text("افزودن درمان به فهرست") button[type=submit]');
    await page.waitForSelector('li:has-text("موقت")');
    await page.click('li:has-text("موقت") button[aria-label^="حذف"]');
    await page.waitForFunction(() => ![...document.querySelectorAll('li')].some(l => l.textContent.includes('موقت')));
    say('custom treatment added and removed: ok |', (await page.textContent('p:has-text("وارد شده است")')).trim());
    await shot('06-prices');

    // settings
    await nav('settings'); await page.waitForSelector('input[name=phone]');
    await page.fill('input[name=phone]', '021-88001234'); await page.fill('input[name=licence]', '12345');
    await page.fill('textarea[name=address]', 'تهران، خیابان ولیعصر، پلاک ۱۰۰'); await page.fill('input[name=hours]', 'شنبه تا چهارشنبه، ۹ تا ۲۰');
    await page.click('form button[type=submit]'); await page.waitForSelector('text=ذخیره شد.');
    await shot('07-settings');

    // activity
    await nav('admin'); await page.waitForSelector('text=آخرین فعالیت‌ها');
    await shot('08-overview');
    await page.click('a[href$="/admin/activity/"]'); await page.waitForURL(/activity/);
    await page.waitForSelector('ul li');
    say('activity entries:', await page.locator('main ul li').count());
    await shot('09-activity');
    await logout();

    // login page shows clinic details; a disabled account manager cannot get in
    await page.waitForSelector('[data-clinic-contact]:visible');
    say('clinic contact on login:', (await page.locator('[data-clinic-contact]:visible').innerText()).replace(/\n/g, ' | '));
    await shot('10-login-contact', 600, false);
    await page.fill('#mobile', C2); await page.click('button[type=submit]');
    await page.waitForSelector('p[role=alert]');
    say('disabled account at login:', (await page.textContent('p[role=alert]')).trim());

    // the lead doctor's plan form uses the price list
    await login(D2); await page.waitForURL(/\/doctor/);
    await page.goto(B + '/doctor/patient/?id=' + patientId);
    await page.waitForSelector('[role=group][aria-label="بخش‌های پروندهٔ بیمار"]');
    await tab('طرح درمان');
    await page.waitForSelector('text=افزودن درمان');
    const sel = page.locator('form:has-text("افزودن درمان") select').first();
    await sel.selectOption('root_canal');
    const priceInput = page.locator('form:has-text("افزودن درمان") label:has-text("هزینهٔ تقریبی") input');
    say('price prefilled for root canal:', await priceInput.inputValue());
    const opts = await sel.locator('option').allTextContents();
    say('bleaching hidden:', !opts.includes('سفید کردن دندان'), '| custom offered:', opts.includes('نایت‌گارد'));
    await shot('11-doctor-plan-form', 500, false);
    await logout();

    // the doctor the admin added can sign in
    await login(NEWDOC); await page.waitForURL(/\/doctor\/$/);
    say('new doctor lands in doctor panel: ok');
    await logout();

    // re-enable works
    await login(ADMIN); await page.waitForURL(/\/admin\/$/);
    await nav('users'); await page.waitForSelector('text=رها ترنجی');
    await page.click('li:has-text("رها ترنجی") button:has-text("فعال کردن")');
    await page.waitForFunction(() => [...document.querySelectorAll('li')].some(l => l.textContent.includes('رها ترنجی') && l.textContent.includes('غیرفعال کردن')));
    await logout();
    await login(C2); await page.waitForURL(/\/consultant/);
    say('re-enabled account manager can log in: ok');

    say('errors', JSON.stringify(errors));
    if (errors.length) process.exitCode = 1;
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(String(e).split('\n').slice(0, 14).join('\n')); process.exit(1); });
