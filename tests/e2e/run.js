// Runs the end-to-end flows against the built app, at desktop and phone size.
//
//   npm run build && npm run test:e2e                 the browser-only demo, then with the server (data in a folder)
//   npm run test:e2e -- --mode=demo doctor-flow       one mode, one flow
//   E2E_DATABASE_URL=postgres://… npm run test:e2e -- --mode=postgres     with the server on PostgreSQL
//   E2E_MYSQL_URL=mysql://… npm run test:e2e -- --mode=mysql              with the server on MySQL or MariaDB
//                                                     (an empty database of its own: the tests wipe it)
//   npm run build:php && E2E_MYSQL_URL=mysql://… E2E_MYSQL_URL_2=mysql://… npm run test:e2e -- --mode=php
//                                                     the PHP server (dist/public_html) on MySQL, under
//                                                     PHP's own web server; the second database is for
//                                                     the part of server-flow that starts from nothing
//
// Needs Playwright with Chromium: npm install --no-save playwright && npx playwright install chromium
// Screenshots of every step are written to a temporary folder, printed at the end.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const { root, site, startApp } = require("./app");
const { emptyDatabase } = require("./data");

// server-flow needs a server: two people at once, files, sessions, what the server refuses, codes by SMS
const FLOWS = ["doctor-flow", "admin-flow", "messages-flow", "appointments-flow", "install-flow", "server-flow"];

const args = process.argv.slice(2);
const modeArg = (args.find((a) => a.startsWith("--mode=")) || "").slice(7);
const only = args.filter((a) => !a.startsWith("--"));
const modes = modeArg ? modeArg.split(",") : ["demo", "folder"];

if (modes.some((m) => m !== "php") && !fs.existsSync(path.join(root, ".next", "BUILD_ID"))) {
  console.error("The built app is missing. Run `npm run build` first.");
  process.exit(1);
}
if (modes.includes("php") && !fs.existsSync(path.join(site, "api", "_lib", "data.json"))) {
  console.error("The PHP package is missing. Run `npm run build:php` first.");
  process.exit(1);
}

(async () => {
  const shots = fs.mkdtempSync(path.join(os.tmpdir(), "daryayenoor-e2e-"));
  const failed = [];
  for (const mode of modes) {
    if (!["demo", "folder", "postgres", "mysql", "php"].includes(mode)) throw new Error(`Unknown mode "${mode}".`);
    if (mode === "postgres" && !process.env.E2E_DATABASE_URL) throw new Error("Set E2E_DATABASE_URL to an empty test database.");
    if ((mode === "mysql" || mode === "php") && !process.env.E2E_MYSQL_URL) throw new Error("Set E2E_MYSQL_URL to an empty test database.");
    if (mode === "php" && !process.env.E2E_MYSQL_URL_2) throw new Error("Set E2E_MYSQL_URL_2 to a second empty test database.");
    const work = path.join(shots, mode);
    fs.mkdirSync(work);
    const settings = mode === "folder" ? { DATA_DIR: path.join(work, "data") } : mode === "postgres" ? { DATABASE_URL: process.env.E2E_DATABASE_URL } : mode === "mysql" || mode === "php" ? { DATABASE_URL: process.env.E2E_MYSQL_URL } : {};
    // the database as the clinic would find it on its first day
    if (mode === "mysql" || mode === "php") await emptyDatabase(settings.DATABASE_URL);
    const app = await startApp(settings, work, mode === "php" ? "php" : "node");
    console.log(`\n==== ${mode === "demo" ? "browser-only demo" : mode === "php" ? "with the PHP server (MySQL)" : `with the server (${mode})`} at ${app.base}`);
    for (const flow of FLOWS.filter((f) => (only.length === 0 || only.includes(f)) && (mode !== "demo" || f !== "server-flow"))) {
      const dir = path.join(work, flow);
      fs.mkdirSync(dir);
      console.log(`\n== ${flow} (${mode})`);
      const env = { ...process.env, BASE_URL: app.base, E2E_MODE: mode, DATA_DIR: settings.DATA_DIR || "", DATABASE_URL: settings.DATABASE_URL || "" };
      const code = await new Promise((done) => spawn(process.execPath, [path.join(__dirname, `${flow}.js`), dir], { stdio: "inherit", env }).on("exit", done));
      if (code !== 0) failed.push(`${flow} (${mode})`);
    }
    await app.stop();
  }
  console.log(`\nScreenshots and server logs: ${shots}`);
  console.log(failed.length ? `FAILED: ${failed.join(", ")}` : "All flows passed.");
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
