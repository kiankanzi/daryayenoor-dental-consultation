// What only exists with a server behind the pages:
//   two people on two devices seeing each other's changes without reloading,
//   a file that travels in pieces and comes back whole,
//   the session cookie, signing out, and everything the server must refuse,
//   and login codes sent by SMS (to a stand-in for sms.ir) instead of shown on the screen.
const { chromium } = require('playwright');
const crypto = require('crypto');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const data = require('./data');
const { startApp } = require('./app');

const out = process.argv[2];
const B = process.env.BASE_URL;
const P = '09125014873', P2 = '09363829150', C = '09351962084', D1 = '09126408137';
const PATIENT = 'patient-1';
const LIVE = { timeout: 20000 }; // a change made elsewhere shows within a few seconds, without reloading

const errors = [];
const ok = (label, cond) => { console.log(cond ? 'ok  ' : 'FAIL', label); if (!cond) errors.push('CHECK ' + label); };
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

async function person(browser, name, viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await data.dismissTours(page);
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${name}: PAGEERROR ${e.message}`));
  page.on('dialog', (d) => d.accept());
  const login = async (mobile, base = B) => {
    await page.goto(base + '/login/');
    await page.waitForSelector('#mobile');
    await page.fill('#mobile', mobile);
    await page.click('button[type=submit]');
    await page.waitForSelector('#code');
    await page.click('[role=status] button');
    await page.waitForURL((u) => !/login/.test(u.pathname));
  };
  const shot = async (n, wait = 600) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${name}-${n}.png` }); };
  const cookie = async () => { const c = (await ctx.cookies()).find((x) => x.name === 'clinic_session'); return c ? `clinic_session=${c.value}` : ''; };
  return { ctx, page, login, shot, cookie };
}

/** One piece of a file, sent the way the pages send it. */
const sendPiece = (base, cookie, q, body) => fetch(`${base}/api/upload/?${new URLSearchParams(q)}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', ...(cookie ? { cookie } : {}) }, body });
const piece = (base, cookie, id, part) => fetch(`${base}/api/file/?${new URLSearchParams({ id, part: String(part) })}`, { headers: cookie ? { cookie } : {} });

(async () => {
  const browser = await chromium.launch();
  await data.fresh(B);

  /* ================= two devices ================= */
  const desk = await person(browser, 'manager', { width: 1280, height: 860 });
  const phone = await person(browser, 'patient', { width: 390, height: 800 });

  await desk.login(C);
  await desk.page.waitForURL(/\/consultant/);
  await desk.page.waitForSelector('main');
  ok('the queue starts empty', (await desk.page.locator('text=پذیرش بیمار').count()) === 0);

  // the patient signs up on a phone
  await phone.login(P);
  await phone.page.waitForURL(/\/onboarding/);
  await phone.page.waitForFunction(() => document.querySelector('#firstName').value !== '');
  await phone.page.selectOption('#birthYear', '1372'); await phone.page.selectOption('#gender', 'male'); await phone.page.click('button[type=submit]');
  await phone.page.click('button:has-text("مطمئن نیستم")');
  await phone.page.waitForURL(/\/welcome/);
  await phone.page.click('text=رفتن به صفحهٔ من'); await phone.page.waitForURL(/\/home/);
  await phone.page.waitForSelector('[data-waiting] [role=timer]');

  // …and appears in the account manager's queue, which nobody reloaded
  await desk.page.waitForSelector('text=پذیرش بیمار', LIVE);
  ok('a sign-up on another device appears in the queue by itself', (await desk.page.locator('main >> text=کیان کنزی').count()) > 0);
  await desk.shot('01-queue');

  await desk.page.click('text=پذیرش بیمار');
  await desk.page.waitForURL(/consultant\/patient/);
  await phone.page.waitForSelector('[data-waiting] >> text=یگانه رحمانی', LIVE);
  ok('the patient sees who took them on, without reloading', true);
  ok('the panel is still locked before the call', (await phone.page.locator('nav:visible [data-locked]').count()) === 3);
  await phone.shot('02-taken-on');

  await desk.page.click('button:has-text("تماس گرفته شد")');
  await phone.page.waitForFunction(() => document.querySelectorAll('nav [data-locked]').length === 0, null, LIVE);
  ok('the panel opens on the phone when the call is recorded on the desk', true);
  await phone.shot('03-unlocked');

  // a conversation, live in both directions
  await phone.page.click('nav:visible a[href$="messages/"]');
  await phone.page.locator('[data-thread-link]').first().click();
  await phone.page.fill('textarea[aria-label="متن پیام"]', 'سلام، از روی تلفن می‌نویسم.');
  await phone.page.click('button[aria-label="فرستادن پیام"]');
  await desk.page.waitForSelector('nav:visible [data-badge]', LIVE);
  ok('the unread badge appears on the desk by itself', true);
  await desk.page.click('nav:visible a[href$="messages/"]');
  await desk.page.locator('[data-thread-link]').first().click();
  await desk.page.waitForSelector('section[data-thread] li:has-text("سلام، از روی تلفن می‌نویسم.")');
  await desk.page.fill('textarea[aria-label="متن پیام"]', 'سلام، پیام شما رسید.');
  await desk.page.click('button[aria-label="فرستادن پیام"]');
  await phone.page.waitForSelector('section[data-thread] li:has-text("سلام، پیام شما رسید.")', LIVE);
  ok('the answer arrives on the phone without reloading', true);
  await phone.shot('04-chat');

  /* ================= a file in pieces ================= */
  const big = crypto.randomBytes(5 * 1024 * 1024 + 123); // three pieces
  await desk.page.click('nav:visible a[href$="patients/"]');
  await desk.page.click('a:has-text("کیان کنزی")');
  await desk.page.click('[role=group][aria-label="بخش‌های پروندهٔ بیمار"] button:has-text("مدارک")');
  await desk.page.setInputFiles('#file-input', { name: 'رادیوگرافی.bin', mimeType: 'application/octet-stream', buffer: big });
  // the file's details are given before it goes up
  await desk.page.waitForSelector('[data-file-details]');
  await desk.page.click('[data-file-details] [data-kind="xray"]');
  await desk.page.click('[data-file-details] [data-type="opg"]');
  await desk.page.fill('[data-file-details] [data-field=title]', 'پانورامیک پیش از درمان');
  await desk.page.click('[data-submit-file]');
  await desk.page.waitForSelector('[data-file] >> text=پانورامیک پیش از درمان', { timeout: 30000 });
  await desk.shot('05-uploaded');
  const managerJar = { cookie: await desk.cookie() };
  const patientJar = { cookie: await phone.cookie() };
  const files = (await data.rpc(B, 'listFiles', [PATIENT], patientJar)).result;
  const file = files.find((f) => f.name === 'رادیوگرافی.bin');
  const isRefusal = (r) => r.result === undefined && typeof r.error === 'string';
  ok('the file keeps the details given with it', file && file.kind === 'xray' && file.type === 'opg' && file.title === 'پانورامیک پیش از درمان');
  ok('details are checked: an unknown kind is refused', isRefusal(await data.rpc(B, 'updateFileDetails', [file.id, { kind: 'photo-of-cat' }], managerJar)));
  ok('…and a date in the future', isRefusal(await data.rpc(B, 'updateFileDetails', [file.id, { kind: 'xray', takenOn: '2099-01-01' }], managerJar)));
  ok('the patient cannot change them', isRefusal(await data.rpc(B, 'updateFileDetails', [file.id, { kind: 'document' }], patientJar)));

  // several questions at once go as one request, answered in order; signing in never rides along
  const batch = await fetch(`${B}/api/rpc/`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: managerJar.cookie }, body: JSON.stringify({ calls: [{ fn: 'getCurrentUser', args: [] }, { fn: 'listFiles', args: [PATIENT] }, { fn: 'verifyOtp', args: ['09120000000', '00000'] }, { fn: 'noSuchThing', args: [] }] }) }).then((r) => r.json());
  ok('a batch of calls is answered in order', Array.isArray(batch.results) && batch.results[0].result?.role === 'consultant' && Array.isArray(batch.results[1].result) && batch.results[1].result.length === files.length);
  ok('signing in inside a batch, or an unknown function, is refused on its own', batch.results[2].status === 400 && batch.results[3].status === 400);
  ok('the patient sees the file the account manager uploaded', Boolean(file) && file.size === big.length);
  const first = await piece(B, patientJar.cookie, file.id, 0);
  const parts = Number(first.headers.get('x-parts'));
  const got = [Buffer.from(await first.arrayBuffer())];
  for (let i = 1; i < parts; i++) got.push(Buffer.from(await (await piece(B, patientJar.cookie, file.id, i)).arrayBuffer()));
  ok('a 5 MB file travels in three pieces and comes back identical', parts === 3 && sha(Buffer.concat(got)) === sha(big));
  ok('stored files only ever leave as downloads', first.headers.get('content-type') === 'application/octet-stream' && first.headers.get('x-content-type-options') === 'nosniff' && (first.headers.get('content-disposition') || '').startsWith('attachment'));
  await phone.page.click('nav:visible a[href$="documents/"]');
  await phone.page.waitForSelector('[data-file] >> text=پانورامیک پیش از درمان');
  ok('the file is listed on the patient\'s documents page, under its title, with its exact kind', await phone.page.locator('[data-file]:has-text("پانورامیک (OPG)")').count() === 1);

  /* ================= what the server refuses ================= */
  const refused = (r) => r.result === undefined && typeof r.error === 'string';
  const nobody = {};
  ok('nothing without signing in', refused(await data.rpc(B, 'listQueue', [], nobody)) && refused(await data.rpc(B, 'listFiles', [PATIENT], nobody)) && refused(await data.rpc(B, 'getPatient', [PATIENT], nobody)));
  ok('nobody is signed in without a cookie', (await data.rpc(B, 'getCurrentUser', [], nobody)).result === null);
  for (const fn of ['cancelOtp', 'getFileBlob', 'setBacking', 'emptyDb', 'constructor', '__proto__', 'toString']) {
    const r = await data.rpc(B, fn, ['09125014873'], managerJar);
    ok(`"${fn}" cannot be called from outside`, r.status === 400 && refused(r));
  }
  const foreign = await fetch(`${B}/api/rpc/`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example', cookie: managerJar.cookie }, body: JSON.stringify({ fn: 'listQueue', args: [] }) });
  ok('a request sent from another site is refused', foreign.status === 403);

  // another patient, signed in, asks for the first patient's things
  const other = await data.signIn(B, P2);
  const asks = [['getPatient', [PATIENT]], ['listCases', [PATIENT]], ['listFiles', [PATIENT]], ['getFileMeta', [file.id]], ['listPayments', [PATIENT]], ['listAppointments', [PATIENT]], ['getToothMarks', [PATIENT]], ['listPlans', [PATIENT]], ['listReferrals', [PATIENT]], ['listTimeline', [PATIENT]], ['getThread', [PATIENT, 'consultant']], ['sendMessage', [PATIENT, 'consultant', { text: 'x' }]], ['deleteFile', [file.id]]];
  for (const [fn, args] of asks) ok(`another patient cannot ${fn} of this patient`, refused(await data.rpc(B, fn, args, other)));
  // asked for another patient's conversations, a patient gets their own
  ok('another patient sees no conversation of this patient', (await data.rpc(B, 'listThreads', [PATIENT], other)).result.every((t) => !JSON.stringify(t).includes(PATIENT)));
  ok('another patient cannot fetch the file', (await piece(B, other.cookie, file.id, 0)).status === 403);
  ok('nobody fetches a file without signing in', (await piece(B, '', file.id, 0)).status === 403);
  ok('the file is still there after the refused delete', (await data.rpc(B, 'listFiles', [PATIENT], patientJar)).result.length === files.length);

  // a patient asks for what belongs to staff
  const staffOnly = [['listQueue', []], ['claimPatient', [PATIENT]], ['confirmContact', [PATIENT]], ['listMyPatients', []], ['listUsers', []], ['listAllPatients', []], ['getOverview', []], ['listActivity', []], ['createUser', ['admin', { firstName: 'نفوذ', lastName: 'گر', mobile: '09120000000' }]], ['setUserActive', ['consultant-1', false]], ['assignConsultant', [PATIENT, 'consultant-1']], ['setClinicInfo', [{ phone: '1', hours: '1', address: '1', license: '1' }]], ['setTreatment', ['root-canal', { price: 1 }]], ['addPayment', [PATIENT, { amount: 1, description: 'x', method: 'cash' }]], ['listDoctorPatients', []], ['setMyHours', [[]]], ['resetDemo', []], ['uploadFile', [PATIENT, { $upload: 'none' }, 'document']]];
  for (const [fn, args] of staffOnly) ok(`a patient cannot ${fn}`, refused(await data.rpc(B, fn, args, patientJar)));
  ok('an account manager cannot wipe the data or manage staff', refused(await data.rpc(B, 'resetDemo', [], managerJar)) && refused(await data.rpc(B, 'listUsers', [], managerJar)));
  const doctors = (await data.rpc(B, 'listDoctors', [], patientJar)).result;
  const manager = (await data.rpc(B, 'getPerson', ['consultant-1'], patientJar)).result;
  ok('staff phone numbers are not sent to patients', doctors.length === 3 && doctors.every((d) => !d.mobile) && manager && !manager.mobile);
  ok('the data still has the patient and their account manager', (await data.rpc(B, 'getCurrentUser', [], patientJar)).result.consultantId === 'consultant-1');

  // uploads
  const id = crypto.randomUUID();
  ok('no upload without signing in', (await sendPiece(B, '', { id, part: 0, parts: 1, name: 'a.txt', type: 'text/plain' }, 'hello')).status === 401);
  ok('a piece larger than the limit is refused', (await sendPiece(B, other.cookie, { id, part: 0, parts: 1, name: 'a.txt', type: 'text/plain' }, Buffer.alloc(2 * 1024 * 1024 + 1))).status === 413);
  ok('more pieces than a 10 MB file needs are refused', (await sendPiece(B, other.cookie, { id, part: 5, parts: 6, name: 'a.txt', type: 'text/plain' }, 'hello')).status === 413);
  ok('a signed-in person can send a piece', (await sendPiece(B, other.cookie, { id, part: 0, parts: 1, name: 'a.txt', type: 'text/plain' }, 'hello')).status === 200);
  ok('nobody else can add to that upload', (await sendPiece(B, patientJar.cookie, { id, part: 0, parts: 1, name: 'a.txt', type: 'text/plain' }, 'mine now')).status === 409);
  ok('nobody else can use that upload as their file', refused(await data.rpc(B, 'sendMessage', [PATIENT, 'consultant', { text: '', file: { $upload: id } }], patientJar)));
  const mine = crypto.randomUUID();
  await sendPiece(B, patientJar.cookie, { id: mine, part: 0, parts: 1, name: 'عکس.txt', type: 'text/plain' }, 'hello');
  const sent = await data.rpc(B, 'sendMessage', [PATIENT, 'consultant', { text: 'با فایل', file: { $upload: mine, name: 'lie.html', type: 'text/html', size: 1 } }], patientJar);
  const kept = (await data.rpc(B, 'getFileMeta', [sent.result.fileId], patientJar)).result;
  ok('the file\'s details come from the upload, not from what the caller claims', kept.name === 'عکس.txt' && kept.mime === 'text/plain' && kept.size === 5);
  ok('an upload cannot be used twice', refused(await data.rpc(B, 'sendMessage', [PATIENT, 'consultant', { text: '', file: { $upload: mine } }], patientJar)));
  ok('a finished upload takes no more pieces', (await sendPiece(B, patientJar.cookie, { id: mine, part: 0, parts: 1, name: 'عکس.txt', type: 'text/plain' }, 'changed')).status === 409);
  ok('…and its contents are unchanged', (await (await piece(B, patientJar.cookie, sent.result.fileId, 0)).text()) === 'hello');

  ok('something that only looks like an upload is not one', refused(await data.rpc(B, 'sendMessage', [PATIENT, 'consultant', { text: '', file: { uploadId: mine, name: 'x.svg', type: 'image/svg+xml', size: 1 } }], patientJar)) && refused(await data.rpc(B, 'sendMessage', [PATIENT, 'consultant', { text: '', file: { name: 'x.svg', type: 'image/svg+xml', size: 1 } }], patientJar)));

  // arguments no page would send
  const huge = await data.rpc(B, 'completeProfile', [{ firstName: 'ن'.repeat(20000), lastName: 'کنزی', birthYear: 1396, gender: 'male' }], other);
  ok('an absurdly long value is turned away before anything runs', huge.status === 400);
  ok('a name longer than a name is refused', refused(await data.rpc(B, 'completeProfile', [{ firstName: 'ن'.repeat(41), lastName: 'کنزی', birthYear: 1396, gender: 'male' }], other)));
  ok('too many arguments are turned away', (await data.rpc(B, 'getClinicInfo', [1, 2, 3, 4, 5, 6, 7], other)).status === 400);
  ok('thousands of made-up uploads in one request are turned away', (await data.rpc(B, 'getClinicInfo', [Array.from({ length: 600 }, () => ({ $upload: 'a' }))], {})).status === 400);

  // a case, an appointment and a payment, to see who reads what
  const made = await data.rpc(B, 'createCase', [PATIENT, { title: 'درد دندان', problems: [{ tags: ['درد'], text: 'درد هنگام جویدن', teeth: [16], areas: [], unsure: false }], goal: { fullCheckup: false, text: '', role: 'admin' }, doctorId: 'doctor-2' }], managerJar);
  ok('the account manager opens a case', Boolean(made.result) && made.result.leadDoctorId === 'doctor-2' && !('role' in made.result.goal));
  ok('a payment is recorded', !refused(await data.rpc(B, 'addPayment', [PATIENT, { amount: 250000, description: 'پیش‌پرداخت', method: 'card' }], managerJar)));
  const doctor = await data.signIn(B, '09382751946');
  const line = (await data.rpc(B, 'listTimeline', [PATIENT], doctor)).result;
  ok('the doctor reads the patient\'s history but nothing about money', line.length > 0 && !JSON.stringify(line).includes('پرداخت') && refused(await data.rpc(B, 'listPayments', [PATIENT], doctor)));
  ok('the patient and the account manager do see the payment in the history', JSON.stringify((await data.rpc(B, 'listTimeline', [PATIENT], patientJar)).result).includes('پرداخت') && JSON.stringify((await data.rpc(B, 'listTimeline', [PATIENT], managerJar)).result).includes('پرداخت'));
  ok('the doctor starts a plan', !refused(await data.rpc(B, 'addPlanItem', [made.result.id, { treatment: 'root_canal', fdi: 16, price: 4500000 }], doctor)));
  const draft = (await data.rpc(B, 'listPlans', [PATIENT], doctor)).result;
  ok('a plan still being written stays out of the patient\'s history', draft.length === 1 && !JSON.stringify((await data.rpc(B, 'listTimeline', [PATIENT], patientJar)).result).includes('طرح درمان') && (await data.rpc(B, 'listPlans', [PATIENT], patientJar)).result.length === 0);
  // names that exist on every object are not names of areas, states or roles
  for (const word of ['__proto__', 'constructor', 'toString']) {
    ok(`"${word}" is not a part of the mouth or a finding`, refused(await data.rpc(B, 'saveDiagnosis', [made.result.id, { summary: 'x', findings: [{ state: 'missing', teeth: [], areas: [word] }] }], doctor)) && refused(await data.rpc(B, 'saveDiagnosis', [made.result.id, { summary: 'x', findings: [{ state: word, teeth: [16], areas: [] }] }], doctor)));
  }
  ok('the chart still opens after those attempts', Array.isArray((await data.rpc(B, 'getToothMarks', [PATIENT], patientJar)).result));
  // a look at the call room before its time
  let slot = null;
  for (let d = 1; d < 8 && !slot; d++) {
    const day = new Date(Date.now() + d * 86400e3 + 3.5 * 3600e3).toISOString().slice(0, 10);
    slot = ((await data.rpc(B, 'getAvailableSlots', ['doctor-2', day], managerJar)).result || [])[0] || null;
  }
  // video calls: off until an admin turns them on; turned off again, calls to come become voice calls
  const videoCall = { caseId: made.result.id, doctorId: 'doctor-2', start: slot && slot.start, type: 'video' };
  const boss = await data.signIn(B, data.ADMIN);
  ok('a video call cannot be booked while video calls are off', refused(await data.rpc(B, 'bookAppointment', [videoCall], managerJar)));
  ok('only an admin turns video calls on', refused(await data.rpc(B, 'setVideoCalls', [true], managerJar)) && (await data.rpc(B, 'setVideoCalls', [true], boss)).result.videoCalls === true);
  const { videoCalls: _on, ...contact } = (await data.rpc(B, 'getClinicInfo', [], boss)).result;
  ok('…and editing the contact details keeps the switch', (await data.rpc(B, 'setClinicInfo', [contact], boss)).result.videoCalls === true);
  const booked = await data.rpc(B, 'bookAppointment', [videoCall], managerJar);
  ok('an appointment is booked', Boolean(booked.result) && booked.result.type === 'video');
  ok('the room cannot be entered before it opens', refused(await data.rpc(B, 'joinCall', [booked.result.id], patientJar)));
  const peek = await data.rpc(B, 'joinCall', [booked.result.id, { demo: true }], patientJar);
  const doctorNotices = (await data.rpc(B, 'listNotices', [], doctor)).result;
  ok('a look at the room before it opens records nothing and tells nobody', Boolean(peek.result) && !peek.result.joined && !JSON.stringify(doctorNotices).includes('وارد اتاق تماس'));
  await data.patch(null, 'd.appointments[0].start = new Date(Date.now() - 45 * 60000).toISOString();');
  ok('nobody gets in after the lateness allowance, whatever they send', refused(await data.rpc(B, 'joinCall', [booked.result.id, { demo: true }], patientJar)) && refused(await data.rpc(B, 'joinCall', [booked.result.id], patientJar)));
  // video calls switched off again: one still to come becomes a phone call, which has no room
  let later = null;
  for (let d = 2; d < 10 && !later; d++) {
    const day = new Date(Date.now() + d * 86400e3 + 3.5 * 3600e3).toISOString().slice(0, 10);
    later = ((await data.rpc(B, 'getAvailableSlots', ['doctor-2', day], managerJar)).result || [])[0] || null;
  }
  const second = await data.rpc(B, 'bookAppointment', [{ ...videoCall, start: later && later.start }], managerJar);
  ok('video calls off again', Boolean(second.result) && (await data.rpc(B, 'setVideoCalls', [false], boss)).result.videoCalls === false);
  const calls = (await data.rpc(B, 'listAppointments', [PATIENT], managerJar)).result;
  ok('…the video call to come is now a phone call; the one already over is left as it was', calls.find((a) => a.id === second.result.id).type === 'voice' && calls.find((a) => a.id === booked.result.id).type === 'video');
  ok('…and the patient is told', (await data.rpc(B, 'listNotices', [], patientJar)).result.some((n) => n.text.includes('تماس تلفنی')));
  ok('a phone call has no room to enter, even for a look', refused(await data.rpc(B, 'joinCall', [second.result.id, { demo: true }], patientJar)));
  await data.rpc(B, 'cancelAppointment', [second.result.id], managerJar);

  // nobody writes faster than a person can
  await data.rpc(B, 'completeProfile', [{ firstName: 'امین', lastName: 'کنزی', birthYear: 1396, gender: 'male' }], other);
  const flood = [];
  for (let i = 0; i < 125; i++) flood.push(await data.rpc(B, 'sendMessage', ['patient-2', 'consultant', { text: `پیام ${i}` }], other));
  ok('messages are limited to what a person could write in an hour', flood.slice(0, 115).every((r) => r.result) && flood.slice(120).every((r) => refused(r) && r.error.includes('بیش از حد')));

  /* ================= the session ================= */
  ok('the page\'s scripts cannot read the session cookie', !(await desk.page.evaluate(() => document.cookie)).includes('clinic_session'));
  await desk.page.reload();
  await desk.page.waitForSelector('nav:visible');
  ok('still signed in after reloading', /consultant/.test(desk.page.url()));
  const state = data.MODE === 'folder' ? fs.readFileSync(path.join(process.env.DATA_DIR, 'sessions.json'), 'utf8') : '';
  ok('the server keeps only a fingerprint of the cookie', data.MODE !== 'folder' || !state.includes(managerJar.cookie.split('=')[1]));
  await desk.page.click('aside button:has-text("خروج")');
  await desk.page.waitForURL(/\/login/);
  ok('after signing out the old cookie is worth nothing', (await data.rpc(B, 'getCurrentUser', [], managerJar)).result === null && refused(await data.rpc(B, 'listQueue', [], managerJar)));

  // the clinic closes an account while its owner is looking at the screen
  const admin = await data.signIn(B, data.ADMIN);
  await desk.login(D1);
  await desk.page.waitForURL(/\/doctor/);
  ok('admin disables the account', !refused(await data.rpc(B, 'setUserActive', ['doctor-1', false], admin)));
  await desk.page.waitForURL(/\/login/, LIVE);
  ok('a disabled account is sent back to login by itself', true);
  await data.rpc(B, 'setUserActive', ['doctor-1', true], admin);

  /* ================= a consultation that ends with its diagnosis ================= */
  // the account manager signed out above: a new session for the rest
  const am = await data.signIn(B, C);
  const quick = (await data.rpc(B, 'createCase', [PATIENT, { title: 'معاینهٔ لثه', problems: [{ tags: ['خون‌ریزی لثه'], text: 'لثه هنگام مسواک زدن خون می‌آید', teeth: [], areas: ['s5'], unsure: false }], goal: { fullCheckup: true, text: '' }, doctorId: 'doctor-2' }], am)).result;
  const gumMarks = () => data.rpc(B, 'getToothMarks', [PATIENT], patientJar).then((r) => r.result.filter((m) => m.caseId === quick.id));
  ok('bleeding gums, as the patient reports them, are drawn on the gum', (await gumMarks()).some((m) => m.state === 'gum_bleeding' && m.layer === 'reported' && m.area === 's5'));
  const item = (await data.rpc(B, 'addPlanItem', [quick.id, { treatment: 'scaling', areas: ['s5'], price: 800000 }], doctor)).result.items[0];
  const gumDiagnosis = { summary: 'التهاب خفیف لثه در دندان‌های جلوی پایین؛ با مسواک و نخ دندان برطرف می‌شود.', findings: [{ state: 'gingivitis', teeth: [], areas: ['s5'], note: '' }], noPlan: true };
  ok('a consultation with treatments in its plan cannot end with the diagnosis alone', refused(await data.rpc(B, 'saveDiagnosis', [quick.id, gumDiagnosis], doctor)));
  await data.rpc(B, 'removePlanItem', [quick.id, item.id], doctor);
  const ended = await data.rpc(B, 'saveDiagnosis', [quick.id, gumDiagnosis], doctor);
  ok('saving the diagnosis with no plan needed closes the consultation', Boolean(ended.result?.closedAt) && ended.result.diagnosis.noPlan === true);
  ok('the account manager is told it ended with the diagnosis', (await data.rpc(B, 'listNotices', [], am)).result.some((n) => n.text.includes('معاینهٔ لثه') && n.text.includes('طرح درمانی لازم نبود')));
  const after = await gumMarks();
  ok('the doctor\'s finding takes the place of what the patient reported, on the gum', after.some((m) => m.state === 'gingivitis' && m.layer === 'existing' && !m.until) && after.filter((m) => m.state === 'gum_bleeding').every((m) => m.until));
  ok('a consultation that ended with its diagnosis takes no plan', refused(await data.rpc(B, 'addPlanItem', [quick.id, { treatment: 'scaling', price: 800000 }], doctor)));
  // reopened, a treatment after all: the consultation no longer ends with the diagnosis alone
  await data.rpc(B, 'setCaseClosed', [quick.id, false], am);
  await data.rpc(B, 'addPlanItem', [quick.id, { treatment: 'scaling', price: 800000 }], doctor);
  ok('a treatment added after reopening takes back the "no plan needed"', (await data.rpc(B, 'listCases', [PATIENT], am)).result.find((c) => c.id === quick.id).diagnosis.noPlan === undefined);

  await desk.ctx.close();
  await phone.ctx.close();

  /* ================= a page left open, untouched ================= */
  // Hosts count requests (Vercel's free plan pauses the account past a million a month), and a
  // database asked every few seconds never sleeps. The page's clock is run forward to see two hours pass.
  {
    const idle = await person(browser, 'idle', { width: 1280, height: 800 });
    await idle.ctx.clock.install();
    await idle.login(data.ADMIN);
    await idle.page.goto(B + '/admin/settings/');
    await idle.page.waitForSelector('main h1');
    await idle.page.waitForTimeout(1500);
    let pulses = 0, asks = 0;
    idle.page.on('request', (r) => { if (r.url().includes('/api/pulse/')) pulses++; if (r.url().includes('/api/rpc/')) asks++; });
    const during = async (ms) => { await idle.page.waitForTimeout(200); pulses = 0; asks = 0; await idle.page.clock.runFor(ms); await idle.page.waitForTimeout(500); return { pulses, asks }; };
    const busy = await during(60_000);
    ok(`while someone is using it, a page checks every few seconds (${busy.pulses} checks in a minute)`, busy.pulses >= 10);
    await during(14 * 60_000);
    const slow = await during(10 * 60_000);
    ok(`left alone for a quarter of an hour, it checks about once a minute (${slow.pulses} in ten minutes)`, slow.pulses >= 8 && slow.pulses <= 11);
    await during(40 * 60_000);
    const asleep = await during(60 * 60_000);
    ok(`after an hour untouched it sends nothing at all (${asleep.pulses + asleep.asks} requests in the next hour)`, asleep.pulses + asleep.asks === 0);
    pulses = 0;
    await idle.page.mouse.click(5, 5);
    await idle.page.waitForTimeout(800);
    ok('touching the page wakes it at once', pulses >= 1);
    const after = await during(60_000);
    ok(`…and it checks every few seconds again (${after.pulses} in a minute)`, after.pulses >= 10);

    // the call room: someone waiting for the other side touches nothing and must still see them arrive
    await idle.ctx.addCookies([{ name: 'clinic_session', value: patientJar.cookie.split('=')[1], url: B }]);
    await idle.page.goto(`${B}/call/?id=${booked.result.id}`);
    await idle.page.waitForSelector('main');
    await idle.page.waitForTimeout(1500);
    await during(80 * 60_000);
    const waiting = await during(5 * 60_000);
    ok(`the call room keeps checking however long nobody touches it (${waiting.pulses} checks in five minutes, after 80 untouched)`, waiting.pulses >= 50);
    await idle.ctx.close();
  }

  /* ================= login codes by SMS ================= */
  // a stand-in for sms.ir that remembers what it was asked to send
  const inbox = [];
  let accept = true;
  const sms = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      inbox.push({ key: req.headers['x-api-key'], ...JSON.parse(body || '{}') });
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(accept ? { status: 1, message: 'موفق', data: { messageId: 1, cost: 1 } } : { status: 0, message: 'اعتبار کافی نیست' }));
    });
  });
  await new Promise((r) => sms.listen(0, r));
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'daryayenoor-sms-'));
  const folder = path.join(work, 'data');
  const OWNER = '09121112233', OWNER2 = '09121112244', NEW = '09120000001', NEW2 = '09120000002', DOCTOR = '09120000003', MANAGER = '09120000004', BUSY = '09120000009', PLANTED = '09120000666';
  const smsSettings = { SMSIR_API_KEY: 'test-key', SMSIR_TEMPLATE_ID: '123456', SMSIR_URL: `http://localhost:${sms.address().port}/v1/send/verify`, ADMIN_MOBILE: `${OWNER}, ۰۹۱۲۱۱۱۲۲۴۴`,
    // some of the clinic's messages have their sms.ir templates set up, one does not
    SMSIR_TEMPLATE_QUEUE: '201', SMSIR_TEMPLATE_CLAIMED: '202', SMSIR_TEMPLATE_UNLOCKED: '203', SMSIR_TEMPLATE_LATE: '204', SMSIR_TEMPLATE_REMINDER_PATIENT: '205', SMSIR_TEMPLATE_REMINDER_DOCTOR: '206',
    // look for what time has made due at every request, not once a minute
    SWEEP_EVERY_SECONDS: '0' };
  const lastCode = (mobile) => inbox.filter((m) => m.mobile === mobile).pop().parameters[0].value;
  const modeOf = async (base) => (await fetch(`${base}/api/mode/`)).json();
  const apps = [];
  // a clinic of its own, from nothing: a folder, or (the PHP server has no other) a second database
  const store = data.MODE === 'php' ? { DATABASE_URL: process.env.E2E_MYSQL_URL_2 } : { DATA_DIR: folder };
  if (store.DATABASE_URL) await data.emptyDatabase(store.DATABASE_URL);
  const start = async (settings) => { const a = await startApp({ ...store, ...settings }, work); apps.push(a); return a; };

  try {
    // while codes are shown on the screen, someone signs in as the admin and adds an admin of their own…
    const early = await start({});
    const earlyAdmin = await data.signIn(early.base, data.ADMIN);
    ok('in test mode anyone can be the admin', (await data.rpc(early.base, 'getCurrentUser', [], earlyAdmin)).result.role === 'admin');
    ok('…and add an admin of their own', !refused(await data.rpc(early.base, 'createUser', ['admin', { firstName: 'ناشناس', lastName: 'ناشناس', mobile: PLANTED }], earlyAdmin)));
    await early.stop();

    // the admins' numbers alone, before SMS: they sign in as admins and nothing else changes
    const named = await start({ ADMIN_MOBILE: `${OWNER},${OWNER2}` });
    const namedMode = await modeOf(named.base);
    ok('the admins\' numbers on their own keep codes on the screen and are not a half-done SMS setup', namedMode.codeOnScreen === true && namedMode.smsIncomplete === false);
    const second = await data.signIn(named.base, OWNER2);
    ok('each number in the list signs in as an admin while codes are on the screen', (await data.rpc(named.base, 'getCurrentUser', [], second)).result.role === 'admin');
    const patientFirst = await data.signIn(named.base, '09120000777');
    ok('a number not in the list signs up as a patient', (await data.rpc(named.base, 'getCurrentUser', [], patientFirst)).result.role === 'patient');
    await named.stop();

    // the SMS settings half filled in: nothing changes, and the app says so
    const half = await start({ SMSIR_API_KEY: 'test-key', SMSIR_TEMPLATE_ID: '123456' });
    const halfMode = await modeOf(half.base);
    ok('without the owner\'s number SMS stays off and the app says why', halfMode.codeOnScreen === true && halfMode.smsIncomplete === true);
    ok('…and the test data is still there', (await data.rpc(half.base, 'getCurrentUser', [], earlyAdmin)).result.role === 'admin');
    await half.stop();

    // …then the clinic turns SMS on
    const app = await start(smsSettings);
    const S = app.base;
    const mode = await modeOf(S);
    ok('with the SMS settings the app says codes are not shown on the screen', mode.server === true && mode.codeOnScreen === false && mode.smsIncomplete === false);
    ok('a session from test mode no longer counts', (await data.rpc(S, 'getCurrentUser', [], earlyAdmin)).result === null && refused(await data.rpc(S, 'listUsers', [], earlyAdmin)));
    ok('…however its cookie is dressed up', (await data.rpc(S, 'getCurrentUser', [], { cookie: earlyAdmin.cookie.replace('=', '=test:') })).result === null && (await data.rpc(S, 'getCurrentUser', [], { cookie: earlyAdmin.cookie.replace('=', '=sms:') })).result === null);

    // a new patient
    const jar = {};
    const asked = await data.rpc(S, 'requestOtp', [NEW], jar);
    const text = inbox[0];
    ok('the code is not sent back to the page', Boolean(asked.result) && asked.result.demoCode === '' && !JSON.stringify({ ...asked.result, mobile: '' }).includes(text.parameters[0].value));
    ok('the code goes to sms.ir with the key, the template and the number', inbox.length === 1 && text.key === 'test-key' && text.templateId === 123456 && text.mobile === NEW && text.parameters[0].name === 'CODE' && /^\d{5}$/.test(text.parameters[0].value));
    ok('a wrong code is refused', refused(await data.rpc(S, 'verifyOtp', [NEW, text.parameters[0].value === '00000' ? '11111' : '00000'], jar)));
    const inside = await data.rpc(S, 'verifyOtp', [NEW, text.parameters[0].value], jar);
    ok('the code from the SMS signs a new patient in', Boolean(inside.result) && inside.result.role === 'patient' && Boolean(jar.cookie));
    ok('a code works once', refused(await data.rpc(S, 'verifyOtp', [NEW, text.parameters[0].value], {})));
    ok('the sample accounts are not listed', (await data.rpc(S, 'listDemoAccounts', [], {})).result.length === 0);

    // when sms.ir says no, the person is told and may try again at once
    accept = false;
    const failed = await data.rpc(S, 'requestOtp', [NEW2], {});
    ok('a failed SMS is reported', refused(failed) && failed.error.includes('پیامک'));
    accept = true;
    ok('…and the next try is not made to wait', Boolean((await data.rpc(S, 'requestOtp', [NEW2], {})).result));

    // no more than six codes an hour to one number, however the number is typed
    const spellings = [BUSY, '۰۹۱۲۰۰۰۰۰۰۹', '+989120000009', '9120000009', '0912 000 0009', '00989120000009', BUSY, '۰۹۱۲۰۰۰۰۰۰۹'];
    const answers = [];
    for (const m of spellings) answers.push(await data.rpc(S, 'requestOtp', [m], {}));
    ok('one number gets one SMS a minute', Boolean(answers[0].result) && inbox.filter((m) => m.mobile === BUSY).length === 1 && answers.slice(1, 6).every((r) => refused(r) && r.error.includes('ثانیه')));
    ok('the seventh request for a number within the hour is refused outright', answers[6].error.includes('بیش از حد') && answers[7].error.includes('بیش از حد'));

    // the owner's own number is the admin, and the real data starts clean
    const owner = {};
    await data.rpc(S, 'requestOtp', [OWNER], owner);
    const me = await data.rpc(S, 'verifyOtp', [OWNER, lastCode(OWNER)], owner);
    ok('the owner\'s number signs in as the admin', Boolean(me.result) && me.result.role === 'admin');
    const people = (await data.rpc(S, 'listUsers', [], owner)).result;
    ok('nothing from test mode is left: no sample people, no planted admin', people.filter((u) => u.role !== 'patient').length === 2 && !people.some((u) => u.mobile === PLANTED || u.mobile === data.ADMIN || u.id === 'admin-1' || u.id === 'patient-1'));
    ok('every number in the list is an admin of the real data', [OWNER, OWNER2].every((m) => people.some((u) => u.mobile === m && u.role === 'admin')));
    const owner2 = {};
    await data.rpc(S, 'requestOtp', [OWNER2], owner2);
    ok('the second admin signs in by SMS', (await data.rpc(S, 'verifyOtp', [OWNER2, lastCode(OWNER2)], owner2)).result.role === 'admin');
    const former = {};
    await data.rpc(S, 'requestOtp', [data.ADMIN], former);
    ok('the sample admin\'s number is an ordinary number now', (await data.rpc(S, 'verifyOtp', [data.ADMIN, lastCode(data.ADMIN)], former)).result.role === 'patient');
    ok('wiping the data is refused once codes go out by SMS', refused(await data.rpc(S, 'resetDemo', [], owner)) && (await data.rpc(S, 'getCurrentUser', [], owner)).result.role === 'admin');
    // the owner puts the real staff in place
    ok('the owner adds an account manager and a doctor', !refused(await data.rpc(S, 'createUser', ['consultant', { firstName: 'یگانه', lastName: 'رحمانی', mobile: MANAGER }], owner)) && !refused(await data.rpc(S, 'createUser', ['doctor', { firstName: 'سارا', lastName: 'نمونه', mobile: DOCTOR, specialty: 'دندانپزشک عمومی', fee: 300000 }], owner)));
    for (const role of ['owner', 'constructor', '__proto__', ['admin']]) ok(`a made-up role (${JSON.stringify(role)}) is refused`, refused(await data.rpc(S, 'createUser', [role, { firstName: 'سارا', lastName: 'نمونه', mobile: '09120000008' }], owner)));

    // text messages: each event's message goes out through its own sms.ir template, once the change is saved
    const until = async (test, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await test()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
    const sentTo = (mobile, templateId) => inbox.filter((m) => m.mobile === mobile && m.templateId === templateId);
    const settled = () => until(async () => (await data.rpc(S, 'listSms', [], owner)).result.every((m) => m.status !== 'waiting' && m.status !== 'sending'));
    const P3 = '09120000005', P4 = '09120000006';
    const p3 = {};
    await data.rpc(S, 'requestOtp', [P3], p3);
    await data.rpc(S, 'verifyOtp', [P3, lastCode(P3)], p3);
    const p3me = (await data.rpc(S, 'completeProfile', [{ firstName: 'مریم', lastName: 'نمونه', birthYear: 1365, gender: 'female' }], p3)).result;
    ok('a new patient waiting: each account manager gets a message', (await until(() => sentTo(MANAGER, 201).length === 1)) && sentTo(MANAGER, 201)[0].parameters.some((p) => p.name === 'PATIENT' && p.value.includes('مریم')));
    const mgr = {};
    await data.rpc(S, 'requestOtp', [MANAGER], mgr);
    await data.rpc(S, 'verifyOtp', [MANAGER, lastCode(MANAGER)], mgr);
    await data.rpc(S, 'claimPatient', [p3me.id], mgr);
    ok('taken on: the patient is told who will call', (await until(() => sentTo(P3, 202).length === 1)) && sentTo(P3, 202)[0].parameters.some((p) => p.name === 'MANAGER' && p.value.includes('یگانه')) && sentTo(P3, 202)[0].parameters.some((p) => p.name === 'NAME' && p.value === 'مریم'));
    await data.rpc(S, 'confirmContact', [p3me.id], mgr);
    ok('the call recorded: the patient is told the whole panel is open', await until(() => sentTo(P3, 203).length === 1));
    const doctorId = (await data.rpc(S, 'listUsers', [], owner)).result.find((u) => u.mobile === DOCTOR).id;
    ok('a consultation for a doctor', !refused(await data.rpc(S, 'createCase', [p3me.id, { title: 'معاینه', problems: [{ tags: ['درد'], text: 'درد', teeth: [16], areas: [], unsure: false }], goal: { fullCheckup: false, text: '' }, doctorId }], mgr)));
    await settled();
    const log = (await data.rpc(S, 'listSms', [], owner)).result;
    const unset = log.find((m) => m.kind === 'new-patient');
    ok('a message whose template is not set is listed, not sent', Boolean(unset) && unset.status === 'skipped' && unset.note.includes('SMSIR_TEMPLATE_NEW_PATIENT') && inbox.every((m) => m.mobile !== DOCTOR || m.templateId === 123456));
    ok('the list holds no login codes', log.every((m) => !JSON.stringify(m.params).match(/\b\d{5}\b/)) && ['claimed', 'unlocked', 'queue'].every((k) => log.some((m) => m.kind === k && m.status === 'sent')));
    ok('only an admin reads the list of messages', refused(await data.rpc(S, 'listSms', [], mgr)) && refused(await data.rpc(S, 'listSms', [], p3)));

    // nobody takes a patient on within 30 minutes: an apology, once
    const p4 = {};
    await data.rpc(S, 'requestOtp', [P4], p4);
    await data.rpc(S, 'verifyOtp', [P4, lastCode(P4)], p4);
    const p4me = (await data.rpc(S, 'completeProfile', [{ firstName: 'نرگس', lastName: 'نمونه', birthYear: 1368, gender: 'female' }], p4)).result;
    await until(() => sentTo(MANAGER, 201).length === 2);
    await settled();
    await data.editStore(store, (json) => {
      const doc = JSON.parse(json);
      doc.users.find((u) => u.id === p4me.id).queuedAt = new Date(Date.now() - 31 * 60000).toISOString();
      return [JSON.stringify(doc)];
    });
    ok('the waiting patient has not been written to yet', sentTo(P4, 204).length === 0);
    await fetch(`${S}/api/sweep/`);
    ok('after 30 minutes without an account manager the patient gets an apology', await until(() => sentTo(P4, 204).length === 1));
    ok('…and a notice in the app', (await data.rpc(S, 'listNotices', [], p4)).result.filter((n) => n.text.includes('پوزش')).length === 1);
    await settled();
    await fetch(`${S}/api/sweep/`);
    await new Promise((r) => setTimeout(r, 800));
    ok('…only once', sentTo(P4, 204).length === 1 && sentTo(P3, 204).length === 0);

    // an hour before a call, the patient and the doctor are reminded, once; a call booked inside the hour is not
    const p3case = (await data.rpc(S, 'listCases', [p3me.id], mgr)).result[0];
    const minutes = (m) => new Date(Date.now() + m * 60000).toISOString();
    await data.editStore(store, (json) => {
      const doc = JSON.parse(json);
      const call = (id, start, createdAt) => ({ id, caseId: p3case.id, patientId: p3me.id, doctorId, start, type: 'voice', status: 'booked', fee: 0, createdAt, createdBy: 'یگانه رحمانی' });
      doc.appointments.push(call('remind-me', minutes(50), minutes(-120)), call('booked-late', minutes(40), minutes(-5)), call('far-off', minutes(180), minutes(-120)));
      return [JSON.stringify(doc)];
    });
    await fetch(`${S}/api/sweep/`);
    ok('the patient is reminded of the call within the hour', (await until(() => sentTo(P3, 205).length === 1)) && sentTo(P3, 205)[0].parameters.some((p) => p.name === 'DOCTOR' && p.value.includes('سارا')) && sentTo(P3, 205)[0].parameters.some((p) => p.name === 'TIME'));
    ok('…and so is the doctor, with the number to ring', (await until(() => sentTo(DOCTOR, 206).length === 1)) && sentTo(DOCTOR, 206)[0].parameters.some((p) => p.name === 'PATIENT' && p.value.includes('مریم')) && sentTo(DOCTOR, 206)[0].parameters.some((p) => p.name === 'MOBILE' && p.value === P3));
    ok('…with a notice in the app: the doctor will ring, no call room', (await data.rpc(S, 'listNotices', [], p3)).result.some((n) => n.text.startsWith('یادآوری') && n.text.includes('با شمارهٔ موبایل شما تماس می‌گیرد') && n.href === '/cases'));
    await settled();
    await fetch(`${S}/api/sweep/`);
    await new Promise((r) => setTimeout(r, 800));
    ok('…only once, not for a call booked inside the hour, not for one further off', sentTo(P3, 205).length === 1 && sentTo(DOCTOR, 206).length === 1);

    // the login page itself
    const visitor = await person(browser, 'sms', { width: 390, height: 800 });
    await visitor.page.goto(S + '/login/');
    await visitor.page.waitForSelector('#mobile');
    await visitor.page.waitForTimeout(1200);
    ok('the login page offers no sample accounts', (await visitor.page.locator('[data-account]').count()) === 0 && (await visitor.page.locator('summary').count()) === 0);
    await visitor.page.fill('#mobile', DOCTOR);
    await visitor.page.click('button[type=submit]');
    await visitor.page.waitForSelector('#code');
    await visitor.page.waitForTimeout(600);
    ok('the login page does not show the code', (await visitor.page.locator('[role=status] button').count()) === 0);
    await visitor.shot('06-code-by-sms');
    await visitor.page.fill('#code', lastCode(DOCTOR));
    await visitor.page.waitForURL(/\/doctor/, { timeout: 5000 }).catch(async () => { await visitor.page.click('button[type=submit]'); await visitor.page.waitForURL(/\/doctor/); });
    ok('typing the code from the SMS signs in on the page', true);
    await visitor.ctx.close();
    const count = (await data.rpc(S, 'listUsers', [], owner)).result.length;
    await app.stop();

    // the SMS settings go missing (a mistake on the host): the real data must not fall back to codes on the screen
    const closed = await start({});
    ok('if the SMS settings go missing, codes are still never shown on the screen', (await modeOf(closed.base)).codeOnScreen === false);
    const shut = await data.rpc(closed.base, 'requestOtp', [OWNER], {});
    ok('…nobody signs in until they are back', refused(shut) && shut.error.includes('پیامک') && !JSON.stringify(shut).match(/\d{5}/) && (await data.rpc(closed.base, 'getCurrentUser', [], owner)).result === null);
    ok('…and nothing can be wiped or listed', refused(await data.rpc(closed.base, 'resetDemo', [], owner)) && (await data.rpc(closed.base, 'listDemoAccounts', [], {})).result.length === 0);
    await closed.stop();
    const back = await start(smsSettings);
    ok('with the settings back, the clinic carries on where it was', (await data.rpc(back.base, 'getCurrentUser', [], owner)).result.role === 'admin' && (await data.rpc(back.base, 'listUsers', [], owner)).result.length === count);
    await back.stop();
  } finally {
    for (const a of apps) await a.stop();
    sms.close();
  }

  console.log('errors', JSON.stringify(errors));
  if (errors.length) process.exitCode = 1;
  await browser.close();
})().catch((e) => { console.error(String(e.stack || e).split('\n').slice(0, 16).join('\n')); process.exit(1); });
