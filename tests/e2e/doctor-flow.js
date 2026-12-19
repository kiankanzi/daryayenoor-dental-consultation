// The whole path of one patient: sign-up with a wanted specialty (never a doctor's name), the locked panel and the demo while waiting,
// the account manager taking the patient on and recording the call, the case form with several problems and one doctor,
// the doctor's diagnosis form, a plain-text referral with automatic access, the treatment plan, working hours,
// recording the call; and what the patient then sees, including the chart's timeline.
const { chromium } = require('playwright');
const out = process.argv[2];
const B = process.env.BASE_URL || 'http://localhost:4173';
const data = require('./data');
const P = '09125014873', C = '09351962084', D1 = '09126408137', D2 = '09382751946', D3 = '09123596702', ADMIN = '09124873561';
(async () => {
  const browser = await chromium.launch();
  for (const [name, vp] of [['desktop', { width: 1280, height: 860 }], ['mobile', { width: 390, height: 800 }]]) {
    await data.fresh(B);
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    const failed = [];
    page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
    page.on('dialog', d => d.accept());
    const shot = async (n, wait = 900, full = false) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${name}-${n}.png`, fullPage: full }); };
    const nav = (frag) => page.click(`nav:visible a[href$="${frag}/"]`);
    const tab = (t) => page.click(`[role=group][aria-label="بخش‌های پروندهٔ بیمار"] button:has-text("${t}")`);
    const tooth = (scope, fdi) => page.locator(`${scope} g.tooth[aria-label^="دندان ${fdi}،"] .tooth-body`).first();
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
    // a check that must hold: said either way, and the run fails when it does not
    const check = (what, ok) => { console.log(name, ok ? 'ok  ' : 'FAIL', what); if (!ok) failed.push(what); };

    // the login page: nothing on it says this is a test version
    await page.goto(B + '/login/');
    await page.waitForSelector('#mobile');
    check('the login page lists no sample accounts and says nothing of a test version', await page.locator('[data-account]').count() === 0 && !(await page.textContent('body')).includes('آزمایشی'));
    await shot('00-login', 500);

    // sign-up, step 1: name, year of birth and sex only
    await login(P);
    await page.waitForURL(/\/onboarding/);
    await page.waitForFunction(() => document.querySelector('#firstName').value === 'کیان');
    check('sign-up asks for the year only, no day, month or national id', await page.locator('select[aria-label="روز تولد"], select[aria-label="ماه تولد"], #nationalId').count() === 0);
    check('sex is one field, not two buttons', await page.locator('select#gender').count() === 1 && await page.locator('input[type=radio][name=gender]').count() === 0);
    await page.click('button[type=submit]');
    await page.waitForSelector('text=سال تولد را انتخاب کنید.');
    await page.selectOption('#birthYear', '1372'); await page.selectOption('#gender', 'male');
    await shot('01-signup-details', 400);
    await page.click('button[type=submit]');

    // step 2: the kind of doctor the patient would like, or "not sure"; no doctor is named
    await page.waitForSelector('text=می‌خواهید با پزشک کدام تخصص صحبت کنید؟');
    check('three specialties and a "not sure" button are offered', await page.locator('[role=radio]').count() === 3 && await page.locator('button:has-text("مطمئن نیستم")').count() === 1);
    const step2 = await page.textContent('main');
    check('no doctor is named at sign-up', !/دکتر|رزا|آزادبخت|شفق/.test(step2));
    check('finishing needs a choice', await page.locator('button:has-text("پایان ثبت‌نام")').isDisabled());
    await page.click('[role=radio]:has-text("دندانپزشک عمومی")');
    await shot('02-signup-specialty', 400);
    await page.click('button:has-text("پایان ثبت‌نام")');

    // the confirmation: the countdown sits above the notice
    await page.waitForURL(/\/welcome/);
    await page.waitForSelector('[role=timer]');
    const timerBox = await page.locator('[role=timer]').boundingBox();
    const noticeBox = await page.locator('p:has-text("حداکثر تا")').boundingBox();
    check('welcome: countdown above the notice', timerBox.y + timerBox.height <= noticeBox.y);
    check('welcome names the chosen specialty, not a doctor', await page.locator('main >> text=نوبت مشاوره با دندانپزشک عمومی').count() === 1 && !(await page.textContent('main')).includes('دکتر'));
    await shot('03-welcome', 700);
    await page.click('text=رفتن به صفحهٔ من'); await page.waitForURL(/\/home/);

    // the first visit starts with a walkthrough of the panel, which takes the patient to the chart
    await page.waitForSelector('[data-tour-step="0"]');
    check('the first visit opens the walkthrough', true);
    await page.click('[data-tour-next]'); await page.waitForSelector('[data-tour-step="1"]');
    await page.click('[data-tour-next]'); await page.waitForSelector('[data-tour-step="2"]');
    await page.waitForTimeout(1000);
    const chartBox = await page.evaluate(() => { const el = document.querySelector('[data-tour="chart"] svg.chart') || document.querySelector('[data-tour="chart"]'); const r = el.getBoundingClientRect(); return { top: r.top, height: innerHeight }; });
    check('the walkthrough scrolls to the chart and explains it', chartBox.top >= 0 && chartBox.top < chartBox.height / 2 && (await page.textContent('#tour-title')).includes('نمودار'));
    await shot('03b-tour-chart', 300);
    while (await page.locator('[data-tour-skip]').count()) await page.click('[data-tour-next]');
    check('the walkthrough ends with the start button', (await page.textContent('[data-tour-next]')).includes('شروع'));
    await page.click('[data-tour-next]');
    await page.waitForSelector('[data-tour-step]', { state: 'detached' });
    await page.reload(); await page.waitForSelector('[data-waiting]'); await page.waitForTimeout(1500);
    check('the walkthrough is shown only once', (await page.locator('[data-tour-step]').count()) === 0);
    // any later first visit in this flow is passed by
    await data.dismissTours(page);

    // home while waiting: countdown, the demo on the chart, everything else greyed out
    await page.waitForSelector('[data-waiting] [role=timer]');
    await page.waitForSelector('[data-chart-demo]');
    check('home: three menu entries are locked', await page.locator('nav:visible [data-locked]').count() === 3);
    check('home: open entries are home, messages and account', await page.locator('nav:visible a').count() === 3);
    await shot('04-home-waiting-demo', 2500, true);
    await page.locator('nav:visible [data-locked]').first().click({ force: true });
    await page.waitForSelector('p[role=status]:has-text("دسترسی کامل به پنل پس از تماس اکانت منیجر")');
    say('locked entry explains itself: ok');
    for (const where of ['/chart/', '/cases/', '/documents/']) { await page.goto(B + where); await page.waitForURL(/\/home\/$/); }
    say('locked pages lead back home: ok');
    await page.waitForSelector('[data-chart-demo][data-done]', { timeout: 30000 });
    check('demo ends greyed out with the notice', await page.locator('[data-chart-demo] [data-locked-notice]').isVisible());
    await shot('05-home-demo-locked', 900, true);
    await page.click('button:has-text("نمایش دوباره")');
    await page.waitForSelector('[data-chart-demo]:not([data-done])');
    say('demo replays: ok');

    // the chat is open already; what is written waits for whoever takes the patient on
    await nav('messages');
    await page.locator('[data-thread-link]').first().click();
    await page.waitForSelector('[data-thread-notice]');
    await page.fill('textarea[aria-label="متن پیام"]', 'سلام، دندان عقب سمت راستم درد می‌کند.');
    await page.click('button[aria-label="فرستادن پیام"]');
    await page.waitForSelector('section[data-thread] li:has-text("سلام، دندان عقب سمت راستم درد می‌کند.")');
    await shot('06-chat-while-waiting', 600);
    await nav('account'); await page.waitForSelector('dl >> text=دندانپزشک عمومی');
    check('profile shows year of birth and the wanted specialty', await page.locator('dl >> text=۱۳۷۲').count() === 1 && await page.locator('dl >> text=دندانپزشک عمومی').count() === 1 && await page.locator('dl >> text=دکتر').count() === 0 && await page.locator('text=کد ملی').count() === 0);
    await page.goto(B + '/doctor/'); await page.waitForURL(/\/home/);
    say('patient blocked from doctor area: ok');
    await logout();

    // the account manager sees the preference and the waiting message, and takes the patient on
    await login(C);
    await page.waitForURL(/\/consultant/);
    await page.waitForSelector('[data-preferred]');
    check('queue shows the wanted specialty', (await page.textContent('[data-preferred]')).includes('تخصص دلخواه: دندانپزشک عمومی'));
    check('queue shows the waiting message', await page.locator('[data-waiting-messages]').count() === 1);
    await shot('07-queue', 500);
    await page.click('text=پذیرش بیمار');
    await page.waitForURL(/consultant\/patient/);
    const patientId = new URL(page.url()).searchParams.get('id');
    await page.waitForSelector('[data-contact-gate]');
    check('no case before the call is recorded', await page.locator('button:has-text("مشاورهٔ جدید")').isDisabled());
    await page.waitForSelector('nav:visible [data-badge]', { timeout: 15000 });
    say('the message written in the queue arrives unread: ok');
    await shot('08-contact-gate', 500, true);
    await logout();

    // taken on but not called yet: the patient is still locked and sees who will call
    await login(P);
    await page.waitForURL(/\/home/);
    await page.waitForSelector('[data-waiting]:has-text("یگانه رحمانی")');
    // the chart arrives just after the cards above it
    await page.waitForSelector('[data-chart-demo]');
    check('still locked until the call is recorded', await page.locator('nav:visible [data-locked]').count() === 3 && await page.locator('[data-chart-demo]').count() === 1);
    await shot('09-home-taken-not-called', 600);
    await logout();

    // the call is recorded, then the case form: two problems, one on a tooth and one on an area, one doctor
    await login(C);
    await page.waitForURL(/\/consultant/);
    await nav('patients'); await page.click('a:has-text("کیان کنزی")');
    await page.click('button:has-text("تماس گرفته شد")');
    await page.waitForSelector('[data-contact-gate]', { state: 'detached' });
    await page.click('button:has-text("مشاورهٔ جدید")');
    await page.waitForSelector('[data-problem-open]');
    await page.fill('#problem-text-0', 'دندان عقب سمت راست بالا هنگام جویدن درد می‌گیرد.');
    await page.click('[data-problem-open] button:has-text("درد")');
    await tooth('[data-problem-open]', '۱۶').click();
    check('pointed tooth is named in the form', (await page.textContent('[data-problem-open] [data-where]')).includes('دندان ۱۶'));
    check('the chart in the form can switch views', await page.locator('[data-problem-open] [aria-label="نمای نمودار"]').count() === 1);
    await shot('10-problem-form', 500, true);
    await page.click('[data-add-problem]');
    await page.waitForSelector('#problem-text-1');
    await page.fill('#problem-text-1', 'لثه‌های پایین هنگام مسواک زدن خون‌ریزی می‌کند.');
    await page.click('[data-problem-open] button:has-text("خون‌ریزی لثه")');
    await page.click('[data-problem-open] [data-area="lower"]');
    check('named area is shown in the form', (await page.textContent('[data-problem-open] [data-where]')).includes('فک پایین'));
    check('the first problem folds into a line', (await page.textContent('[data-problem-summary]')).includes('دندان ۱۶'));
    await shot('11-two-problems', 500, true);
    await page.click('button:has-text("ادامه")');
    await page.click('button:has-text("نگه داشتن دندان تا حد امکان")');
    await page.click('button:has-text("ادامه")');
    await page.waitForSelector('[role=radiogroup][aria-label="پزشک مشاوره"]');
    check('the one doctor of the wanted specialty is preselected, listed first and marked', await page.locator('[role=radio][aria-checked=true]:has-text("رزا"):has-text("تخصص دلخواه بیمار")').count() === 1 && (await page.locator('[role=radio]').first().textContent()).includes('رزا'));
    await page.click('[role=radio]:has-text("مجتبی")');
    check('only one doctor can be chosen', await page.locator('[role=radio][aria-checked=true]').count() === 1);
    await page.click('[role=radio]:has-text("رزا")');
    await shot('12-wizard-one-doctor', 500);
    await page.click('text=ایجاد مشاوره و رزرو نوبت');
    await page.waitForSelector('text=اکنون می‌توانید نوبت');
    // the second open day: today's hours may already be over
    await page.locator('[data-day]:not([disabled])').nth(1).click();
    await page.waitForSelector('[data-slot]');
    check('visits are 15 minutes long', await page.locator('[data-slot="10:15"]').count() === 1 && await page.locator('[data-slot="10:45"]').count() === 1);
    await shot('13-slots-15-minutes', 400, true);
    await page.click('[data-slot="10:15"]');
    await page.waitForSelector('[data-voice-only]');
    check('video calls are off at first: the booking is a voice call, with no choice offered', await page.locator('[role=group][aria-label="نوع تماس"]').count() === 0);
    await page.click('button:has-text("رزرو نوبت")');
    await page.waitForSelector('text=نوبت رزرو شده');
    check('the case lists both problems and its main doctor', await page.locator('[data-case] [data-problems] li').count() === 2 && await page.locator('[data-case] >> text=پزشک اصلی:').count() === 1);
    // the chart only shows what the form said
    await tab('نمودار');
    await page.waitForSelector('[data-chart-panel] .tooth');
    check('bleeding gums reported for the lower jaw are drawn on the gum of each of its teeth, not over the teeth', await page.locator('[data-chart-panel] .tooth:has(.mark[fill="#D93848"])').count() === 16 && await page.locator('[data-chart-panel] .tooth-wash').count() === 0);
    await tooth('[data-chart-panel]', '۱۶').click();
    await page.waitForSelector('aside li:has-text("محل مشکل به گفتهٔ بیمار")');
    check('nothing can be recorded on the chart itself', await page.locator('aside form, aside select, aside button:has-text("ثبت")').count() === 0);
    await shot('14-chart-from-form', 700, name === 'desktop');
    if (name === 'mobile') await page.click('[aria-label="بستن"]');
    await logout();

    // a doctor who is not on the case cannot open the file
    await login(D3);
    await page.waitForURL(/\/doctor/);
    await page.waitForSelector('text=نوبتی در پیش نیست');
    await page.goto(B + '/doctor/patient/?id=' + patientId);
    await page.waitForSelector('text=این بیمار در دسترس شما نیست');
    say('doctor outside the case blocked: ok');
    await page.goto(B + '/consultant/'); await page.waitForURL(/\/doctor\/$/);
    say('doctor blocked from the account manager area: ok');
    await logout();

    // the main doctor
    await login(D2);
    await page.waitForURL(/\/doctor/);
    await page.waitForSelector('text=کیان کنزی');
    await shot('15-doctor-home', 900, true);
    await nav('patients'); await page.waitForSelector('text=پزشک اصلی'); await shot('16-doctor-patients');
    await page.click('a:has-text("کیان کنزی")');
    await page.waitForURL(/doctor\/patient/);
    await page.waitForSelector('text=ارجاع به همکار');
    check('the file names the wanted specialty', (await page.textContent('[data-preferred]')).includes('تخصص دلخواه بیمار: دندانپزشک عمومی'));
    await shot('17-doctor-file', 800, true);

    // referral: plain text only, and the colleague joins at once
    await page.click('button:has-text("ارجاع به همکار")');
    await page.waitForSelector('[data-referral-form]');
    check('referral is text only: no teeth to pick', await page.locator('[data-referral-form] .tooth').count() === 0);
    await page.click('[data-referral-form] button:has-text("مجتبی")');
    check('referral needs its text', await page.locator('button:has-text("ارسال ارجاع")').isDisabled());
    await page.fill('[data-referral-form] textarea', 'آیا دندان ۱۶ قابل نگهداری است یا باید کشیده شود؟');
    await shot('18-referral-form', 600, true);
    await page.click('button:has-text("ارسال ارجاع")');
    await page.waitForSelector('[data-referrals] >> text=در انتظار پاسخ');
    check('the colleague is a consulting doctor of the case at once', await page.locator('[data-case] span:has-text("پزشک مشاور:"):has-text("دکتر مجتبی آزادبخت")').count() >= 1);
    await shot('19-referral-sent', 600, true);

    // diagnosis: a form, with a tooth for one finding and an area for the other
    await tab('تشخیص');
    await page.waitForSelector('[data-diagnosis-form]');
    check('the diagnosis asks whether a treatment plan is needed, and a plan is the usual answer', await page.locator('[data-no-plan-choice="no"][aria-checked=true]').count() === 1);
    await page.click('[data-no-plan-choice="yes"]');
    check('choosing no plan says the consultation ends with the diagnosis', await page.locator('[data-diagnosis-form] button[type=submit]:has-text("ثبت تشخیص و پایان مشاوره")').count() === 1);
    await page.click('[data-no-plan-choice="no"]');
    await page.click('button:has-text("ثبت تشخیص")');
    await page.waitForSelector('text=خلاصهٔ تشخیص را بنویسید یا دست‌کم یک یافته ثبت کنید.');
    await page.fill('#diagnosis-summary', 'دندان ۱۶ پوسیدگی عمیق دارد و لثهٔ فک پایین ملتهب است.');
    await page.click('[data-add-finding]');
    await page.selectOption('[data-finding-open] select', 'caries');
    await page.fill('[data-finding-open] input', 'پوسیدگی عمیق نزدیک به عصب');
    await tooth('[data-finding-open]', '۱۶').click();
    await page.click('button:has-text("تأیید این یافته")');
    await page.click('[data-add-finding]');
    await page.selectOption('[data-finding-open] select', 'recession');
    await page.click('[data-finding-open] [data-area="lower"]');
    await shot('20-diagnosis-form', 600, true);
    await page.click('button:has-text("ثبت تشخیص")');
    await page.waitForSelector('[role=status]:has-text("تشخیص ثبت شد")');
    await tab('نمودار');
    await tooth('[data-chart-panel]', '۱۶').click();
    await page.waitForSelector('aside li:has-text("پوسیدگی"):has-text("تشخیص پزشک")');
    check('the chart has a timeline once it has a history', await page.locator('[data-timeline]').count() === 1);
    await shot('21-chart-with-diagnosis', 700, name === 'desktop');
    if (name === 'mobile') await page.click('[aria-label="بستن"]');

    // treatment plan: its own step, as before
    await tab('طرح درمان');
    check('the plan shows the diagnosis', await page.locator('[data-diagnosis] >> text=پوسیدگی').count() >= 1);
    await page.click('button:has-text("افزودن به طرح درمان")');
    await page.waitForSelector('text=دندان این درمان را مشخص کنید');
    const form = page.locator('form:has-text("افزودن درمان")');
    await form.locator('select').nth(0).selectOption('root_canal'); await form.locator('[data-field=tooth]').selectOption('16');
    check('a root canal asks for the number of canals', await form.locator('[role=radiogroup][aria-label="تعداد کانال"]').count() === 1);
    await form.locator('[aria-label="تعداد کانال"] [data-choice="3"]').click();
    await form.locator('input[inputmode=numeric]').fill('3500000');
    await form.locator('input').last().fill('دو جلسه');
    await page.click('button:has-text("افزودن به طرح درمان")');
    await page.waitForSelector('li:has-text("درمان ریشه")');
    // a bridge asks for its two ends and which teeth it replaces
    await form.locator('select').nth(0).selectOption('bridge');
    await form.locator('[data-field=span-from]').selectOption('14'); await form.locator('[data-field=span-to]').selectOption('16');
    check('a bridge from 14 to 16 has three units, the middle one replaced', await form.locator('[data-unit]').count() === 3 && await form.locator('[data-unit="15"][aria-pressed=true]').count() === 1 && await form.locator('[data-unit="14"][aria-pressed=false]').count() === 1);
    // crowns are chosen on the chart, one unit per tooth
    await form.locator('select').nth(0).selectOption('crown');
    await form.locator('[data-location] .tooth[aria-label^="دندان ۱۶،"]').click();
    await form.locator('[aria-label="جنس"] [data-choice="zirconia"]').click();
    await form.locator('input[inputmode=numeric]').fill('6000000');
    await page.click('button:has-text("افزودن به طرح درمان")');
    await page.waitForSelector('li:has-text("روکش")');
    await page.waitForSelector('li:has-text("روکش") [data-item-details]:has-text("جنس: زیرکونیا")');
    check('the plan names the canals of the root canal', await page.locator('li:has-text("درمان ریشه") [data-item-details]:has-text("تعداد کانال: ۳")').count() === 1);
    await form.locator('select').nth(0).selectOption('scaling');
    await form.locator('input[inputmode=numeric]').fill('800000');
    await page.click('button:has-text("افزودن به طرح درمان")');
    await page.waitForSelector('li:has-text("جرم‌گیری")');
    await page.fill('textarea', 'ابتدا درمان ریشهٔ دندان ۱۶ و سپس روکش. جرم‌گیری در همان جلسهٔ اول انجام می‌شود.');
    await shot('22-plan-draft', 700, true);
    say('plan total shown:', (await page.textContent('dl >> text=جمع هزینهٔ تقریبی طرح درمان >> xpath=..')).trim());
    await page.click('button:has-text("ارسال طرح درمان برای بیمار")');
    await page.waitForSelector('text=این طرح برای بیمار ارسال شده است');
    await tab('نمودار');
    await tooth('[data-chart-panel]', '۱۶').click();
    await page.waitForSelector('aside li:has-text("درمان ریشه")');
    if (name === 'mobile') await page.click('[aria-label="بستن"]');

    // the diagnosis is changed: the finding that is gone stays in the history
    await tab('تشخیص');
    await page.click('button[aria-label="حذف یافتهٔ ۲"]');
    await page.click('button:has-text("به‌روزرسانی تشخیص")');
    await page.waitForSelector('[role=status]:has-text("تشخیص ثبت شد")');
    await tab('نمودار');
    await page.click('button:has-text("فهرست سوابق")');
    await page.waitForSelector('text=همهٔ سوابق نمودار');
    check('a finding that was taken back stays in the history', await page.locator('ol li:has-text("تحلیل لثه"):has-text("دیگر برقرار نیست")').count() === 1);
    await shot('23-chart-history-list', 600, true);

    // working hours
    await nav('schedule'); await page.waitForSelector('text=ذخیرهٔ ساعات کاری');
    await page.click('li[data-day="4"] [role=switch]');
    await page.selectOption('li[data-day="4"] select >> nth=0', '09:00'); await page.selectOption('li[data-day="4"] select >> nth=1', '09:00');
    await page.click('text=ذخیرهٔ ساعات کاری');
    await page.waitForSelector('p[role=alert]');
    check('a working range needs at least one 15-minute visit', (await page.textContent('p[role=alert]')).includes('۱۵ دقیقه'));
    await page.selectOption('li[data-day="4"] select >> nth=1', '12:00');
    await page.click('text=ذخیرهٔ ساعات کاری');
    await page.waitForSelector('text=ذخیره شد.');
    await shot('24-schedule', 600, true);
    await page.reload(); await page.waitForSelector('text=ذخیرهٔ ساعات کاری');
    say('hours kept after reload:', await page.inputValue('li[data-day="4"] select >> nth=1'));
    await logout();

    // the colleague has the whole file without accepting anything, and answers in plain text
    await login(D1);
    await page.waitForURL(/\/doctor/);
    await page.waitForSelector('[data-invitations]');
    check('nothing to accept or decline', await page.locator('button:has-text("می‌پذیرم"), button:has-text("نمی‌پذیرم")').count() === 0);
    await shot('25-referral-received', 700, true);
    await page.click('[data-invitations] a:has-text("پرونده و تاریخچهٔ بیمار")');
    await page.waitForURL(/doctor\/patient/);
    await page.waitForSelector('[data-case]');
    say('the colleague opens the whole file at once: ok');
    await tab('طرح درمان'); await page.waitForSelector('text=را پزشک اصلی');
    check('a consulting doctor cannot edit the plan', await page.locator('text=افزودن به طرح درمان').count() === 0);
    await tab('تشخیص'); await page.waitForSelector('[data-diagnosis]');
    check('a consulting doctor cannot edit the diagnosis', await page.locator('[data-diagnosis-form]').count() === 0);
    await tab('تاریخچه');
    await page.fill('[data-reply-form] textarea', 'با درمان ریشه و روکش قابل نگهداری است؛ نیازی به کشیدن نیست.');
    await page.click('button:has-text("ارسال پاسخ")');
    await page.waitForSelector('[data-referrals] >> text=پاسخ داده شد');
    check('the answer is given once', await page.locator('[data-reply-form]').count() === 0);
    await shot('26-referral-answered', 600, true);
    await logout();

    // the account manager reads the answer and brings in another consulting doctor from the file
    await login(C);
    await page.waitForURL(/\/consultant/);
    await nav('patients'); await page.click('a:has-text("کیان کنزی")');
    await page.waitForSelector('[data-referrals] >> text=نیازی به کشیدن نیست');
    check('the account manager only reads the referral', await page.locator('[data-reply-form], button:has-text("پذیرش از طرف بیمار")').count() === 0);
    await page.click('[data-case] button:has-text("پزشک مشاور")');
    await page.waitForSelector('[data-team-editor]');
    await page.click('[data-team-editor] button[aria-pressed=false]:has-text("محمد")');
    await shot('27-add-consulting-doctor', 500, true);
    await page.click('button:has-text("ذخیرهٔ پزشکان مشاوره")');
    await page.waitForSelector('[data-team-editor]', { state: 'detached' });
    check('two consulting doctors beside the main doctor', await page.locator('[data-case] span:has-text("پزشک مشاور:")').count() >= 2 && await page.locator('[data-case] >> text=پزشک اصلی:').count() === 1);
    await tab('طرح درمان'); await page.waitForSelector('text=جمع هزینهٔ تقریبی طرح درمان');
    check('the account manager cannot edit the plan', await page.locator('text=افزودن به طرح درمان').count() === 0);
    await shot('28-account-manager-plan', 600, true);
    await logout();

    // the doctor added from the file now has the patient
    await login(D3);
    await page.waitForURL(/\/doctor/);
    await page.goto(B + '/doctor/patient/?id=' + patientId);
    await page.waitForSelector('[data-case]');
    say('consulting doctor added by the account manager has access: ok');
    await logout();

    // the appointment time passes; the main doctor records the call and completes a treatment
    await data.patch(page, 'const at = new Date(Date.now() - 3600e3).toISOString(); d.appointments[0].start = at; d.appointments[0].joined = { patient: at, doctor: at };');
    await login(D2);
    await page.waitForURL(/\/doctor/);
    await page.waitForSelector('text=در انتظار ثبت نتیجه');
    await page.click('button:has-text("ثبت نتیجهٔ مشاوره")');
    await page.fill('textarea', 'دندان ۱۶ نیاز به درمان ریشه و روکش دارد. طرح درمان ارسال شد.');
    await shot('29-record-outcome', 600, true);
    await page.click('button:has-text("مشاوره انجام شد")');
    await page.waitForSelector('text=نوبتی در پیش نیست');
    await nav('appointments'); await page.waitForSelector('text=گذشته و لغوشده'); await shot('30-doctor-appointments', 600, true);
    await nav('patients'); await page.click('a:has-text("کیان کنزی")');
    await page.waitForSelector('text=ارجاع به همکار');
    await tab('طرح درمان');
    await page.locator('li:has-text("جرم‌گیری") button:has-text("انجام شد")').click();
    await page.waitForSelector('text=درمان‌های انجام‌شده');
    await page.locator('li:has-text("روکش") button:has-text("انجام شد")').click();
    await page.waitForSelector('section:has-text("درمان‌های انجام‌شده") li:has-text("روکش")');
    await shot('31-plan-progress', 600, true);
    await logout();

    // the patient: the whole panel is open, the chart is on the home page with its timeline
    await login(P);
    await page.waitForURL(/\/home/); await page.waitForSelector('text=همهٔ مراحل انجام شد');
    check('the whole panel is open after the call', await page.locator('nav:visible [data-locked]').count() === 0 && await page.locator('nav:visible a').count() === 6);
    check('the menu says «تاریخچه», not «مشاوره‌ها»', await page.locator('nav:visible a:has-text("تاریخچه")').count() === 1 && await page.locator('nav:visible a:has-text("مشاوره‌ها")').count() === 0);
    await page.waitForSelector('[data-home-chart] [data-chart-panel] .tooth');
    check('home shows the real chart with a timeline, not the demo', await page.locator('[data-chart-demo]').count() === 0 && await page.locator('[data-home-chart] [data-timeline]').count() === 1);
    await shot('32-patient-home', 1800, true);
    // back to the first day: only what the patient reported is on the chart
    await page.focus('#chart-timeline');
    await page.keyboard.press('Home');
    await page.waitForFunction(() => document.querySelector('[data-chart-status]').textContent.startsWith('وضعیت در'));
    await tooth('[data-home-chart]', '۱۶').click();
    await page.waitForSelector('aside li:has-text("محل مشکل به گفتهٔ بیمار")');
    check('timeline at the start: the report only, no diagnosis yet', await page.locator('aside li').count() === 1);
    await shot('33-timeline-first-day', 700, name === 'desktop');
    if (name === 'mobile') await page.click('[aria-label="بستن"]');
    await page.click('button:has-text("بازگشت به اکنون")');
    await page.waitForFunction(() => document.querySelector('[data-chart-status]').textContent.startsWith('آخرین وضعیت'));
    // on a wide screen the tooth's details are still open and follow the timeline
    if (name === 'mobile') await tooth('[data-home-chart]', '۱۶').click();
    await page.waitForSelector('aside li:has-text("درمان ریشه")');
    check('timeline now: the finished crown and the root canal still planned, the decay gone', await page.locator('aside li:has-text("روکش")').count() >= 1 && await page.locator('aside li:has-text("پوسیدگی")').count() === 0);
    if (name === 'mobile') await page.click('[aria-label="بستن"]');

    await nav('cases'); await page.waitForSelector('text=طرح درمان آماده است');
    check('the section is titled «تاریخچه»', await page.locator('h1:has-text("تاریخچه")').count() === 1);
    check('the patient reads problems, diagnosis and the referral with its answer', await page.locator('[data-problems] li').count() === 2 && await page.locator('[data-diagnosis]').count() === 1 && await page.locator('[data-referrals] >> text=نیازی به کشیدن نیست').count() === 1 && await page.locator('[data-reply-form]').count() === 0);
    await shot('34-patient-history', 700, true);
    await page.click('[role=group] button:has-text("طرح درمان")'); await page.waitForSelector('text=جمع هزینهٔ تقریبی طرح درمان');
    check('the patient reads the plan and cannot change it', await page.locator('text=افزودن به طرح درمان').count() === 0 && await page.locator('text=درمان‌های انجام‌شده').count() > 0);
    await shot('35-patient-plan', 700, true);
    await page.click('[role=group] button:has-text("نوبت‌ها")'); await page.waitForSelector('text=انجام شد'); await shot('36-patient-appointments', 600);
    await nav('chart'); await page.waitForSelector('[data-chart-panel] .tooth'); await shot('37-patient-chart', 1200, true);
    // the chart is the mouth as it is now: the finished crown has replaced the decay under it, and the
    // root canal still to come is only an outline
    const t16 = page.locator('[data-chart-panel] .tooth[aria-label^="دندان ۱۶،"]');
    check('a planned treatment is drawn as an outline only', await t16.locator('.mark[stroke-dasharray="3 2"]').count() > 0 && await t16.locator('.mark[fill-opacity="0.34"]').count() === 0);
    await t16.click();
    const detail = page.locator('aside[aria-label="جزئیات دندان"]');
    await detail.locator('text=سوابق این دندان').waitFor();
    check('the finished crown replaces the decay on the chart', (await detail.textContent()).includes('روکش') && !(await detail.textContent()).includes('پوسیدگی'));
    if (name === 'mobile') await page.click('[aria-label="بستن"]');
    await logout();

    // admin lands in the staff area and sees the patient
    await login(ADMIN);
    await page.waitForURL(/\/admin\/$/);
    await nav('patients'); await page.waitForSelector('text=کیان کنزی');
    say('admin sees patient: ok');
    say('errors', JSON.stringify(errors));
    if (errors.length || failed.length) process.exitCode = 1;
    if (failed.length) say('FAILED CHECKS', JSON.stringify(failed));
    await ctx.storageState({ path: `${out}/state-${name}.json`, indexedDB: true });
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(String(e).split('\n').slice(0, 14).join('\n')); process.exit(1); });
