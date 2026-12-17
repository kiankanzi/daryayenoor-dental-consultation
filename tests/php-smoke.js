// A quick check of the built PHP package (dist/public_html) against an empty MySQL database, before
// it is published: the pages and the API answer, the server's code is closed, and a few changes are
// saved and read back. The full flows are in tests/e2e (--mode=php); this is the short version that
// runs on every change.
//
//   npm run build:php && SMOKE_MYSQL_URL=mysql://user:password@127.0.0.1:3306/name node tests/php-smoke.js
const fs = require("fs");
const os = require("os");
const path = require("path");
const { startApp } = require("./e2e/app");
const { rpc, signIn, ADMIN } = require("./e2e/data");

const url = process.env.SMOKE_MYSQL_URL;
if (!url) {
  console.error("Set SMOKE_MYSQL_URL to an empty MySQL database.");
  process.exit(1);
}

const failed = [];
const ok = (what, pass) => { console.log(pass ? "ok  " : "FAIL", what); if (!pass) failed.push(what); };

(async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "daryayenoor-smoke-"));
  const app = await startApp({ DATABASE_URL: url }, work, "php");
  const B = app.base;
  try {
    const status = async (p) => (await fetch(B + p, { redirect: "manual" })).status;
    ok("the home page opens", (await status("/")) === 200);
    ok("the login page opens", (await status("/login/")) === 200);
    ok("a page that does not exist answers 404", (await status("/no-such-page/")) === 404);
    ok("the server's code is closed", (await status("/api/_lib/settings.php")) === 403 && (await status("/api/_lib/data.json")) === 403);
    const mode = await (await fetch(B + "/api/mode/")).json();
    ok("the server answers, with codes on the screen until SMS is set", mode.server === true && mode.codeOnScreen === true);

    // the clinic's first day: its tables are made, its sample people are there
    const admin = await signIn(B, ADMIN);
    ok("the admin signs in", (await rpc(B, "getCurrentUser", [], admin)).result?.role === "admin");
    ok("the staff list is there", ((await rpc(B, "listUsers", [], admin)).result || []).length > 0);

    // a patient signs up and waits; the account manager sees them and takes them on
    const patient = await signIn(B, "09120001234");
    const me = (await rpc(B, "completeProfile", [{ firstName: "آزمون", lastName: "بسته", birthYear: 1370, gender: "female" }], patient)).result;
    ok("a patient signs up", Boolean(me?.id));
    const manager = await signIn(B, "09351962084");
    const queue = (await rpc(B, "listQueue", [], manager)).result || [];
    ok("the account manager sees the patient waiting", queue.some((p) => p.id === me?.id));
    ok("…and takes them on", !(await rpc(B, "claimPatient", [me?.id], manager)).error);
    ok("the patient is no longer waiting", !((await rpc(B, "listQueue", [], manager)).result || []).some((p) => p.id === me?.id));
    ok("a patient cannot read the staff list", Boolean((await rpc(B, "listUsers", [], patient)).error));
  } finally {
    await app.stop();
  }
  const log = fs.readFileSync(app.logFile, "utf8").split("\n").filter((l) => /PHP (Fatal|Warning|Notice|Deprecated)|Uncaught/.test(l));
  ok("the server logged no PHP errors", log.length === 0);
  if (log.length) console.log(log.slice(0, 10).join("\n"));
  console.log(failed.length ? `FAILED: ${failed.length}` : "The package works.");
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
