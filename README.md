# Daryayenoor Dental Consultation

Online dental consultation app for **Daryayenoor Dental Clinic** (https://daryayenoorclinic.com).
Persian, right-to-left, beta.

The product brief is in [`docs/BRIEF.md`](docs/BRIEF.md).

## What is built so far

First slice, running as a **static demo** (no server):

- Login with mobile number and a one-time code. The demo shows the code on screen instead of sending an SMS.
- Basic details form: name, last name, Jalali birth date, gender, optional national ID (checksum validated).
- Confirmation that a consultant will call within 30 minutes, with a live countdown on the home page.
- Signed-in area with a side menu (tab bar on phones) and separate pages: overview with the consultant
  countdown and process steps, tooth chart, cases (cases, appointments, treatment plans, messages),
  documents, and account (details and payments). Sections without data show what will appear there.
- Tooth chart: switchable top-down and frontal views, permanent (32) and primary (20) teeth, FDI numbering,
  five selectable surfaces per tooth, 28 tooth states and five record layers. A "sample" switch shows a filled chart.

Demo data is stored in the browser's `localStorage`, so each browser has its own data and roles cannot
interact across devices yet. `src/lib/api.ts` is the only place that touches storage; the server version
replaces its function bodies with real calls (sms.ir, PostgreSQL).

Not built yet: consultant, doctor and admin screens, cases, booking, chat, video calls, uploads, payments.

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
| `src/lib/api.ts` | Demo data layer (login code, profile, session) |
| `src/lib/format.ts` | Persian digits, Jalali dates, toman, mobile and national ID validation |
| `src/app/*` | Pages: login, onboarding, welcome |
| `src/app/(app)/*` | Signed-in pages and their shared menu: home, chart, cases, documents, account |
| `src/components/ui.tsx`, `Segmented.tsx` | Shared interface pieces |
