// Messages between a patient, their account manager and their doctors: sending, files, unread counts, who can read what.
const { chromium } = require('playwright');
const data = require('./data');
const out = process.argv[2];
const B = process.env.BASE_URL || 'http://localhost:4173';
const P = '09125014873', C1 = '09351962084', D2 = '09382751946', D3 = '09123596702', ADMIN = '09124873561';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAGQAAABkCAIAAAD/gAIDAAAAb0lEQVR4nO3QQQkAIADAQLV/Z63gXiLcJRibe3Brva4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4N8BYvQBx4jwxWYAAAAASUVORK5CYII=', 'base64');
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
    const shot = async (n, wait = 700, full = false) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${name}-${n}.png`, fullPage: full }); };
    const nav = (frag) => page.click(`nav:visible a[href$="${frag}/"]`);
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
    const badge = async () => { await page.waitForTimeout(500); const b = page.locator('nav:visible [data-badge]'); return (await b.count()) ? (await b.first().innerText()).trim().split(/\s/)[0] : 'none'; };
    const openThread = async (key) => { await page.click(`[data-thread-link="${key}"]`); await page.waitForSelector(`section[data-thread="${key}"]`); };
    const BOX = 'textarea[aria-label="متن پیام"]', SEND = 'button[aria-label="فرستادن پیام"]';
    const send = async (text) => { await page.fill(BOX, text); await page.click(SEND); await page.waitForSelector(`section[data-thread] li:last-child:has-text("${text.split('\n')[0]}")`); };
    const KC = 'patient-1:consultant', KD = 'patient-1:doctor-2';

    // patient signs up; the conversation with the account manager is open before anyone has taken them on
    await login(P);
    await page.waitForURL(/\/onboarding/);
    await page.waitForFunction(() => document.querySelector('#firstName').value === 'کیان');
    await page.selectOption('#birthYear', '1372'); await page.selectOption('#gender', 'male'); await page.click('button[type=submit]');
    await page.click('button:has-text("مطمئن نیستم")');
    await page.waitForURL(/\/welcome/);
    await page.click('text=رفتن به صفحهٔ من'); await page.waitForURL(/\/home/);
    await nav('messages'); await page.waitForSelector(`[data-thread-link="${KC}"]`);
    say('threads before anyone took the patient on:', await page.locator('[data-thread-link]').count());
    await openThread(KC);
    say('waiting notice:', (await page.locator('[data-thread-notice]').innerText()).trim());
    await send('سلام، برای درد دندان ثبت‌نام کرده‌ام.');
    await shot('01-patient-waiting-thread');
    if (name === 'mobile') await page.click('section[data-thread] a[aria-label="بازگشت"]');
    await logout();

    // the account manager takes the patient on, finds the waiting message unread, records the call, opens a case and books
    await login(C1);
    await page.waitForURL(/\/consultant/);
    say('queue shows the waiting message:', (await page.locator('[data-waiting-messages]').innerText()).trim());
    await page.click('text=پذیرش بیمار');
    await page.waitForURL(/consultant\/patient/);
    await page.waitForSelector('nav:visible [data-badge]', { timeout: 20000 });
    say('account manager badge after taking the patient on:', await badge());
    await page.click('button:has-text("تماس گرفته شد")');
    await page.waitForSelector('[data-contact-gate]', { state: 'detached' });
    await page.click('button:has-text("مشاورهٔ جدید")');
    await page.fill('#problem-text-0', 'دندان عقب سمت راست بالا هنگام جویدن درد می‌گیرد.');
    await page.click('[data-problem-open] button:has-text("درد")');
    await page.click('[data-problem-open] [data-area="s1"]');
    await page.click('button:has-text("ادامه")');
    await page.click('button:has-text("نگه داشتن دندان تا حد امکان")');
    await page.click('button:has-text("ادامه")');
    await page.click('[role=radio]:has-text("رزا")');
    await page.click('text=ایجاد مشاوره و رزرو نوبت');
    await page.waitForSelector('text=اکنون می‌توانید نوبت');
    await page.locator('[data-day]:not([disabled])').nth(1).click();
    await page.click('[data-slot="10:30"]');
    await page.click('button:has-text("رزرو نوبت")');
    await page.waitForSelector('text=نوبت رزرو شده');
    await nav('messages'); await page.waitForSelector(`[data-thread-link="${KC}"]`);
    say('account manager list (own only):', await page.locator('[data-thread-link]').count());
    await openThread(KC);
    await page.waitForSelector('section[data-thread] li:has-text("برای درد دندان ثبت‌نام کرده‌ام")');
    say('the message written while waiting is in the conversation: ok | notice gone:', await page.locator('[data-thread-notice]').count() === 0);
    say('send disabled when empty:', await page.isDisabled(SEND));
    await send('سلام آقای کنزی، نوبت شما با دکتر رضایی برای ساعت ۱۰:۳۰ رزرو شد.');
    if (name === 'desktop') { await page.fill(BOX, 'اگر عکس یا رادیوگرافی دارید همین‌جا بفرستید.'); await page.press(BOX, 'Enter'); await page.waitForSelector('section[data-thread] li:last-child:has-text("رادیوگرافی")'); say('Enter sends: ok'); }
    else await send('اگر عکس یا رادیوگرافی دارید همین‌جا بفرستید.');
    await logout();

    // patient reads, replies, sends files, writes to the doctor
    await login(P); await page.waitForURL(/\/home/);
    say('patient badge before reading:', await badge());
    await nav('messages'); await page.waitForSelector(`[data-thread-link="${KD}"]`);
    if (name === 'mobile') await shot('02-patient-list');
    await openThread(KC);
    say('patient badge after reading:', await badge());
    await send('سلام، ممنونم.\nعکس دندان را می‌فرستم.');
    await page.setInputFiles('section[data-thread] input[type=file]', { name: 'دندان-۱۶.png', mimeType: 'image/png', buffer: PNG });
    await page.fill(BOX, 'این عکس دیروز گرفته شده');
    await page.click(SEND);
    await page.waitForSelector('section[data-thread] li:last-child img');
    await page.setInputFiles('section[data-thread] input[type=file]', { name: 'نتیجه-آزمایش.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
    await page.waitForSelector('text=نتیجه-آزمایش.pdf');
    await page.click(SEND);
    await page.waitForSelector('section[data-thread] li:last-child button:has-text("نتیجه-آزمایش.pdf")');
    await shot('03-patient-consultant-thread', 900);
    await page.setInputFiles('section[data-thread] input[type=file]', { name: 'big.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
    await page.waitForSelector('section[data-thread] p[role=alert]');
    say('oversize file:', (await page.textContent('section[data-thread] p[role=alert]')).trim());
    if (name === 'mobile') await page.click('section[data-thread] a[aria-label="بازگشت"]');
    await openThread(KD);
    say('doctor thread header:', (await page.locator('section[data-thread] header').innerText()).replace(/\n/g, ' | '), '| note:', (await page.locator('section[data-thread] [role=log] > p').first().innerText()).trim());
    await send('سلام خانم دکتر، آیا قبل از نوبت باید رادیوگرافی بگیرم؟');
    await nav('documents'); await page.waitForSelector('text=دندان-۱۶.png');
    say('sent files are in documents:', await page.locator('text=نتیجه-آزمایش.pdf').count() > 0);
    await logout();

    // doctor answers; another doctor cannot open it
    await login(D2); await page.waitForURL(/\/doctor/);
    say('doctor badge:', await badge());
    await page.goto(B + '/doctor/patient/?id=patient-1'); await page.click('a:has-text("پیام‌ها"):not(nav a)');
    await page.waitForSelector(`section[data-thread="${KD}"]`);
    say('doctor reaches thread from patient file: ok | threads in list:', await page.locator('[data-thread-link]').count());
    await send('سلام، بله لطفاً یک رادیوگرافی پانورامیک بگیرید و همین‌جا بفرستید.');
    await shot('04-doctor-thread');
    await page.goto(B + `/doctor/messages/?t=${KC}`); await page.waitForSelector('text=این گفت‌وگو در دسترس شما نیست');
    say('doctor cannot open the account manager thread: ok');
    await page.goto(B + '/doctor/'); await logout();
    await login(D3); await page.waitForURL(/\/doctor/);
    await page.goto(B + `/doctor/messages/?t=${KD}`); await page.waitForSelector('text=این گفت‌وگو در دسترس شما نیست');
    say('other doctor blocked: ok | badge:', await badge());
    await page.goto(B + '/doctor/'); await logout();

    // account manager: unread, reads the doctor thread without writing
    await login(C1); await page.waitForURL(/\/consultant/);
    say('account manager badge:', await badge());
    await nav('patients'); await page.click('text=کیان کنزی'); await page.waitForURL(/consultant\/patient/);
    await page.click('a:has-text("پیام‌ها"):not(nav a)');
    await page.waitForSelector(`[data-thread-link="${KD}"]`);
    say('account manager sees threads of patient:', await page.locator('[data-thread-link]').count());
    if (name === 'desktop') await shot('05-consultant-patient-threads', 900);
    await openThread(KD);
    await page.waitForSelector('text=فقط مشاهده');
    say('account manager read-only on doctor thread:', await page.locator(BOX).count() === 0, '|', (await page.locator('section[data-thread] > p').innerText()).trim());
    await shot('06-consultant-reads-doctor-thread');
    say('account manager badge after only reading the doctor thread (own thread unread ' + (name === 'desktop' ? 'was opened first' : 'still unread') + '):', await badge());
    await page.goto(B + '/consultant/'); await logout();

    // admin reads everything, has no badge; then deactivates the doctor
    await login(ADMIN); await page.waitForURL(/\/admin\/$/);
    await nav('patients'); await page.click('li:has-text("کیان کنزی") a:has-text("مشاوره")'); await page.waitForURL(/admin\/patient/);
    await page.click('a:has-text("پیام‌ها"):not(nav a)');
    await page.waitForSelector(`[data-thread-link="${KC}"]`);
    await openThread(KC);
    say('admin read-only:', await page.locator(BOX).count() === 0, '| threads:', await page.locator('[data-thread-link]').count(), '| badge:', await badge(), '| nav:', (await page.locator('nav:visible a[aria-current=page]').first().innerText()).trim());
    await shot('07-admin-reads');
    await page.goto(B + '/admin/users/'); await page.waitForSelector('text=رزا رضایی');
    await page.click('li:has-text("رزا رضایی") button:has-text("غیرفعال کردن")');
    await page.waitForSelector('li:has-text("رزا رضایی") >> text=غیرفعال');
    await logout();

    await login(P); await page.waitForURL(/\/home/);
    say('patient badge (doctor reply):', await badge());
    await nav('messages'); await openThread(KD);
    await page.waitForSelector('text=دیگر در کلینیک فعال نیست');
    say('thread with deactivated doctor closed:', await page.locator(BOX).count() === 0);
    await shot('08-patient-closed-thread');

    say('errors', JSON.stringify(errors));
    if (errors.length) process.exitCode = 1;
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(String(e).split('\n').slice(0, 14).join('\n')); process.exit(1); });
