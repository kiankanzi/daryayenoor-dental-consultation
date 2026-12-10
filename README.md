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
- Signed-in area with a side menu (tab bar on phones): overview (consultant, next appointment, process
  steps), tooth chart, cases and appointments, documents, and account with payments. The patient sees
  everything the consultant records, read-only, and can cancel an appointment.
- Tooth chart: switchable top-down and frontal views, permanent (32) and primary (20) teeth, FDI numbering,
  five selectable surfaces per tooth, 30 tooth states and five record layers. A "sample" switch shows a filled chart.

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
  fee per doctor. A booked slot is no longer offered.
- Lists of the consultant's patients and their appointments.

**Doctor**

- Home: patients in progress, upcoming appointments, referrals from colleagues to accept or decline,
  and appointments whose time has come and still need their outcome recorded.
- Patients: everyone with a case the doctor is on. The patient file has four tabs:
  - cases: the complaint, care team and appointments; refer the case to a colleague with the teeth in
    question highlighted and a note;
  - tooth chart: record findings (they start on the "existing" layer);
  - treatment plan: the lead doctor of a case writes it. Priced treatments per tooth, a summary for the
    patient, and marking treatments as done. The patient sees it after it is submitted, and its
    treatments are then drawn on the chart as proposed or completed. Other doctors on the case read it;
  - documents: view and upload.
- Appointments: cancel an upcoming one, or record that the call took place with a summary for the patient
  (possible once the appointment time has started).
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

Not built yet: video calls and recordings, rescheduling, closing a case, patient self-service,
a mixed (child and adult teeth) chart, and the real server.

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
| `src/lib/teeth.ts` | Tooth catalogue: FDI numbers, names, dimensions, roots, surfaces |
| `src/lib/tooth-states.ts` | Tooth states, record layers, sample records |
| `src/lib/chart-geometry.ts` | Layout and outlines for both chart views |
| `src/components/ToothChart.tsx` | The interactive chart and tooth detail panel |
| `src/lib/api.ts` | Demo data layer: login, people, queue, cases, appointments, working hours, referrals, treatment plans, chart records, files, payments, price list, clinic details, activity list, messages, access rules |
| `src/lib/treatments.ts` | Built-in treatments a plan can contain and how each is drawn on the chart |
| `src/lib/files.ts` | Uploaded file contents (IndexedDB) |
| `src/lib/case-meta.ts` | Fixed lists: complaint tags, call types, file kinds, slot length, size limit |
| `src/lib/format.ts` | Persian digits, Jalali dates, toman, mobile and national ID validation |
| `src/app/*` | Pages: login, onboarding, welcome |
| `src/app/(app)/*` | Patient pages: home, chart, cases, messages, documents, account |
| `src/app/consultant/*` | Consultant pages: queue, patients, messages, appointments, patient workspace |
| `src/app/doctor/*` | Doctor pages: home, patients, patient file, messages, appointments, working hours |
| `src/app/admin/*` | Admin pages: overview, patients, patient file and its messages, staff, price list, settings, activity |
| `src/components/admin/*` | Form for a person's details; activity list |
| `src/components/chat/*` | Messages: conversation list, one conversation with its writing box, unread count |
| `src/components/doctor/*` | The doctor's appointment rows and referral invitations |
| `src/components/plan.tsx`, `referrals.tsx` | Treatment plan (view and editor) and referrals (list and form) |
| `src/components/workspace.tsx` | Parts of a patient file shared by consultant and doctor: header, chart editor, documents |
| `src/components/consultant/*` | Patient file used by consultant and admin, case form, care-team picker, booking form |
| `src/components/records.tsx` | Case, appointment, file and payment lists shared by both roles |
| `src/components/Shell.tsx`, `SessionProvider.tsx` | Signed-in frame with the menu; session and role routing |
| `src/components/ui.tsx`, `Segmented.tsx` | Shared interface pieces |
