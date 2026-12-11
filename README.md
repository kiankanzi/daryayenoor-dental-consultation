# Daryayenoor Dental Consultation

Online dental consultation app for **Daryayenoor Dental Clinic** (https://daryayenoorclinic.com).
Persian, right-to-left, beta.

The product brief is in [`docs/BRIEF.md`](docs/BRIEF.md).

## What is built so far

Everything runs as a **static demo** (no server).

**Patient**

- Login with mobile number and a one-time code. The demo shows the code on screen instead of sending an SMS.
- Basic details form: name, last name, Jalali birth date, gender, optional national ID (checksum validated).
- Confirmation that a consultant will call within 30 minutes, with a live countdown on the home page.
- Signed-in area with a side menu (tab bar on phones): home, tooth chart, cases, messages, documents and
  account. The patient sees everything the consultant and doctors record, read-only.
- Home is a dashboard: the next appointment with a countdown and, when the call room is open, the button
  to enter it; the consultant with a message button and the unread count; the treatment plan total or the
  next step; the six-step path; recorded payments; and the latest events of the file. It refreshes itself
  while staff work on the file.
- Cases page: cases, appointments, treatment plans, payments, and a history of everything done on the file.
- Appointments: the patient can move an appointment to another free time of the same doctor, or cancel
  it, until it starts.
- Tooth chart: switchable top-down and frontal views; permanent (32), primary (20) and, for children of
  about 6 to 12, a mixed view; FDI numbering, five selectable surfaces per tooth, 30 tooth states and five
  record layers. A "history" switch lists every record in date order. A "sample" switch shows a filled
  chart. The chart can be used with the keyboard: Tab reaches it, the arrow keys move between teeth, and
  Enter opens a tooth.

**Consultant**

- Queue of new patients with the 30-minute countdown; accepting a patient assigns them to the consultant.
- Patient workspace with five tabs:
  - cases: a four-step form (problem by text, tags and teeth picked on the chart; expected outcome or
    full check-up; care team with a lead doctor; booking), then team changes and more bookings later.
    Referrals made by doctors appear here, and the consultant accepts or declines them for the patient;
  - tooth chart: add and remove records per tooth, surface and layer;
  - treatment plan: read-only;
  - documents: upload any file type up to 10 MB, tagged as photo, radiograph or document;
  - payments: record amounts received.
- Booking: 30-minute slots from each doctor's working hours for the next 14 days, voice or video,
  fee per doctor. A booked slot is no longer offered, and a patient cannot hold two appointments at
  the same time. Appointments can be moved or cancelled until they start.
- Closing a case when its work is done, and reopening it. A closed case accepts no bookings, referrals
  or plan changes; a case with a coming appointment cannot be closed.
- Ending an accepted referral once the colleague's review is finished.
- Lists of the consultant's patients and their appointments.

**Doctor**

- Home: patients in progress, upcoming appointments, referrals from colleagues to accept or decline,
  and calls that were held and still need their outcome recorded.
- Patients: everyone with a case the doctor is on. The patient file has four tabs:
  - cases: the complaint, care team and appointments; refer the case to a colleague with the teeth in
    question highlighted and a note;
  - tooth chart: record findings (they start on the "existing" layer);
  - treatment plan: the lead doctor of a case writes it. Priced treatments per tooth, a summary for the
    patient, and marking treatments as done. The patient sees it after it is submitted, and its
    treatments are then drawn on the chart as proposed or completed. Other doctors on the case read it;
  - documents: view and upload.
- Appointments: enter the call room, move or cancel an upcoming appointment, and record that the call
  took place with a summary for the patient (possible once the appointment time has started).
- Working hours: one or more time ranges per weekday. Booking offers only these hours. The fee is shown
  but set by the clinic.

**Admin** (`/admin`), on phone and desktop:

- Overview: counts (patients, waiting queue, open cases, upcoming appointments, submitted plans, recorded
  payments), the waiting queue with the option to hand a patient to a consultant, upcoming appointments,
  and the latest activity.
- Patients: every patient, with search. Add a patient, edit name and mobile number, change the patient's
  consultant, deactivate or reactivate the account, and open the patient's file with the same tools a
  consultant has (cases, care team, booking, chart, documents, payments; the treatment plan is read-only).
- Staff: doctors, consultants and admins. Add a person, edit name, mobile number, a doctor's specialty
  and consultation fee, and deactivate or reactivate. A deactivated person cannot log in, is not offered
  for new cases or appointments, and keeps their history. An admin cannot deactivate themselves.
- Price list: the treatments a plan can contain, the clinic's usual price for each, switching a treatment
  off, and adding the clinic's own treatments. The doctor's plan form offers the active treatments and
  fills in the clinic price, which the doctor can change for that patient.
- Settings: the clinic's phone, address, licence number and answering hours, shown on the login page
  once filled in; and a button that clears all demo data in this browser.
- Activity: who did what and for which patient, newest first, searchable. The latest 500 entries are kept.

**Messages** (patient `/messages`, consultant `/consultant/messages`, doctor `/doctor/messages`):

- A patient has one conversation with their consultant, from the moment a consultant takes them on, and
  one with each doctor they have an appointment with. If the patient moves to another consultant, the
  conversation and its history move too.
- Text and one file per message (any type, up to 10 MB). A file sent in a conversation is also kept in the
  patient's documents. Enter sends on a computer; on a phone it starts a new line.
- The menu shows the number of unread messages; opening a conversation marks it read.
- Who can see what: the two people in a conversation write in it. The patient's consultant can read the
  patient's conversations with doctors, and an admin can read all of a patient's conversations, both
  from the "پیام‌ها" button in the patient's file. Each conversation says so at the top. A doctor sees
  only their own conversations.
- A conversation closes for writing when the staff member is deactivated or the doctor leaves the care
  team; the history stays readable.
- In the demo, messages are stored in the browser, so "the other side" is the same browser after logging
  in as the other person. Screens refresh every few seconds, as they will against the real server.

**Appointments and the call room.**

- Times are on the clinic's clock (Tehran, UTC+3:30) for everyone, wherever their device is.
- An appointment is *booked*; then *open* from 5 minutes before its start until 10 minutes after it
  (the lateness allowance), and until the end of the 30 minutes once both sides are in; then *held* if
  both entered, or *not held* if either side never entered; finally *done* when the doctor records the
  outcome, or *cancelled*.
- The patient and the doctor of an appointment enter its call room (`/call?id=…`) while it is open. The
  room shows who the call is with, whether the other side is in, the person's own camera or microphone
  with mute and camera buttons, and a timer. Entering is recorded and the other side is told.
- **The demo does not connect the two sides:** a static site has no server to relay a call or record it.
  The room, its opening hours and the lateness rule are real; sound and picture between two people, and
  the 7-day recording, come with the server. Before the opening time, "دیدن اتاق تماس" opens the room as a
  preview so it can be seen without waiting for the slot.

**Notices.** The bell in the menu counts what a person has not seen yet: a consultant taking the patient
on, a case opened or closed, a team change, an appointment booked, moved or cancelled, the other side
entering the call room, the outcome of a call, a referral and its answers, a plan sent, a payment
recorded. Each notice opens the patient's file or the call room. In the demo these are in-app only;
SMS reminders come with the server.

**Home screen.** The site has a web app manifest and icons, so a phone's browser offers "Add to home
screen" and then opens it full-screen like an app.

**Referral rule.** A referred colleague joins the case, and gets access to the patient's file, only after
both the colleague and the patient accept. In the beta the patient's consultant answers for the patient.

**Accounts.** The demo starts with the clinic's people: one admin, two consultants, three doctors and two
patients. Their mobile numbers, the doctors' fees and working hours are placeholders. The login page
lists them under "حساب‌های آزمایشی"; choosing one fills in the number. The two patients are known by name
only and complete their details on first login.

**Trying the whole flow.** Demo data lives in the browser (`localStorage`, uploaded files in IndexedDB),
so each browser has its own data. In one browser: log in as a patient and complete the details; log in
as a consultant, accept the patient, open a case with a lead doctor and book; log in as that doctor to
record findings, refer to a colleague and submit a plan; log in as the colleague, then the consultant, to
accept the referral; log back in as the patient to see the result.

`src/lib/api.ts` is the only place that touches storage; the server version replaces its function
bodies with real calls (sms.ir, PostgreSQL). It also holds the access rules: a patient reads only their
own data; a consultant reaches only patients they accepted; a doctor only patients with a case they are
on; opening cases, booking and payments belong to the consultant (or an admin); a plan to the case's lead
doctor; people, prices, clinic details and the activity list to the admin, who can open any patient.

**What needs the real server.** Everything above works in the browser. These parts cannot exist in a
static demo and are the server work still ahead:

- sound and picture between two people in a call, and recording it;
- sending the login code and reminders by SMS (sms.ir);
- one shared database, so that the patient, consultant and doctor use different devices;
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
| `doctor-flow` | sign-up, opening a case and booking, the chart, a referral accepted by both sides, the treatment plan, working hours, recording a call, what the patient then sees, who is kept out of what |
| `admin-flow` | queue, patients, staff, price list, clinic details, activity, deactivation |
| `messages-flow` | conversations, files, unread counts, who can read which conversation |
| `appointments-flow` | moving and cancelling, the call room, notices, a missed appointment, closing a case, ending a referral, the patient's dashboard, payments and history, the mixed dentition, keyboard use of the chart, a session that ends elsewhere |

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
| `src/lib/teeth.ts` | Tooth catalogue: FDI numbers, names, dimensions, roots, surfaces; the teeth of a mixed dentition by age |
| `src/lib/tooth-states.ts` | Tooth states, record layers, sample records |
| `src/lib/chart-geometry.ts` | Layout and outlines for both chart views |
| `src/components/ToothChart.tsx` | The interactive chart and tooth detail panel |
| `src/lib/api.ts` | Demo data layer: login, people, queue, cases, appointments and the call room, working hours, referrals, treatment plans, chart records, files, payments, price list, clinic details, activity list, messages, notices, access rules |
| `src/lib/treatments.ts` | Built-in treatments a plan can contain and how each is drawn on the chart |
| `src/lib/files.ts` | Uploaded file contents (IndexedDB) |
| `src/lib/case-meta.ts` | Fixed lists and limits: complaint tags, call types, file kinds, slot length, lateness allowance, booking horizon, size limit |
| `src/lib/format.ts` | Persian digits, Jalali dates on the clinic's clock, toman, mobile and national ID validation |
| `src/app/*` | Pages: login, onboarding, welcome, the call room (`call`), the web app manifest |
| `src/app/(app)/*` | Patient pages: home, chart, cases, messages, documents, account |
| `src/app/consultant/*` | Consultant pages: queue, patients, messages, appointments, patient workspace |
| `src/app/doctor/*` | Doctor pages: home, patients, patient file, messages, appointments, working hours |
| `src/app/admin/*` | Admin pages: overview, patients, patient file and its messages, staff, price list, settings, activity |
| `src/components/admin/*` | Form for a person's details; activity list |
| `src/components/chat/*` | Messages: conversation list, one conversation with its writing box, unread count |
| `src/components/doctor/*` | Referral invitations |
| `src/components/appointments.tsx`, `SlotPicker.tsx` | Appointment list with its actions for each role; day and time picker used to book and to move |
| `src/components/chart-options.ts` | The view and dentition switches shared by every chart |
| `src/components/Toast.tsx` | Short messages for the result of an action, and the helper that reports a refused action |
| `src/components/plan.tsx`, `referrals.tsx` | Treatment plan (view and editor) and referrals (list and form) |
| `src/components/workspace.tsx` | Parts of a patient file shared by consultant and doctor: header, chart editor, documents |
| `src/components/consultant/*` | Patient file used by consultant and admin, case form, care-team picker, booking form |
| `src/components/records.tsx` | Case, file and payment lists shared by all roles |
| `src/components/Shell.tsx`, `SessionProvider.tsx` | Signed-in frame with the menu and the notice bell; session and role routing |
| `tests/e2e/*` | End-to-end flows and their runner |
| `src/components/ui.tsx`, `Segmented.tsx` | Shared interface pieces |
