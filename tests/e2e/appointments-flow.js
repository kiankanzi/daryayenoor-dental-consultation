// Moving and cancelling appointments, the call room, notices, closing a case, a referral and its answer,
// the patient's dashboard, payments and history, the mixed dentition, and what happens when the session ends elsewhere.
const { chromium } = require('playwright');
const out = process.argv[2];
const B = process.env.BASE_URL || 'http://localhost:4173';
const P = '09125014873', P2 = '09363829150', C = '09351962084', D1 = '09126408137', D2 = '09382751946';
const data = require('./data');
(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  for (const [name, vp] of [['desktop', { width: 1280, height: 860 }], ['mobile', { width: 390, height: 800 }]]) {
    await data.fresh(B);
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, permissions: ['camera', 'microphone'] });
    const page = await ctx.newPage();
    await data.dismissTours(page);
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
      await page.waitForURL(u => !/login/.test(u.pathname));
    };
    const logout = async () => { await page.click(name === 'desktop' ? 'aside button:has-text("خروج")' : 'header button[aria-label="خروج"]'); await page.waitForURL(/\/login/); };
    const say = (...a) => console.log(name, ...a);
    const ok = (label, cond) => { say(cond ? 'ok  ' : 'FAIL', label); if (!cond) errors.push('CHECK ' + label); };
    const db = (fn, arg) => data.patch(page, fn, arg);
    const hasNews = () => page.waitForSelector('[data-bell]:visible [data-bell-count]', { timeout: 8000 }).then(() => true, () => false);
    const bellCount = async () => { const el = page.locator('[data-bell]:visible [data-bell-count]'); return (await el.count()) ? (await el.first().textContent()).trim() : '0'; };
    const onboard = async (mobile, year) => {
      await login(mobile);
      await page.waitForURL(/\/onboarding/);
      await page.waitForFunction(() => document.querySelector('#firstName').value !== '');
      await page.selectOption('#birthYear', year); await page.selectOption('#gender', 'male'); await page.click('button[type=submit]');
      await page.click('button:has-text("مطمئن نیستم")');
      await page.waitForURL(/\/welcome/);
      await page.click('text=رفتن به صفحهٔ من'); await page.waitForURL(/\/home/);
    };
    const pickSlot = async (scope, dayIndex, time) => {
      await scope.locator('[data-day]:not([disabled])').nth(dayIndex).click();
      await scope.locator(`[data-slot="${time}"]`).click();
    };

    /* ---- the manifest ---- */
    const manifest = await (await page.request.get(B + '/manifest.webmanifest')).json();
    const kinds = manifest.icons.map((i) => `${i.sizes}:${i.purpose}`);
    ok('manifest has name and icons', manifest.short_name === 'دریای نور' && manifest.display === 'standalone' && ['any:any', '192x192:any', '512x512:any', '192x192:maskable', '512x512:maskable'].every((k) => kinds.includes(k)));
    const unreachable = [];
    for (const icon of manifest.icons) if (!(await page.request.get(new URL(icon.src, B).href)).ok()) unreachable.push(icon.src);
    ok('every icon in the manifest loads', unreachable.length === 0);

    /* ---- the admin turns video calls on (they start off) ---- */
    await login(data.ADMIN);
    await page.goto(B + '/admin/settings/');
    await page.waitForSelector('[data-video-setting] [role=switch]');
    ok('video calls start switched off', await page.getAttribute('[data-video-setting] [role=switch]', 'aria-checked') === 'false');
    await page.click('[data-video-setting] [role=switch]');
    await page.waitForSelector('[data-video-setting] [role=switch][aria-checked=true]');
    await page.reload();
    await page.waitForSelector('[data-video-setting] [role=switch]');
    ok('…and the admin turns them on', await page.getAttribute('[data-video-setting] [role=switch]', 'aria-checked') === 'true');
    await logout();

    /* ---- adult patient, a case and an appointment ---- */
    await onboard(P, '1372');
    ok('new patient has no notices', await bellCount() === '0');
    await logout();
    await login(C);
    await page.click('text=پذیرش بیمار');
    await page.waitForURL(/consultant\/patient/);
    await page.click('button:has-text("تماس گرفته شد")');
    await page.waitForSelector('[data-contact-gate]', { state: 'detached' });
    await page.click('button:has-text("مشاورهٔ جدید")');
    await page.fill('#problem-text-0', 'دندان عقب سمت راست بالا هنگام جویدن درد می‌گیرد.');
    await page.click('[data-problem-open] button:has-text("درد")');
    await page.locator('[data-problem-open] g.tooth[aria-label^="دندان ۱۶،"] .tooth-body').first().click();
    await page.click('button:has-text("ادامه")'); await page.click('button:has-text("ادامه")');
    await page.click('[role=radio]:has-text("رزا")');
    await page.click('text=ایجاد مشاوره و رزرو نوبت');
    await page.waitForSelector('text=اکنون می‌توانید نوبت');
    await pickSlot(page.locator('body'), 1, '10:30');
    ok('with video calls on, the account manager chooses the kind of call', await page.locator('[role=group][aria-label="نوع تماس"]').count() === 1);
    await page.click('[role=group][aria-label="نوع تماس"] button:has-text("تماس تصویری")');
    await page.click('button:has-text("رزرو نوبت")');
    await page.waitForSelector('li[data-phase="upcoming"]');
    const before = await page.locator('li[data-phase="upcoming"] p >> nth=0').textContent();

    // the account manager moves it
    const row = page.locator('li[data-phase="upcoming"]').first();
    await row.locator('button:has-text("تغییر زمان")').click();
    await row.locator('[data-calendar]').waitFor();
    ok('the calendar shows the days that have bookings', await row.locator('[data-day]:has-text("رزرو")').count() >= 1);
    await row.locator('[data-day]:has-text("رزرو")').first().click();
    ok('the appointment being moved is shown in its place', await row.locator('[data-booked]:has-text("نوبت فعلی")').count() === 1);
    await shot('03-move-form', 600, true);
    await pickSlot(row, 2, '11:00');
    await row.locator('button:has-text("انتقال نوبت")').click();
    await page.waitForSelector('text=تغییر داده است');
    const after = await page.locator('li[data-phase="upcoming"] p >> nth=0').textContent();
    ok('account manager moved the appointment', before !== after && after.includes('۱۱:۰۰'));

    // a payment, so the patient has something to see
    await tab('پرداخت‌ها');
    await page.fill('form input[inputmode=numeric]', '300000');
    await page.fill('form input >> nth=1', 'هزینهٔ مشاوره');
    await page.click('button:has-text("ثبت پرداخت")');
    await page.waitForSelector('text=جمع پرداخت‌های ثبت‌شده');
    ok('amount shown with Persian separators', (await page.locator('text=۳۰۰٬۰۰۰ تومان').count()) > 0);
    await logout();

    /* ---- the patient: notices, dashboard, moving, the call room ---- */
    await login(P);
    await page.waitForSelector('text=نوبت بعدی شما');
    ok('patient has notices waiting', await hasNews());
    await shot('04-patient-home', 1500, true);
    await page.click('[data-bell]:visible');
    await page.waitForSelector('[role=dialog][aria-label="اعلان‌ها"]');
    const notices = await page.locator('[role=dialog][aria-label="اعلان‌ها"] li').allTextContents();
    ok('notices tell of the call, booking, move and payment', notices.some(t => t.includes('دسترسی کامل')) && notices.some(t => t.includes('رزرو شد')) && notices.some(t => t.includes('منتقل شد')) && notices.some(t => t.includes('پرداخت')));
    await shot('05-notices', 500);
    await page.keyboard.press('Escape');
    await page.waitForSelector('[role=dialog][aria-label="اعلان‌ها"]', { state: 'detached' });
    ok('opening the list clears the count', await bellCount() === '0');
    ok('dashboard shows payments and history', (await page.locator('text=پرداخت‌های ثبت‌شده').count()) > 0 && (await page.locator('text=آخرین رویدادهای پرونده').count()) > 0);

    await page.click('text=تغییر زمان یا لغو');
    await page.waitForURL(/\/cases\/\?tab=appointments/);
    const mine = page.locator('li[data-phase="upcoming"]').first();
    await mine.locator('button:has-text("تغییر زمان")').click();
    await pickSlot(mine, 3, '12:30');
    await mine.locator('button:has-text("انتقال نوبت")').click();
    await page.waitForSelector('li[data-phase="upcoming"] p:has-text("۱۲:۳۰")');
    ok('patient moved their own appointment', true);
    await shot('06-patient-appointments', 600, true);
    await page.click('[role=group] button:has-text("پرداخت‌ها")'); await page.waitForSelector('text=جمع پرداخت‌های ثبت‌شده');
    await page.click('[role=group] button:has-text("رویدادها")');
    ok('history lists what happened', (await page.locator('section li').count()) >= 5);
    await shot('07-patient-history', 500, true);

    // the call room before its time, through the demo entry
    await page.click('[role=group] button:has-text("نوبت‌ها")');
    await page.click('a:has-text("دیدن اتاق تماس")');
    await page.waitForURL(/\/call\//);
    await page.waitForSelector('text=پیش‌نمایش اتاق');
    await shot('08-call-lobby', 700);
    await page.click('button:has-text("ورود به تماس")');
    await page.waitForSelector('button:has-text("پایان تماس")');
    await page.waitForSelector('video', { timeout: 8000 }).catch(() => {});
    ok('own camera preview is on', await page.locator('video').count() === 1);
    ok('other side shown as not yet in', (await page.locator('text=هنوز وارد اتاق نشده است').count()) === 1);
    await shot('09-call-room', 900);
    await page.click('button[aria-label="بستن میکروفون"]');
    ok('microphone toggles', (await page.locator('button[aria-label="باز کردن میکروفون"]').count()) === 1);
    await page.click('button[aria-label="خاموش کردن دوربین"]');
    ok('camera toggles', (await page.locator('video').count()) === 0);
    await page.click('button:has-text("پایان تماس")');
    await page.waitForURL(/\/cases\//);
    // a call that is not theirs
    await page.goto(B + '/call/?id=nope'); await page.waitForSelector('text=بازگشت به نوبت‌ها');
    ok('unknown call is refused', true);
    await page.goto(B + '/home/'); await page.waitForSelector('text=نوبت بعدی شما');
    await logout();

    /* ---- the doctor: told that the patient entered; joins when the room is open; records the outcome ---- */
    const early = await db('return !!(d.appointments[0].joined && d.appointments[0].joined.patient);');
    ok('a look at the room before it opens counts as entering only in the browser demo', early === !data.SERVER);
    await db('d.appointments[0].start = new Date(Date.now() + 2 * 60000).toISOString();');
    if (data.SERVER) {
      // with a server that look is not recorded and nobody is told: the patient comes in now that the room is open
      const callId = await db('return d.appointments[0].id;');
      await login(P);
      await page.goto(B + '/call/?id=' + callId);
      await page.click('button:has-text("ورود به تماس")');
      await page.waitForSelector('button:has-text("پایان تماس")');
      await page.click('button:has-text("پایان تماس")');
      await page.waitForURL(/\/cases\//);
      await logout();
    }
    await login(D2);
    await page.waitForSelector('li[data-phase="open"]');
    await page.click('[data-bell]:visible');
    await page.waitForSelector('[role=dialog][aria-label="اعلان‌ها"]');
    ok('doctor told the patient is in the room', (await page.locator('[role=dialog] li:has-text("وارد اتاق تماس شد")').count()) === 1);
    await page.click('[role=dialog] a:has-text("وارد اتاق تماس شد")');
    await page.waitForURL(/\/call\//);
    await page.waitForSelector('text=در اتاق منتظر شماست');
    await page.click('button:has-text("ورود به تماس")');
    await page.waitForSelector('text=در اتاق تماس است');
    await shot('10-call-both-in', 900);
    await page.click('button:has-text("پایان تماس")');
    await page.waitForURL(/\/doctor\/appointments/);
    await db('const at = new Date(Date.now() - 45 * 60000).toISOString(); d.appointments[0].start = at;');
    await page.reload();
    await page.waitForSelector('li[data-phase="held"]');
    await shot('11-doctor-held', 600, true);
    await page.click('li[data-phase="held"] button:has-text("ثبت نتیجهٔ مشاوره")');
    await page.fill('textarea', 'دندان ۱۶ نیاز به درمان ریشه دارد.');
    await page.click('button:has-text("مشاوره انجام شد")');
    await page.waitForSelector('li[data-phase="completed"]');
    ok('doctor recorded the outcome', true);
    await logout();

    /* ---- a missed appointment, a patient cancellation, closing the case ---- */
    await login(C);
    await nav('patients'); await page.click('a:has-text("کیان کنزی")');
    await page.waitForSelector('button:has-text("رزرو نوبت")');
    // the first a video call (only those have a room, and so can be missed), the second a phone call
    for (const [day, time] of [[1, '10:00'], [2, '13:00']]) {
      await page.click('button:has-text("رزرو نوبت") >> nth=0');
      await pickSlot(page.locator('body'), day, time);
      if (day === 1) await page.click('[role=group][aria-label="نوع تماس"] button:has-text("تماس تصویری")');
      await page.click('.fade button.btn-primary:has-text("رزرو نوبت")');
      await page.waitForFunction((n) => document.querySelectorAll('li[data-phase="upcoming"]').length === n, day);
    }
    // the first of the two passes without anyone entering
    await db('const first = d.appointments.filter(x => x.status === "booked").sort((x, y) => x.start.localeCompare(y.start))[0]; first.start = new Date(Date.now() - 20 * 60000).toISOString();');
    await page.reload(); await page.waitForSelector('li[data-phase="missed"]');
    ok('missed appointment is named as such', (await page.locator('li[data-phase="missed"]:has-text("برگزار نشد")').count()) === 1);
    await shot('12-consultant-appointments', 600, true);
    // closing is refused while an appointment is ahead
    await page.click('button:has-text("بستن مشاوره")');
    await page.waitForSelector('[role=alert]:has-text("نوبت رزروشده دارد")');
    ok('case with a coming appointment cannot be closed', true);
    await shot('13-toast', 300);
    await logout();

    await login(P);
    await nav('cases'); await page.click('[role=group] button:has-text("نوبت‌ها")');
    await page.waitForSelector('li[data-phase="upcoming"]');
    ok('a phone call: the patient is told the doctor will ring, and there is no call room', (await page.locator('li[data-phase="upcoming"] [data-phone-call]').count()) === 1 && (await page.locator('li[data-phase="upcoming"] a:has-text("اتاق تماس")').count()) === 0 && (await page.locator('li[data-phase="upcoming"]:has-text("تماس تلفنی")').count()) === 1);
    await page.click('li[data-phase="upcoming"] button:has-text("لغو نوبت")');
    await page.waitForSelector('li[data-phase="cancelled"]');
    ok('patient cancelled their appointment', (await page.locator('li[data-phase="upcoming"]').count()) === 0);
    ok('patient sees the missed one', (await page.locator('li[data-phase="missed"]').count()) === 1);
    await logout();

    await login(C);
    ok('account manager told of the cancellation', await hasNews());
    await nav('patients'); await page.click('a:has-text("کیان کنزی")');
    await page.click('button:has-text("بستن مشاوره")');
    await page.waitForSelector('button:has-text("بازگشایی مشاوره")');
    ok('closed case offers no booking', (await page.locator('article button:has-text("رزرو نوبت")').count()) === 0 && (await page.locator('article:has-text("بسته‌شده")').count()) === 1);
    await shot('14-case-closed', 500, true);
    await page.click('button:has-text("بازگشایی مشاوره")');
    await page.waitForSelector('button:has-text("بستن مشاوره")');
    ok('case reopened', true);
    // closing it again does not ask the patient twice
    await page.click('button:has-text("بستن مشاوره")');
    await page.waitForSelector('button:has-text("بازگشایی مشاوره")');
    await page.click('button:has-text("بازگشایی مشاوره")');
    await page.waitForSelector('button:has-text("بستن مشاوره")');
    await logout();

    /* ---- the survey of the closed consultation ---- */
    await login(P);
    await page.waitForSelector('[data-survey-invite]');
    ok('the patient is invited to the closed consultation\'s survey, once', (await page.locator('[data-survey-invite]').count()) === 1);
    await page.click('[data-survey-invite]');
    await page.waitForSelector('[data-survey-form]');
    await page.click('[data-survey-form] button[type=submit]');
    await page.waitForSelector('[data-survey-form] [role=alert]');
    ok('the survey needs its stars', true);
    for (const [name, n] of [['overall', 5], ['doctor', 4], ['consultant', 5]]) await page.locator(`[data-stars="${name}"] label`).nth(n - 1).click();
    await page.click('[data-survey-form] label:has-text("بله")');
    await page.fill('[data-survey-form] textarea', 'برخورد پزشک بسیار خوب بود.');
    await shot('15-survey', 300, true);
    await page.click('[data-survey-form] button[type=submit]');
    await page.waitForSelector('[data-survey-answer]');
    ok('the patient answers the survey', (await page.locator('[data-survey-form]').count()) === 0 && (await page.textContent('[data-survey-answer]')).includes('برخورد پزشک'));
    await nav('home'); await page.waitForTimeout(1200);
    ok('the invitation is gone once answered', (await page.locator('[data-survey-invite]').count()) === 0);
    await logout();
    await login(data.ADMIN);
    await page.waitForURL(/\/admin/);
    await page.goto(B + '/admin/surveys/');
    await page.waitForSelector('[data-survey-row]');
    ok('the admin reads the answer, with averages', (await page.textContent('[data-survey-row]')).includes('برخورد پزشک') && (await page.textContent('[data-survey-summary]')).includes('۵٫۰ از ۵'));
    await shot('16-admin-surveys', 300, true);
    await logout();

    /* ---- a referral: plain text out, plain text back, nobody has to accept ---- */
    await login(D2);
    await nav('patients'); await page.click('a:has-text("کیان کنزی")');
    await page.click('button:has-text("ارجاع به همکار")');
    await page.click('[data-referral-form] button:has-text("مجتبی")');
    await page.fill('[data-referral-form] textarea', 'نظر شما دربارهٔ این دندان؟');
    await page.click('button:has-text("ارسال ارجاع")');
    await page.waitForSelector('[data-referrals] >> text=در انتظار پاسخ');
    // a second one to the same colleague has to wait for the answer
    await page.click('button:has-text("ارجاع به همکار")');
    await page.click('[data-referral-form] button:has-text("مجتبی")');
    await page.fill('[data-referral-form] textarea', 'پرسش دوم');
    await page.click('button:has-text("ارسال ارجاع")');
    await page.waitForSelector('[data-referral-form] [role=alert]');
    ok('one open referral per colleague', await page.locator('[data-referrals] li').count() === 1);
    await logout();
    await login(D1);
    ok('colleague told of the referral', await hasNews());
    await page.waitForSelector('[data-invitations] [data-reply-form]');
    await page.fill('[data-invitations] [data-reply-form] textarea', 'با درمان ریشه قابل نگهداری است.');
    await page.click('[data-invitations] button:has-text("ارسال پاسخ")');
    await page.waitForSelector('[data-invitations] >> text=پاسخ داده شد');
    ok('colleague answered from the home page', await page.locator('[data-invitations] [data-reply-form]').count() === 0);
    await logout();
    await login(D2);
    ok('the referring doctor is told of the answer', await hasNews());
    await logout();
    await login(C);
    await nav('patients'); await page.click('a:has-text("کیان کنزی")');
    await page.waitForSelector('[data-referrals] >> text=با درمان ریشه قابل نگهداری است.');
    ok('the account manager reads question and answer', (await page.locator('[data-referrals] >> text=نظر شما دربارهٔ این دندان؟').count()) === 1);
    await shot('15-referral-answered', 500, true);

    /* ---- the session ends elsewhere: the page goes back to login instead of showing empty screens ---- */
    await data.endSessionElsewhere(page, B);
    await page.waitForURL(/\/login/, { timeout: 20000 });
    ok('session ended elsewhere returns to login', true);

    /* ---- phone: the tooth sheet stays on screen even with the legend open ---- */
    await login(P);
    await nav('chart'); await page.waitForSelector('[data-chart-panel] .tooth');
    await page.click('button:has-text("راهنما")');
    await page.locator('[data-chart-panel] g.tooth[aria-label^="دندان ۱۶،"] .tooth-body').first().click();
    await page.waitForTimeout(700);
    const box = await page.locator('aside[aria-label="جزئیات دندان"]').boundingBox();
    ok('tooth details are inside the screen', box && box.y >= 0 && box.y < vp.height - 100);
    await shot('16-chart-sheet', 300);
    if (name === 'mobile') await page.click('[aria-label="بستن"]');
    await page.click('button:has-text("فهرست سوابق")');
    await page.waitForSelector('ol li');
    await shot('17-chart-history', 600, true);

    await logout();

    /* ---- a child: the chart opens on the mixed dentition ---- */
    await onboard(P2, '1396');
    await logout();
    await login(C);
    await page.click('text=پذیرش بیمار');
    await page.waitForURL(/consultant\/patient/);
    await page.click('button:has-text("تماس گرفته شد")');
    await page.waitForSelector('[data-contact-gate]', { state: 'detached' });
    await logout();
    await login(P2);
    // the home page has a chart too: wait for the chart page itself
    await nav('chart'); await page.waitForURL(/\/chart\//); await page.waitForSelector('[data-chart-panel] .tooth');
    ok('child chart opens on mixed dentition', await page.locator('[aria-label="نوع دندان‌ها"] button[aria-pressed=true]').textContent() === 'مخلوط');
    ok('nine-year-old has 24 teeth: no second molars yet', await page.locator('.tooth').count() === 24);
    const labels = await page.locator('.tooth').evaluateAll(els => els.map(e => e.getAttribute('aria-label')));
    ok('mixed dentition has both sets', labels.some(l => l.includes('شیری')) && labels.some(l => l.includes('آسیای بزرگ اول')));
    await shot('01-mixed-occlusal', 1200);
    await page.click('[aria-label="نمای نمودار"] button:has-text("نمای روبه‌رو")');
    await shot('02-mixed-frontal', 1200);
    // keyboard: one tab stop, arrows move, Enter opens the details and moves the focus there
    await page.click('[aria-label="نمای نمودار"] button:has-text("نمای بالا")');
    await page.waitForTimeout(700);
    ok('chart has one tab stop', await page.locator('.tooth[tabindex="0"]').count() === 1);
    await page.locator('.tooth[tabindex="0"]').focus();
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    ok('Enter moves focus into the tooth details', await page.evaluate(() => !!document.activeElement.closest('aside[aria-label="جزئیات دندان"]')));
    await page.keyboard.press('Escape');
    await logout();

    say('errors', JSON.stringify(errors));
    if (errors.length) process.exitCode = 1;
    await ctx.storageState({ path: `${out}/state-${name}.json`, indexedDB: true });
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(String(e).split('\n').slice(0, 16).join('\n')); process.exit(1); });
