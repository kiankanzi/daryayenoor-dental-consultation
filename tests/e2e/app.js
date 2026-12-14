// Starts the built app on a free port, the way a host would run it, and stops it again.
const fs = require("fs");
const net = require("net");
const path = require("path");
const { spawn } = require("child_process");

const root = path.join(__dirname, "..", "..");
const freePort = () => new Promise((done) => { const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => done(port)); }); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * `settings` are the environment variables that decide what the app is: none for the browser-only
 * demo, DATA_DIR or DATABASE_URL for a server, SMSIR_* for codes by SMS. `work` receives server.log.
 */
async function startApp(settings, work) {
  const port = await freePort();
  const env = { ...process.env, PORT: String(port) };
  // nothing of the developer's own may leak in
  for (const k of ["DATABASE_URL", "POSTGRES_URL", "DATA_DIR", "SMSIR_API_KEY", "SMSIR_TEMPLATE_ID", "SMSIR_CODE_PARAM", "SMSIR_URL"]) delete env[k];
  Object.assign(env, settings);
  const logFile = path.join(work, "server.log");
  const log = fs.openSync(logFile, "a");
  const child = spawn(process.execPath, [path.join(root, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(port)], { cwd: root, env, stdio: ["ignore", log, log] });
  const base = `http://localhost:${port}`;
  for (let i = 0; ; i++) {
    const up = await fetch(`${base}/api/mode/`).then((r) => r.ok, () => false);
    if (up) break;
    if (i > 100 || child.exitCode !== null) throw new Error(`The app did not start. See ${logFile}`);
    await wait(200);
  }
  return { base, logFile, stop: () => new Promise((done) => { if (child.exitCode !== null) return done(); child.on("exit", done); child.kill(); }) };
}

module.exports = { root, startApp };
