# Daryayenoor Dental Consultation

Online dental consultation app for **Daryayenoor Dental Clinic** (https://daryayenoorclinic.com).
Persian, right-to-left, beta.

The product brief is in [`docs/BRIEF.md`](docs/BRIEF.md).

## What is built so far

Everything runs as a **static demo** (no server).

Names: the clinic's contact person for a patient is the **account manager** («اکانت منیجر»; the
code and the page addresses still say `consultant`). A case has one **main doctor** («پزشک اصلی»);
any other doctor on it is a **consulting doctor** («پزشک مشاور»).

**Patient**

- Login with mobile number and a one-time code. The demo shows the code on screen instead of sending an SMS.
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
- History page («تاریخچه»): cases with their problems, doctors, diagnosis and referrals; appointments;
  treatment plans; payments; and a list of everything done on the file.
- Appointments: the patient can move an appointment to another free time of the same doctor, or cancel
  it, until it starts.
- Tooth chart: switchable top-down and frontal views; permanent (32), primary (20) and, for children of
  about 6 to 12, a mixed view; FDI numbering and four record layers. **The chart is display only**: it is
  drawn from the problem form, the diagnosis form and the treatment plan. A **timeline slider** redraws it
  as it was at any earlier moment, and "فهرست سوابق" lists every record in date order. A "sample" switch
  shows a filled chart. The chart can be used with the keyboard: Tab reaches it, the arrow keys move
  between teeth, and Enter opens a tooth.

**Account manager** (`/consultant`)

- Queue of new patients with the 30-minute countdown, each patient's preferred doctor and the number of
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
  - documents: upload any file type up to 10 MB, tagged as photo, radiograph or document;
  - payments: record amounts received.
- Booking: 15-minute visits from each doctor's working hours for the next 14 days, voice or video,
  fee per doctor. A booked slot is no longer offered, and a patient cannot hold two appointments at
  the same time. Appointments can be moved or cancelled until they start.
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
    type, an optional note, and teeth or a whole area. Consulting doctors read it;
  - tooth chart: display only, with the timeline;
  - treatment plan: the main doctor of a case writes it. Priced treatments per tooth, a summary for the
    patient, and marking treatments as done. The patient sees it after it is submitted, and its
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
  once filled in; and a button that clears all demo data in this browser.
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
- In the demo, messages are stored in the browser, so "the other side" is the same browser after logging
  in as the other person. Screens refresh every few seconds, as they will against the real server.

**Appointments and the call room.**

- Times are on the clinic's clock (Tehran, UTC+3:30) for everyone, wherever their device is.
- An appointment is *booked*; then *open* from 5 minutes before its start until 10 minutes after it
  (the lateness allowance), and until the end of the 15 minutes once both sides are in; then *held* if
  both entered, or *not held* if either side never entered; finally *done* when the doctor records the
  outcome, or *cancelled*.
- The patient and the doctor of an appointment enter its call room (`/call?id=…`) while it is open. The
  room shows who the call is with, whether the other side is in, the person's own camera or microphone
  with mute and camera buttons, and a timer. Entering is recorded and the other side is told.
- **The demo does not connect the two sides:** a static site has no server to relay a call or record it.
  The room, its opening hours and the lateness rule are real; sound and picture between two people, and
  the 7-day recording, come with the server. Before the opening time, "دیدن اتاق تماس" opens the room as a
  preview so it can be seen without waiting for the slot.

**Notices.** The bell in the menu counts what a person has not seen yet: an account manager taking the
patient on, the call being recorded, a case opened or closed, a doctor added, an appointment booked,
moved or cancelled, the other side entering the call room, the outcome of a call, a diagnosis, a referral
and its answer, a plan sent, a payment recorded. Each notice opens the patient's file or the call room. In the demo these are in-app only;
SMS reminders come with the server.

**Home screen.** The site has a web app manifest and icons, so a phone's browser offers "Add to home
screen" and then opens it full-screen like an app.

**Referral rule.** A referral is plain text and its answer is plain text. Nobody accepts anything: sending
it makes the colleague a consulting doctor of the case, with full access to the patient's case and
history at once. The colleague answers once; the patient and the account manager read both texts.

**Accounts.** The demo starts with the clinic's people: one admin, two account managers, three doctors
and two patients. Their mobile numbers, the doctors' fees and working hours are placeholders. The login page
lists them under "حساب‌های آزمایشی"; choosing one fills in the number. The two patients are known by name
only and complete their details on first login.

**Trying the whole flow.** Demo data lives in the browser (`localStorage`, uploaded files in IndexedDB),
so each browser has its own data. In one browser: log in as a patient, complete the details and choose
a doctor; log in as an account manager, accept the patient, press "تماس گرفته شد", fill in the problem
form, choose the doctor and book; log in as that doctor to record the diagnosis, refer to a colleague and
submit a plan; log in as the colleague to answer the referral; log back in as the patient to see the
result. Data saved by an earlier version of the demo is dropped the first time this version opens.

`src/lib/api.ts` is the only place that touches storage; the server version replaces its function
bodies with real calls (sms.ir, PostgreSQL). It also holds the access rules: a patient reads only their
own data; an account manager reaches only patients they accepted; a doctor only patients with a case they are on; recording the call, opening cases, booking
and payments belong to the account manager (or an admin); the diagnosis and the plan to the case's main
doctor; people, prices, clinic details and the activity list to the admin, who can open any patient. The
lock before the first call is kept by the patient's panel (greyed-out menu entries and addresses that lead
back home); the data layer adds that no case can be opened before the call is recorded.

**What needs the real server.** Everything above works in the browser. These parts cannot exist in a
static demo and are the server work still ahead:

- sound and picture between two people in a call, and recording it;
- sending the login code and reminders by SMS (sms.ir);
- one shared database, so that the patient, account manager and doctor use different devices;
- patient self-service (opening a case, booking and uploading by the patient), which the brief leaves
  for after the beta.

## Tests

End-to-end tests drive the built site in a real browser at desktop and phone size, as every role:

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

| Flow | What it covers |
|---|---|
| `doctor-flow` | sign-up with a preferred doctor, the countdown, the locked panel and the demo, writing while waiting, recording the call, the problem form and one doctor, 15-minute booking, the diagnosis form, the display-only chart and its timeline, a plain-text referral with automatic access, adding a consulting doctor, the treatment plan, working hours, recording a call, what the patient then sees, who is kept out of what |
| `admin-flow` | queue, patients, staff, price list, clinic details, activity, deactivation |
| `messages-flow` | writing before an account manager is assigned, conversations, files, unread counts, who can read which conversation |
| `appointments-flow` | moving and cancelling, the call room, notices, a missed appointment, closing a case, a referral and its answer, the patient's dashboard, payments and history, the mixed dentition, keyboard use of the chart, a session that ends elsewhere |

A flow fails on any refused check and on any browser console error. `npm run typecheck` checks the types.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Build

```bash
npm run build
```

The static site is written to `out/`.

## GitHub Pages

`.github/workflows/pages.yml` builds and publishes the demo on every push to `main`.
In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.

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
| `src/lib/api.ts` | Demo data layer: login, people, queue and recording the call, cases with their problems and diagnosis, appointments and the call room, working hours, referrals, treatment plans, the chart records derived from them, files, payments, price list, clinic details, activity list, messages, notices, access rules |
| `src/lib/treatments.ts` | Built-in treatments a plan can contain and how each is drawn on the chart |
| `src/lib/files.ts` | Uploaded file contents (IndexedDB) |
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
| `tests/e2e/*` | End-to-end flows and their runner |
| `src/components/ui.tsx`, `Segmented.tsx` | Shared interface pieces |
