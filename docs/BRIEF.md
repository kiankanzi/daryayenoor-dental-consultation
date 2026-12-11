# Product brief — Daryayenoor Dental Consultation (beta)

Status: **agreed for the beta** · Clinic: Daryayenoor Dental Clinic · https://daryayenoorclinic.com

## 1. What it is

A Persian (right-to-left) web application through which a patient gets a remote dental
consultation from the clinic: they describe a problem, a consultant builds their case,
dentists and specialists are attached, a call is booked and held, and the lead doctor
publishes a treatment plan that is reflected on the patient's tooth chart.

This is a beta. In the beta a **consultant does most of the work on the patient's behalf**;
every consultant action is designed so the patient can later do it themselves.

## 2. Decisions made so far

| Topic | Decision |
|---|---|
| Platform | Responsive web app (phone + desktop), installable to the home screen |
| Language / locale | Persian, RTL, Jalali (Shamsi) dates, prices in toman |
| Login | Phone number + one-time code by SMS (sms.ir) |
| Hosting | Iranian cloud host (e.g. Liara / ArvanCloud); code on GitHub |
| Calls | In-app video and voice calling, plus in-app chat |
| Payments | No online payment; staff record payments manually, patient sees history |
| Consultant assignment | New patients enter a queue with a 30-minute countdown; a consultant claims them; admin can reassign |
| Tooth chart | Adults and children (permanent, primary and mixed dentition), FDI numbering |
| Treatment plan | Priced line items in toman, view only (no accept/decline step in beta) |
| Cases | A patient can have several cases; **one general tooth chart** per patient shows the full history across all cases |
| Design | White and purple palette, modern UI |

## 3. Roles

**Patient** — logs in, completes profile, sees home page (chart, cases, media, plans,
appointments, payments), chats with their consultant and doctors, joins calls.
In the beta they mostly view; later they create cases, book and upload themselves.

**Consultant** — claims new patients from the queue. Full access to their patients' data.
Acts on the patient's behalf: creates cases, records the complaint, edits the tooth chart,
uploads media, adds doctors to the case, books appointments, records payments.

**Doctor** — sees their ongoing patients and cases, sets working hours, holds calls,
chats with the patient, edits the tooth chart, adds other doctors or consultants to a case,
sends referrals to colleagues, writes the treatment plan.

**Admin** — access to everything. Creates and manages users of all roles, reassigns
consultants, manages the treatment/price catalogue and clinic settings.

Staff accounts (doctor, consultant, admin) are created by an admin and log in with the
same phone + SMS code flow. Every action taken on a patient's behalf is logged with who did it.

## 4. Patient onboarding

1. Enter phone number → receive SMS code → verify.
2. Complete profile: first name, last name, date of birth (Jalali picker), gender,
   national ID (optional, validated when entered).
3. Confirmation screen: "a consultant will contact you within 30 minutes".
4. Redirect to the home page. The patient is placed in the consultant queue and
   consultants are alerted by SMS.

**Trust from the first screen** (so the beta reads as a genuine clinic service): clinic
logo and name, link to daryayenoorclinic.com, clinic address and phone, medical licence
number, terms and privacy notice, and SMS messages that name the clinic.

## 5. Patient home page

- **Tooth chart** (section 6). Empty state: an unmarked chart with the message
  "no data recorded yet — awaiting new data".
- **Account overview** — profile, assigned consultant, care team.
- **Cases** — each case with its status and next step.
- **Next appointment** — date, doctor, call type, join button.
- **Treatment plans** — published plans with items and toman prices.
- **Media and documents** — every photo, X-ray and file uploaded at any point, by anyone,
  in one gallery; filter by case, type and date.
- **Messages** — chat with consultant and with each doctor on a case.
- **Payments** — recorded payments and outstanding amounts.
- **Activity timeline** — chronological history of everything on the account.
- **Notifications** — in-app, plus SMS for important events (booking, reminder, new plan).

## 6. Tooth chart

One chart per patient, shared by all cases, with full history.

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

**Tooth states** (each can apply to the whole tooth or to chosen surfaces)
- Presence: present, missing (extracted), congenitally missing, unerupted, partially
  erupted, impacted, root remnant, supernumerary.
- Disease / damage: caries, fracture or chip, wear (attrition/erosion), discolouration,
  periapical lesion, mobility (grade 1–3), gum recession / periodontal involvement.
- Existing work: filling (amalgam, composite, other), inlay/onlay, crown, veneer/laminate,
  root canal treatment, post and core, implant, bridge (abutment / pontic), removable
  denture, fissure sealant, orthodontic appliance.
- Free-text note on any tooth.

**Layers** — every mark belongs to a layer, shown with distinct styling and toggleable:
1. *Reported by patient* — what the patient/consultant marked as the complaint.
2. *Existing status* — clinical findings confirmed by a doctor.
3. *Proposed treatment* — from a treatment plan.
4. *Completed treatment* — proposed items that have been done.
5. *Referral highlight* — teeth a doctor flagged with a question for a colleague.

Every change records who made it, when, and for which case; a history slider lets anyone
see the chart as it was at an earlier date.

## 7. Case process

In the beta steps 1–4 are done by the consultant for the patient.

1. **Describe the issue.** A case starts with any combination of:
   - free-text description of the complaint;
   - quick tags (pain, sensitivity, broken tooth, missing tooth, bleeding gums, swelling,
     cosmetic concern, bad breath, orthodontic, check-up) with how long and how severe;
   - teeth tapped on the chart ("reported by patient" layer) — or "not sure which tooth";
   - photos / X-rays attached.
2. **Expected outcome (optional).** What the patient hopes for, e.g. "implant for the
   extracted tooth" or "temporary solution for the gap", chosen from suggestions and/or
   free text. Alternatively: "full check-up, no specific request".
3. **Care team.** Dentists and specialists are added to the case by specialty; one is
   the lead doctor.
4. **Booking.** A slot is chosen from the doctor's available hours on a Jalali calendar,
   with call type: voice or video. Once booked, a direct chat between patient and that
   doctor opens and stays available.
5. **Consultation call**, in the app. At any time a doctor on the case can **refer** it to
   a colleague: they write what needs analysing and highlight the relevant teeth
   (e.g. a cosmetic dentist asks an endodontist whether tooth 26 is restorable). When
   the colleague accepts, they get full access to that case.
6. **Treatment plan.** The lead doctor confirms the existing status on the chart and
   publishes a plan of proposed treatments — each with tooth, description, toman price
   estimate and optional note. The plan is applied to the chart and visible to the patient.

Case statuses: awaiting consultant → being prepared → awaiting booking → booked →
in consultation → plan published → closed.

## 8. Staff screens

- **Consultant**: new-patient queue with countdown, my patients, patient workspace
  (everything in section 5 in edit mode), booking calendar.
- **Doctor**: today's appointments, ongoing patients, working-hours editor, referral
  inbox, case workspace, plan editor.
- **Admin**: users, all patients and cases, queue oversight, treatment/price catalogue,
  clinic settings, audit log.

## 9. Out of scope for the beta

Online payment, patient self-service for case creation/booking/upload, native mobile
apps, languages other than Persian.

## 10. Confirmed rules

- **Treatment plan sections:** existing status, proposed treatments, completed treatments.
- **Phone numbers:** Iranian mobile numbers only.
- **Appointments:** 30-minute slots with a 10-minute delay window — the call can still be
  joined up to 10 minutes after the start time (lateness allowance); after that it is
  marked as missed.
- **Cancel / reschedule:** the patient, the doctor and the consultant can each cancel or
  reschedule a booking; the others are notified.
- **Consultation fee:** set per doctor, shown in toman at booking; payment recorded manually.
- **Referrals:** the invited colleague *and* the patient must accept before the colleague
  gets access. In the beta the consultant accepts on the patient's behalf.
- **Call recording:** calls are recorded. Both sides see a recording notice. Recordings
  can be watched only by the patient and the admin, and are deleted after 7 days.
- **Uploads:** any file type, up to 10 MB per file. Images and PDFs preview in the app;
  other types are download-only.
- **SMS:** sms.ir sandbox key for the beta; a production key and approved template
  before real patients.

- **Brand:** logo in `assets/brand/logo.png`. Palette taken from it: purple `#702080`
  as the primary colour on white, with the logo's gold `#E0C080` as a sparing accent.
- **Legal text:** no terms or privacy pages in the beta.

## 11. Build status

The browser demo (see the README) now covers the whole brief except the parts that need a server.

| Part of the brief | In the demo |
|---|---|
| Login, onboarding, 30-minute promise, consultant queue | Built. The code is shown on screen instead of sent by SMS. |
| Patient home (section 5) | Built: chart, consultant, cases, next appointment with join button, plans, documents, messages, payments, history, notices. |
| Tooth chart (section 6) | Built: both views, permanent, primary and mixed dentition, surfaces, states, layers, who recorded what and when, and a dated history list. The history is a list, not a slider that redraws the chart at a past date. |
| Case process (section 7) | Built, with the consultant acting for the patient. Closing and reopening a case included. |
| Staff screens (section 8) | Built for consultant, doctor and admin. |
| Appointments (section 10) | Built: 30-minute slots, 10-minute lateness allowance, missed state, cancel and move by patient, doctor and consultant, with notices to the others. |
| Referrals | Built: both sides accept; the consultant accepts for the patient; a finished review can be ended. |
| Calls | The call room, its opening window and the entry record are built. Sound and picture between two people, and the 7-day recording, need the server. |
| SMS | Not connected. Notices are in-app only. |
| Data | Kept in each browser. One shared database needs the server. |

## 12. Still needed later

1. A larger or vector (SVG) version of the logo — the supplied file is 80×60 px and will
   look soft at large sizes.
2. The clinic's medical licence number, address and phone for the login screen.
3. An Iranian hosting account, needed only when the beta is deployed.
4. A production sms.ir key and approved OTP template before real patients use it.
