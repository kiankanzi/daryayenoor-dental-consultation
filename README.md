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
  five selectable surfaces per tooth, 29 tooth states and five record layers. A "sample" switch shows a filled chart.

**Consultant**

- Queue of new patients with the 30-minute countdown; accepting a patient assigns them to the consultant.
- Patient workspace with four tabs:
  - cases: a four-step form (problem by text, tags and teeth picked on the chart; expected outcome or
    full check-up; care team with a lead doctor; booking), then team changes and more bookings later;
  - tooth chart: add and remove records per tooth, surface and layer;
  - documents: upload any file type up to 10 MB, tagged as photo, radiograph or document;
  - payments: record amounts received.
- Booking: 30-minute slots from each doctor's working hours for the next 14 days, voice or video,
  fee per doctor. A booked slot is no longer offered.
- Lists of the consultant's patients and their appointments.

**Sample accounts.** The demo seeds staff whose family name is «نمونه» ("sample"). Log in as the
consultant with `09120000001` (the login page offers it). Six sample doctors exist for the care team
and booking; the doctor panel itself is not built yet.

**Trying both sides.** Demo data lives in the browser (`localStorage`, uploaded files in IndexedDB),
so each browser has its own data. To see both roles: sign up as a patient, log out, log in as the
consultant in the same browser, accept the patient and work on their file, then log back in as the patient.

`src/lib/api.ts` is the only place that touches storage; the server version replaces its function
bodies with real calls (sms.ir, PostgreSQL). It also holds the access rules (a patient reads only
their own data; a consultant reaches only patients they accepted).

Not built yet: doctor and admin screens, treatment plans, referrals, chat, video calls and recordings,
rescheduling, patient self-service, a mixed (child and adult teeth) chart, and the real server.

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
| `src/lib/api.ts` | Demo data layer: login, people, queue, cases, appointments, chart records, files, payments, access rules |
| `src/lib/files.ts` | Uploaded file contents (IndexedDB) |
| `src/lib/case-meta.ts` | Fixed lists: complaint tags, call types, file kinds, slot length, size limit |
| `src/lib/format.ts` | Persian digits, Jalali dates, toman, mobile and national ID validation |
| `src/app/*` | Pages: login, onboarding, welcome |
| `src/app/(app)/*` | Patient pages: home, chart, cases, documents, account |
| `src/app/consultant/*` | Consultant pages: queue, patients, appointments, patient workspace |
| `src/components/consultant/*` | Case form, care-team picker, booking form |
| `src/components/records.tsx` | Case, appointment, file and payment lists shared by both roles |
| `src/components/Shell.tsx`, `SessionProvider.tsx` | Signed-in frame with the menu; session and role routing |
| `src/components/ui.tsx`, `Segmented.tsx` | Shared interface pieces |
