# Product brief — Daryayenoor Dental Consultation (beta)

Status: **agreed for the beta** · Clinic: Daryayenoor Dental Clinic · https://daryayenoorclinic.com

## 1. What it is

A Persian (right-to-left) web application through which a patient gets a remote dental
consultation from the clinic: they describe a problem, an account manager builds their case,
a doctor is chosen, a call is booked and held, and the doctor records a diagnosis and
publishes a treatment plan, both reflected on the patient's tooth chart.

This is a beta. In the beta an **account manager does most of the work on the patient's behalf**;
every account-manager action is designed so the patient can later do it themselves.

**Names.** The clinic's contact person for a patient is the **account manager** («اکانت منیجر»;
called "consultant" in the first version of this brief, and still `consultant` in the code and
in page addresses). A case has one **main doctor** («پزشک اصلی»); every other doctor on it is a
**consulting doctor** («پزشک مشاور»).

## 2. Decisions made so far

| Topic | Decision |
|---|---|
| Platform | Responsive web app (phone + desktop), installable to the home screen |
| Language / locale | Persian, RTL, Jalali (Shamsi) dates, prices in toman |
| Login | Phone number + one-time code by SMS (sms.ir) |
| Hosting | Beta on Vercel with a PostgreSQL database (Next.js for pages and server). The launch host supports PHP and MySQL only, so the server also exists in PHP with MySQL, and the Next.js pages are exported as plain files for it (`npm run build:php`); see [HOSTING.md](HOSTING.md). Code on GitHub |
| Calls | Phone calls: the doctor rings the patient's mobile at the appointment's time (no room in the app). In-app video calls, off until the admin turns them on. Plus in-app chat |
| Payments | No online payment; staff record payments manually, patient sees history |
| Account manager assignment | New patients enter a queue with a 30-minute countdown; an account manager claims them; admin can reassign |
| Access before the first call | Until the account manager records that they called the patient, the patient has only the home page, messages and their account; everything else is greyed out with a notice |
| Tooth chart | Adults and children (permanent, primary and mixed dentition), FDI numbering. Display only: it is drawn from the forms staff fill in, and has a timeline |
| Treatment plan | Priced line items in toman, view only (no accept/decline step in beta) |
| Cases | A patient can have several cases; **one general tooth chart** per patient shows the full history across all cases |
| Design | Calm, with measured colour: plum-tinted greys at AA contrast; the logo's plum marks the main action, the current page and tab, choices, progress and counts; status labels tinted by state (green done, amber waiting); the tooth chart and the 30-minute countdown keep full colour; teeth named by FDI number in a quadrant mark; a deep plum and gold sign-in page |

## 3. Roles

**Patient** — logs in, completes profile, sees home page (chart, history, media, plans,
appointments, payments), chats with their account manager and doctors, joins calls.
In the beta they mostly view; later they create cases, book and upload themselves.

**Account manager** — claims new patients from the queue, calls them and records the call,
which opens the patient's panel. Full access to their patients' data. Acts on the patient's
behalf: creates cases by filling in the problem form, chooses the case's doctor, uploads media,
adds consulting doctors after the case exists, books appointments, records payments.

**Doctor** — sees their ongoing patients and cases, sets working hours, holds calls,
chats with the patient, records the diagnosis in a form, refers the case to colleagues,
writes the treatment plan.

**Admin** — access to everything. Creates and manages users of all roles, reassigns
account managers, manages the treatment/price catalogue and clinic settings.

Staff accounts (doctor, account manager, admin) are created by an admin and log in with the
same phone + SMS code flow. Every action taken on a patient's behalf is logged with who did it.

## 4. Patient onboarding

1. Enter phone number → receive SMS code → verify.
2. Complete profile, kept minimal: first name, last name, **year of birth** and **sex**
   (one small field each). No day or month of birth and no national ID.
3. Choose the **specialty** of the doctor they would like to talk to (for example general
   dentist or oral surgeon), or press **"I'm not sure"**. Doctors' names are not shown at
   sign-up; each specialty of the active doctors is offered once. The choice is shown to the
   account manager; in the case form the doctors of that specialty are listed first and marked,
   and when only one doctor has it, that doctor is preselected. It can be changed there.
4. Confirmation screen with the **30-minute countdown above the notice**
   "an account manager will contact you within 30 minutes".
5. Redirect to the home page, where the same countdown is shown. The patient is placed in the
   queue and account managers are alerted by SMS.

**Before the account manager's call.** The patient can use only the home page, messages and
their own account. The other areas (chart, history, documents) are greyed out, with the notice
"full access to the panel is granted after the account manager contacts you". The patient can
already write in the chat; the messages wait with them in the queue and appear, unread, to the
account manager who takes them on. Access opens when the account manager presses
"تماس گرفته شد" (called) in the patient's file, which also stops the countdown.

**Trust from the first screen** (so the beta reads as a genuine clinic service): clinic
logo and name, link to daryayenoorclinic.com, clinic address and phone, medical licence
number, terms and privacy notice, and SMS messages that name the clinic.

## 5. Patient home page

- **Tooth chart** (section 6), on the home page itself. For a new patient who has not been
  called yet, the chart plays a short advert-like animation of how the work will go (the
  account manager records the problem, the doctor records the diagnosis, the plan is drawn,
  the history is kept), then greys out with the same notice as the locked areas and a replay
  button. After the call it is the patient's real chart with its timeline.
- **Account overview** — profile, assigned account manager, doctors.
- **History** («تاریخچه», called "cases" before) — each case with its status and next step.
- **Next appointment** — date, doctor, call type, join button.
- **Treatment plans** — published plans with items and toman prices.
- **Media and documents** — every photo, X-ray and file uploaded at any point, by anyone,
  in one gallery; filter by case, type and date.
- **Messages** — chat with the account manager and with each doctor on a case.
- **Payments** — recorded payments and outstanding amounts.
- **Activity timeline** — chronological history of everything on the account.
- **Notifications** — in-app, plus SMS for important events (booking, reminder, new plan).

## 6. Tooth chart

One chart per patient, shared by all cases, with full history.

**The chart is display only.** Nobody records anything by working on the chart. It is drawn
from three forms: the problems the account manager records (section 7, step 1), the doctor's
diagnosis (step 6) and the treatment plan (step 7). To change what the chart shows, the form
is edited.

**Two linked, interactive views**
- *Occlusal (top-down)*: upper and lower arches as horseshoes, each tooth drawn with its
  correct outline for its type.
- *Frontal*: upper and lower rows seen from the front, with crowns and roots
  (correct number of roots per tooth type).

Selecting a tooth in one view selects it in the other and opens a detail panel with its
name, number, current status, history and notes.

**Anatomy**
- Permanent teeth: 32, FDI numbers 11–18, 21–28, 31–38, 41–48. Per quadrant: central
  incisor, lateral incisor, canine, first and second premolar, first, second and third molar.
- Primary teeth: 20, FDI numbers 51–55, 61–65, 71–75, 81–85. Per quadrant: central
  incisor, lateral incisor, canine, first and second molar.
- Mixed dentition: each position can hold a primary or a permanent tooth.
- Quadrants shown from the dentist's point of view (patient's right on the left of the
  screen), labelled so patients are not confused.
- Five surfaces per tooth, individually selectable: mesial, distal, buccal/labial,
  lingual/palatal, and occlusal (back teeth) or incisal (front teeth).

**Tooth states**
- Presence: present, missing (extracted), congenitally missing, unerupted, partially
  erupted, impacted, root remnant, supernumerary.
- Disease / damage: caries, fracture or chip, wear (attrition/erosion), discolouration,
  periapical lesion, mobility (grade 1–3), gum recession / periodontal involvement.
- Existing work: filling (amalgam, composite, other), inlay/onlay, crown, veneer/laminate,
  root canal treatment, post and core, implant, bridge (abutment / pontic), removable
  denture, fissure sealant, orthodontic appliance.
- "Other finding", with a note.

**Where.** Each problem or finding names single teeth, a whole area, or both. Areas: the whole
mouth, upper jaw, lower jaw, the four quadrants and the six segments (upper right back, upper
front, upper left back, lower left back, lower front, lower right back). A tooth that was
pointed at is drawn with its mark; an area is drawn as a soft wash over its teeth.

**Layers** — every mark belongs to a layer, shown with distinct styling:
1. *Reported by patient* — the problems the account manager recorded.
2. *Doctor's diagnosis* — findings the main doctor recorded.
3. *Proposed treatment* — from a treatment plan.
4. *Completed treatment* — proposed items that have been done.

**History.** Every mark records who entered it, when, and for which case. A **timeline slider**
on the chart redraws it as it was at any earlier moment; a dated list of all records sits
underneath. A finding that the doctor later removes stays in the history as "no longer holds".

## 7. Case process

In the beta steps 1–4 are done by the account manager for the patient, after the call has
been recorded.

1. **The patient's problems: a form.** A patient can have **several problems** in one case.
   Each problem has:
   - a description in the patient's words;
   - a type (pain, sensitivity, broken tooth, missing tooth, bleeding gums, swelling,
     cosmetic concern, bad breath, orthodontic, check-up), how long and how severe;
   - where: teeth pointed at on a small tooth map inside the form, a whole area, or both.

   The result is shown on the patient's chart; it is not entered on the chart.
2. **Expected outcome (optional).** What the patient hopes for, e.g. "implant for the
   extracted tooth" or "temporary solution for the gap", chosen from suggestions and/or
   free text. Alternatively: "full check-up, no specific request".
3. **The case's doctor.** Exactly **one** doctor is chosen when the case is created; the
   doctors of the specialty the patient asked for come first, and the only one is preselected. Consulting doctors can be added only **after**
   the case exists: by the account manager from the patient's file, or by a referral (step 5).
4. **Booking.** A slot is chosen from the doctor's available hours on a Jalali calendar,
   as a phone call (the doctor rings the patient's mobile); a video call in the app can be chosen
   too once the admin turns video calls on (off for now).
   The patient and the doctor are reminded by SMS and in the app an hour before. Once booked, a direct chat between patient and that
   doctor opens and stays available.
5. **Consultation call**, in the app. At any time a doctor on the case can **refer** it to
   a colleague. A referral is **plain text only**, and the colleague's reply is plain text.
   Nobody has to accept: the referral itself gives the colleague full access to the patient's
   case and history at once, as a consulting doctor of the case.
6. **Diagnosis: a form.** The main doctor records the final decision in the same way the
   problems were recorded: a summary for the patient and any number of findings, each with a
   type, an optional note, and teeth or a whole area. The findings are drawn on the chart.
7. **Treatment plan**, a separate step. The main doctor publishes a plan of proposed
   treatments — each with tooth, description, toman price estimate and optional note. The plan
   is drawn on the chart and visible to the patient.

Case statuses: being prepared → awaiting booking → booked → awaiting diagnosis →
awaiting plan → plan published → closed.

## 8. Staff screens

- **Account manager**: new-patient queue with countdown, each patient's wanted specialty and
  waiting messages; my patients; patient workspace (everything in section 5, with the forms);
  booking calendar.
- **Doctor**: today's appointments, ongoing patients, working-hours editor, referrals
  to answer, case workspace, diagnosis form, plan editor.
- **Admin**: users, all patients and cases, queue oversight, treatment/price catalogue,
  clinic settings, audit log.

## 9. Out of scope for the beta

Online payment, patient self-service for case creation/booking/upload, native mobile
apps, languages other than Persian.

## 10. Confirmed rules

- **Treatment plan sections:** the doctor's diagnosis, proposed treatments, completed treatments.
- **Phone numbers:** Iranian mobile numbers only.
- **Appointments:** **15-minute** visits with a 10-minute delay window — the call can still be
  joined up to 10 minutes after the start time (lateness allowance); after that it is
  marked as missed.
- **Cancel / reschedule:** the patient, the doctor and the account manager can each cancel or
  reschedule a booking; the others are notified.
- **Consultation fee:** set per doctor, shown in toman at booking; payment recorded manually.
- **Referrals:** plain text out, plain text back, no acceptance step. Sending a referral
  gives the colleague full access to that patient's case and history automatically.
- **Call recording:** calls are recorded. Both sides see a recording notice. Recordings
  can be watched only by the patient and the admin, and are deleted after 7 days.
- **Uploads:** any file type, up to 10 MB per file. Images and PDFs preview in the app;
  other types are download-only.
- **SMS:** sms.ir sandbox key for the beta; a production key and approved template
  before real patients.

- **Brand:** the supplied logo is `assets/brand/logo.png`; the app uses it redrawn as SVG
  (`public/logo.svg`). Palette since the December 2026 colour pass: greys with a touch of plum for
  surfaces and text (page `#F4F2F6`, ink `#1D1B1F`, every text grey at AA contrast), the logo's plum
  `#75598A` for the main action, the current page and tab, choices, progress and counts, status labels
  tinted green, amber or plum by state, and gold for stars and the sign-in page. The tooth chart and
  the 30-minute countdown keep their colours.
- **Legal text:** no terms or privacy pages in the beta.

## 11. Build status

The app (see the README) is a Next.js app with its own server and a PostgreSQL database, tested on
Vercel. For the launch host the same server is written in PHP with MySQL, and the pages are exported as
plain files; every test passes against both. It covers the whole brief except calls between two
devices, SMS reminders and patient self-service.

| Part of the brief | Status |
|---|---|
| Login, onboarding, wanted specialty, 30-minute promise, queue | Built. The code is shown on screen until the sms.ir key is set on the host; then it is sent by SMS (built, not yet tried against the real sms.ir). |
| Locked panel before the call | Built: greyed-out areas with the notice, chat open, unlocks when the account manager records the call. |
| Patient home (section 5) | Built: chart (demo animation while locked), account manager, next appointment with join button, plans, documents, messages, payments, history, notices. |
| Tooth chart (section 6) | Built: both views on every chart, anatomical teeth (cusps, grooves, pulp, roots, gums), permanent, primary and mixed dentition, states, areas, who recorded what and when, a timeline slider and a dated list. Shows the mouth as it is now, with planned treatment as outlines, and gum conditions (bleeding, inflammation, swelling, abscess, recession, pockets) on the gums. Display only. |
| Case process (section 7) | Built, with the account manager acting for the patient: problem form, one doctor, booking, diagnosis form, plan. Each plan treatment asks for its own details (a bridge's span and units, several teeth, a jaw, materials and other choices). Closing and reopening a consultation included; a consultation can also end with the diagnosis alone when the doctor finds no treatment needed, and then closes by itself. Called «مشاوره» in the app. |
| Staff screens (section 8) | Built for account manager, doctor and admin. |
| Appointments (section 10) | Built: 15-minute visits chosen on a two-week calendar of the doctor's free and booked times, 10-minute lateness allowance, missed state, cancel and move by patient, doctor and account manager, with notices to the others; a reminder to patient and doctor an hour before; phone calls only (the doctor rings the patient's mobile; no room) until the admin turns video calls on. |
| Referrals | Built: plain text and a plain-text reply; the colleague gets access at once. |
| Calls | Phone calls need nothing from the app beyond the patient's number, shown to the doctor. For video calls (switched off for now) the call room, its opening window and the entry record are built; sound and picture between two people, and the 7-day recording, need a media service and are still ahead. |
| Look and install | Built: quiet rebuild in December 2026 (grey surfaces, FDI tooth marks), then a colour and contrast pass (darker greys and field edges, plum for place and choice, tinted status labels, a clearer tooth chart with a key, a plum and gold sign-in page), the logo as SVG in the header and the app icons, no test labels anywhere, and a sheet on phones after sign-in that explains how to add the app to the home screen (iPhone steps, Android install button). |
| SMS | Login codes and twelve notification messages (taken on, full access, booking to patient and doctor, a reminder an hour before to patient and doctor, diagnosis or plan, 30-minute apology, new patient for account managers, patient added for doctors, referral, survey), each through its own sms.ir template, set on the host. The admin's SMS page lists the template texts and every message sent. |
| Survey | Built: one per closed consultation, by SMS and in the app; stars for the experience, the doctor and the account manager, recommend yes/no, comment. Admins see the answers and averages. |
| First-visit walkthrough | Built: a guided walk through the patient's panel at the first visit, scrolling to the tooth chart; once per account, replayable from the account page. |
| Speed and accessibility | Sign-in scores 95–97 on Lighthouse mobile (median of three runs) and 100 on desktop; every page passes the WCAG 2.2 AA automated checks. Details in the README. |
| Launch host (PHP and MySQL) | Built: the server in PHP 8.1+ with MySQL, the same rules and tables as the Node.js one, and an upload package (`npm run build:php`) with its `.htaccess` and settings file. All six test flows pass against it (PHP 8.3, MySQL 8.0). Not yet tried on the real host. |
| Data | One shared database (PostgreSQL, MySQL or MariaDB) once it is connected on the host: every person on their own device, changes seen within seconds, sessions, access checked on the server. Stored as one document for the beta; to be split into tables before real volume. |

## 12. Still needed later

1. The logo was redrawn as SVG from the 80×60 px image. If the clinic has the original vector
   file, the drawing can be checked against it.
2. The clinic's medical licence number, address and phone for the login screen.
3. For the final launch, an Iranian PHP and MySQL hosting account; what it needs, and how to put the app on it, is in [HOSTING.md](HOSTING.md).
4. A production sms.ir key and approved OTP template before real patients use it, set on the host together with the owner's mobile number. Turning SMS on erases everything entered while testing and starts the clinic empty, with the owner as its admin (README, "Deploying").
5. A media service for the calls (sound, picture and recording).
