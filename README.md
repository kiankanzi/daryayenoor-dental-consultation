# Daryayenoor Dental Consultation

Online dental consultation app for **Daryayenoor Dental Clinic** (https://daryayenoorclinic.com).
Persian, right-to-left. Being tried out on Vercel; the final version runs on the clinic's own host
with a PHP and MySQL server ([`docs/HOSTING.md`](docs/HOSTING.md)).

The product brief is in [`docs/BRIEF.md`](docs/BRIEF.md).

## What is built so far

This is one Next.js app: the pages, and behind them the server (`src/app/api`) that keeps the clinic's
data and checks every action. The same server also exists in PHP (`php/`) for the launch host, which
runs only PHP and MySQL; see [Deploying on a PHP and MySQL host](#deploying-on-a-php-and-mysql-host-the-launch).
It runs in two ways:

- **With a database** (the deployed clinic). The data lives in PostgreSQL or MySQL/MariaDB, so the patient, the account
  manager and the doctor each use their own device and see each other's changes within a few seconds.
  People stay signed in for 30 days.
- **Without a database**: the browser-only demo. Each browser keeps its own data and nothing is shared.
  This is what the app does until a database is connected.

Login codes are shown on the screen until an SMS key is set; then they go out by SMS through sms.ir.
[Deploying](#deploying-vercel) lists the steps. Nothing in the app calls itself a test version: the
code simply appears in a box under the form, and there is no list of sample accounts and no button to
wipe the data.

Names: the clinic's contact person for a patient is the **account manager** («اکانت منیجر»; the
code and the page addresses still say `consultant`). A case has one **main doctor** («پزشک اصلی»);
any other doctor on it is a **consulting doctor** («پزشک مشاور»).

**Patient**

- Login with mobile number and a one-time code. Until SMS is set up, the code is shown on screen instead of being sent.
- Sign-up in two short steps: name, last name, year of birth and sex; then the doctor the patient would
  prefer to talk to, or "مطمئن نیستم" (not sure).
- Confirmation with a live 30-minute countdown above the notice that an account manager will call. The
  same countdown is on the home page.
- **Before the call** the patient has only the home page, messages and their account. The chart, history
  and documents are greyed out in the menu with the notice "دسترسی کامل به پنل پس از تماس اکانت منیجر با شما
  فعال می‌شود", and their addresses lead back home. The patient can already write to the account manager;
  the messages wait with them in the queue. The tooth chart on the home page plays a short animated demo
  of the coming steps, then greys out with the same notice and a replay button. The panel opens by itself,
  within a few seconds, once the account manager records the call.
- Signed-in area with a side menu (tab bar on phones): home, tooth chart, history («تاریخچه»), messages,
  documents and account. The patient sees everything the account manager and doctors record, read-only.
- Home is a dashboard: the next appointment with a countdown and, when the call room is open, the button
  to enter it; the account manager with a message button and the unread count; the treatment plan total or
  the next step; **the tooth chart with its timeline**; the six-step path; recorded payments; and the latest
  events of the file. It refreshes itself while staff work on the file.
- History page («تاریخچه»): consultations («مشاوره‌ها») with their problems, doctors, diagnosis and referrals; appointments;
  treatment plans; payments; and a list of everything done on the file.
- Appointments: the patient can move an appointment to another free time of the same doctor, or cancel
  it, until it starts.
- Tooth chart: top-down and frontal views, switchable on every chart in the app (the forms' small charts
  and the home page demo included); the choice is remembered on the device and every chart follows it.
  Permanent (32), primary (20) and, for children of about 6 to 12, a mixed view; FDI numbering. Each kind
  of tooth has its own anatomy: from above, its outline, cusps, grooves, pits and ridges; from the front,
  the crown with its cusps and neck line, the pulp and canals, roots that taper and lean as real ones do,
  and the gum. **The chart shows the mouth as it is now**: what the doctor found and what has been done,
  where a finished treatment replaces what it treated (a filling the decay on its surfaces, a crown
  whatever was on the crown, an extraction everything on the tooth). **Planned treatment is drawn as an
  outline only**, in the treatment's colour. What the patient reported shows until the doctor's diagnosis
  replaces it. Bridges are drawn joined, and a fixed brace with its wire. **The gums show their
  conditions**: bleeding, inflammation, swelling, an abscess, recession and periodontal pockets are
  drawn on the gum round each tooth (from above, a coloured ring with drops of blood, a spot for an
  abscess, a receded edge, a dashed ring for pockets; from the front, the colour of the gum itself, the
  root left bare by recession, swollen gum over the crown, a pocket down the root). Bleeding gums the
  patient reports show lightly; a planned cleaning or gum treatment shows as an outline on the gum, and
  once done it clears the bleeding, inflammation, swelling, abscess and pockets it treated. **The chart is display only**:
  it is drawn from the problem form, the diagnosis form and the treatment plan. A **timeline slider**
  redraws it as it was at any earlier moment, and "فهرست سوابق" lists every record in date order. A
  "sample" switch shows a filled chart. The chart can be used with the keyboard: Tab reaches it, the
  arrow keys move between teeth, and Enter opens a tooth.
- Loading: a thin moving bar along the top of the screen whenever the app waits for the server, and a
  spinner or placeholder rows wherever a page or panel is still loading.

**Account manager** (`/consultant`)

- Queue of new patients with the 30-minute countdown, each patient's wanted specialty and the number of
  messages they wrote while waiting; accepting a patient assigns them to the account manager.
- "تماس گرفته شد" in the patient's file records the call: it stops the countdown and opens the patient's
  panel. A case cannot be opened before that.
- Patient workspace with five tabs:
  - history: a four-step form. (1) The patient's problems: any number of them, each with a description, a
    type, how long, how severe, and where — teeth pointed at on a small tooth map, a whole area (whole
    mouth, a jaw, a quadrant or one of six segments), or both. (2) Expected outcome or full check-up.
    (3) The case's doctor: exactly one, with the patient's preference preselected. (4) Booking.
    Afterwards: more bookings, and "پزشک مشاور" to add or remove consulting doctors. Referrals made by
    doctors appear here with their answers, read-only;
  - tooth chart: display only, with the timeline;
  - treatment plan: read-only;
  - documents: upload any file type up to 10 MB. After choosing the files, the uploader gives their
    details: the consultation they belong to (or none), the kind and exact kind (a panoramic or a
    periapical radiograph, a CBCT, a lab result, a prescription…), a title, the day it was made (Persian
    calendar), the teeth it shows and a note. The details show on each file and can be changed later;
  - payments: record amounts received.
- Booking: 15-minute visits from each doctor's working hours for the next 14 days, as phone calls (the
  doctor rings the patient's mobile) or, once the admin turns video calls on, video calls in the app,
  fee per doctor, chosen on a **calendar of the doctor's two weeks**: each day shows how many times are
  free and how many booked, and a chosen day lists every time, free or booked (with the patient's name
  for staff who may see that patient). Moving an appointment uses the same calendar, with the
  appointment's current place marked. A booked slot is no longer offered, and a patient cannot hold two
  appointments at the same time. Appointments can be moved or cancelled until they start.
- Closing a case when its work is done, and reopening it. A closed case accepts no bookings, referrals
  or plan changes; a case with a coming appointment cannot be closed.
- Lists of the account manager's patients and their appointments.

**Doctor**

- Home: patients in progress, upcoming appointments, referrals from colleagues with a box to answer
  them, and calls that were held and still need their outcome recorded.
- Patients: everyone with a case the doctor is on. The patient file has five tabs:
  - history: the problems, doctors and appointments of each case; "ارجاع به همکار" sends a plain-text
    referral to a colleague;
  - diagnosis: the main doctor's form — a summary for the patient and any number of findings, each with a
    type, an optional note, and teeth or a whole area — and what follows it: a treatment plan, or **no
    plan needed**, in which case saving the diagnosis closes the consultation by itself and tells the
    patient, the account manager and the other doctors. It shows everywhere as «پایان با تشخیص، بدون
    نیاز به درمان». A consultation with treatments in its plan or an appointment ahead cannot end this
    way. If it is reopened and the doctor adds a treatment, the "no plan needed" is taken back.
    Consulting doctors read it;
  - tooth chart: display only, with the timeline;
  - treatment plan: the main doctor of a case writes it, with a summary for the patient, and marks
    treatments as done. Each treatment asks for what it needs: one tooth and its surfaces (fillings),
    several teeth chosen on the chart (crowns, veneers, extractions, implants, sealants), a bridge's two
    ends with each unit marked as a supporting tooth or a replaced one, a jaw (dentures, braces,
    whitening) or parts of the mouth (cleaning, gum treatment), and its own choices: material, number of
    canals, kind of post, bone graft, appliance and so on. The price starts from the clinic's usual price
    times the number of units. The patient sees it after it is submitted, and its
    treatments are then drawn on the chart as proposed or completed. Other doctors on the case read it;
  - documents: view and upload.
- Appointments: enter the call room, move or cancel an upcoming appointment, and record that the call
  took place with a summary for the patient (possible once the appointment time has started).
- Working hours: one or more time ranges per weekday. Booking offers only these hours. The fee is shown
  but set by the clinic.

**Admin** (`/admin`), on phone and desktop:

- Overview: counts (patients, waiting queue, open cases, upcoming appointments, submitted plans, recorded
  payments), the waiting queue with the option to hand a patient to an account manager, upcoming
  appointments, and the latest activity.
- Patients: every patient, with search. Add a patient, edit name and mobile number, change the patient's
  account manager, deactivate or reactivate the account, and open the patient's file with the same tools
  an account manager has (recording the call, cases, doctors, booking, documents, payments; the chart and
  the treatment plan are read-only).
- Staff: doctors, account managers and admins. Add a person, edit name, mobile number, a doctor's specialty
  and consultation fee, and deactivate or reactivate. A deactivated person cannot log in, is not offered
  for new cases or appointments, and keeps their history. An admin cannot deactivate themselves.
- Price list: the treatments a plan can contain, the clinic's usual price for each, switching a treatment
  off, and adding the clinic's own treatments. The doctor's plan form offers the active treatments and
  fills in the clinic price, which the doctor can change for that patient.
- Settings: the clinic's phone, address, licence number and answering hours, shown on the login page
  once filled in; and, in test mode, a button that clears all test data.
- Activity: who did what and for which patient, newest first, searchable. The latest 500 entries are kept.

**Messages** (patient `/messages`, account manager `/consultant/messages`, doctor `/doctor/messages`):

- A patient has one conversation with their account manager, open from the end of sign-up: what they
  write before anyone has taken them on is read by the account manager who does. They have one more with
  each doctor they have an appointment with. If the patient moves to another account manager, the
  conversation and its history move too.
- Text and one file per message (any type, up to 10 MB). A file sent in a conversation is also kept in the
  patient's documents. Enter sends on a computer; on a phone it starts a new line.
- The menu shows the number of unread messages; opening a conversation marks it read.
- Who can see what: the two people in a conversation write in it. The patient's account manager can read the
  patient's conversations with doctors, and an admin can read all of a patient's conversations, both
  from the "پیام‌ها" button in the patient's file. Each conversation says so at the top. A doctor sees
  only their own conversations.
- A conversation closes for writing when the staff member is deactivated or the doctor leaves the
  case; the history stays readable.
- With the server, a message appears on the other person's device within a few seconds, without
  reloading. In the browser-only demo "the other side" is the same browser after logging in as the
  other person.

**Appointments and the call room.**

- **Two kinds of call.** A *phone call* («تماس تلفنی», type `voice`) has no room in the app: at the
  appointment's time the doctor rings the patient's mobile. The patient is told so on the appointment
  and on the home page; the doctor sees the patient's number, as a link that dials it, on the
  appointment. A *video call* («تماس تصویری») happens in the app's call room.
- **Video calls are off** until the admin turns them on (*تنظیمات → تماس تصویری*). While off, every
  call is booked as a phone call, the booking form offers no choice, and the server refuses a video
  booking. Turning them off again makes every video call still to come a phone call, and its patient
  and doctor are told in the app.
- **Reminder an hour before.** The patient and the doctor of each booked call get a text message (the
  doctor's includes the patient's number) and a notice in the app about an hour before it starts, once.
  For a video call the notice opens the call room; for a phone call it says who rings whom. A call booked
  inside that hour is not reminded, since its booking message has only just gone out; a call moved
  inside it is, since moving sends no text message. It goes out when the server next looks for what
  time has made due: within a minute on the host with its cron job, but on Vercel, which has no
  minute-by-minute schedule, only when someone is using the app in that hour.

- Times are on the clinic's clock (Tehran, UTC+3:30) for everyone, wherever their device is.
- A video call is *booked*; then *open* from 5 minutes before its start until 10 minutes after it
  (the lateness allowance), and until the end of the 15 minutes once both sides are in; then *held* if
  both entered, or *not held* if either side never entered; finally *done* when the doctor records the
  outcome, or *cancelled*. A phone call is *booked*, then «زمان تماس است» from 5 minutes before its
  start to the end of its 15 minutes, then waits for the doctor to record the outcome; nobody enters
  anything, so it is never *not held* by itself.
- The patient and the doctor of a video call enter its call room (`/call?id=…`) while it is open. The
  room shows who the call is with, whether the other side is in, the person's own camera or microphone
  with mute and camera buttons, and a timer. Entering is recorded and the other side is told.
- **The room does not yet connect the two sides.** The room, its opening hours, the lateness rule and the
  record of who entered are real and shared between devices; sound and picture between two people, and
  the 7-day recording, need a media service and are still ahead. Before the opening time, "دیدن اتاق تماس" opens the room as a
  preview so it can be seen without waiting for the slot.

**Notices.** The bell in the menu counts what a person has not seen yet: an account manager taking the
patient on, the call being recorded, a case opened or closed, a doctor added, an appointment booked,
moved or cancelled, the other side entering the call room, the outcome of a call, a diagnosis, a referral
and its answer, a plan sent, a payment recorded, a survey to answer. Each notice opens the patient's file or the call room.

**Text messages (SMS).** Besides the login code, the clinic sends twelve kinds of text message through
sms.ir, each through its own template (sms.ir sends only texts written and approved in advance):

| Message | To | Setting for its template | Suggested text (parameters between #) |
|---|---|---|---|
| Login code | anyone signing in | `SMSIR_TEMPLATE_ID` | کد ورود شما به پنل مشاورهٔ دریای نور: #CODE# |
| Taken on by an account manager | patient | `SMSIR_TEMPLATE_CLAIMED` | #NAME# عزیز، #MANAGER# اکانت منیجر شما در کلینیک دریای نور شد و به‌زودی با شما تماس می‌گیرد. |
| Full access to the panel | patient | `SMSIR_TEMPLATE_UNLOCKED` | #NAME# عزیز، دسترسی کامل به پنل مشاورهٔ دریای نور برای شما فعال شد. اکنون نمودار دندان، تاریخچه و مدارک خود را می‌بینید. |
| Appointment booked | patient | `SMSIR_TEMPLATE_BOOKED_PATIENT` | #NAME# عزیز، نوبت مشاورهٔ آنلاین شما با #DOCTOR# برای #DATE# ساعت #TIME# ثبت شد. کلینیک دریای نور |
| Appointment booked | doctor | `SMSIR_TEMPLATE_BOOKED_DOCTOR` | نوبت مشاورهٔ آنلاین تازه: #PATIENT#، #DATE# ساعت #TIME#. پنل پزشک دریای نور |
| Reminder, an hour before the call | patient | `SMSIR_TEMPLATE_REMINDER_PATIENT` | #NAME# عزیز، یادآوری: نوبت مشاورهٔ شما با #DOCTOR# ساعت #TIME# است. کلینیک دریای نور |
| Reminder, an hour before the call | doctor | `SMSIR_TEMPLATE_REMINDER_DOCTOR` | یادآوری: نوبت مشاورهٔ #PATIENT# ساعت #TIME#، شمارهٔ بیمار #MOBILE#. پنل پزشک دریای نور |
| New diagnosis or treatment plan | patient | `SMSIR_TEMPLATE_RESULT` | #NAME# عزیز، #KIND# پزشک برای مشاورهٔ شما ثبت شد. برای دیدن آن وارد پنل خود شوید. کلینیک دریای نور |
| Not taken on within 30 minutes (apology) | patient | `SMSIR_TEMPLATE_LATE` | #NAME# عزیز، از انتظار شما پوزش می‌خواهیم. اکانت منیجرهای کلینیک دریای نور به‌زودی با شما تماس می‌گیرند. |
| New patient waiting | every account manager | `SMSIR_TEMPLATE_QUEUE` | بیمار تازه در صف انتظار: #PATIENT#. لطفاً از پنل اکانت منیجر دریای نور او را بپذیرید. |
| Patient added to a doctor's panel | doctor | `SMSIR_TEMPLATE_NEW_PATIENT` | بیمار #PATIENT# به پنل پزشک شما در دریای نور اضافه شد. |
| Referral | the doctor referred to | `SMSIR_TEMPLATE_REFERRAL` | #DOCTOR# مشاورهٔ بیمار #PATIENT# را به شما ارجاع داد. پرونده در پنل پزشک دریای نور در دسترس شماست. |
| Survey after a consultation | patient | `SMSIR_TEMPLATE_SURVEY` | #NAME# عزیز، مشاورهٔ شما در کلینیک دریای نور به پایان رسید. لطفاً در نظرسنجی کوتاه آن در پنل خود شرکت کنید. |

`#KIND#` is «تشخیص» or «طرح درمان». To set one up: write the text in the sms.ir panel, wait for its
approval, and put the template's number in the host's settings under the name above; a message whose
setting is empty is not sent. The same table, with a copy button and whether each one is set, is on the
admin's *تنظیمات → پیامک‌ها* page, with the list of every message sent (or, before SMS is on, the ones
that would have been). A message is sent just after the change it tells of is saved, so it never holds
up the screen. A diagnosis is told once, when it is first recorded; a booked appointment is told, a
moved one is not; both are reminded an hour before the call (see above).

**30 minutes without an account manager.** A patient no account manager has taken on within 30 minutes
of signing up gets an apology, once, by SMS and in the app. The server looks for this, and for calls
due a reminder, at most once a minute while the app is in use (`/api/sweep/` asks it to look now, for a
host's scheduled job).

**Survey.** When a consultation is closed (by the account manager, or by itself when the diagnosis
needs no treatment plan), its survey opens: the patient is told in the app and by SMS, sees a card on
their home page and a line under the consultation in *تاریخچه*, and gives one to five stars for the
whole experience, the doctor and the account manager, says whether they would recommend the clinic,
and may add a comment. Each consultation has one survey, answered once; reopening and closing it again
does not ask twice. Only admins read the answers (*نظرسنجی* in the admin menu), with averages for each
doctor and account manager.

**Walkthrough.** A patient's first visit to their home page starts with a short guided walk through the
panel: their account manager, then the tooth chart (the page scrolls to it and lights it up), the path of
a consultation, messages, history, documents and the notice bell. It can be skipped at any point, is
shown once per account (remembered on the server, so not again on another device), and can be watched
again from *حساب*. The add-to-home-screen sheet waits until it is over.

**Home screen.** The site has a web app manifest and icons made from the clinic's logo, so it can be
added to a phone's home screen and then opens full-screen like an app. A few seconds after signing in on
a phone, a sheet rises from the bottom of the screen and says how: on an iPhone or iPad, the three steps
in Safari (Share, "Add to Home Screen", "Add"); on Android, an "نصب" button where the browser allows it,
otherwise the steps from the browser's menu. "متوجه شدم" hides it for a week, "دیگر نشان نده" for good;
it never shows on a computer or once the app is installed (`src/components/InstallPrompt.tsx`).

**Look.** Calm, careful and a little warm, drawn from the clinic's own records: the tooth chart, white
enamel and paper files. Surfaces are greys with a breath of the logo's plum in them (a page of `#F4F2F6`,
white cards with a hairline edge, three text greys that all pass WCAG AA on every surface they sit on,
and field edges dark enough to find without looking for them). The logo's plum (`#75598A`) marks where
you are and what you chose: the main action of a screen, the page in the menu, the open tab, a chosen
option (its edge and a wash of plum), the steps done on the consultation's path, counts of what is new,
avatars and the small label above a heading. A status label takes the colour of its state: green for
done or answered, amber for waiting, plum for in progress. The tooth chart and the patient's 30-minute
countdown keep their full colour. Gold is kept for stars and the sign-in page. Wherever a tooth is named
it is written the way a dentist writes it, its FDI number in the corner of its quadrant (`┘16`,
`src/components/Teeth.tsx`, class `.tooth-no`). On the chart itself the tooth numbers and the
orientation words are set larger and darker (larger still on a phone), the gum has a darker edge so the
arch reads at a glance, the chosen tooth's number sits on a plum disc, and a short key under the chart
shows how each kind of record is drawn (the patient's report, the doctor's diagnosis, the proposed
treatment, the treatment done); the full key is behind «راهنما». The sign-in page opens on a deep plum
panel with the clinic's promise in large gold figures (a call within 30 minutes) and the dental arch
drawn in gold (`public/arch-light.svg`); on a phone the panel is a band at the top that the form's card
overlaps. Headings are set from size and weight 600, body text at weight 400 with Persian line spacing;
small print is never under 13 pixels. Staff home pages open with a plain sentence about what needs
doing, then a block of counts. Controls are at least 44 pixels tall where they are tapped. The logo
keeps its own plum and gold and is drawn as SVG from the supplied image (`public/logo.svg`). The
typeface is Vazirmatn, trimmed to the letters and weights the app uses (`src/app/fonts/`). Motion uses
one easing curve and stays short and only where it explains something (a sheet rising, a step
changing); nothing pulses or pops, and people who ask their device for less motion get fades instead
of movement. The December 2026 rebuild followed the "unslop" design skill (unslop by @heydamir, CC BY
4.0), kept in `.claude/skills/unslop/`; the colour and contrast pass after it is described here.

**Speed and accessibility (17 December 2026, measured again after the colour pass).** Measured with Lighthouse 12 on a production build, as a
mid-range phone on a slow 4G connection (Lighthouse's "mobile") and as a desktop; median of three runs
(range in brackets):

| Page | Mobile | Desktop | Accessibility | Best practices |
|---|---|---|---|---|
| Sign-in (`/login`) | 94 (94–94) | 100 | 100 | 100 |
| Root address (`/`, the same form) | 95 (92–98) | 100 | 100 | 100 |
| Account manager's queue | 94 (93–94) | 100 | 100 | 100 |
| Patient home | 85 (85–86) | 100 | 100 | 100 |

Lighthouse's mobile score moves by a few points from run to run and from machine to machine, and
PageSpeed Insights will too. On the same machine the quiet rebuild before this pass scored 94, 95, 92
and 80 on these four pages, so the new sign-in panel and colours cost nothing; the earlier measurement
of 88 for the patient home was made on a faster machine.

The pages behind sign-in score lower on the slow phone because their content waits for the account's
data, which can only be asked for once the page's code has loaded; PageSpeed Insights cannot reach them,
since it cannot sign in. What made the difference: the browser-only demo's code is no longer downloaded
when there is a server, the font went from 111 KB to 49 KB, the sign-in screen's drawing is a file
instead of code, the first two questions every page asks (what kind of deployment, who is signed in) go
out from the top of the page while its code is still loading, and the patient home draws its tooth chart
just after the cards above it. Every page, for every role, on a phone and on a desktop, also passes the
axe-core checks for WCAG 2.2 A and AA with no findings.

**Referral rule.** A referral is plain text and its answer is plain text. Nobody accepts anything: sending
it makes the colleague a consulting doctor of the case, with full access to the patient's case and
history at once. The colleague answers once; the patient and the account manager read both texts.

**Accounts.** Until SMS is turned on, the data starts with sample people: one admin, two account
managers, three doctors and two patients. Their mobile numbers, the doctors' fees and working hours are
placeholders, listed in `src/lib/core.ts` (`seedUsers`); signing in with one of those numbers opens that
person's panel. The two patients are known by name only and complete their details on first login.
Turning SMS on starts the clinic empty, with the owner as its admin.

**Trying the whole flow.** With the server, use two devices (or two browsers): sign up as a patient on
one; on the other log in as an account manager, accept the patient, press "تماس گرفته شد", fill in the
problem form, choose the doctor and book; log in as that doctor to record the diagnosis, refer to a
colleague and submit a plan; log in as the colleague to answer the referral. The patient's screen follows
along. In the browser-only demo the same steps work in one browser, one person after another.

`src/lib/core.ts` holds the clinic's rules, and is the same code in both ways of running: the server
runs it for each request as the signed-in person, and the browser-only demo runs it in the page (it is
only downloaded when the demo needs it). It
holds the access rules: a patient reads only their
own data; an account manager reaches only patients they accepted; a doctor only patients with a case they are on; recording the call, opening cases, booking
and payments belong to the account manager (or an admin); the diagnosis and the plan to the case's main
doctor; people, prices, clinic details and the activity list to the admin, who can open any patient. The
lock before the first call is kept by the patient's panel (greyed-out menu entries and addresses that lead
back home); the data layer adds that no case can be opened before the call is recorded.

**What is still ahead.**

- sound and picture between two people in a call, and recording it (a media service);
- reminders by SMS before an appointment;
- splitting the clinic's data into tables: it is one document today, saved whole on every change, which
  is right for a beta and not for thousands of patients;
- patient self-service (opening a case, booking and uploading by the patient), which the brief leaves
  for after the beta.

## Deploying (Vercel)

The app is a standard Next.js app, so Vercel builds it from this repository on every push to `main`.
Three things are set in the Vercel project, none of them in this repository:

1. **A database.** In the Vercel project: *Storage → Create Database → Neon (Postgres)*, and connect
   it to the project. Vercel then sets `DATABASE_URL` by itself. Redeploy once (*Deployments → ⋯ →
   Redeploy*). The tables are created on first use. From this moment the data is shared between
   devices. Until then the site is the browser-only demo.
2. **Trying it out.** Login codes are shown on the screen, the sample accounts are listed on the login
   page, and the admin can wipe everything in *تنظیمات*. **Anyone who has the address can sign in as
   anyone in this mode: enter test data only.**

   **Vercel's and Neon's free plans** are enough for testing, within their limits. Vercel's allows a
   million requests to the server a month; past that it pauses the whole account until the month is
   over. Neon's database holds about 1 GB, files included, and allows 100 hours of work a month; it
   sleeps when nobody has asked anything for five minutes. Pages are built to stay well inside this
   (see "Staying current" below), but test with small files rather than many 10 MB ones, and watch
   *Usage* in the Vercel dashboard. Vercel's free plan is also for non-commercial use only: fine for
   trying the app, not for running the clinic.
3. **Going live with SMS.** In *Settings → Environment Variables* add the three values marked "needed
   for SMS" below and redeploy.

| Variable | What it is |
|---|---|
| `DATABASE_URL` (or `POSTGRES_URL`) | The database's connection string: `postgres://…` for PostgreSQL (set by Vercel when the database is connected) or `mysql://…` for MySQL or MariaDB. |
| `SMSIR_API_KEY` | Needed for SMS. The key from the sms.ir panel. |
| `SMSIR_TEMPLATE_ID` | Needed for SMS. The number of the approved "verify" template in sms.ir. |
| `ADMIN_MOBILE` | The mobile numbers of the clinic's admins, separated by commas (`09121234567,09351234567`). Each one is always an admin: signing in with it, now or after SMS is on, opens the admin panel. Needed for SMS. Not secret. |
| `SMSIR_CODE_PARAM` | The name of the template's code parameter, if it is not `CODE`. |
| `SMSIR_TEMPLATE_CLAIMED` … `SMSIR_TEMPLATE_SURVEY` | The sms.ir template number of each of the clinic's other messages (see "Text messages" above). Each is optional: a message without one is not sent. |
| `SWEEP_EVERY_SECONDS` | How often the server looks for what time has made due (60 if unset). Only the tests change it. |

**Never put the sms.ir key in the repository**; it belongs only in the host's environment variables.

**The day SMS is turned on.** Add `SMSIR_API_KEY`, `SMSIR_TEMPLATE_ID` and `ADMIN_MOBILE`, and
redeploy. All three are needed: with only the sms.ir settings the app stays in test mode and the admin's
*تنظیمات* page says so. (`ADMIN_MOBILE` on its own is fine: it only makes those numbers admins.) With all three, the first request does this, once:

- **everything entered in test mode is erased**: the sample people, every patient, case, message and
  file, and every open session. Test mode let anyone sign in as anyone, so nothing from it is trusted;
- the clinic starts empty, with the `ADMIN_MOBILE` numbers as its only admins. Sign in with one of them
  and add the real account managers and doctors in *کارکنان*. Patients sign up themselves.

From then on codes go out by SMS and are never shown on the screen, the sample accounts are not listed,
and wiping the data is not possible. **There is no way back to test mode on that database.** If the SMS
settings are later removed by mistake, the app does not fall back to showing codes: nobody can sign in
until the settings are back, and the data is untouched. To try things out again, use a second database.

**Limits the server keeps.** A number gets one code a minute, six an hour and fifteen a day; one
network address sixty an hour. An account can make 1,500 changes and send 120 messages an hour. A
patient's own files may add up to 100 MB; one file is at most 10 MB. A name is at most 40 letters. The
per-address limit relies on the host reporting the visitor's address truthfully, which Vercel does; on
another host, put the app behind a proxy that sets `x-forwarded-for` itself.

The app does not depend on Vercel. Any host that runs Node.js with a PostgreSQL, MySQL or MariaDB database works the same
way: `npm run build`, `npm start`, and the variables above.

Vercel is for testing. What the host for the final launch needs, and the questions to ask a provider,
are in [docs/HOSTING.md](docs/HOSTING.md).

## Deploying on a PHP and MySQL host (the launch)

The launch host runs PHP and MySQL only, so the server also exists in PHP (`php/`), with the same
rules, the same addresses and the same database tables. The pages are the same, exported as plain
files.

GitHub builds the package from every change to `main` (`.github/workflows/php-package.yml`), checks
it against a real MySQL database (`tests/php-smoke.js`), and publishes it as
[daryayenoor-site.zip](https://github.com/kiankanzi/daryayenoor-dental-consultation/releases/download/php-package/daryayenoor-site.zip),
replaced by each new build. To build it yourself:

```bash
npm run build:php
```

This makes `dist/public_html` (and `dist/daryayenoor-site.zip`): the pages, the PHP server under `api/`,
and the `.htaccess` file. Upload it to the site's folder, put the settings file
(`dist/clinic-config.example.php`, filled in, saved as `clinic-config.php`) one folder above it, and add
a cron job for `/api/sweep/`. The settings are the ones in the table above, plus the database as cPanel
shows it (`DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`) and `TRUST_PROXY` behind a CDN. The steps, one
by one, are in [docs/HOSTING.md](docs/HOSTING.md), "Putting it on the host".

**A change to the rules is made twice:** in `src/lib/core.ts` and in `php/api/_lib/actions.php` (or
`rules.php`). The fixed lists (teeth, treatments, message templates, limits) are written only in
TypeScript; `npm run build:php` copies them for PHP (`scripts/export-php-data.js`). Run the tests
against both servers before a release.

## How the server works

- **Actions together.** What a page asks at the same moment travels as one request (up to 16 calls,
  answered in order), and the calls of one request share one look-up of the session and one reading of
  the data. Signing in and out always go alone.
- **Actions.** Every action of a page is one request to `/api/rpc` naming a function of
  `src/lib/core.ts` and its arguments. The server runs only the functions listed in
  `src/lib/actions.ts`, as the person the session cookie belongs to. The function itself decides
  whether that person may do it; the page's menus are a convenience, not the protection.
- **Sessions.** Signing in sets a random token in a cookie that the page's scripts cannot read. The
  server stores only a fingerprint (hash) of it. Signing out, or the clinic deactivating the account,
  ends it at once. A session from test mode never counts once SMS is on.
- **What a request may carry.** Requests from another site are refused. A request is at most 200 KB,
  and its values must look like something a page of this app could send; the rest is refused before
  any rule runs.
- **Data.** The clinic's data is one document with a version number, in PostgreSQL or MySQL/MariaDB. A change is saved
  only if the version is still the one that was read; otherwise the action is run again on the newer
  data, so two people saving at the same moment cannot overwrite each other.
- **Staying current.** Each open page asks every five seconds whether the version has changed, and only
  then asks for its data again. A page nobody touches asks less often: every 15 seconds after two
  minutes, once a minute after ten, and not at all after an hour, until someone touches it or brings
  it back to the front; a hidden page asks nothing. The call room keeps asking every few seconds,
  because whoever waits in it touches nothing.
- **Files** are stored in the database in 2 MB pieces (a host limits the size of one request) and are
  only ever sent back as downloads to someone who may read that patient's record. Pictures and PDFs are
  shown by the page itself; everything else is saved to the device.

## Tests

End-to-end tests drive the built app in a real browser at desktop and phone size, as every role. Each
flow runs twice by default: against the browser-only demo, and against the server with its data in a
folder. They also run against each database, and against the PHP server (below).

```bash
npm run build
```

```bash
npm install --no-save playwright
```

```bash
npx playwright install chromium
```

```bash
npm run test:e2e
```

To run them against PostgreSQL, MySQL or MariaDB as well, give each an empty database of its own (the
tests wipe it). The PHP server needs PHP 8.1 or newer on the machine (with `pdo_mysql`), the package
from `npm run build:php`, and two empty MySQL databases: it runs under PHP's own web server, standing in
for Apache.

```bash
E2E_DATABASE_URL=postgres://user:password@localhost:5432/clinic_e2e npm run test:e2e -- --mode=postgres
```

```bash
E2E_MYSQL_URL=mysql://user:password@localhost:3306/clinic_e2e npm run test:e2e -- --mode=mysql
```

```bash
E2E_MYSQL_URL=mysql://user:password@127.0.0.1:3306/clinic_php E2E_MYSQL_URL_2=mysql://user:password@127.0.0.1:3306/clinic_php2 npm run test:e2e -- --mode=php
```

A shorter check of the PHP package, the one GitHub runs before publishing it (one empty database):

```bash
SMOKE_MYSQL_URL=mysql://user:password@127.0.0.1:3306/clinic_smoke node tests/php-smoke.js
```

On MySQL 8, the tests' own database connection (which wipes and edits the data) will not sign in over
plain TCP until the user has signed in once since the server started: sign in once with the `mysql`
client first. The app itself is not affected.

| Flow | What it covers |
|---|---|
| `doctor-flow` | sign-up with a wanted specialty and no doctor named, the countdown, the locked panel and the demo, writing while waiting, recording the call, the problem form and one doctor, 15-minute booking, the diagnosis form, the display-only chart and its timeline, a plain-text referral with automatic access, adding a consulting doctor, the treatment plan, working hours, recording a call, what the patient then sees, who is kept out of what |
| `admin-flow` | queue, patients, staff, price list, clinic details, activity, deactivation |
| `messages-flow` | writing before an account manager is assigned, conversations, files, unread counts, who can read which conversation |
| `appointments-flow` | the admin turning video calls on, moving and cancelling, the call room, notices, a missed appointment, closing a case, a referral and its answer, the patient's dashboard, payments and history, the mixed dentition, keyboard use of the chart, a session that ends elsewhere |
| `server-flow` (server only) | video calls refused while off and turned into phone calls (with no room) when switched off, the SMS reminder an hour before a call with the patient's number for the doctor, two people on two devices seeing each other's changes without reloading; a consultation that ends with its diagnosis, and reported bleeding gums giving way to the doctor's finding on the gum; a file uploaded with its details, and details refused when wrong or from the patient; several calls in one request; a page left open untouched for two hours slowing down and then going quiet, and the call room staying awake; a 5 MB file going up in pieces and coming back identical; the session cookie and signing out; requests the server must refuse (not signed in, another patient's record, staff actions by a patient, functions that are not on the list, another site, someone else's upload); made-up uploads, oversized requests, a flood of messages; what a doctor and a patient may read in the history; going live with SMS against a stand-in for sms.ir: the test data erased, sessions from test mode ended, the owner's number as the only admin, the limits on codes, and no codes on the screen when the SMS settings go missing |

A flow fails on any refused check and on any browser console error. `npm run typecheck` checks the types.

## Run locally

```bash
npm install
```

The browser-only demo:

```bash
npm run dev
```

With the server, keeping the data in a folder (no database needed):

```bash
DATA_DIR=.data npm run dev
```

Open http://localhost:3000.

## Build

The Node.js server (Vercel, or any Node.js host):

```bash
npm run build
```

```bash
npm start
```

The package for a PHP and MySQL host (see above):

```bash
npm run build:php
```

## Code map

| Path | Purpose |
|---|---|
| `src/lib/teeth.ts` | Tooth catalogue: FDI numbers, names, dimensions, roots, surfaces; the teeth of a mixed dentition by age; the areas of the mouth (jaws, quadrants, segments) |
| `src/lib/tooth-states.ts` | Tooth states, record layers, the chart at a past moment, sample records |
| `src/lib/chart-geometry.ts` | Layout and outlines for both chart views |
| `src/components/ToothChart.tsx` | The chart (display, and as a tooth picker inside forms), tooth detail panel, list of records |
| `src/components/ChartPanel.tsx`, `ChartDemo.tsx` | The chart with its switches and timeline, used on every screen; the animated demo shown before the first call |
| `src/components/LocationPicker.tsx` | "Where in the mouth": area buttons and a small tooth map, used by the problem and diagnosis forms |
| `src/components/Countdown.tsx` | The 30-minute countdown ring |
| `src/lib/core.ts` | The clinic's rules, run by the server and by the browser-only demo alike: login, people, queue and recording the call, cases with their problems and diagnosis, appointments and the call room, working hours, referrals, treatment plans, the chart records derived from them, files, payments, price list, clinic details, activity list, messages, notices, access rules |
| `src/lib/sms-templates.ts` | The text of each SMS template, its parameters and the setting that holds its sms.ir number |
| `src/components/survey.tsx`, `src/app/(app)/survey`, `src/app/admin/surveys` | The survey after a consultation: the patient's form, and the admin's results |
| `src/components/Tour.tsx`, `patient-tour.ts` | The guided walkthrough at a patient's first visit, and its steps |
| `src/app/admin/sms` | The admin's SMS page: templates, whether each is set, and the messages sent |
| `src/app/api/sweep` | Asks the server to do what time has made due (the 30-minute apology) and send waiting messages; for a host's scheduled job |
| `src/lib/shared.ts` | The few rules the pages use on their own (error type, limits, names, derived statuses), kept apart so pages do not download core.ts |
| `src/lib/api.ts` | What the pages call: each action goes to the server when there is one, or runs in the browser in the demo (loading core.ts only then) |
| `src/lib/actions.ts` | The list of functions that may be called from outside |
| `src/lib/remote.ts` | How a page reaches the server: actions, the five-second check for changes, files in pieces; the small script at the top of every page that sends its first two questions early |
| `src/app/api/*/route.node.ts` | The Node.js server's addresses (named `.node.ts` so that the PHP build, which exports plain files, leaves them out): `mode` (what kind of deployment this is), `rpc` (actions), `pulse` (has anything changed), `upload`, `file` and `sweep` |
| `src/server/rpc.ts` | Runs an action as the signed-in person and saves its changes; the limits on login codes |
| `src/server/session.ts`, `sms.ts` | The session cookie; sending login codes through sms.ir |
| `src/server/store*.ts` | Where the server keeps things: PostgreSQL, MySQL/MariaDB, or a folder for local work and the tests |
| `src/lib/treatments.ts` | Built-in treatments a plan can contain and how each is drawn on the chart |
| `src/lib/files.ts` | Uploaded file contents in the browser-only demo (IndexedDB) |
| `src/lib/case-meta.ts` | Fixed lists and limits: problem types, call types, file kinds, visit length, lateness allowance, booking horizon, size limit, the locked-panel notice |
| `src/lib/format.ts` | Persian digits, Jalali dates on the clinic's clock, age from year of birth, toman, mobile validation |
| `src/app/*` | Pages: login, onboarding, welcome, the call room (`call`), the web app manifest |
| `src/app/(app)/*` | Patient pages: home, chart, history (`/cases`), messages, documents, account |
| `src/app/consultant/*` | Account manager pages: queue, patients, messages, appointments, patient workspace |
| `src/app/doctor/*` | Doctor pages: home, patients, patient file, messages, appointments, working hours |
| `src/app/admin/*` | Admin pages: overview, patients, patient file and its messages, staff, price list, settings, activity |
| `src/components/admin/*` | Form for a person's details; activity list |
| `src/components/chat/*` | Messages: conversation list, one conversation with its writing box, unread count |
| `src/components/doctor/*` | Diagnosis form; referrals to answer |
| `src/components/appointments.tsx`, `SlotPicker.tsx` | Appointment list with its actions for each role; day and time picker used to book and to move |
| `src/components/chart-options.ts` | The view and dentition switches shared by every chart |
| `src/components/Toast.tsx` | Short messages for the result of an action, and the helper that reports a refused action |
| `src/components/plan.tsx`, `referrals.tsx` | Treatment plan (view and editor) and referrals (list, form and reply box) |
| `src/components/workspace.tsx` | Parts of a patient file shared by account manager and doctor: header, chart, documents |
| `src/components/consultant/*` | Patient file used by account manager and admin, case form, problems editor, doctors picker, booking form |
| `src/components/records.tsx` | Case (with its problems and diagnosis), file and payment lists shared by all roles |
| `src/components/Shell.tsx`, `SessionProvider.tsx` | Signed-in frame with the menu and the notice bell; session and role routing |
| `tests/e2e/*` | End-to-end flows, their runner (`run.js`), starting the app (`app.js`, Node.js or PHP), reaching its data (`data.js`), and the stand-in for Apache in front of the PHP server (`php-router.php`) |
| `php/api/*/index.php` | The PHP server's addresses, the same as the Node.js server's |
| `php/api/_lib/actions.php`, `rules.php` | The clinic's rules in PHP: `core.ts`, function by function |
| `php/api/_lib/base.php` | Helpers that behave like their JavaScript counterparts: JSON, text lengths, dates on the clinic's clock, the Jalali calendar, Persian digits |
| `php/api/_lib/server.php`, `store.php`, `session.php`, `sms.php`, `settings.php` | Running an action and saving it, the MySQL tables, the session cookie, sms.ir, reading the settings |
| `php/config.example.php`, `php/*.htaccess` | The settings file to fill in on the host; the Apache rules for the package |
| `scripts/export-php-data.js`, `scripts/build-php.js` | Copying the fixed lists for PHP; building the package (`npm run build:php`) |
| `.github/workflows/php-package.yml`, `tests/php-smoke.js` | Building, checking and publishing the package on GitHub after every change to `main` |
| `src/components/ui.tsx`, `Segmented.tsx` | Shared interface pieces |
| `src/components/Brand.tsx`, `public/logo.svg`, `public/arch.svg`, `public/arch-light.svg` | The logo, clinic name, and the arch drawing on the sign-in screen, in mauve and in gold (`scripts/make-arch-svg.js` redraws both from the chart's geometry) |
| `src/components/InstallPrompt.tsx` | The add-to-home-screen sheet on phones |
| `src/app/fonts/` | Vazirmatn, trimmed; how it was made is in its README |
