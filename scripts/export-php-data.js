// Writes php/api/_lib/data.json: the fixed lists the PHP server works with (teeth and areas of the
// mouth, tooth states, treatments, file kinds, the SMS templates' settings) and the clinic's limits,
// taken from the same TypeScript files the pages use, so the two servers cannot drift apart.
// Run from the project folder: node scripts/export-php-data.js (the PHP build runs it).
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const out = fs.mkdtempSync(path.join(os.tmpdir(), "php-data-"));
const sources = ["teeth", "treatments", "tooth-states", "case-meta", "sms-templates", "shared", "actions"].map((f) => `src/lib/${f}.ts`);
try {
  execFileSync("npx", ["tsc", ...sources, "--outDir", out, "--rootDir", "src/lib", "--module", "commonjs", "--target", "es2022", "--skipLibCheck", "--noEmitOnError", "false"], { stdio: "pipe" });
} catch {
  // type errors in files that are only pulled in for their types do not matter here; the files are written
}
const load = (f) => require(path.join(out, `${f}.js`));
const teeth = load("teeth");
const treatments = load("treatments");
const states = load("tooth-states");
const meta = load("case-meta");
const sms = load("sms-templates");
const shared = load("shared");
const actions = load("actions");

const data = {
  // the functions the pages may ask for, by name; nothing else is run for them
  actions: actions.ACTIONS,
  teeth: teeth.ALL_TEETH.map(({ fdi, dentition, arch, side, pos }) => ({ fdi, dentition, arch, side, pos })),
  areas: Object.fromEntries(teeth.AREAS.map((a) => [a.id, { label: a.label, teeth: teeth.areaTeeth(a.id).map((t) => t.fdi) }])),
  surfaces: teeth.SURFACES,
  states: states.TOOTH_STATES.map((s) => s.id),
  treatments: treatments.TREATMENTS,
  customTreatment: treatments.CUSTOM_TREATMENT,
  arches: treatments.ARCHES.map(([id]) => id),
  fileKinds: meta.FILE_KINDS.map(([id]) => id),
  fileTypes: Object.fromEntries(Object.entries(meta.FILE_TYPES).map(([kind, list]) => [kind, list.map(([id]) => id)])),
  sms: {
    otp: { env: sms.OTP_TEMPLATE.env, param: sms.OTP_TEMPLATE.params[0] },
    templates: Object.fromEntries(Object.entries(sms.SMS_TEMPLATES).map(([kind, t]) => [kind, t.env])),
  },
  limits: {
    OTP_LENGTH: shared.OTP_LENGTH,
    OTP_TTL_SECONDS: shared.OTP_TTL_SECONDS,
    OTP_RESEND_SECONDS: shared.OTP_RESEND_SECONDS,
    CONSULTANT_PROMISE_MINUTES: shared.CONSULTANT_PROMISE_MINUTES,
    MAX_MESSAGE_LENGTH: shared.MAX_MESSAGE_LENGTH,
    MAX_SURVEY_COMMENT: shared.MAX_SURVEY_COMMENT,
    MAX_FILE_BYTES: meta.MAX_FILE_BYTES,
    PATIENT_FILES_BYTES: meta.PATIENT_FILES_BYTES,
    MAX_NAME_LENGTH: meta.MAX_NAME_LENGTH,
    MAX_FILE_TITLE: meta.MAX_FILE_TITLE,
    MAX_FILE_NOTE: meta.MAX_FILE_NOTE,
    CHUNK_BYTES: meta.CHUNK_BYTES,
    SLOT_MINUTES: meta.SLOT_MINUTES,
    LATE_WINDOW_MINUTES: meta.LATE_WINDOW_MINUTES,
    CALL_OPENS_MINUTES_BEFORE: meta.CALL_OPENS_MINUTES_BEFORE,
    REMINDER_MINUTES_BEFORE: meta.REMINDER_MINUTES_BEFORE,
    BOOKING_DAYS_AHEAD: meta.BOOKING_DAYS_AHEAD,
  },
};
fs.writeFileSync("php/api/_lib/data.json", JSON.stringify(data, null, 1) + "\n");
fs.rmSync(out, { recursive: true, force: true });
console.log(`php/api/_lib/data.json: ${data.teeth.length} teeth, ${data.treatments.length} treatments, ${data.states.length} states`);
