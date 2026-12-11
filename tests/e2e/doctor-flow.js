// Sign-up, the consultant opening a case and booking, the doctor: chart, referral, treatment plan, working hours, recording the call; what the patient then sees.
const { chromium } = require('playwright');
const out = process.argv[2];
const B = process.env.BASE_URL || 'http://localhost:4173';
const P = '09125014873', C = '09351962084', D1 = '09126408137', D2 = '09382751946', D3 = '09123596702', ADMIN = '09124873561';
(async () => {
  const browser = await chromium.launch();
  for (const [name, vp] of [['desktop', { width: 1280, height: 860 }], ['mobile', { width: 390, height: 800 }]]) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
    page.on('dialog', d => d.accept());
    const shot = async (n, wait = 900, full = false) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${name}-${n}.png`, fullPage: full }); };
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

    // login page offers the accounts
    await page.goto(B + '/login/');
    await page.click('summary');
    await shot('00-login-accounts', 500);
    await page.click('[data-account="patient-1"]');
    say('account pick fills number:', await page.inputValue('#mobile'));

    // seeded patient confirms their name and fills the rest
    await login(P);
    await page.waitForURL(/\/onboarding/);
    await page.waitForFunction(() => document.querySelector('#firstName').value === 'کیان');
    say('onboarding prefilled:', await page.inputValue('#firstName'), await page.inputValue('#lastName'));
    await page.selectOption('select[aria-label="روز تولد"]', '3'); await page.selectOption('select[aria-label="ماه تولد"]', '2'); await page.selectOption('select[aria-label="سال تولد"]', '1372');
    await page.click('label:has-text("مرد"), button:text-is("مرد")'); await page.click('button[type=submit]');
    await page.waitForURL(/\/welcome/);
    await page.click('text=رفتن به صفحهٔ من'); await page.waitForURL(/\/home/);
    await page.goto(B + '/doctor/'); await page.waitForURL(/\/home/);
    say('patient blocked from doctor area: ok');
    await logout();

    // consultant opens a case with doctor 2 as lead and books
    await login(C);
    await page.waitForURL(/\/consultant/);
    await page.click('text=پذیرش بیمار');
    await page.waitForURL(/consultant\/patient/);
    const patientId = new URL(page.url()).searchParams.get('id');
    await page.click('text=پروندهٔ جدید');
    await page.fill('#case-text', 'دندان عقب سمت راست بالا هنگام جویدن درد می‌گیرد.');
    await page.click('button:has-text("درد")');
    await page.locator('.tooth').nth(5).click();
    await page.click('button:has-text("ادامه")');
    await page.click('button:has-text("نگه داشتن دندان تا حد امکان")');
    await page.click('button:has-text("ادامه")');
    await page.click('button:has-text("رزا")');
    await shot('01-wizard-team', 500);
    await page.click('text=ایجاد پرونده و رزرو نوبت');
    await page.waitForSelector('text=اکنون می‌توانید نوبت');
    await page.locator('button:has-text("شنبه"):not([disabled])').first().click();
    await page.click('button:has-text("۱۰:۳۰")');
    await page.click('button:has-text("رزرو نوبت")');
    await page.waitForSelector('text=نوبت رزرو شده');
    await logout();

    // a doctor who is not on the case cannot open the file
    await login(D3);
    await page.waitForURL(/\/doctor/);
    await page.waitForSelector('text=نوبتی در پیش نیست');
    await shot('02-doctor-empty-home', 600);
    await page.goto(B + '/doctor/patient/?id=' + patientId);
    await page.waitForSelector('text=این بیمار در دسترس شما نیست');
    say('doctor outside the case blocked: ok');
    await page.goto(B + '/consultant/'); await page.waitForURL(/\/doctor\/$/);
    say('doctor blocked from consultant area: ok');
    await logout();

    // lead doctor
    await login(D2);
    await page.waitForURL(/\/doctor/);
    await page.waitForSelector('text=کیان کنزی');
    await shot('03-doctor-home', 900, true);
    await nav('patients'); await page.waitForSelector('text=پزشک اصلی'); await shot('04-doctor-patients');
    await page.click('a:has-text("کیان کنزی")');
    await page.waitForURL(/doctor\/patient/);
    await page.waitForSelector('text=ارجاع به همکار');
    await shot('05-doctor-file', 800, true);

    // chart: a doctor's record starts as a confirmed finding
    await tab('نمودار');
    await page.locator('.tooth').nth(5).click();
    say('doctor default layer:', await page.inputValue('aside select >> nth=1'));
    await page.selectOption('aside select >> nth=0', 'caries');
    await page.click('aside button:has-text("اکلوزال")'); await page.click('aside button:has-text("دیستال")');
    await page.fill('aside input[aria-label="یادداشت"]', 'پوسیدگی عمیق نزدیک به عصب');
    await page.click('aside button:has-text("ثبت روی نمودار")');
    await page.waitForSelector('aside li:has-text("پوسیدگی")');
    if (name === 'mobile') await page.click('[aria-label="بستن"]');

    // referral to doctor 1, pointing at two teeth
    await tab('پرونده‌ها');
    await page.click('button:has-text("ارجاع به همکار")');
    await page.click('button:has-text("ارسال ارجاع")', { trial: true }).catch(() => {});
    say('referral needs a colleague (button disabled):', await page.locator('button:has-text("ارسال ارجاع")').isDisabled());
    await page.click('button:has-text("مجتبی")');
    await page.locator('.tooth').nth(5).locator('.tooth-body').first().click(); await page.locator('.tooth').nth(4).locator('.tooth-body').first().click();
    await page.fill('textarea', 'آیا این دندان قابل نگهداری است یا باید کشیده شود؟');
    await shot('06-referral-form', 700, true);
    await page.click('button:has-text("ارسال ارجاع")');
    await page.waitForSelector('text=ارجاع‌های این پرونده');
    await shot('07-referral-sent', 700, true);

    // treatment plan
    await tab('طرح درمان');
    await page.click('button:has-text("افزودن به طرح درمان")');
    await page.waitForSelector('text=دندان این درمان را مشخص کنید');
    const form = page.locator('form:has-text("افزودن درمان")');
    await form.locator('select').nth(0).selectOption('root_canal'); await form.locator('select').nth(1).selectOption('16');
    await form.locator('input[inputmode=numeric]').fill('3500000');
    await form.locator('input').last().fill('دو جلسه');
    await page.click('button:has-text("افزودن به طرح درمان")');
    await page.waitForSelector('li:has-text("درمان ریشه")');
    await form.locator('select').nth(0).selectOption('crown'); await form.locator('select').nth(1).selectOption('16');
    await form.locator('input[inputmode=numeric]').fill('6000000');
    await page.click('button:has-text("افزودن به طرح درمان")');
    await page.waitForSelector('li:has-text("روکش")');
    await form.locator('select').nth(0).selectOption('scaling'); await form.locator('select').nth(1).selectOption('');
    await form.locator('input[inputmode=numeric]').fill('800000');
    await page.click('button:has-text("افزودن به طرح درمان")');
    await page.waitForSelector('li:has-text("جرم‌گیری")');
    await page.fill('textarea', 'ابتدا درمان ریشهٔ دندان ۱۶ و سپس روکش. جرم‌گیری در همان جلسهٔ اول انجام می‌شود.');
    await shot('08-plan-draft', 700, true);
    say('plan total shown:', (await page.textContent('dl >> text=جمع هزینهٔ تقریبی طرح درمان >> xpath=..')).trim());
    await page.click('button:has-text("ارسال طرح درمان برای بیمار")');
    await page.waitForSelector('text=این طرح برای بیمار ارسال شده است');
    await tab('نمودار');
    await page.locator('.tooth').nth(5).locator('.tooth-body').first().click();
    await page.waitForSelector('aside li:has-text("درمان ریشه")');
    say('plan items on chart, locked (no delete):', await page.locator('aside li:has-text("درمان ریشه") button').count() === 0, '| own record deletable:', await page.locator('aside li:has-text("پوسیدگی") button').count() === 1);
    await shot('09-chart-with-plan', 700, name === 'desktop');
    if (name === 'mobile') await page.click('[aria-label="بستن"]');

    // working hours
    await nav('schedule'); await page.waitForSelector('text=ذخیرهٔ ساعات کاری');
    await page.click('li[data-day="4"] [role=switch]');
    await page.selectOption('li[data-day="4"] select >> nth=0', '09:00'); await page.selectOption('li[data-day="4"] select >> nth=1', '09:00');
    await page.click('text=ذخیرهٔ ساعات کاری');
    await page.waitForSelector('p[role=alert]');
    say('bad range rejected:', (await page.textContent('p[role=alert]')).trim());
    await page.selectOption('li[data-day="4"] select >> nth=1', '12:00');
    await page.click('text=ذخیرهٔ ساعات کاری');
    await page.waitForSelector('text=ذخیره شد.');
    await shot('10-schedule', 600, true);
    await page.reload(); await page.waitForSelector('text=ذخیرهٔ ساعات کاری');
    say('hours kept after reload:', await page.inputValue('li[data-day="4"] select >> nth=1'));
    await logout();

    // invited colleague accepts; still no access until the patient side accepts
    await login(D1);
    await page.waitForURL(/\/doctor/);
    await page.waitForSelector('text=ارجاع‌های همکاران');
    await shot('11-invitation', 700, true);
    await page.click('button:has-text("می‌پذیرم")');
    await page.waitForSelector('text=در انتظار پذیرش بیمار');
    await page.goto(B + '/doctor/patient/?id=' + patientId);
    await page.waitForSelector('text=این بیمار در دسترس شما نیست');
    say('colleague has no access before the patient accepts: ok');
    await logout();

    // consultant accepts for the patient
    await login(C);
    await page.waitForURL(/\/consultant/);
    await nav('patients'); await page.click('a:has-text("کیان کنزی")');
    await page.waitForSelector('text=پذیرش از طرف بیمار');
    await shot('12-consultant-referral', 700, true);
    await page.click('button:has-text("پذیرش از طرف بیمار")');
    await page.waitForSelector('text=پذیرفته شد');
    say('colleague added to team:', await page.locator('article:has-text("تیم درمان") >> text=دکتر مجتبی آزادبخت').count() > 0);
    await tab('طرح درمان'); await page.waitForSelector('text=جمع هزینهٔ تقریبی طرح درمان');
    say('consultant cannot edit plan:', await page.locator('text=افزودن به طرح درمان').count() === 0);
    await shot('13-consultant-plan', 600, true);
    await logout();

    // colleague now has the patient, reads the plan, cannot write it
    await login(D1);
    await page.waitForURL(/\/doctor/);
    await nav('patients'); await page.click('a:has-text("کیان کنزی")');
    await page.waitForSelector('text=ارجاع به همکار');
    await tab('طرح درمان'); await page.waitForSelector('text=را پزشک اصلی');
    say('non-lead doctor cannot edit plan:', await page.locator('text=افزودن به طرح درمان').count() === 0);
    await logout();

    // the appointment time passes; the lead doctor records the call and completes a treatment
    await page.evaluate(() => { const k = 'daryayenoor-demo-v2'; const db = JSON.parse(localStorage.getItem(k)); const at = new Date(Date.now() - 3600e3).toISOString(); db.appointments[0].start = at; db.appointments[0].joined = { patient: at, doctor: at }; localStorage.setItem(k, JSON.stringify(db)); });
    await login(D2);
    await page.waitForURL(/\/doctor/);
    await page.waitForSelector('text=در انتظار ثبت نتیجه');
    await page.click('button:has-text("ثبت نتیجهٔ مشاوره")');
    await page.fill('textarea', 'دندان ۱۶ نیاز به درمان ریشه و روکش دارد. طرح درمان ارسال شد.');
    await shot('14-record-outcome', 600, true);
    await page.click('button:has-text("مشاوره انجام شد")');
    await page.waitForSelector('text=نوبتی در پیش نیست');
    await nav('appointments'); await page.waitForSelector('text=گذشته و لغوشده'); await shot('15-doctor-appointments', 600, true);
    await nav('patients'); await page.click('a:has-text("کیان کنزی")');
    await page.waitForSelector('text=ارجاع به همکار');
    await tab('طرح درمان');
    await page.locator('li:has-text("جرم‌گیری") button:has-text("انجام شد")').click();
    await page.waitForSelector('text=درمان‌های انجام‌شده');
    await shot('16-plan-progress', 600, true);
    await logout();

    // patient sees everything, edits nothing
    await login(P);
    await page.waitForURL(/\/home/); await page.waitForSelector('text=همهٔ مراحل انجام شد');
    await shot('17-patient-home', 1800, true);
    await nav('cases'); await page.waitForSelector('text=طرح درمان آماده است');
    say('patient sees referral, no buttons:', await page.locator('text=پیشنهاد پزشک برای افزودن همکار').count() === 1, await page.locator('text=پذیرش از طرف بیمار').count() === 0);
    await shot('18-patient-cases', 700, true);
    await page.click('[role=group] button:has-text("طرح درمان")'); await page.waitForSelector('text=جمع هزینهٔ تقریبی طرح درمان');
    say('patient plan read-only:', await page.locator('text=افزودن به طرح درمان').count() === 0, '| completed section:', await page.locator('text=درمان‌های انجام‌شده').count() > 0);
    await shot('19-patient-plan', 700, true);
    await page.click('[role=group] button:has-text("نوبت‌ها")'); await page.waitForSelector('text=انجام شد'); await shot('20-patient-appointments', 600);
    await nav('chart'); await page.waitForSelector('.tooth'); await shot('21-patient-chart', 1200);
    await logout();

    // admin lands in the staff area and sees the patient
    await login(ADMIN);
    await page.waitForURL(/\/admin\/$/);
    await nav('patients'); await page.waitForSelector('text=کیان کنزی');
    say('admin sees patient: ok');
    say('errors', JSON.stringify(errors));
    if (errors.length) process.exitCode = 1;
    await ctx.storageState({ path: `${out}/state-${name}.json`, indexedDB: true });
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(String(e).split('\n').slice(0, 14).join('\n')); process.exit(1); });
